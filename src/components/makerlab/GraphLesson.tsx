import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import {
  ANCHORS,
  SHAPES,
  aimLimits,
  allowedSettings,
  benchLayout,
  checkProject,
  clusterOf,
  connectionSchema,
  describeConnections,
  detachPart,
  graphProjectSchema,
  jointFor,
  joinParts,
  planeOf,
  quantityOf,
  realSteps,
  realSuggestion,
  rotorOf,
  scatter,
  sizeRange,
  stepsOf,
  withSettings,
  withSizes,
  withWing,
  VIEWS,
  type Anchor,
  type GraphConnection,
  type GraphProject,
  type GraphQuestion,
  type Snap,
  type V3,
} from "@/lib/graph";
import { addGraphPart } from "@/lib/studio.functions";
import {
  POWER_ASSUMPTIONS,
  ROTOR_ASSUMPTIONS,
  challengeResult,
  formatWatts,
  rotorRpm,
  windPower,
} from "@/lib/turbine";
import { compareInvestigation, INVESTIGATION_VARIABLES, type InvestigationVariable, type InvestigationOutcome } from "@/lib/investigation";
import { Scene, usePrefersReducedMotion } from "./Scene";
import { ShapeDrawing } from "./PartDrawing";
import { PowerPanel } from "./PowerPanel";
import { PlanePanel } from "./PlanePanel";
import { allowedPlane, type PlaneSettings } from "@/lib/flight";
import { ThoughtBox } from "./Companion";
import { ideasFromParts } from "@/lib/companion";
import { RealWindPanel } from "./RealWindPanel";
import { EvidenceProofPanel, ExportNotebookButton } from "./EvidenceProofPanel";
import type { VerifiedProof } from "@/lib/evidence";

const PREDICTIONS = ["faster", "the same", "slower"] as const;
const v3 = z.tuple([z.number(), z.number(), z.number()]);
const savedSchema = z.object({
  phase: z.enum(["preview", "parts", "connections", "assemble", "test", "real"]),
  /** The student's own joins, where they left each part, and their part sizes. */
  links: z.array(connectionSchema).max(20),
  spots: z.record(z.string().max(24), v3),
  sizes: z.record(z.string().max(24), z.object({ w: z.number(), h: z.number(), d: z.number() })),
  wind: z.number(),
  blade: z.number(),
  count: z.number(),
  pitch: z.number(),
  yaw: z.number(),
  prediction: z.enum(PREDICTIONS).nullable(),
  investigationVariable: z.enum(["wind", "blade", "pitch", "yaw"]).optional(),
  investigationOutcome: z.enum(["rpm", "power"]).optional(),
  runs: z
    .array(
      z.object({
        wind: z.number(),
        blade: z.number(),
        count: z.number(),
        pitch: z.number(),
        yaw: z.number(),
        rpm: z.number(),
      }),
    )
    .max(6),
  reason: z.string().max(600),
  observation: z.string().max(600),
  /** The student's own copy once they add a part; never saved to the teacher's project. */
  own: graphProjectSchema.nullable().optional(),
  asks: z.number().int().min(0).max(3).optional(),
});
type Saved = z.infer<typeof savedSchema>;

function Ask({ q, parts }: { q: GraphQuestion; parts: readonly string[] }) {
  const [skipped, setSkipped] = useState(false);
  if (skipped) return null;
  return (
    <ThoughtBox
      id={`thought-${q.about}`}
      question={q.question}
      ideas={ideasFromParts(q.explanation, parts)}
      explanation={q.explanation}
      hint={q.hint}
      onSkip={() => setSkipped(true)}
    />
  );
}

function Tune({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  note,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  note?: string;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <Label>
        {label}: {value}
        {unit}
      </Label>
      <Slider
        className="mt-2"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([n]) => onChange(n ?? value)}
      />
      <p className="mt-1 text-xs text-muted-foreground">
        {min}–{max}
        {unit}
        {note ? ` · ${note}` : ""}
      </p>
    </div>
  );
}

const STUDENT_PARTS_MAX = 3;
const SELECT = "min-w-0 flex-1 rounded-md border bg-card px-2 py-1 text-sm";

export function GraphLesson({ id, project: base }: { id: string; project: GraphProject }) {
  const [own, setOwn] = useState<GraphProject | null>(null);
  const [asks, setAsks] = useState(0);
  const [proof, setProof] = useState<VerifiedProof | null>(null);
  const project = own ?? base;
  const baseIds = base.components.map((c) => c.id);
  const partNames = project.components.map((c) => c.name);
  const reduced = usePrefersReducedMotion();
  const storageKey = `makerlab:build:${id}`;
  const [s, setS] = useState<Saved>({
    phase: "preview",
    links: [],
    spots: {},
    sizes: {},
    ...allowedSettings(project, {}),
    prediction: null,
    runs: [],
    reason: "",
    observation: "",
  });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const parsed = savedSchema.safeParse(JSON.parse(sessionStorage.getItem(storageKey) ?? ""));
      if (parsed.success) {
        setS({ ...parsed.data, ...allowedSettings(parsed.data.own ?? base, parsed.data) });
        setOwn(parsed.data.own ?? null);
        setAsks(parsed.data.asks ?? 0);
      }
    } catch {
      // Nothing saved in this tab yet.
    }
    setLoaded(true);
  }, [storageKey, base]);
  useEffect(() => {
    if (loaded) sessionStorage.setItem(storageKey, JSON.stringify({ ...s, own, asks }));
  }, [loaded, s, own, asks, storageKey]);
  const [request, setRequest] = useState("");
  const [addNote, setAddNote] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const addPart = useServerFn(addGraphPart);
  const adding = useMutation({
    mutationFn: () => addPart({ data: { project, request } }),
    onSuccess: (result) => {
      if (!result.ok) return setAddNote(result.message);
      if (checkProject(result.project).length > 0)
        return setAddNote(
          "That part could not be attached cleanly. Try describing it differently.",
        );
      setOwn(result.project);
      setAsks((n) => n + 1);
      setS((old) => ({
        ...old,
        links: [
          ...old.links,
          ...result.project.connections.filter((l) => l.a === result.added || l.b === result.added),
        ],
      }));
      setFocus(result.added);
      setRequest("");
      setAddNote(
        "Draft part added to your copy. It is shown and connected, but the test does not use it.",
      );
    },
    onError: () => setAddNote("The part could not be created. Please try again."),
  });
  const set = (patch: Partial<Saved>) => setS((old) => ({ ...old, ...patch }));

  const plane = useMemo(() => planeOf(project), [project]);
  const [flight, setFlight] = useState<PlaneSettings | null>(null);
  const planeSettings = plane
    ? allowedPlane(flight ?? { thrust: 1, span: plane.span, chord: plane.chord })
    : null;
  /** The designed build with the student's sizes and blade choices. */
  const design = useMemo(() => {
    const tuned = withSettings(withSizes(project, s.sizes), {
      wind: s.wind,
      blade: s.blade,
      count: s.count,
      pitch: s.pitch,
      yaw: s.yaw,
    });
    return planeSettings ? withWing(tuned, planeSettings) : tuned;
  }, [
    project,
    s.sizes,
    s.wind,
    s.blade,
    s.count,
    s.pitch,
    s.yaw,
    planeSettings?.span,
    planeSettings?.chord,
  ]);
  const links = useMemo(
    () =>
      s.links.filter((l) =>
        [l.a, l.b].every((cid) => project.components.some((c) => c.id === cid)),
      ),
    [s.links, project],
  );
  /** The student's own build: the same parts, joined the way the student joined them. */
  const mine = useMemo(() => ({ ...design, connections: links }), [design, links]);
  const problems = useMemo(() => checkProject(mine), [mine]);
  const rotor = useMemo(() => rotorOf(mine), [mine]);
  const part = (cid: string) => mine.components.find((c) => c.id === cid);
  const portName = (cid: string, at: Anchor) =>
    part(cid)?.ports.find((p) => p.at === at)?.name ?? at;
  const joined = mine.components.filter((c) =>
    links.some((l) => l.a === c.id || l.b === c.id),
  ).length;

  const [note, setNote] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [history, setHistory] = useState<Pick<Saved, "links" | "spots">[]>([]);
  const commit = (patch: Pick<Saved, "links" | "spots">) => {
    setHistory((h) => [...h.slice(-19), { links: s.links, spots: s.spots }]);
    set(patch);
    setNote(null);
  };
  const places = () => ({ ...benchLayout(mine, s.spots).at });
  const join = (aId: string, aPort: Anchor, bId: string, bPort: Anchor) => {
    const a = part(aId);
    const b = part(bId);
    if (!a || !b) return;
    const others = links.filter(
      (l) => !((l.a === aId && l.b === bId) || (l.a === bId && l.b === aId)),
    );
    const moving = clusterOf(others, aId);
    if (moving.includes(bId))
      return setNote(
        `The ${a.name} and the ${b.name} are already joined through other parts. Detach one of them first.`,
      );
    const joint = jointFor(a, aPort, b, bPort, project.connections);
    if (!joint)
      return setNote(
        `The ${a.name}'s ${portName(aId, aPort)} and the ${b.name}'s ${portName(bId, bPort)} cannot be joined: one only turns and the other is only fixed.`,
      );
    const spots = places();
    for (const m of moving) delete spots[m];
    commit({ links: joinParts(links, { a: aId, aPort, b: bId, bPort, joint }), spots });
  };
  const drop = (cid: string, move: V3, snap: Snap | null) => {
    if (snap) return join(cid, snap.aPort, snap.b, snap.bPort);
    const spots = places();
    for (const m of clusterOf(links, cid)) {
      const p = spots[m];
      if (p) spots[m] = [p[0] + move[0], p[1] + move[1], p[2] + move[2]];
    }
    commit({ links: s.links, spots });
  };
  const dropRef = useRef(drop);
  dropRef.current = drop;
  const bench = useMemo(
    () => ({
      spots: s.spots,
      onDrop: (cid: string, move: V3, snap: Snap | null) => dropRef.current(cid, move, snap),
      onHover: setHint,
    }),
    [s.spots],
  );
  const detach = (cid: string) => {
    const spots = places();
    const home = scatter(mine)[cid];
    if (home) spots[cid] = home;
    commit({ links: detachPart(links, cid), spots });
  };
  const [precise, setPrecise] = useState<{ mine: string; other: string }>({ mine: "", other: "" });

  const aim = { pitch: s.pitch, yaw: s.yaw };
  /** Whether the finished design supports the rotor test, whatever the student has built so far. */
  const testable = useMemo(() => {
    const r = rotorOf(project);
    return checkProject(project).length === 0 && r.spins.length > 0 && !!r.generator;
  }, [project]);
  const canTest = problems.length === 0 && rotor.spins.length > 0 && !!rotor.generator;
  const rpm = canTest ? rotorRpm(s.wind, s.blade, aim) : 0;
  const power = windPower(canTest ? s.wind : 0, s.blade, aim);
  const driven = rotor.generator?.name ?? "generator";
  const k = project.controls;
  const limits = aimLimits(k);
  const investigationOptions = (Object.entries(INVESTIGATION_VARIABLES) as [InvestigationVariable, string][]).filter(([key]) => key === 'wind' ? k.windMin < k.windMax : key === 'blade' ? k.bladeEdit && k.bladeMin < k.bladeMax : key === 'pitch' ? limits.pitchMin < limits.pitchMax : limits.yawMax > 0);
  const investigationVariable = investigationOptions.some(([key]) => key === s.investigationVariable) ? s.investigationVariable! : investigationOptions[0]?.[0] ?? 'wind';
  const teacherLimitsText = [
    `wind ${k.windMin}–${k.windMax} m/s`,
    `blades ${k.bladeEdit ? `${k.bladeMin}–${k.bladeMax} cm` : `fixed at ${s.blade} cm`}`,
    limits.pitchMin < limits.pitchMax ? `pitch ${limits.pitchMin}–${limits.pitchMax}°` : null,
    limits.yawMax > 0 ? `angle to wind 0–${limits.yawMax}°` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const tune = (patch: Partial<Saved>) => set(allowedSettings(project, { ...s, ...patch }));
  const hasBlades = project.components.some((c) => c.shape === "blades");
  const bladeTuning = hasBlades && (
    <>
      {k.bladeEdit ? (
        <Tune
          label="Blade length"
          value={s.blade}
          min={k.bladeMin}
          max={k.bladeMax}
          unit=" cm"
          note="changes the test"
          onChange={(n) => tune({ blade: n })}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Blade length is fixed at {s.blade} cm by your teacher.
        </p>
      )}
      {limits.pitchMin < limits.pitchMax && (
        <Tune
          label="Blade pitch"
          value={s.pitch}
          min={limits.pitchMin}
          max={limits.pitchMax}
          unit="°"
          note="tilt of each blade from the plane it spins in · changes the test"
          onChange={(n) => tune({ pitch: n })}
        />
      )}
      {k.countEdit && (
        <Tune
          label="Number of blades"
          value={s.count}
          min={2}
          max={4}
          unit=""
          note="changes the look only; this model does not use it"
          onChange={(n) => tune({ count: n })}
        />
      )}
    </>
  );
  const last = s.runs.slice(-2);
  const question = (about: string) => project.questions.find((q) => q.about === about);
  const phaseOf = {
    overview: "preview",
    parts: "parts",
    connections: "connections",
    build: "assemble",
    test: "test",
    real: "real",
  } as const;
  const materials = project.materials.split("\n").filter((line) => line.trim() !== "");
  const building = s.phase === "assemble";
  const student = building || s.phase === "test" || s.phase === "real";
  const chosen = building && focus ? part(focus) : undefined;
  const sample = () => {
    commit({ links: project.connections, spots: {} });
    setFocus(null);
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <p className="font-mono text-xs text-primary">Science Simulator project</p>
      <h1 className="mt-1 text-3xl font-bold">{project.title}</h1>
      <p className="mt-1 text-muted-foreground">
        {project.grade} · Goal: {project.objective}
      </p>
      {checkProject(project).length > 0 && (
        <p className="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning" role="alert">
          This design is unfinished: {checkProject(project)[0]?.text} Ask your teacher to fix the
          connections.
        </p>
      )}

      <nav aria-label="Project views" className="mt-4 flex flex-wrap gap-1 rounded-lg border p-1">
        {VIEWS.map((v, i) => {
          const phase = phaseOf[v.id];
          return (
            <Button
              key={v.id}
              size="sm"
              variant={s.phase === phase ? "default" : "ghost"}
              aria-current={s.phase === phase ? "page" : undefined}
              onClick={() => {
                setFocus(null);
                set({ phase });
              }}
            >
              {i + 1} · {v.label}
            </Button>
          );
        })}
      </nav>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          <div
            className="h-[24rem] overflow-hidden rounded-xl border"
            role="region"
            aria-label={`3D model of ${project.title}`}
          >
            <Scene
              mode="graph"
              project={student ? mine : design}
              still={reduced}
              rpm={s.phase !== "test" ? 0 : planeSettings ? planeSettings.thrust * 400 : rpm}
              {...(building
                ? { bench, selected: focus, onSelect: setFocus }
                : focus && (s.phase === "parts" || s.phase === "connections")
                  ? { highlight: focus }
                  : {})}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {building
              ? "Drag a part to move it. Drag the background to turn the view, scroll to zoom."
              : "Drag to rotate, scroll to zoom. Everything shown here is also written out beside it."}
          </p>
        </div>

        <div className="min-w-0">
          {s.phase === "preview" && (
            <section aria-label="Finished project">
              <h2 className="text-xl font-semibold">This is what you will build</h2>
              <p className="mt-2">{project.summary}</p>
              <h3 className="mt-4 font-semibold">What you will learn</h3>
              <p className="mt-1 text-sm">{project.objective}</p>
              <p className="mt-3 text-sm text-muted-foreground">
                {project.components.length} parts, joined at {project.connections.length} points.
                You build it your own way and choose the sizes.{" "}
                {plane
                  ? "Then tune the engine thrust and the wing size, and find out what it takes to fly."
                  : testable
                    ? "Then test how wind speed, blade length, blade pitch and the angle to the wind change rotor speed and electrical power."
                    : "This project has no supported test yet, so you will study how the parts connect."}
              </p>
              {project.lessonGuide?.reviewed && (
                <div className="mt-4 rounded-lg border bg-card p-3 text-sm">
                  <h3 className="font-semibold">Your teacher's challenge</h3>
                  {project.lessonGuide.questions.map((question, i) => <p className="mt-1" key={i}>{question}</p>)}
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => set({ phase: "parts" })}>See the parts</Button>
                <Button variant="outline" onClick={() => set({ phase: "assemble" })}>
                  Start building
                </Button>
              </div>
            </section>
          )}

          {s.phase === "parts" && (
            <section aria-label="Parts">
              <h2 className="text-xl font-semibold">Parts</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose a part to find it on the model.
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {project.components.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-pressed={focus === c.id}
                      onClick={() => setFocus(focus === c.id ? null : c.id)}
                      className={`w-full rounded-lg border p-3 text-left ${focus === c.id ? "border-primary bg-accent" : "bg-card"}`}
                    >
                      <span className="font-semibold">
                        {quantityOf(c)} × {c.name}
                      </span>
                      {c.source.origin === "ai" && baseIds.includes(c.id) && (
                        <span className="ml-2 font-mono text-xs text-muted-foreground">
                          drawn by AI
                        </span>
                      )}
                      <span className="mt-1 block">{c.purpose}</span>
                      <span className="mt-1 block text-muted-foreground">{c.explanation}</span>
                      {!baseIds.includes(c.id) && (
                        <span className="ml-2 font-mono text-xs text-warning">
                          your own AI draft · not used in the test
                        </span>
                      )}
                      <span className="mt-1 block">
                        <strong>In real life:</strong> {realSuggestion(c)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <form
                className="mt-4 rounded-lg border bg-accent p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (request.trim().length >= 3 && asks < STUDENT_PARTS_MAX) adding.mutate();
                }}
              >
                <Label htmlFor="own-part" className="font-semibold">
                  Add a component of your own
                </Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Describe a part and where it goes. AI drafts it from simple shapes and attaches it
                  to your copy only. Only this build and your description are sent, never anything
                  about you. {asks}/{STUDENT_PARTS_MAX} used.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Input
                    id="own-part"
                    className="min-w-0 flex-1 bg-card"
                    maxLength={200}
                    placeholder="For example: a tail vane behind the housing to face the wind"
                    value={request}
                    onChange={(e) => setRequest(e.target.value)}
                  />
                  <Button
                    type="submit"
                    disabled={
                      adding.isPending || request.trim().length < 3 || asks >= STUDENT_PARTS_MAX
                    }
                  >
                    {adding.isPending ? "Creating…" : "Add with AI"}
                  </Button>
                  {own && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setOwn(null);
                        setFocus(null);
                        setAddNote("Your own parts were removed.");
                        setS((old) => ({
                          ...old,
                          links: old.links.filter((l) =>
                            [l.a, l.b].every((cid) => baseIds.includes(cid)),
                          ),
                        }));
                      }}
                    >
                      Remove my parts
                    </Button>
                  )}
                </div>
                {addNote && (
                  <p className="mt-2 text-sm" role="status">
                    {addNote}
                  </p>
                )}
              </form>
              <Button
                className="mt-4"
                onClick={() => {
                  setFocus(null);
                  set({ phase: "connections" });
                }}
              >
                See how they connect
              </Button>
            </section>
          )}

          {s.phase === "connections" && (
            <section aria-label="Connections">
              <h2 className="text-xl font-semibold">Connections</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {describeConnections(project).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setFocus(c.ids[1] ?? null)}
                      className="w-full rounded-lg border bg-card p-3 text-left"
                    >
                      {c.text}
                    </button>
                  </li>
                ))}
              </ul>
              <h3 className="mt-4 font-semibold">{plane ? "Forces in flight" : "Energy path"}</h3>
              <p className="mt-1 text-sm">
                {plane
                  ? "Thrust from the propeller pulls it forward, drag holds it back, lift from the wing holds it up, weight pulls it down."
                  : rotor.path.length > 0
                    ? ["Wind", ...rotor.path, ...(rotor.generator ? ["Electrical power"] : [])].join(" → ")
                    : rotor.reason}
              </p>
              <Button
                className="mt-4"
                onClick={() => {
                  setFocus(null);
                  set({ phase: "assemble" });
                }}
              >
                Start building
              </Button>
            </section>
          )}

          {building && (
            <section aria-label="Build">
              <h2 className="text-xl font-semibold">Build it your way</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Drag a part so one of its dots meets a dot on another part, and they join. Drag a
                joined group to move it. There is no set order.
              </p>
              {project.lessonGuide?.reviewed && project.lessonGuide.steps.length > 0 && (
                <details className="mt-3 rounded-lg border bg-card p-3 text-sm">
                  <summary className="cursor-pointer font-medium">Read your teacher's project guidance</summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">{project.lessonGuide.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
                </details>
              )}
              <details className="mt-3 rounded-lg border bg-card p-3 text-sm">
                <summary className="cursor-pointer font-medium">Need a starting point? See a suggested build order</summary>
                <ol className="mt-3 list-decimal space-y-3 pl-5">
                  {stepsOf(design).map((step) => (
                    <li key={step.id}>
                      <strong>{step.title}</strong>
                      <p>{step.text}</p>
                      <p className="text-muted-foreground">{step.explanation}</p>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-muted-foreground">This is one possible order. You can try your own.</p>
              </details>
              <p className="mt-2 font-mono text-xs" role="status" data-testid="build-status">
                {joined} of {mine.components.length} parts joined{hint ? ` · ${hint}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={sample}>
                  Load the sample assembly
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={links.length === 0}
                  onClick={() => commit({ links: [], spots: {} })}
                >
                  Take it all apart
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={history.length === 0}
                  onClick={() => {
                    const before = history.at(-1);
                    if (!before) return;
                    setHistory((h) => h.slice(0, -1));
                    set(before);
                    setNote(null);
                  }}
                >
                  Undo
                </Button>
              </div>
              {note && (
                <p
                  role="status"
                  className="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning"
                >
                  {note}
                </p>
              )}
              <div className="mt-3 rounded-lg border p-3 text-sm" data-testid="build-check">
                {problems.length === 0 ? (
                  <p>
                    Every part is joined.{" "}
                    {plane || canTest ? "This build can be tested." : rotor.reason}
                  </p>
                ) : (
                  <>
                    <p className="font-medium">Still to sort out</p>
                    <ul className="mt-1 list-disc pl-5">
                      {problems.slice(0, 3).map((p) => (
                        <li key={p.text}>{p.text}</li>
                      ))}
                    </ul>
                    {problems.length > 3 && (
                      <p className="mt-1 text-muted-foreground">and {problems.length - 3} more.</p>
                    )}
                  </>
                )}
                <Button
                  className="mt-2"
                  size="sm"
                  disabled={problems.length > 0}
                  onClick={() => set({ phase: "test" })}
                >
                  Test this build
                </Button>
              </div>
              <h3 className="mt-4 text-sm font-semibold">Parts · choose one to tune or join it</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {mine.components.map((c) => (
                  <Button
                    key={c.id}
                    size="sm"
                    variant={focus === c.id ? "default" : "outline"}
                    aria-pressed={focus === c.id}
                    onClick={() => setFocus(focus === c.id ? null : c.id)}
                  >
                    {c.name}
                  </Button>
                ))}
              </div>
              {chosen && (
                <div
                  className="mt-3 space-y-3 rounded-lg border bg-card p-3 text-sm"
                  data-testid="inspector"
                >
                  <div>
                    <p className="font-semibold">{chosen.name}</p>
                    <p className="text-muted-foreground">{chosen.purpose}</p>
                  </div>
                  {chosen.shape === "blades" && bladeTuning}
                  {plane?.wing.id === chosen.id ? (
                    <p className="text-muted-foreground">
                      Wing span and chord are tuned in Test and learn, because they change the
                      flight.
                    </p>
                  ) : (
                    SHAPES[chosen.shape].fields
                      .filter((f) => !(chosen.shape === "blades" && f.key === "w"))
                      .map((f) => {
                        const designed = project.components.find((c) => c.id === chosen.id);
                        const range = sizeRange(designed?.size[f.key] ?? chosen.size[f.key]);
                        return (
                          <Tune
                            key={f.key}
                            label={f.label}
                            value={chosen.size[f.key]}
                            min={range.min}
                            max={range.max}
                            step={range.max - range.min > 20 ? 1 : 0.5}
                            unit=" cm"
                            note="changes the model and the real cutting size, not the test"
                            onChange={(n) =>
                              set({
                                sizes: { ...s.sizes, [chosen.id]: { ...chosen.size, [f.key]: n } },
                              })
                            }
                          />
                        );
                      })
                  )}
                  <div>
                    <p className="font-medium">Joins</p>
                    {links.some((l) => l.a === chosen.id || l.b === chosen.id) ? (
                      <ul className="mt-1 space-y-1">
                        {links.map((l, i) => {
                          if (l.a !== chosen.id && l.b !== chosen.id) return null;
                          const [own, at, other, otherAt] =
                            l.a === chosen.id
                              ? [l.a, l.aPort, l.b, l.bPort]
                              : [l.b, l.bPort, l.a, l.aPort];
                          const both = (["fixed", "rotating"] as const).every(
                            (j) =>
                              part(l.a)
                                ?.ports.find((p) => p.at === l.aPort)
                                ?.joints.includes(j) &&
                              part(l.b)
                                ?.ports.find((p) => p.at === l.bPort)
                                ?.joints.includes(j),
                          );
                          return (
                            <li key={i} className="flex flex-wrap items-center gap-2">
                              <span className="min-w-0 flex-1">
                                {portName(own, at)} → {part(other)?.name}’s{" "}
                                {portName(other, otherAt)} ·{" "}
                                {l.joint === "rotating" ? "turns" : "fixed"}
                              </span>
                              {both && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    commit({
                                      links: links.map((x): GraphConnection =>
                                        x === l
                                          ? {
                                              ...x,
                                              joint: x.joint === "rotating" ? "fixed" : "rotating",
                                            }
                                          : x,
                                      ),
                                      spots: s.spots,
                                    })
                                  }
                                >
                                  Make it {l.joint === "rotating" ? "fixed" : "turn"}
                                </Button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-1 text-muted-foreground">Not joined to anything yet.</p>
                    )}
                    <form
                      className="mt-2 flex flex-wrap items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const at = ANCHORS.find((a) => a === (precise.mine || chosen.ports[0]?.at));
                        const [bId, bAt] = precise.other.split("|");
                        const to = ANCHORS.find((a) => a === bAt);
                        if (at && bId && to) join(chosen.id, at, bId, to);
                      }}
                    >
                      <select
                        aria-label="This part’s attachment point"
                        className={SELECT}
                        value={precise.mine}
                        onChange={(e) => setPrecise({ ...precise, mine: e.target.value })}
                      >
                        {chosen.ports.map((p) => (
                          <option key={p.at} value={p.at}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Joins to"
                        className={SELECT}
                        value={precise.other}
                        onChange={(e) => setPrecise({ ...precise, other: e.target.value })}
                      >
                        <option value="">joins to…</option>
                        {mine.components
                          .filter((c) => c.id !== chosen.id)
                          .flatMap((c) =>
                            c.ports.map((p) => (
                              <option key={`${c.id}|${p.at}`} value={`${c.id}|${p.at}`}>
                                {c.name} · {p.name}
                              </option>
                            )),
                          )}
                      </select>
                      <Button type="submit" size="sm" disabled={!precise.other}>
                        Join
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!links.some((l) => l.a === chosen.id || l.b === chosen.id)}
                        onClick={() => detach(chosen.id)}
                      >
                        Detach
                      </Button>
                    </form>
                  </div>
                  {question(chosen.id) && (
                    <Ask key={chosen.id} q={question(chosen.id)!} parts={partNames} />
                  )}
                </div>
              )}
            </section>
          )}

          {s.phase === "test" && (
            <section aria-label="Test">
              <h2 className="text-xl font-semibold">Test it</h2>
              {problems.length > 0 ? (
                <div className="mt-2 rounded-lg bg-warning-soft p-3 text-sm text-warning">
                  <p>Your build is not ready to test yet: {problems[0]?.text}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => set({ phase: "assemble" })}>
                      Back to the build
                    </Button>
                    <Button size="sm" variant="outline" onClick={sample}>
                      Load the sample assembly
                    </Button>
                  </div>
                </div>
              ) : planeSettings ? (
                <div className="mt-3">
                  <PlanePanel settings={planeSettings} onChange={setFlight} />
                </div>
              ) : !canTest ? (
                <p className="mt-2 text-sm text-warning">
                  No electrical test is available for this build. {rotor.reason || "Connect a generator to the turning parts."} You can still study how the
                  parts connect.
                </p>
              ) : (
                <>
                  <p
                    className="mt-2 rounded-lg border bg-card px-3 py-2 text-xs text-muted-foreground"
                    data-testid="teacher-limits"
                  >
                    <strong className="text-foreground">Teacher limits:</strong> {teacherLimitsText}
                  </p>
                  <p className="mt-3 text-sm">1. Record a starting test. 2. Choose one variable and predict. 3. Change that variable and record another test. Live results remain visible while you explore.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <label className="text-sm">Change one thing
                      <select className="mt-1 block w-full rounded-md border bg-card p-2" value={investigationVariable} disabled={s.runs.length > 1 || investigationOptions.length === 0} onChange={(e) => set({ investigationVariable: e.target.value as InvestigationVariable })}>
                        {investigationOptions.length === 0 && <option value="wind">No modeled variables enabled by teacher</option>}
                        {investigationOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </label>
                    <label className="text-sm">Observe
                      <select className="mt-1 block w-full rounded-md border bg-card p-2" value={s.investigationOutcome ?? 'rpm'} disabled={s.runs.length > 1} onChange={(e) => set({ investigationOutcome: e.target.value as InvestigationOutcome })}>
                        <option value="rpm">Rotor speed</option><option value="power">Electrical power</option>
                      </select>
                    </label>
                  </div>
                  <fieldset className="mt-3" disabled={s.runs.length === 0 || s.runs.length > 1}>
                    <legend className="text-sm font-medium">
                      Predict: after your change, the selected result will be…
                    </legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {PREDICTIONS.map((p) => (
                        <Button
                          key={p}
                          size="sm"
                          variant={s.prediction === p ? "default" : "outline"}
                          aria-pressed={s.prediction === p}
                          onClick={() => set({ prediction: p })}
                        >
                          {p === 'faster' ? 'higher' : p === 'slower' ? 'lower' : p}
                        </Button>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mt-4 space-y-4 rounded-xl border bg-card p-4">
                    <Tune
                      label="Wind speed"
                      value={s.wind}
                      min={k.windMin}
                      max={k.windMax}
                      step={0.5}
                      unit=" m/s"
                      note="changes the test"
                      onChange={(n) => tune({ wind: n })}
                    />
                    <RealWindPanel
                      min={k.windMin}
                      max={k.windMax}
                      onUse={(n) => tune({ wind: n })}
                    />
                    {limits.yawMax > 0 && (
                      <Tune
                        label="Rotor turned away from the wind"
                        value={s.yaw}
                        min={0}
                        max={limits.yawMax}
                        step={5}
                        unit="°"
                        note="0° faces straight into the wind · changes the test"
                        onChange={(n) => tune({ yaw: n })}
                      />
                    )}
                    {bladeTuning}
                    <p className="text-lg font-semibold" role="status">
                      Rotor speed: {Math.round(rpm)} turns a minute
                    </p>
                    <PowerPanel
                      wind={canTest ? s.wind : 0}
                      blade={s.blade}
                      pitch={s.pitch}
                      yaw={s.yaw}
                      driven={driven}
                      reveal={s.runs.length >= 2}
                    />
                    <p className="text-xs text-muted-foreground">
                      Illustrative teaching model, not real turbine performance. The spinning is
                      shown slowed down.
                    </p>
                    <Button
                      disabled={s.runs.length >= 2 || (s.runs.length > 0 && !s.prediction)}
                      onClick={() =>
                        set({
                          runs: [
                            ...s.runs,
                            { wind: s.wind, blade: s.blade, count: s.count, ...aim, rpm },
                          ].slice(-6),
                        })
                      }
                    >
                      {s.runs.length >= 2 ? "Start a new comparison below" : s.runs.length === 0 ? "Record starting test" : s.prediction ? "Record this test" : "Choose your prediction first"}
                    </Button>
                  </div>
                  {s.runs.length > 0 && (
                    <table className="mt-4 w-full text-left text-sm">
                      <caption className="text-left font-medium">Your saved tests</caption>
                      <thead>
                        <tr className="text-muted-foreground">
                          <th scope="col">Test</th>
                          <th scope="col">Wind</th>
                          <th scope="col">Blades</th>
                          <th scope="col">Pitch</th>
                          <th scope="col">Off wind</th>
                          <th scope="col">Rotor speed</th>
                          <th scope="col">Electrical power</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.runs.map((r, i) => (
                          <tr key={i}>
                            <td>{i + 1}</td>
                            <td>{r.wind} m/s</td>
                            <td>
                              {r.count} × {r.blade} cm
                            </td>
                            <td>{r.pitch}°</td>
                            <td>{r.yaw}°</td>
                            <td>{Math.round(r.rpm)} turns/min</td>
                            <td>{formatWatts(windPower(r.wind, r.blade, r).electrical)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {last.length === 2 && last[0] && last[1] && s.prediction && (
                    <p className="mt-3 rounded-lg bg-accent p-3 text-sm" role="status">
                      <strong>Compare your last two tests:</strong> {compareInvestigation(last[0], last[1], investigationVariable, s.investigationOutcome ?? 'rpm', s.prediction).text}
                    </p>
                  )}
                  <EvidenceProofPanel runs={s.runs} onVerified={setProof} />
                  {s.runs.length >= 2 && <Button className="mt-3" size="sm" variant="outline" onClick={() => { setProof(null); set({ runs: [s.runs[s.runs.length - 1]!], prediction: null }); }}>Use latest test as a new starting point</Button>}
                  {k.targetRpm !== undefined && (
                    <p
                      className="mt-3 rounded-lg border p-3 text-sm"
                      role="status"
                      data-testid="challenge"
                    >
                      <strong>Class challenge.</strong> {challengeResult(k.targetRpm, s.runs).text}
                    </p>
                  )}
                  {s.runs.length > 0 && question("test") && (
                    <Ask key="test" q={question("test")!} parts={partNames} />
                  )}
                </>
              )}
              {!plane && (
                <>
                  <h3 className="mt-5 font-semibold">Energy path</h3>
                  <ol className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    {["Wind", ...rotor.path].map((n, i) => (
                      <li key={i} className="rounded-lg border bg-card px-2 py-1">
                        {n}
                      </li>
                    ))}
                    {rotor.generator && <li className="rounded-lg border bg-accent px-2 py-1 font-medium">
                      Electrical power{canTest ? ` · ${formatWatts(power.electrical)}` : ""}
                    </li>}
                  </ol>
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-medium">
                      What this model assumes
                    </summary>
                    {rotor.generator ? (
                      <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                        {[...ROTOR_ASSUMPTIONS, ...POWER_ASSUMPTIONS].map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-muted-foreground">
                        No electrical power model applies to this build because the turning parts
                        are not driving a connected generator. Science Simulator does not invent power
                        numbers without a supported model.
                      </p>
                    )}
                  </details>
                </>
              )}
              <Label htmlFor="reason" className="mt-5 block">
                What did you observe? What one change would you try next, and why?
              </Label>
              <Textarea
                id="reason"
                className="mt-2"
                value={s.reason}
                maxLength={600}
                onChange={(e) => set({ reason: e.target.value })}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Saved only in this browser tab. Nothing is sent to anyone.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button onClick={() => set({ phase: "real" })}>Make it real</Button>
                <ExportNotebookButton
                  title={project.title}
                  grade={project.grade}
                  objective={project.objective}
                  teacherLimits={teacherLimitsText}
                  prediction={s.prediction}
                  runs={s.runs}
                  proof={proof}
                  explanation={s.reason}
                  realObservation={s.observation}
                  assumptions={
                    !plane && rotor.generator ? [...ROTOR_ASSUMPTIONS, ...POWER_ASSUMPTIONS] : []
                  }
                />
                <Button variant="outline" onClick={() => set({ phase: "assemble" })}>
                  Back to the build
                </Button>
              </div>
            </section>
          )}

          {s.phase === "real" && (
            <section aria-label="Make it real">
              <h2 className="text-xl font-semibold">Make it real</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                How to get or make each part. These are Science Simulator’s general suggestions, not checked
                for safety: use cutting tools and moving parts only with supervision.
              </p>
              <ul className="mt-3 space-y-2 text-sm" data-testid="real-parts">
                {mine.components.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
                    <ShapeDrawing part={c} />
                    <span className="min-w-0">
                      <strong>
                        {quantityOf(c)} × {c.name}:
                      </strong>{" "}
                      {realSuggestion(c)}
                      {realSteps(c).length > 0 && (
                        <ol className="mt-2 list-decimal space-y-1 pl-5">
                          {realSteps(c).map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {project.materialsReviewed && materials.length > 0 && (
                <>
                  <h3 className="mt-4 font-semibold">Your teacher’s materials and tools</h3>
                  <ul className="mt-2 list-disc pl-5 text-sm">
                    {materials.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </>
              )}
              <Label htmlFor="observation" className="mt-4 block">
                What happened with your real build? How was it different from the virtual test?
              </Label>
              <Textarea
                id="observation"
                className="mt-2"
                value={s.observation}
                maxLength={600}
                onChange={(e) => set({ observation: e.target.value })}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Saved only in this browser tab. The virtual test is a simplified model, so a real
                build will not match it exactly.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <ExportNotebookButton
                  title={project.title}
                  grade={project.grade}
                  objective={project.objective}
                  teacherLimits={teacherLimitsText}
                  prediction={s.prediction}
                  runs={s.runs}
                  proof={proof}
                  explanation={s.reason}
                  realObservation={s.observation}
                  assumptions={
                    !plane && rotor.generator ? [...ROTOR_ASSUMPTIONS, ...POWER_ASSUMPTIONS] : []
                  }
                />
                <Button variant="outline" onClick={() => set({ phase: "test" })}>
                  Back to tests
                </Button>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
