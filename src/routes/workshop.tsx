import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Scale,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Scene, usePrefersReducedMotion } from "@/components/makerlab/Scene";
import { LaunchDrawing, PartDrawing } from "@/components/makerlab/PartDrawing";
import { WorkshopRunStage } from "@/components/makerlab/WorkshopRunStage";
import { ModelNotes, PrintBuildSheet, RealCompare, RunCheck, StepGuide } from "@/components/makerlab/RunCheck";
import { MAX_FORCE_N, MIN_FORCE_N } from "@/lib/physics";
import {
  EMPTY_BUILD,
  driveRange,
  withDriveRange,
  isRocket,
  rocketSettings,
  rocketRange,
  withRocketRange,
  ROCKET_LIMITS,
  PARTS,
  familyParts,
  libraryFor,
  compareKitDesigns,
  decodeBuildSpec,
  describeKitDesign,
  encodeBuildSpec,
  kitAcceleration,
  kitFinishTime,
  kitMass,
  kitMeetsDeadline,
  kitThrust,
  validateKitBuild,
  workshopSessionSchema,
  type BuildSpec,
  type KitPrediction,
  type KitTrial,
  type PartId,
  REAL_PART,
} from "@/lib/kit";

import {
  pickPart,
  placeChoices,
  trayParts,
  assemblySteps,
  CONNECTIONS,
  knownParts,
  placedDesign,
  powerPath,
} from "@/lib/assembly";
import { Companion } from "@/components/makerlab/Companion";
import { SimpleWorkshop } from "@/components/makerlab/SimpleWorkshop";
import { decodeActivity } from "@/lib/activities";
import { Input } from "@/components/ui/input";
import { designCode } from "@/lib/launchpad";
import { PROJECTS } from "@/lib/projects";
import { simulateRocket, ROCKET_TARGET_M } from "@/lib/rocket";
import { workshopSteps } from "@/lib/reflection";

export const Route = createFileRoute("/workshop")({
  ssr: false,
  validateSearch: (
    search,
  ): { spec?: string; guided?: string; activity?: string; board?: string } => ({
    ...(typeof search["board"] === "string" ? { board: search["board"] } : {}),
    ...(typeof search["activity"] === "string" ? { activity: search["activity"] } : {}),
    ...(typeof search["spec"] === "string" ? { spec: search["spec"] } : {}),
    ...(typeof search["guided"] === "string" ? { guided: search["guided"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Build, launch and explore — Science Simulator Workshop" },
      {
        name: "description",
        content:
          "Assemble modular 3D rockets and vehicles, test their motion and change one thing at a time.",
      },
      { property: "og:title", content: "Build, launch and explore — Science Simulator Workshop" },
      {
        property: "og:description",
        content:
          "Connect chassis, wheels, motors, gears, propellers, balloons, sails and loads, then test your design.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Workshop,
});

const STORAGE_KEY = "makerlab:workshop-v1";

function Workshop() {
  const { activity } = Route.useSearch();
  const simple = decodeActivity(activity);
  if (activity && !simple)
    return (
      <main className="p-8">
        <h1 className="text-2xl font-bold">This activity link is invalid</h1>
        <Link to="/">Choose a project</Link>
      </main>
    );
  return simple ? (
    <SimpleWorkshop key={JSON.stringify(simple)} initial={simple} />
  ) : (
    <KitWorkshop />
  );
}

function KitWorkshop() {
  const router = useRouter();
  const { spec: encoded, guided, board } = Route.useSearch();
  const storageKey = `${STORAGE_KEY}:${encoded ?? "free"}`;
  const reasonKey = `${storageKey}:reason`;
  const incoming = useMemo(() => decodeBuildSpec(encoded), [encoded]);
  const [spec, setSpec] = useState<BuildSpec>(() => incoming ?? EMPTY_BUILD);
  const [phase, setPhase] = useState<"preview" | "assemble" | "experiment">(
    guided === "yes" ? "preview" : "experiment",
  );
  const [placed, setPlaced] = useState<PartId[]>([]);
  const [picked, setPicked] = useState<PartId | null>(null);
  const [note, setNote] = useState<{ text: string; good: boolean } | null>(null);
  const [selected, setSelected] = useState<PartId | null>(null);
  const [teacher, setTeacher] = useState(false);
  const [reason, setReason] = useState("");
  const [savedReason, setSavedReason] = useState("");
  const steps = assemblySteps(spec);
  const library = libraryFor(spec.parts);
  useEffect(() => {
    const clean = familyParts(spec.parts);
    if (clean.length !== spec.parts.length)
      setSpec((old) => ({ ...old, parts: familyParts(old.parts) }));
  }, [spec.parts]);
  const buildParts = knownParts(spec.parts);
  const onBench = placed.filter((id) => buildParts.includes(id));
  const stepCount = onBench.length;
  const buildDone = stepCount >= buildParts.length;
  const visibleBuild = phase === "assemble" ? placedDesign(spec, onBench) : spec;
  const place = (id: PartId) => {
    setPlaced([...onBench, id]);
    setNote({ text: `Attached. ${CONNECTIONS[id]}`, good: true });
    setSelected(id);
    setPicked(null);
  };
  const [runs, setRuns] = useState<KitTrial[]>([]);
  const [prediction, setPrediction] = useState<KitPrediction | "">("");
  const [playKey, setPlayKey] = useState(0);
  const [explode, setExplode] = useState(false);
  const [labels, setLabels] = useState(true);
  const [ready, setReady] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    setSpec(incoming ?? EMPTY_BUILD);
    setRuns([]);
    setPrediction("");
    setSelected(null);
    setReason("");
    setSavedReason("");
    setPhase(guided === "yes" ? "preview" : "experiment");
    setPlaced([]);
    try {
      const savedReason = sessionStorage.getItem(reasonKey) ?? "";
      setReason(savedReason);
      setSavedReason(savedReason);
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const saved = workshopSessionSchema.safeParse(JSON.parse(raw));
        if (saved.success) {
          setSpec(saved.data.spec);
          setRuns(saved.data.runs);
        }
      }
    } catch {
      /* Damaged tab state starts fresh. */
    }
    setReady(true);
  }, [incoming, storageKey, reasonKey, guided]);

  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ spec, runs }));
    } catch {
      // The workshop remains usable in memory when storage is unavailable.
    }
  }, [ready, spec, runs, storageKey]);

  const rocket = isRocket(spec);
  const code = rocket ? designCode(spec) : null;
  const settings = rocketSettings(spec);
  const flight = useMemo(() => (rocket ? simulateRocket(spec) : null), [spec, rocket]);
  const resultText = (build: BuildSpec | KitTrial["build"]) =>
    isRocket(build)
      ? `${simulateRocket(build).peak.toFixed(2)} m peak`
      : `${kitFinishTime(build).toFixed(2)} s`;
  const problems = validateKitBuild(spec);
  const last = runs.at(-1);
  const previous = runs.at(-2);
  const comparison = last && previous ? compareKitDesigns(previous.build, last.build) : null;
  const finish = kitFinishTime(spec);

  const togglePart = (id: PartId) => {
    setSpec((current) => ({
      ...current,
      parts: current.parts.includes(id)
        ? current.parts.filter((part) => part !== id)
        : [...current.parts, id],
    }));
  };

  const run = () => {
    if (!prediction || problems.length > 0) return;
    const trial: KitTrial = {
      id: (last?.id ?? 0) + 1,
      build: { ...spec, parts: [...spec.parts] },
      prediction,
    };
    setRuns((current) => [...current, trial].slice(-50));
    setPrediction("");
    setPlayKey((key) => key + 1);
  };

  const reset = () => {
    if (!window.confirm("Clear this build and all its runs in this tab?")) return;
    setSpec(EMPTY_BUILD);
    setRuns([]);
    setPrediction("");
    setPlayKey(0);
  };

  const copyLink = async () => {
    const checked = workshopSessionSchema.shape.spec.safeParse({
      ...spec,
      ...(spec.objective === "" ? { objective: undefined } : {}),
    });
    if (!checked.success) {
      toast.error("Add a title, objective (or leave it blank), and question before sharing.");
      return;
    }
    const location = router.buildLocation({
      to: "/workshop",
      search: { spec: encodeBuildSpec(checked.data), guided: "yes" },
    });
    const url = new URL(location.href, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Build link copied");
    } catch {
      toast.message("Copy this build link", { description: url });
    }
  };

  const startProject = (next: BuildSpec) => {
    if (
      runs.length &&
      !window.confirm("Start this project? This clears the current runs in this tab.")
    )
      return;
    setSpec(next);
    setRuns([]);
    setPrediction("");
    setPlayKey(0);
    setPhase("preview");
    setPlaced([]);
    setSelected(null);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft /> Choose a project
          </Link>
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={copyLink}>
            <Copy /> Share this build
          </Button>
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw /> Start over
          </Button>
        </div>
      </div>

      {encoded && !incoming && (
        <p className="mt-4 rounded-lg bg-warning-soft p-3 text-sm text-warning">
          That shared build link was not valid, so the workshop opened your saved work instead.
        </p>
      )}

      <section className="mt-4 rounded-xl border bg-card p-5" aria-label="Project starting points">
        <h2 className="text-lg font-semibold">Choose a starting point—or invent your own</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Editable projects, not fixed lessons. Every part and test stays in this workshop.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {PROJECTS.map((project) => (
            <Button
              key={project.id}
              variant={spec.title === project.spec.title ? "secondary" : "outline"}
              size="sm"
              onClick={() => startProject(project.spec)}
            >
              {project.spec.title}
            </Button>
          ))}
        </div>
      </section>
      <section className="mt-4 rounded-xl border bg-card p-5">
        <p className="font-mono text-xs uppercase tracking-widest text-primary">
          {incoming
            ? "Shared starting point · you can change it"
            : "Free build · every part is available"}
        </p>
        <h1 className="mt-1 text-3xl font-bold">{spec.title}</h1>
        <p className="mt-2 max-w-3xl text-muted-foreground">{spec.summary}</p>
        <p className="mt-3 font-medium">
          <span className="text-muted-foreground">Your question:</span> {spec.question}
        </p>
        <StepGuide
          steps={workshopSteps({
            built: phase === "experiment" && problems.length === 0,
            runs,
            explained: savedReason.trim().length > 0,
          })}
        />
      </section>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]">
        <div className="min-w-0">
          <div className="relative h-72 overflow-hidden rounded-xl border sm:h-[28rem]">
            <Scene
              mode="workshop"
              build={visibleBuild}
              explode={explode}
              labels={labels}
              still={reduced}
              selected={selected}
              onSelect={setSelected}
              layout={spec}
              {...(phase === "assemble" && onBench.at(-1) ? { highlight: onBench.at(-1)! } : {})}
            />
            <p className="pointer-events-none absolute bottom-2 right-3 text-xs text-muted-foreground">
              Drag to look around
            </p>
          </div>
          <div
            className="mt-3 rounded-xl border bg-card p-4"
            role="region"
            aria-label="Part inspector"
          >
            <p className="text-sm text-muted-foreground">
              Click a visible part or choose its name below. One label at a time keeps the
              connections readable.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {visibleBuild.parts.map((id) => (
                <Button
                  key={id}
                  size="sm"
                  variant={selected === id ? "secondary" : "outline"}
                  onClick={() => setSelected(id)}
                >
                  {PARTS[id].name}
                </Button>
              ))}
            </div>
            {selected && (
              <div className="mt-3" role="status">
                <h3 className="font-semibold">{PARTS[selected].name}</h3>
                <p className="text-sm">{PARTS[selected].description}</p>
                <p className="mt-2 text-sm" data-testid="real-part">
                  <strong>In real life:</strong> {REAL_PART[selected]}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{CONNECTIONS[selected]}</p>
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            <div className="flex items-center gap-2">
              <Switch id="workshop-explode" checked={explode} onCheckedChange={setExplode} />
              <Label htmlFor="workshop-explode">Pull the parts apart</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="workshop-labels" checked={labels} onCheckedChange={setLabels} />
              <Label htmlFor="workshop-labels">Show labels</Label>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-3 rounded-xl border bg-card p-4 text-center">
            <div>
              <dt className="text-xs text-muted-foreground">{rocket ? "Launch mass" : "Mass"}</dt>
              <dd className="mt-1 font-mono text-lg font-semibold" data-testid="kit-mass">
                {(kitMass(spec) + (rocket ? settings.water * 0.02 : 0)).toFixed(rocket ? 3 : 1)} kg
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {rocket ? "Air pressure" : "Working push"}
              </dt>
              <dd className="mt-1 font-mono text-lg font-semibold">
                {rocket ? `${settings.pressure} kPa` : `${kitThrust(spec)} N`}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {rocket ? "Water fill" : "Acceleration"}
              </dt>
              <dd className="mt-1 font-mono text-lg font-semibold">
                {rocket ? `${settings.water}%` : `${kitAcceleration(spec).toFixed(2)} m/s²`}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            {rocket
              ? "Virtual model: expanding air, water loss, gravity and drag; approximate air pulse. No wind, tumbling or material failure. Not a guide for building or pressurizing a real rocket."
              : "Educational steady-thrust model: propeller push is 75% of the motor drive setting, not a calibrated real motor. No friction, changing battery power or motor speed limit; wheels roll freely for a propeller drive."}
          </p>
        </div>

        <section className="min-w-0 rounded-xl border bg-card p-5" aria-labelledby="parts-title">
          {phase !== "experiment" ? (
            <div data-testid="guided-assembly">
              <p className="font-mono text-xs text-primary">
                {phase === "preview"
                  ? "The finished project"
                  : buildDone
                    ? "Assembly complete"
                    : `${stepCount} of ${buildParts.length} parts on the workbench`}
              </p>
              <h2 id="parts-title" className="mt-2 text-2xl font-semibold">
                {phase === "preview"
                  ? "See what you will build"
                  : buildDone
                    ? "Your build is complete"
                    : picked
                      ? `What does the ${PARTS[picked].name.toLowerCase()} connect to?`
                      : "Assemble it your way"}
              </h2>
              <p className="mt-3 text-sm">
                {phase === "preview"
                  ? spec.summary
                  : buildDone
                    ? powerPath(spec)
                    : picked
                      ? "Choose any part on the workbench that it touches or is wired to. More than one can be right."
                      : "Build in any order. A part can go on once something it connects to is on the workbench."}
              </p>
              {!buildDone && phase === "assemble" && (
                <div className="mt-4 rounded-lg bg-accent p-3 text-sm">
                  <p className="font-semibold">
                    {picked ? "Parts on the workbench" : "Parts tray"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {picked
                      ? placeChoices(spec, onBench, picked).map((option) => (
                          <Button
                            key={option.id}
                            variant="outline"
                            onClick={() =>
                              option.correct
                                ? place(picked)
                                : setNote({
                                    text: `The ${PARTS[picked].name.toLowerCase()} has no direct connection to the ${option.text.toLowerCase()}. Think about what it physically touches or is wired to.`,
                                    good: false,
                                  })
                            }
                          >
                            {option.text}
                          </Button>
                        ))
                      : trayParts(spec, onBench).map((id) => (
                          <Button
                            key={id}
                            variant="outline"
                            onClick={() => {
                              const result = pickPart(spec, onBench, id);
                              if (!result.ok) return setNote({ text: result.message, good: false });
                              if (placeChoices(spec, onBench, id).length === 0) return place(id);
                              setNote(null);
                              setPicked(id);
                            }}
                          >
                            {PARTS[id].name}
                          </Button>
                        ))}
                  </div>
                  {picked && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-2"
                      onClick={() => {
                        setPicked(null);
                        setNote(null);
                      }}
                    >
                      Put it back in the tray
                    </Button>
                  )}
                </div>
              )}
              {note && phase === "assemble" && (
                <p
                  role="status"
                  className={`mt-3 rounded-lg p-3 text-sm ${note.good ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}
                >
                  {note.text}
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                {phase === "preview" ? (
                  <Button
                    onClick={() => {
                      setPhase("assemble");
                      setPlaced([]);
                      setExplode(false);
                    }}
                  >
                    Start building
                  </Button>
                ) : (
                  <>
                    {buildDone && (
                      <Button onClick={() => setPhase("experiment")}>
                        Experiment with my build
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      disabled={stepCount === 0}
                      onClick={() => {
                        setPlaced(onBench.slice(0, -1));
                        setPicked(null);
                        setNote(null);
                        setSelected(null);
                      }}
                    >
                      Undo last part
                    </Button>
                    <Button variant="outline" onClick={() => setPhase("preview")}>
                      See the finished build
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setPlaced([]);
                        setPicked(null);
                        setNote(null);
                        setSelected(null);
                      }}
                    >
                      Start over
                    </Button>
                  </>
                )}
              </div>
              <p className="mt-5 text-sm text-muted-foreground">
                {spec.objective ?? "Trace the connections, then test one change at a time."}
              </p>
            </div>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPhase("assemble");
                  setPlaced([]);
                }}
              >
                Assemble again
              </Button>
              <div className="flex items-center gap-2">
                <Wrench className="size-5 text-primary" />
                <h2 id="parts-title" className="text-xl font-semibold">
                  Component library
                </h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Start from the sample build or change it: add or remove any component. Mass,
                connections and test results update immediately.
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Kind of build">
                {(
                  [
                    ["vehicle", "Vehicle parts", ["chassis"]],
                    ["rocket", "Rocket parts", ["bottle", "nozzle"]],
                  ] as const
                ).map(([family, label, start]) => (
                  <Button
                    key={family}
                    size="sm"
                    variant={library.family === family ? "default" : "outline"}
                    aria-pressed={library.family === family}
                    onClick={() => {
                      if (library.family === family) return;
                      if (
                        runs.length &&
                        !window.confirm("Switch kind of build? This clears the current tests.")
                      )
                        return;
                      setSpec({ ...spec, parts: [...start] });
                      setRuns([]);
                      setSelected(null);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {library.family === "rocket"
                  ? "Rocket parts attach to the pressure bottle and launch straight up."
                  : "Vehicle parts attach to the chassis and roll along the track."}
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {library.parts.map((id) => {
                  const part = PARTS[id];
                  const added = spec.parts.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={added}
                      data-testid={`part-${id}`}
                      onClick={() => togglePart(id)}
                      title={part.description}
                      className={`rounded-lg border p-3 text-left transition-colors ${added ? "border-primary bg-accent" : "bg-card hover:bg-muted"}`}
                    >
                      <span className="flex items-center justify-between gap-2 font-medium">
                        <span>{part.name}</span>
                        <span className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
                          {part.kg} kg
                          {added ? (
                            <Minus className="size-3.5 text-primary" />
                          ) : (
                            <Plus className="size-3.5" />
                          )}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {added ? "Added — tap to remove" : part.description}
                      </span>
                    </button>
                  );
                })}
              </div>
              {rocket && (
                <div
                  className="mt-3 rounded-lg border bg-accent p-3 text-sm"
                  data-testid="design-code"
                >
                  <p className="font-semibold">Class launch board</p>
                  {code ? (
                    <>
                      <p className="mt-1">
                        Your design code: <span className="font-mono font-semibold">{code}</span>
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(code)
                              .then(() => toast.success("Design code copied"))
                          }
                        >
                          Copy code
                        </Button>
                        {board && /^[0-9a-f-]{36}$/i.test(board) ? (
                          <Button asChild size="sm">
                            <Link
                              to="/launch/$boardId"
                              params={{ boardId: board }}
                              search={{ code }}
                            >
                              Send to the class board
                            </Link>
                          </Button>
                        ) : (
                          <Button asChild size="sm" variant="ghost">
                            <Link to="/launch">Start a class board</Link>
                          </Button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="mt-1 text-muted-foreground">
                      Finish the rocket (it needs a nozzle) to get a design code.
                    </p>
                  )}
                </div>
              )}
              <p className="mt-2 text-sm text-muted-foreground">
                {rocket
                  ? "Water and air launches are variations of this Rocket. Set water to zero for air-only."
                  : powerPath(spec)}
              </p>
              {rocket ? (
                <div className="mt-5 space-y-5">
                  <div>
                    <Label htmlFor="rocket-pressure">
                      Virtual air pressure · {settings.pressure} kPa
                    </Label>
                    <Slider
                      id="rocket-pressure"
                      aria-label="Virtual air pressure"
                      min={rocketRange(spec).pressure.min}
                      max={rocketRange(spec).pressure.max}
                      step={25}
                      value={[settings.pressure]}
                      onValueChange={(v) =>
                        setSpec((current) => ({ ...current, pressure: v[0] ?? settings.pressure }))
                      }
                      className="mt-3"
                    />
                  </div>
                  <div>
                    <Label htmlFor="rocket-water">Water fill · {settings.water}% of 2 L</Label>
                    <Slider
                      id="rocket-water"
                      aria-label="Water fill"
                      min={rocketRange(spec).water.min}
                      max={rocketRange(spec).water.max}
                      step={5}
                      value={[settings.water]}
                      onValueChange={(v) =>
                        setSpec((current) => ({ ...current, water: v[0] ?? settings.water }))
                      }
                      className="mt-3"
                    />
                  </div>
                  {rocketRange(spec).limited && (
                    <p className="text-xs font-medium">
                      Allowed by your teacher: {rocketRange(spec).pressure.min}–
                      {rocketRange(spec).pressure.max} kPa · {rocketRange(spec).water.min}–
                      {rocketRange(spec).water.max}% water
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Change one setting at a time. Zero water makes an air-only rocket. These
                    settings are for the simulation, not real-world pressure recommendations.
                  </p>
                </div>
              ) : (
                <div className="mt-5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="kit-drive">Motor drive setting</Label>
                    <span className="font-mono font-semibold">{spec.drive} N</span>
                  </div>
                  <Slider
                    id="kit-drive"
                    aria-label="Motor drive setting"
                    min={driveRange(spec).min}
                    max={driveRange(spec).max}
                    step={1}
                    value={[spec.drive]}
                    onValueChange={(value) =>
                      setSpec((current) => ({ ...current, drive: value[0] ?? current.drive }))
                    }
                    className="mt-3"
                  />
                  {(spec.driveMin !== undefined || spec.driveMax !== undefined) && (
                    <p className="mt-2 text-xs font-medium">
                      Allowed by your teacher: {driveRange(spec).min}–{driveRange(spec).max} N
                    </p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    Gears deliver the full setting; a propeller delivers 75%. Balloons and the
                    fan-blown sail have fixed pushes.
                  </p>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <Companion
        build={spec}
        step={phase === "assemble" ? stepCount : steps.length}
        selected={selected}
        runs={phase === "preview" ? [] : runs}
        guidance={spec.guidance ?? "standard"}
      />
      {phase === "experiment" && (
        <>
          <section className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="rounded-xl border bg-card p-5">
              <h2 className="text-xl font-semibold">Test run #{(last?.id ?? 0) + 1}</h2>
              {problems.length > 0 ? (
                <div
                  className="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning"
                  data-testid="kit-problems"
                >
                  <p className="flex items-center gap-2 font-medium">
                    <TriangleAlert className="size-4" /> Finish the connections
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p
                  className="mt-3 flex items-center gap-2 rounded-lg bg-success-soft p-3 text-sm text-success"
                  data-testid="kit-ready"
                >
                  <Check className="size-4" /> Connected and ready to test.
                </p>
              )}
              <fieldset className="mt-5" disabled={problems.length > 0}>
                <legend className="font-medium">
                  {rocket
                    ? `Before you launch: will this rocket reach ${ROCKET_TARGET_M} metres?`
                    : "Before you run: will this exact build finish within 4 seconds?"}
                </legend>
                <RadioGroup
                  className="mt-3 flex flex-wrap gap-2"
                  value={prediction}
                  onValueChange={(value) => setPrediction(value as KitPrediction)}
                >
                  {(
                    [
                      ["yes", rocket ? "Yes, reaches target" : "Yes, on time"],
                      ["no", rocket ? "No, below target" : "No, too late"],
                      ["unsure", "Not sure"],
                    ] as const
                  ).map(([value, text]) => (
                    <Label
                      key={value}
                      htmlFor={`kit-guess-${value}`}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent"
                    >
                      <RadioGroupItem id={`kit-guess-${value}`} value={value} />
                      {text}
                    </Label>
                  ))}
                </RadioGroup>
              </fieldset>
              <Button
                size="lg"
                className="mt-5 w-full"
                disabled={!prediction || problems.length > 0}
                onClick={run}
              >
                <Play />{" "}
                {prediction
                  ? rocket
                    ? "Lock my guess and launch"
                    : "Lock my guess and run"
                  : "Make a guess to run"}
              </Button>
              {runs.some((r) => describeKitDesign(r.build) === describeKitDesign(spec)) && (
                <p className="mt-3 text-xs text-muted-foreground">
                  This exact design has a saved run. Repeating can check reliability; changing one
                  thing can test a cause.
                </p>
              )}
              {(rocket ? Boolean(flight) : Number.isFinite(finish)) &&
                runs.some((r) => describeKitDesign(r.build) === describeKitDesign(spec)) && (
                  <p className="mt-2 font-mono text-sm">
                    Saved result for this design: {resultText(spec)} ·{" "}
                    {rocket
                      ? flight && flight.peak >= ROCKET_TARGET_M
                        ? "target reached"
                        : "below target"
                      : kitMeetsDeadline(spec)
                        ? "on time"
                        : "late"}
                  </p>
                )}
            </div>

            <div className="rounded-xl border bg-card p-5">
              <h2 className="flex items-center gap-2 text-xl font-semibold">
                <Scale className="size-5 text-primary" /> What changed?
              </h2>
              {comparison ? (
                <div
                  className={`mt-3 rounded-lg p-3 text-sm ${comparison.verdict === "fair" ? "bg-success-soft text-success" : comparison.verdict === "unfair" ? "bg-warning-soft text-warning" : "bg-muted text-muted-foreground"}`}
                  data-testid="kit-verdict"
                  data-verdict={comparison.verdict}
                >
                  <strong>
                    {comparison.verdict === "fair"
                      ? "Fair test"
                      : comparison.verdict === "unfair"
                        ? "Not a fair test"
                        : "Same design"}
                    :
                  </strong>{" "}
                  {comparison.verdict === "same"
                    ? "nothing changed between the last two runs."
                    : `${comparison.changes.join(", ")} changed.${comparison.verdict === "fair" ? " That one change can explain the difference." : " Change only one thing to isolate the cause."}`}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  After two runs, this checks whether you changed one thing or several.
                </p>
              )}
              <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">
                {[...runs].reverse().map((trial) => (
                  <div key={trial.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="font-mono font-semibold">#{trial.id}</span>
                      <span className="font-mono">{resultText(trial.build)}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{describeKitDesign(trial.build)}</p>
                    <p className="mt-1 text-xs">
                      Guess:{" "}
                      {trial.prediction === "yes"
                        ? isRocket(trial.build)
                          ? "reaches target"
                          : "on time"
                        : trial.prediction === "no"
                          ? isRocket(trial.build)
                            ? "below target"
                            : "late"
                          : "not sure"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="mt-5">
            <WorkshopRunStage runs={runs} playKey={playKey} />
          </section>
          {last && (
            <div className="mt-5">
              <RunCheck last={last} previous={previous} />
            </div>
          )}
          <div className="mt-5">
            <ModelNotes build={spec} />
          </div>
          <section className="mt-5 rounded-xl border bg-card p-5">
            <h2 className="text-xl font-semibold">Explain what changed</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Built-in hint:{" "}
              {rocket
                ? "Keep pressure fixed and change only water fill. Which peak is higher?"
                : "Keep every part fixed and change only the motor drive. Which run arrives sooner, and why?"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Try this pattern: <strong>I changed</strong> … <strong>The result</strong> … (use the
              run numbers) <strong>I think this happened because</strong> …
            </p>
            <Label htmlFor="workshop-reason" className="mt-4 block">
              What did you change, what happened, and why?
            </Label>
            <textarea
              id="workshop-reason"
              className="mt-2 min-h-24 w-full rounded-lg border bg-background p-3"
              maxLength={600}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button
              className="mt-3"
              disabled={reason.trim().length < 10}
              onClick={() => {
                sessionStorage.setItem(reasonKey, reason);
                setSavedReason(reason);
              }}
            >
              Save explanation in this tab
            </Button>
            {savedReason && (
              <p className="mt-2 text-sm text-success" role="status">
                Explanation saved in this tab. It is not included in lesson links.
              </p>
            )}
          </section>
        </>
      )}
      <section className="mt-5 rounded-xl border bg-card p-5">
        <Button variant="outline" onClick={() => setTeacher(!teacher)}>
          Teacher lesson setup
        </Button>
        {teacher && (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-muted-foreground">
              Customize this project and share its starting design. This link is not a private saved
              lesson library.
            </p>
            <Label htmlFor="teacher-title">Lesson title</Label>
            <Input
              id="teacher-title"
              value={spec.title}
              maxLength={80}
              onChange={(e) => setSpec((s) => ({ ...s, title: e.target.value }))}
            />
            <Label htmlFor="teacher-objective">Learning objective</Label>
            <Input
              id="teacher-objective"
              value={spec.objective ?? ""}
              maxLength={300}
              onChange={(e) => setSpec((s) => ({ ...s, objective: e.target.value }))}
            />
            <Label htmlFor="teacher-question">Student question</Label>
            <Input
              id="teacher-question"
              value={spec.question}
              maxLength={300}
              onChange={(e) => setSpec((s) => ({ ...s, question: e.target.value }))}
            />
            {!isRocket(spec) && (
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="text-sm font-medium">Motor drive students may choose (N)</legend>
                <label className="text-sm">
                  Lowest
                  <Input
                    type="number"
                    min={MIN_FORCE_N}
                    max={MAX_FORCE_N}
                    value={driveRange(spec).min}
                    onChange={(e) =>
                      e.target.value !== "" &&
                      setSpec((s) => withDriveRange(s, Number(e.target.value), driveRange(s).max))
                    }
                  />
                </label>
                <label className="text-sm">
                  Highest
                  <Input
                    type="number"
                    min={MIN_FORCE_N}
                    max={MAX_FORCE_N}
                    value={driveRange(spec).max}
                    onChange={(e) =>
                      e.target.value !== "" &&
                      setSpec((s) => withDriveRange(s, driveRange(s).min, Number(e.target.value)))
                    }
                  />
                </label>
              </fieldset>
            )}
            {isRocket(spec) && (
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="text-sm font-medium">
                  Rocket settings students may choose (same lowest and highest keeps it fixed)
                </legend>
                {(
                  [
                    ["Lowest pressure (kPa)", "pressureMin", "pressure", "min"],
                    ["Highest pressure (kPa)", "pressureMax", "pressure", "max"],
                    ["Least water (%)", "waterMin", "water", "min"],
                    ["Most water (%)", "waterMax", "water", "max"],
                  ] as const
                ).map(([label, key, group, end]) => (
                  <label key={key} className="text-sm">
                    {label}
                    <Input
                      type="number"
                      min={ROCKET_LIMITS[group].min}
                      max={ROCKET_LIMITS[group].max}
                      step={ROCKET_LIMITS[group].step}
                      value={rocketRange(spec)[group][end]}
                      onChange={(e) =>
                        e.target.value !== "" &&
                        setSpec((s) => withRocketRange(s, { [key]: Number(e.target.value) }))
                      }
                    />
                  </label>
                ))}
              </fieldset>
            )}
            <Label htmlFor="teacher-guidance">Companion guidance</Label>
            <select
              id="teacher-guidance"
              className="rounded-lg border bg-background p-2"
              value={spec.guidance ?? "standard"}
              onChange={(e) =>
                setSpec((current) => ({
                  ...current,
                  guidance:
                    e.target.value === "off"
                      ? "off"
                      : e.target.value === "more"
                        ? "more"
                        : "standard",
                }))
              }
            >
              <option value="off">Off</option>
              <option value="standard">A few questions</option>
              <option value="more">Questions with hints</option>
            </select>
            <Button asChild>
              <Link
                to="/workshop"
                search={{
                  spec: encodeBuildSpec(
                    workshopSessionSchema.shape.spec.safeParse(spec).success
                      ? spec
                      : (incoming ?? EMPTY_BUILD),
                  ),
                  guided: "yes",
                }}
                target="_blank"
                rel="noopener"
              >
                Preview guided lesson
              </Link>
            </Button>
            <Button variant="outline" onClick={copyLink}>
              Copy lesson link
            </Button>
          </div>
        )}
      </section>
      <section className="mt-5 rounded-xl border border-dashed bg-card p-5">
        <h2 className="text-xl font-semibold">Make it real</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          How to get or make each part of this build. These are general suggestions, not checked for
          safety: build and test only with your teacher’s approval and supervision
          {rocket
            ? ", and never pressurize a bottle without an approved launcher, eye protection and a clear area"
            : ""}
          . The virtual test does not verify a real build.
        </p>
        <PrintBuildSheet spec={spec} />
        <ul className="mt-3 space-y-3 text-sm" data-testid="real-parts">
          {knownParts(spec.parts).map((id) => (
            <li key={id} className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
              <PartDrawing part={id} />
              <span className="min-w-0">
                <strong>{PARTS[id].name}:</strong> {REAL_PART[id]}
              </span>
            </li>
          ))}
        </ul>
        {rocket && (
          <div className="mt-5 border-t pt-4" data-testid="how-to-launch">
            <h3 className="text-lg font-semibold">How to launch it</h3>
            <div className="mt-3 flex flex-wrap items-start gap-4 sm:flex-nowrap">
              <LaunchDrawing />
              <ol className="min-w-0 list-decimal space-y-1 pl-5 text-sm">
                <li>
                  Use a water-rocket launcher with a release cord and a pump with a pressure gauge,
                  from a kit or built and checked by your teacher. Do not improvise the launcher.
                </li>
                <li>
                  Set up outdoors on level ground with open sky above: no people, roads, trees or
                  power lines nearby. Point the launcher straight up.
                </li>
                <li>
                  Pour in the water you tested: {settings.water}% of a 2 L bottle is{" "}
                  {settings.water * 20} mL.
                </li>
                <li>Push the bottle neck onto the launcher seal and lock the release.</li>
                <li>
                  Everyone moves back behind the line your teacher sets and puts on eye protection.
                </li>
                <li>
                  Pump from behind the line to the pressure you tested ({settings.pressure} kPa),
                  never above the limit marked on the launcher.
                </li>
                <li>
                  Count down and pull the release cord. Never walk up to or lean over a pressurised
                  rocket; if it does not release, let the air out from a distance first.
                </li>
                <li>
                  Measure the flight: time it from launch to the top, or sight the top with an angle
                  finder from a known distance. Compare with your virtual peak height.
                </li>
              </ol>
            </div>
          </div>
        )}
        <RealCompare build={spec} rocket={rocket} />
      </section>
    </main>
  );
}
