import { Link, useRouter } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import {
  ANCHORS,
  AXES,
  COLORS,
  JOINTS,
  NUDGE_MAX,
  SHAPES,
  SHAPE_IDS,
  SIZE_MAX,
  SIZE_MIN,
  checkProject,
  defaultQuestions,
  graphProjectSchema,
  newComponent,
  removeComponent,
  reviewCount,
  rotorOf,
  stepsOf,
  withPorts,
  type Anchor,
  type GraphComponent,
  type GraphProject,
  type Joint,
  type ShapeId,
  VIEWS,
  renameReferences,
  planeOf,
  withWing,
  aimLimits,
} from "@/lib/graph";
import { addGraphPart, publishGraphProject, saveGraphProject } from "@/lib/studio.functions";
import {
  POWER_ASSUMPTIONS,
  ROTOR_ASSUMPTIONS,
  WIND_MAX_MS,
  formatWatts,
  rotorRpm,
  windPower,
} from "@/lib/turbine";
import { Scene, usePrefersReducedMotion } from "./Scene";
import { PowerPanel } from "./PowerPanel";
import { PlanePanel } from "./PlanePanel";
import { allowedPlane } from "@/lib/flight";
import { rememberProject } from "@/lib/my-projects";

const select = "h-9 w-full rounded-md border bg-background px-2 text-sm";

function Num({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Input
        type="number"
        className="mt-1"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n))
            onChange(Math.min(max, Math.max(min, n)));
        }}
      />
    </label>
  );
}

export function GraphStudio({
  id,
  editKey,
  initial,
  initialPublished = false,
}: {
  id: string;
  editKey: string | null;
  initial: GraphProject;
  initialPublished?: boolean;
}) {
  const [published, setPublished] = useState(initialPublished);
  const publishFn = useServerFn(publishGraphProject);
  const publishing = useMutation({
    mutationFn: (next: boolean) => publishFn({ data: { id, key: editKey ?? "", published: next } }),
    onSuccess: (result, next) => {
      if (!result.ok) return void toast.error(result.message);
      setPublished(next);
      toast.success(
        next ? "Published. It now appears on the home page." : "Removed from the home page.",
      );
    },
    onError: () => toast.error("Publishing failed. Try again."),
  });
  const router = useRouter();
  const reduced = usePrefersReducedMotion();
  const [project, setProject] = useState(initial);
  const currentProject = useRef(project);
  currentProject.current = project;
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [selected, setSelected] = useState<string | null>(initial.components[0]?.id ?? null);
  const [wind, setWind] = useState(6);
  const [link, setLink] = useState<{
    a: string;
    aPort: Anchor;
    b: string;
    bPort: Anchor;
    joint: Joint;
  }>({ a: "", aPort: "top", b: "", bPort: "bottom", joint: "fixed" });
  const [shape, setShape] = useState<ShapeId>("cylinder");
  const [nameBefore, setNameBefore] = useState("");

  const problems = useMemo(() => checkProject(project), [project]);
  const rotor = useMemo(() => rotorOf(project), [project]);
  const steps = useMemo(() => stepsOf(project), [project]);
  const review = reviewCount(project);
  const valid = graphProjectSchema.safeParse(project).success;
  const dirty = JSON.stringify(project) !== saved;
  const part = project.components.find((c) => c.id === selected) ?? null;
  const name = (cid: string) => project.components.find((c) => c.id === cid)?.name ?? cid;
  const simulated = problems.length === 0 && rotor.spins.length > 0 && !!rotor.generator;
  const plane = useMemo(() => planeOf(project), [project]);
  const [thrust, setThrust] = useState(1);
  const rpm =
    simulated && rotor.blades
      ? rotorRpm(wind, rotor.blades.size.w, { pitch: rotor.blades.pitch ?? 15 })
      : 0;

  const edit = (patch: Partial<GraphComponent>) =>
    part &&
    setProject({
      ...project,
      components: project.components.map((c) => (c.id === part.id ? { ...c, ...patch } : c)),
    });
  const control = (patch: Partial<GraphProject["controls"]>) =>
    setProject({ ...project, controls: { ...project.controls, ...patch } });

  const savedTitle = useMemo(() => {
    const parsed = graphProjectSchema.safeParse(JSON.parse(saved));
    return parsed.success ? parsed.data.title : initial.title;
  }, [saved, initial.title]);
  useEffect(() => {
    if (editKey) rememberProject({ id, key: editKey, title: savedTitle });
  }, [id, editKey, savedTitle]);

  const save = useServerFn(saveGraphProject);
  const saving = useMutation({
    mutationFn: (next: GraphProject) => save({ data: { id, key: editKey ?? "", project: next } }),
    onSuccess: (result, next) => {
      if (!result.ok) return void toast.error(result.message);
      setSaved(JSON.stringify(next));
      toast.success("Project saved");
    },
    onError: () => toast.error("Saving failed. Your edits are still on this page."),
  });
  const [ask, setAsk] = useState("");
  const addPart = useServerFn(addGraphPart);
  const adding = useMutation({
    mutationFn: (input: { project: GraphProject; request: string }) => addPart({ data: input }),
    onSuccess: (result, input) => {
      if (!result.ok) return void toast.error(result.message);
      if (JSON.stringify(currentProject.current) !== JSON.stringify(input.project)) {
        return void toast.error("Your project changed while the part was being created. Your edits are safe; please try adding the part again.");
      }
      setProject(result.project);
      setSelected(result.added);
      setAsk("");
      toast.success("Draft part added. Check its size and connection, then save.");
    },
    onError: () => toast.error("The part could not be created. Fill in every project field first."),
  });
  const copy = async (href: string, done: string) => {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
      toast.success(done);
    } catch {
      toast.error("Copying is unavailable. Copy the address from your browser instead.");
    }
  };
  const studentHref = router.buildLocation({
    to: "/build/$projectId",
    params: { projectId: id },
  }).href;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <p className="font-mono text-xs text-warning">
        Teacher workbench · AI-created parts are drafts until you review them
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Design your class project</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Review the goal and parts, choose what students can change, then save and open the student version. Share the student link when it is ready.
      </p>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <a className="rounded-md border px-3 py-2 hover:bg-accent" href="#view-parts">1 · Review parts</a>
        <a className="rounded-md border px-3 py-2 hover:bg-accent" href="#view-test">2 · Set student choices</a>
        <a className="rounded-md border px-3 py-2 hover:bg-accent" href="#share-project">3 · Save and share</a>
      </div>
      <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <Label htmlFor="g-title">Project title</Label>
          <Input
            id="g-title"
            value={project.title}
            maxLength={80}
            onChange={(e) => setProject({ ...project, title: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="g-grade">Grade level</Label>
          <Input
            id="g-grade"
            value={project.grade}
            maxLength={40}
            onChange={(e) => setProject({ ...project, grade: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="g-objective">Learning objective</Label>
          <Textarea
            id="g-objective"
            value={project.objective}
            maxLength={300}
            onChange={(e) => setProject({ ...project, objective: e.target.value })}
          />
        </div>
      </div>

      <nav
        aria-label="Project views"
        className="sticky top-0 z-10 mt-4 flex flex-wrap gap-1 rounded-lg border bg-background p-1 text-sm"
      >
        {VIEWS.map((v, i) => (
          <a
            key={v.id}
            href={`#view-${v.id}`}
            className="rounded-md px-2 py-1 hover:bg-accent hover:text-accent-foreground"
          >
            {i + 1} · {v.label}
          </a>
        ))}
      </nav>
      <p className="mt-2 text-xs text-muted-foreground">
        All six views read the same project. Change a part once and its steps, connections and
        questions follow.
      </p>

      <section className="mt-5 grid gap-3 md:grid-cols-3" aria-label="What this project includes">
        <div className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">1 · Visual assembly</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Built from simple shapes. {review.done} of {review.total} parts reviewed by you.
          </p>
          <p className={`mt-2 text-sm ${problems.length ? "text-warning" : "text-success"}`}>
            {problems.length
              ? `${problems.length} connection ${problems.length === 1 ? "problem" : "problems"} to fix`
              : "All parts are connected"}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">2 · Explanation</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Draft wording for students. Edit it below; it is not a measurement.
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">3 · Working simulation</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {plane
              ? "Engine thrust and wing size decide take-off speed and top speed, using a simplified, checked flight model."
              : simulated
                ? "Wind speed and blade length change rotor speed and generated power, using a simplified, checked teaching model."
                : `No test available: ${rotor.reason || "fix the problems listed in the checks first."}`}
          </p>
          {simulated && !plane && rotor.blades && (
            <p className="mt-2 text-sm" data-testid="studio-power">
              At {wind} m/s: {Math.round(rpm)} turns a minute,{" "}
              {formatWatts(
                windPower(wind, rotor.blades.size.w, { pitch: rotor.blades.pitch ?? 15 })
                  .electrical,
              )}{" "}
              electrical power (illustrative).
            </p>
          )}
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Visual workbench" className="min-w-0">
          <div className="h-[26rem] overflow-hidden rounded-xl border">
            <Scene
              mode="graph"
              project={project}
              selected={selected}
              onSelect={setSelected}
              rpm={plane ? thrust * 400 : rpm}
              still={reduced}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Drag to rotate, scroll to zoom. Blue dots are fixed connections, green dots turn, red
            dots are parts that have come apart.
          </p>
          {plane && (
            <div className="mt-3">
              <PlanePanel
                record={false}
                settings={allowedPlane({ thrust, span: plane.span, chord: plane.chord })}
                onChange={(next) => {
                  setThrust(next.thrust);
                  if (next.span !== plane.span || next.chord !== plane.chord)
                    setProject(withWing(project, next));
                }}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Wing span and chord resize the Wing part. Students get the same three controls.
              </p>
            </div>
          )}
          {simulated && !plane && (
            <div className="mt-3 rounded-xl border bg-card p-4">
              <Label>Try the rotor: wind speed {wind} m/s</Label>
              <Slider
                className="mt-3"
                aria-label="Preview wind speed"
                min={0}
                max={WIND_MAX_MS}
                step={0.5}
                value={[wind]}
                onValueChange={([n]) => setWind(n ?? 0)}
              />
              <p className="mt-2 text-sm" role="status">
                Rotor speed: {Math.round(rpm)} turns a minute (illustrative; shown slowed down).
              </p>
              {rotor.blades && (
                <>
                  <Label className="mt-4 block">
                    Blade length: {rotor.blades.size.w} cm (this resizes the blades part)
                  </Label>
                  <Slider
                    className="mt-3"
                    aria-label="Blade length"
                    min={10}
                    max={80}
                    step={5}
                    value={[rotor.blades.size.w]}
                    onValueChange={([n]) =>
                      setProject({
                        ...project,
                        components: project.components.map((c) =>
                          c.id === rotor.blades?.id
                            ? { ...c, size: { ...c.size, w: n ?? c.size.w } }
                            : c,
                        ),
                      })
                    }
                  />
                  <div className="mt-4">
                    <PowerPanel
                      wind={wind}
                      blade={rotor.blades.size.w}
                      pitch={rotor.blades.pitch ?? 15}
                      driven={rotor.generator?.name ?? "generator"}
                    />
                  </div>
                </>
              )}
            </div>
          )}
          <h2 id="view-parts" className="mt-5 scroll-mt-16 font-semibold">
            2 · Parts
          </h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {project.components.map((c) => (
              <Button
                key={c.id}
                size="sm"
                variant={c.id === selected ? "default" : "outline"}
                aria-pressed={c.id === selected}
                onClick={() => setSelected(c.id)}
              >
                {c.name}
              </Button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-sm">
              <span className="text-muted-foreground">Add a part made from</span>
              <select
                className={`${select} mt-1`}
                value={shape}
                onChange={(e) => setShape(e.target.value as ShapeId)}
              >
                {SHAPE_IDS.map((s) => (
                  <option key={s} value={s}>
                    {SHAPES[s].label}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="outline"
              disabled={project.components.length >= 12}
              onClick={() => {
                const added = newComponent(project, shape);
                setProject({ ...project, components: [...project.components, added] });
                setSelected(added.id);
              }}
            >
              Add part
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-sm">
              <span className="text-muted-foreground">Or describe a missing part for the AI</span>
              <Input
                className="mt-1"
                value={ask}
                maxLength={200}
                placeholder="For example: a tail vane that keeps the rotor facing the wind"
                onChange={(e) => setAsk(e.target.value)}
              />
            </label>
            <Button
              variant="outline"
              disabled={
                ask.trim().length < 3 || adding.isPending || project.components.length >= 12
              }
              onClick={() => adding.mutate({ project, request: ask })}
            >
              {adding.isPending ? "Creating…" : "Ask AI to add it"}
            </Button>
          </div>

          <h2 id="view-connections" className="mt-5 scroll-mt-16 font-semibold">
            3 · Connections
          </h2>
          {problems.length === 0 ? (
            <p className="mt-1 text-sm text-success">Every part is joined and nothing overlaps.</p>
          ) : (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-warning">
              {problems.map((p, i) => (
                <li key={i}>{p.text}</li>
              ))}
            </ul>
          )}
          <h3 className="mt-4 text-sm font-semibold">Edit connections</h3>
          <ul className="mt-2 space-y-2">
            {project.connections.map((l, i) => (
              <li
                key={i}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg border bg-card p-2 text-sm"
              >
                <span className="min-w-0">
                  {name(l.a)} ({l.aPort}) ↔ {name(l.b)} ({l.bPort})
                </span>
                <select
                  aria-label={`Connection type between ${name(l.a)} and ${name(l.b)}`}
                  className="h-8 rounded-md border bg-background px-1 text-sm"
                  value={l.joint}
                  onChange={(e) =>
                    setProject(
                      withPorts({
                        ...project,
                        connections: project.connections.map((o, j) =>
                          j === i ? { ...o, joint: e.target.value as Joint } : o,
                        ),
                      }),
                    )
                  }
                >
                  <option value="fixed">fixed</option>
                  <option value="rotating">turns</option>
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove connection between ${name(l.a)} and ${name(l.b)}`}
                  onClick={() =>
                    setProject({
                      ...project,
                      connections: project.connections.filter((_, j) => j !== i),
                    })
                  }
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <fieldset className="mt-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Connect two parts</legend>
            <div className="grid gap-2 sm:grid-cols-5">
              {(["a", "b"] as const).map((side) => (
                <div key={side} className="contents">
                  <select
                    aria-label={side === "a" ? "First part" : "Second part"}
                    className={select}
                    value={link[side]}
                    onChange={(e) => setLink({ ...link, [side]: e.target.value })}
                  >
                    <option value="">{side === "a" ? "First part" : "Second part"}</option>
                    {project.components.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={side === "a" ? "First part's point" : "Second part's point"}
                    className={select}
                    value={side === "a" ? link.aPort : link.bPort}
                    onChange={(e) =>
                      setLink({
                        ...link,
                        [side === "a" ? "aPort" : "bPort"]: e.target.value as Anchor,
                      })
                    }
                  >
                    {ANCHORS.map((at) => (
                      <option key={at} value={at}>
                        {at}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <select
                aria-label="New connection type"
                className={select}
                value={link.joint}
                onChange={(e) => setLink({ ...link, joint: e.target.value as Joint })}
              >
                {JOINTS.map((j) => (
                  <option key={j} value={j}>
                    {j === "rotating" ? "turns" : "fixed"}
                  </option>
                ))}
              </select>
            </div>
            <Button
              className="mt-2"
              variant="outline"
              disabled={!link.a || !link.b || link.a === link.b || project.connections.length >= 20}
              onClick={() =>
                setProject(withPorts({ ...project, connections: [...project.connections, link] }))
              }
            >
              Add connection
            </Button>
          </fieldset>
        </section>

        <section aria-label="Selected part" className="min-w-0 rounded-xl border bg-card p-4">
          {!part ? (
            <p className="text-sm text-muted-foreground">Select a part to edit it.</p>
          ) : (
            <>
              <p className="font-mono text-xs text-muted-foreground">
                {SHAPES[part.shape].label} ·{" "}
                {part.source.origin === "ai"
                  ? "created by AI"
                  : part.source.origin === "teacher"
                    ? "added by you"
                    : "Science Simulator reviewed starter"}{" "}
                · {part.source.license.replaceAll("MakerLab", "Science Simulator")}
              </p>
              <div className="mt-3 space-y-3">
                <div>
                  <Label htmlFor="p-name">Part name</Label>
                  <Input
                    id="p-name"
                    value={part.name}
                    maxLength={40}
                    onFocus={() => setNameBefore(part.name)}
                    onChange={(e) => edit({ name: e.target.value })}
                    onBlur={() => setProject((p) => renameReferences(p, nameBefore, part.name))}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Renaming updates the steps, connections and questions too.
                  </p>
                </div>
                <div>
                  <Label htmlFor="p-purpose">What it does</Label>
                  <Textarea
                    id="p-purpose"
                    value={part.purpose}
                    maxLength={160}
                    onChange={(e) => edit({ purpose: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="p-real">Real-world version (optional)</Label>
                  <Input
                    id="p-real"
                    placeholder="For example: cardboard tube, 30 cm"
                    value={part.real ?? ""}
                    maxLength={120}
                    onChange={(e) => {
                      const { real: _old, ...rest } = part;
                      const real = e.target.value;
                      setProject({
                        ...project,
                        components: project.components.map((c) =>
                          c.id === part.id ? (real ? { ...rest, real } : rest) : c,
                        ),
                      });
                    }}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Leave empty to show Science Simulator’s suggestion from the part’s shape and size.
                  </p>
                </div>
                <div>
                  <Label htmlFor="p-explain">Explanation for students</Label>
                  <Textarea
                    id="p-explain"
                    value={part.explanation}
                    maxLength={240}
                    onChange={(e) => edit({ explanation: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {SHAPES[part.shape].fields.map((f) => (
                    <Num
                      key={f.key}
                      label={`${f.label} (${f.unit})`}
                      value={part.size[f.key]}
                      min={SIZE_MIN}
                      max={SIZE_MAX}
                      onChange={(n) => edit({ size: { ...part.size, [f.key]: n } })}
                    />
                  ))}
                  {part.shape === "blades" && (
                    <Num
                      label="Number of blades"
                      value={part.count}
                      min={2}
                      max={4}
                      onChange={(n) => edit({ count: Math.round(n) })}
                    />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {part.shape === "blades"
                    ? "Blade length changes the rotor test. Thickness, colour and number of blades change the look only."
                    : "Size, colour and position change the look only. They do not change any test result."}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SHAPES[part.shape].turns && (
                    <label className="text-sm">
                      <span className="text-muted-foreground">Points</span>
                      <select
                        className={`${select} mt-1`}
                        value={part.axis}
                        onChange={(e) => edit({ axis: e.target.value as GraphComponent["axis"] })}
                      >
                        {AXES.map((a) => (
                          <option key={a} value={a}>
                            {a === "up"
                              ? "upright"
                              : a === "front"
                                ? "front to back"
                                : "side to side"}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="text-sm">
                    <span className="text-muted-foreground">Colour</span>
                    <select
                      className={`${select} mt-1`}
                      value={part.color}
                      onChange={(e) => edit({ color: e.target.value as GraphComponent["color"] })}
                    >
                      {COLORS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(["Move sideways", "Move up", "Move forward"] as const).map((label, k) => (
                    <Num
                      key={label}
                      label={`${label} (cm)`}
                      value={part.nudge[k] ?? 0}
                      min={-NUDGE_MAX}
                      max={NUDGE_MAX}
                      onChange={(n) => {
                        const next: [number, number, number] = [...part.nudge];
                        next[k] = n;
                        edit({ nudge: next });
                      }}
                    />
                  ))}
                </div>
                {part.nudge.some((n) => n !== 0) && (
                  <Button size="sm" variant="outline" onClick={() => edit({ nudge: [0, 0, 0] })}>
                    Snap back to its connection
                  </Button>
                )}
                <div>
                  <p className="text-sm font-medium">Attachment points</p>
                  <ul className="mt-1 text-sm text-muted-foreground">
                    {part.ports.length === 0 && <li>None yet. Connect this part to add one.</li>}
                    {part.ports.map((port) => (
                      <li key={port.at}>
                        {port.name} ({port.at}) · accepts{" "}
                        {port.joints
                          .map((j) => (j === "rotating" ? "turning" : "fixed"))
                          .join(" and ")}
                      </li>
                    ))}
                  </ul>
                </div>
                <fieldset className="space-y-1 text-sm">
                  <legend className="font-medium">Your review</legend>
                  {(
                    [
                      ["visual", "I checked how this part looks"],
                      ["connections", "I checked what it connects to"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={part.reviewed[key]}
                        onChange={(e) =>
                          edit({ reviewed: { ...part.reviewed, [key]: e.target.checked } })
                        }
                      />
                      {label}
                    </label>
                  ))}
                  <p className="text-xs text-muted-foreground">
                    Simulation behaviour:{" "}
                    {rotor.spins.includes(part.id)
                      ? "turns with the rotor in the simplified wind test."
                      : "none. This part is shown but not simulated."}
                  </p>
                </fieldset>
                <Button
                  variant="outline"
                  disabled={project.components.length <= 1}
                  onClick={() => {
                    setProject(removeComponent(project, part.id));
                    setSelected(null);
                  }}
                >
                  Remove this part
                </Button>
              </div>
            </>
          )}
        </section>
      </div>

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 id="view-overview" className="scroll-mt-16 font-semibold">
            1 · Overview: how it works (shown to students)
          </h2>
          <Textarea
            className="mt-2"
            aria-label="How it works"
            rows={4}
            value={project.summary}
            maxLength={600}
            onChange={(e) => setProject({ ...project, summary: e.target.value })}
          />
          <h2 id="view-build" className="mt-5 scroll-mt-16 font-semibold">
            4 · Build guide
          </h2>
          <p className="text-xs text-muted-foreground">
            Written from the parts and connections above, so they always match the model.
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {steps.map((s) => (
              <li key={s.id}>
                <strong>{s.title}.</strong> {s.text}
              </li>
            ))}
          </ol>
          <h2 id="view-test" className="mt-5 scroll-mt-16 font-semibold">
            5 · Test and learn: what students may change
          </h2>
          <div className="mt-2 space-y-3 rounded-xl border bg-card p-4 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <Num
                label="Lowest wind (m/s)"
                value={project.controls.windMin}
                min={0}
                max={project.controls.windMax}
                step={0.5}
                onChange={(n) => control({ windMin: n })}
              />
              <Num
                label="Highest wind (m/s)"
                value={project.controls.windMax}
                min={project.controls.windMin}
                max={WIND_MAX_MS}
                step={0.5}
                onChange={(n) => control({ windMax: n })}
              />
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={project.controls.bladeEdit}
                onChange={(e) => control({ bladeEdit: e.target.checked })}
              />
              Students may change blade length (changes the test)
            </label>
            {project.controls.bladeEdit && (
              <div className="grid grid-cols-2 gap-2">
                <Num
                  label="Shortest blade (cm)"
                  value={project.controls.bladeMin}
                  min={5}
                  max={project.controls.bladeMax}
                  onChange={(n) => control({ bladeMin: n })}
                />
                <Num
                  label="Longest blade (cm)"
                  value={project.controls.bladeMax}
                  min={project.controls.bladeMin}
                  max={60}
                  onChange={(n) => control({ bladeMax: n })}
                />
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <Num
                label="Lowest blade pitch (°)"
                value={aimLimits(project.controls).pitchMin}
                min={0}
                max={aimLimits(project.controls).pitchMax}
                onChange={(n) => control({ pitchMin: n })}
              />
              <Num
                label="Highest blade pitch (°)"
                value={aimLimits(project.controls).pitchMax}
                min={aimLimits(project.controls).pitchMin}
                max={60}
                onChange={(n) => control({ pitchMax: n })}
              />
              <Num
                label="Most turn from wind (°)"
                value={aimLimits(project.controls).yawMax}
                min={0}
                max={60}
                onChange={(n) => control({ yawMax: n })}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Blade pitch and the rotor’s angle to the wind both change the test. Set lowest and
              highest to the same value to fix one.
            </p>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={project.controls.countEdit}
                onChange={(e) => control({ countEdit: e.target.checked })}
              />
              Students may change the number of blades (look only, not used by the test)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={project.controls.targetRpm !== undefined}
                onChange={(e) => {
                  const { targetRpm: _old, ...rest } = project.controls;
                  setProject({
                    ...project,
                    controls: e.target.checked ? { ...rest, targetRpm: 300 } : rest,
                  });
                }}
              />
              Set a class challenge for the test
            </label>
            {project.controls.targetRpm !== undefined && (
              <Num
                label="Rotor speed to reach (turns a minute)"
                value={project.controls.targetRpm}
                min={1}
                max={5000}
                step={10}
                onChange={(n) => control({ targetRpm: n })}
              />
            )}
            <p className="text-xs text-muted-foreground">
              Anything not ticked stays fixed at your value for a controlled experiment.
            </p>
          </div>
        </div>
        <div>
          <h2 className="font-semibold">Companion questions</h2>
          <p className="text-xs text-muted-foreground">
            Asked once when the student attaches that part, or during the test. Students can answer
            “I’m not sure”, ask for the hint or explanation, or skip.
          </p>
          {project.questions.map((q, i) => {
            const change = (patch: Partial<typeof q>) =>
              setProject({
                ...project,
                questions: project.questions.map((o, j) => (j === i ? { ...o, ...patch } : o)),
              });
            return (
              <fieldset key={i} className="mt-3 space-y-2 rounded-xl border bg-card p-3">
                <legend className="px-1 text-sm font-medium">Question {i + 1}</legend>
                <select
                  aria-label={`When to ask question ${i + 1}`}
                  className={select}
                  value={q.about}
                  onChange={(e) => change({ about: e.target.value })}
                >
                  <option value="test">During the test</option>
                  {project.components.map((c) => (
                    <option key={c.id} value={c.id}>
                      When attaching: {c.name}
                    </option>
                  ))}
                </select>
                <Textarea
                  aria-label={`Question ${i + 1}`}
                  value={q.question}
                  maxLength={200}
                  onChange={(e) => change({ question: e.target.value })}
                />
                <Textarea
                  aria-label={`Hint ${i + 1}`}
                  value={q.hint}
                  maxLength={240}
                  onChange={(e) => change({ hint: e.target.value })}
                />
                <Textarea
                  aria-label={`Explanation ${i + 1}`}
                  value={q.explanation}
                  maxLength={300}
                  onChange={(e) => change({ explanation: e.target.value })}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setProject({
                      ...project,
                      questions: project.questions.filter((_, j) => j !== i),
                    })
                  }
                >
                  Remove question
                </Button>
              </fieldset>
            );
          })}
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => setProject({ ...project, questions: defaultQuestions(project) })}
          >
            Rewrite questions from the current build
          </Button>
          <h2 id="view-real" className="mt-5 scroll-mt-16 font-semibold">
            6 · Make it real
          </h2>
          {project.lessonGuide && (
            <details className="mt-3 rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer font-medium">Your original lesson plan</summary>
              <p className="mt-2 text-muted-foreground">These draft notes are for your review. The virtual assembly steps come from the current connections.</p>
              {([["Steps", project.lessonGuide.steps], ["Questions", project.lessonGuide.questions], ["Evidence of learning", project.lessonGuide.evidence], ["Candidate materials", project.lessonGuide.materials]] as const).map(([title, items]) => items.length > 0 && (
                <div key={title} className="mt-3"><strong>{title}</strong><ul className="list-disc pl-5">{items.map((item, i) => <li key={i}>{item}</li>)}</ul></div>
              ))}
              <label className="mt-3 flex items-start gap-2">
                <input type="checkbox" checked={project.lessonGuide.reviewed ?? false} onChange={(e) => setProject({ ...project, lessonGuide: { ...project.lessonGuide!, reviewed: e.target.checked } })} />
                <span>I reviewed these steps and questions for my students. Show them alongside the virtual build.</span>
              </label>
              <p className="mt-1 text-xs text-muted-foreground">Candidate materials stay private until added to the reviewed materials list below.</p>
            </details>
          )}
          <p className="text-xs text-muted-foreground">
            Students always see a suggestion for making each part. Add your own materials, tools and
            supervision notes here; they also get a box to record what happened with their real
            build.
          </p>
          <Textarea
            className="mt-2"
            aria-label="Materials and tools"
            rows={4}
            placeholder="One item per line: materials, quantities, tools, reused alternatives and supervision notes."
            value={project.materials}
            maxLength={800}
            onChange={(e) =>
              setProject({ ...project, materials: e.target.value, materialsReviewed: false })
            }
          />
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={project.materialsReviewed}
              disabled={project.materials.trim() === ""}
              onChange={(e) => setProject({ ...project, materialsReviewed: e.target.checked })}
            />
            I reviewed this list and it is safe for my class to use with supervision
          </label>
          <p className="mt-1 text-xs text-muted-foreground">
            Students see the list only after you tick this. Science Simulator does not check physical safety,
            prices or suppliers.
          </p>
        </div>
      </section>

      <section id="share-project" className="mt-8 scroll-mt-16 rounded-xl border bg-card p-4" aria-label="Save and share">
        <h2 className="font-semibold">Model limits to tell students</h2>
        {simulated && !plane ? (
          <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
            {[...ROTOR_ASSUMPTIONS, ...POWER_ASSUMPTIONS].map((a) => (
              <li key={a}>{a}</li>
            ))}
            <li>Rotor speed is illustrative, not real turbine performance or a safety check.</li>
          </ul>
        ) : plane ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Flight estimates use an illustrative model of thrust, drag, lift and weight—not real
            aircraft performance or a safety check.
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            No interactive simulation model is attached to this build yet. Students can still
            explore parts, connections, suggested build order, and real-world guidance, and
            Science Simulator will not invent test numbers.
          </p>
        )}
        <p className="mt-3 text-sm" data-testid="publish-state">
          {published
            ? "Published: students can open this from the home page, beside Cart, Rocket and Lamp."
            : "Not published: only people with the student link can open it."}
        </p>
        <p className="mt-3 text-sm" role="status">
          {!editKey
            ? "This link can view the project but not change it. Open your private edit link to save."
            : !valid
              ? "Some text is too short or missing. Fill in every field before saving."
              : dirty
                ? "You have unsaved changes."
                : "All changes saved."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            disabled={!editKey || !valid || !dirty || saving.isPending}
            onClick={() => saving.mutate(project)}
          >
            {saving.isPending ? "Saving…" : "Save project"}
          </Button>
          {editKey && (
            <Button
              variant={published ? "outline" : "default"}
              disabled={!valid || dirty || publishing.isPending || problems.length > 0}
              title={
                dirty
                  ? "Save your changes first"
                  : problems.length > 0
                    ? "Fix the connection problems first"
                    : undefined
              }
              onClick={() => publishing.mutate(!published)}
            >
              {publishing.isPending
                ? "Working…"
                : published
                  ? "Unpublish from home page"
                  : "Publish as a project card"}
            </Button>
          )}
          {dirty ? (
            <Button variant="outline" disabled>Save before opening student version</Button>
          ) : (
            <Button asChild variant="outline">
              <Link to="/build/$projectId" params={{ projectId: id }} target="_blank" rel="noopener">
                Open student version
              </Link>
            </Button>
          )}
          <Button variant="outline" disabled={dirty} onClick={() => copy(studentHref, "Student link copied")}>
            Copy student link
          </Button>
          {editKey && (
            <Button
              variant="ghost"
              onClick={() =>
                copy(window.location.href, "Private edit link copied. Keep it to yourself.")
              }
            >
              Copy my private edit link
            </Button>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {dirty ? "Save your changes before previewing or copying the student link. " : "Students open the saved version. "}Their link cannot edit the project, and each student’s
          work stays in their own browser tab.
        </p>
      </section>
    </main>
  );
}
