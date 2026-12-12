import { useEffect, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Scene, usePrefersReducedMotion } from "./Scene";
import {
  ACTIVITIES,
  INITIAL_SETTINGS,
  activitySpecSchema,
  activitySessionSchema,
  RESISTORS,
  LED_TYPES,
  type LedType,
  allowedActivity,
  resistorChoices,
  stopRange,
  lampResult,
  robotResult,
  activityPick,
  activityTray,
  robotAt,
  compareActivity,
  type ActivityKind,
  type ActivitySpec,
  type ActivitySettings,
  type ActivityRun,
} from "@/lib/activities";
import { LAMP_EXPLANATION, LAMP_IDEAS } from "@/lib/companion";
import { ThoughtBox } from "./Companion";
import { LampDrawing } from "./PartDrawing";
import { compareRealLampCurrent, formatLampNotebook, notebookFilename } from "@/lib/evidence";

/** A fixed educational diagram, not an editable spatial canvas. */
export function ActivityPicture({
  kind,
  step = 3,
  done,
  settings = INITIAL_SETTINGS,
  gap = 100,
}: {
  kind: ActivityKind;
  step?: number;
  /** Finished connections (0-based) when built in a free order. */
  done?: readonly number[];
  settings?: ActivitySettings;
  gap?: number;
}) {
  const on = (n: number) => (done ? done.includes(n - 1) : step >= n);
  const lamp = lampResult({ ...settings, connected: settings.connected && step >= 3 });
  const x = 70 + (100 - gap) * 2.5;
  return (
    <svg
      viewBox="0 0 520 250"
      className="h-full w-full rounded-xl bg-accent text-foreground"
      role="img"
      aria-label={
        kind === "lamp"
          ? `Lamp circuit: ${step}/3 assembly steps. ${step < 3 ? "Incomplete circuit" : lamp.status}.`
          : `Robot: ${step}/3 assembly steps. ${gap.toFixed(0)} cm from the obstacle.`
      }
    >
      <defs>
        <pattern id={`grid-${kind}`} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="currentColor" opacity=".06" />
        </pattern>
      </defs>
      <rect width="520" height="250" fill={`url(#grid-${kind})`} />
      {kind === "lamp" ? (
        <>
          {on(1) && (
            <g stroke="currentColor" strokeWidth="3" fill="none">
              <path d="M80 90V50H190M230 50H260" />
              <path d="M67 95H93M60 108H100M67 121H93M60 134H100" />
              <path d="M80 134V195" />
              <circle cx="190" cy="50" r="4" />
              <circle cx="230" cy="50" r="4" />
              <path d={settings.closed ? "M190 50H230" : "M190 50L224 30"} />
            </g>
          )}
          {on(2) && (
            <g stroke="currentColor" strokeWidth="3" fill="none">
              <path d="M260 50L270 40L280 60L290 40L300 60L310 40L320 50H420V96" />
              <path d="M407 100L433 100L420 126Z" />
              <path d="M404 128H436M420 128V195" />
              <path d="M440 103L457 87M442 118L459 102" />
            </g>
          )}
          {on(3) && (
            <path
              d={settings.connected ? "M80 195H420" : "M80 195H235M280 195H420"}
              stroke="currentColor"
              strokeWidth="3"
              fill="none"
            />
          )}
          {on(3) && lamp.lit && (
            <circle
              cx="420"
              cy="113"
              r="30"
              style={{ fill: LED_TYPES[settings.led ?? "red"].hex }}
              opacity={0.12 + lamp.brightness * 0.55}
            />
          )}
          <g fill="currentColor" fontSize="14">
            <text x="34" y="164">
              3 V cell
            </text>
            <text x="168" y="82">
              Switch
            </text>
            <text x="255" y="26">
              {settings.resistance} Ω resistor
            </text>
            <text x="448" y="148">
              LED
            </text>
            <text x="176" y="224">
              Return wire → cell −
            </text>
          </g>
        </>
      ) : (
        <>
          <path d="M30 194H490" stroke="currentColor" strokeWidth="3" />
          <rect x="420" y="95" width="42" height="96" rx="4" className="fill-warning" />
          <text x="411" y="80" fill="currentColor" fontSize="14">
            Block
          </text>
          {on(1) && (
            <g transform={`translate(${x} 0)`}>
              <rect x="0" y="123" width="90" height="48" rx="9" className="fill-primary" />
              <circle cx="30" cy="143" r="7" className="fill-card" />
              <circle cx="54" cy="143" r="7" className="fill-card" />
              <circle cx={gap < 100 ? 33 : 30} cy="143" r="3" fill="currentColor" />
              <circle cx={gap < 100 ? 57 : 54} cy="143" r="3" fill="currentColor" />
              <circle cx="15" cy="177" r="17" fill="currentColor" />
              <circle cx="75" cy="177" r="17" fill="currentColor" />
              {on(2) && (
                <>
                  <rect x="10" y="96" width="36" height="27" rx="3" className="fill-warning" />
                  <rect x="50" y="102" width="28" height="20" rx="3" className="fill-card" />
                  <path d="M28 123V145H68V124" stroke="currentColor" fill="none" strokeWidth="2" />
                </>
              )}
              {on(3) && (
                <>
                  <rect
                    x="79"
                    y="127"
                    width="16"
                    height="26"
                    rx="3"
                    className={settings.sensor ? "fill-success" : "fill-muted"}
                  />
                  <circle cx="91" cy="134" r="3" className="fill-card" />
                  <circle cx="91" cy="145" r="3" className="fill-card" />
                  {settings.sensor && (
                    <text x="104" y="132" fill="currentColor" fontSize="13">
                      {gap.toFixed(0)} cm
                    </text>
                  )}
                  {settings.sensor && (
                    <path
                      d={`M99 141H${420 - x}`}
                      stroke="currentColor"
                      strokeDasharray="5 5"
                      opacity=".5"
                    />
                  )}
                </>
              )}
            </g>
          )}
          <g fill="currentColor" fontSize="14">
            <text x="32" y="25">
              Battery → controller → motor
            </text>
            <text x="32" y="47">
              Sensor → controller → stop
            </text>
            <text x="180" y="225">
              Gap: {gap.toFixed(0)} cm
            </text>
          </g>
        </>
      )}
    </svg>
  );
}

export function TeacherActivity({ initial }: { initial: ActivitySpec }) {
  const [spec, setSpec] = useState(initial);
  const [approved, setApproved] = useState(false);
  const router = useRouter();
  const valid = activitySpecSchema.safeParse(spec).success;
  const edit = (key: "title" | "objective" | "question", value: string) => {
    setSpec((s) => ({ ...s, [key]: value }));
    setApproved(false);
  };
  const limit = (patch: Partial<ActivitySpec>) => {
    setSpec((s) => ({ ...s, ...patch }));
    setApproved(false);
  };
  const range = stopRange(spec);
  const choices = resistorChoices(spec);
  const share = async () => {
    if (!approved || !valid) return;
    const location = router.buildLocation({
      to: "/workshop",
      search: { activity: JSON.stringify(spec) },
    });
    try {
      await navigator.clipboard.writeText(new URL(location.href, window.location.origin).href);
      toast.success("Approved lesson link copied");
    } catch {
      toast.error("Copy unavailable. Open the student preview and copy its address.");
    }
  };
  return (
    <section className="mt-5 rounded-xl border bg-card p-5" aria-label="Simple teacher lesson">
      <h2 className="text-xl font-semibold">Your {ACTIVITIES[spec.kind].spec.title} lesson</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Ready activity · no AI request needed. This is a simple virtual model, not a physical-build
        guide.
      </p>
      <div className="mt-4 space-y-3">
        <Label htmlFor="simple-title">Lesson title</Label>
        <Input
          id="simple-title"
          value={spec.title}
          maxLength={80}
          onChange={(e) => edit("title", e.target.value)}
        />
        <Label htmlFor="simple-objective">Learning goal</Label>
        <Textarea
          id="simple-objective"
          value={spec.objective}
          maxLength={300}
          onChange={(e) => edit("objective", e.target.value)}
        />
        <Label htmlFor="simple-question">Student question</Label>
        <Textarea
          id="simple-question"
          value={spec.question}
          maxLength={300}
          onChange={(e) => edit("question", e.target.value)}
        />
        {spec.kind === "robot" ? (
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="text-sm font-medium">Stop distance students may choose (cm)</legend>
            {(["stopMin", "stopMax"] as const).map((key) => (
              <label key={key} className="text-sm">
                {key === "stopMin" ? "Closest" : "Farthest"}
                <select
                  className="mt-1 block w-full rounded-lg border bg-background p-2"
                  value={key === "stopMin" ? range.min : range.max}
                  onChange={(e) => {
                    const next = stopRange({
                      stopMin: range.min,
                      stopMax: range.max,
                      [key]: Number(e.target.value),
                    });
                    limit({ stopMin: next.min, stopMax: next.max });
                  }}
                >
                  {[10, 20, 30, 40, 50].map((n) => (
                    <option key={n} value={n}>
                      {n} cm
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        ) : (
          <fieldset>
            <legend className="text-sm font-medium">
              Resistors students may choose (at least two)
            </legend>
            <div className="mt-1 flex flex-wrap gap-4">
              {RESISTORS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={choices.includes(r)}
                    disabled={choices.includes(r) && choices.length <= 2}
                    onChange={(e) =>
                      limit({
                        resistors: RESISTORS.filter((x) =>
                          x === r ? e.target.checked : choices.includes(x),
                        ),
                      })
                    }
                  />
                  {r} Ω
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
      <p className="mt-4 text-sm">
        Students get three assembly steps, a prediction, and two tests. The link starts with default
        settings and contains no student work.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={!valid} asChild>
          <Link
            to="/workshop"
            search={{ activity: JSON.stringify(valid ? spec : initial) }}
            target="_blank"
            rel="noopener"
          >
            Preview student lesson
          </Link>
        </Button>
        <Button variant="outline" disabled={!valid} onClick={() => setApproved(true)}>
          {approved ? "Plan approved for sharing" : "Approve this lesson"}
        </Button>
        <Button variant="outline" disabled={!valid || !approved} onClick={share}>
          Copy approved lesson link
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Editing resets approval. Approval confirms your teaching plan, not physical safety.
      </p>
    </section>
  );
}

function LampChoices({
  spec,
  settings,
  onChange,
  idPrefix,
}: {
  spec: ActivitySpec;
  settings: ActivitySettings;
  onChange: (next: ActivitySettings) => void;
  idPrefix: string;
}) {
  const field = "ml-3 rounded-lg border bg-background p-2";
  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor={`${idPrefix}-led`}>LED</Label>
        <select
          id={`${idPrefix}-led`}
          className={field}
          value={settings.led ?? "red"}
          onChange={(e) => onChange({ ...settings, led: e.target.value as LedType })}
        >
          {(Object.keys(LED_TYPES) as LedType[]).map((id) => (
            <option key={id} value={id}>
              {LED_TYPES[id].name} · needs {LED_TYPES[id].volts.toFixed(1)} V
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-resistance`}>Resistor</Label>
        <select
          id={`${idPrefix}-resistance`}
          className={field}
          value={settings.resistance}
          onChange={(e) =>
            onChange(
              allowedActivity(spec, {
                ...settings,
                resistance: e.target.value === "100" ? 100 : e.target.value === "470" ? 470 : 220,
              }),
            )
          }
        >
          {resistorChoices(spec).map((r) => (
            <option key={r} value={r}>
              {r} Ω
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function SimpleWorkshop({ initial }: { initial: ActivitySpec }) {
  const project = ACTIVITIES[initial.kind];
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [phase, setPhase] = useState<"preview" | "assemble" | "experiment">("preview");
  const [done, setDone] = useState<number[]>([]);
  const step = done.length;
  const [settings, setSettings] = useState<ActivitySettings>(() =>
    allowedActivity(initial, INITIAL_SETTINGS),
  );
  const limited =
    initial.stopMin !== undefined ||
    initial.stopMax !== undefined ||
    initial.resistors !== undefined;
  const [runs, setRuns] = useState<ActivityRun[]>([]);
  const [prediction, setPrediction] = useState<"yes" | "no" | "unsure" | "">("");
  const [explanation, setExplanation] = useState("");
  const [measuredMa, setMeasuredMa] = useState("");
  const [ready, setReady] = useState(false);
  const [moving, setMoving] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [motionSettings, setMotionSettings] = useState(INITIAL_SETTINGS);
  const [played, setPlayed] = useState(false);
  const [buildNote, setBuildNote] = useState<{ ok: boolean; message: string } | null>(null);
  /** Plays a drive on screen. Recording a test is separate. */
  const play = (s: ActivitySettings) => {
    if (moving) return;
    setMotionSettings({ ...s });
    setPlayed(true);
    setElapsed(reduce ? robotResult(s).seconds : 0);
    if (initial.kind === "robot" && !reduce && robotResult(s).seconds > 0) setMoving(true);
  };
  const reduce = usePrefersReducedMotion();
  const storageKey = `makerlab:activity:${JSON.stringify(initial)}`;
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const data = activitySessionSchema.safeParse(JSON.parse(raw));
        if (data.success) {
          setSettings(data.data.settings);
          setRuns(data.data.runs);
          setExplanation(data.data.explanation);
        }
      }
    } catch {
      /* fresh independent tab */
    }
    setReady(true);
  }, [storageKey]);
  useEffect(() => {
    if (ready) {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({ settings, runs, explanation }));
      } catch {
        /* activity still works */
      }
    }
  }, [ready, settings, runs, explanation, storageKey]);
  useEffect(() => {
    if (!moving) return;
    let frame = 0;
    let start: number | null = null;
    const duration = robotResult(motionSettings).seconds;
    const tick = (time: number) => {
      if (start === null) start = time;
      const seconds = Math.min(duration, (time - start) / 1000);
      setElapsed(seconds);
      if (seconds < duration) frame = requestAnimationFrame(tick);
      else setMoving(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [moving, motionSettings]);
  const run = () => {
    if (!prediction || runs.length >= 2 || moving) return;
    setRuns((r) => [...r, { settings: { ...settings }, prediction }]);
    setPrediction("");
    play(settings);
  };
  const last = runs.at(-1);
  const gap =
    initial.kind === "robot" && (last || played) && phase === "experiment"
      ? robotAt(motionSettings, elapsed)
      : 100;
  const comparison =
    runs.length === 2 ? compareActivity(initial.kind, runs[0]!.settings, runs[1]!.settings) : null;
  const parsedMeasured =
    measuredMa.trim() !== "" && Number.isFinite(Number(measuredMa)) && Number(measuredMa) >= 0
      ? Number(measuredMa)
      : null;
  const realLampCheck =
    initial.kind === "lamp" && parsedMeasured !== null
      ? compareRealLampCurrent(lampResult(settings).currentMa, parsedMeasured)
      : "";
  const exportLampNotebook = () => {
    const markdown = formatLampNotebook({
      title: initial.title,
      objective: initial.objective,
      allowedResistors: resistorChoices(initial),
      runs,
      explanation,
      measuredMa: parsedMeasured,
      assumptions:
        "Ideal 3 V cell and a fixed forward voltage for the chosen LED (red 2.0 V, green 2.2 V, blue 3.0 V). Current = (3 V − LED voltage) / resistance.",
    });
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = notebookFilename(initial.title);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  return (
    <main className="paper-grid min-h-screen">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <Button asChild variant="ghost">
          <Link to="/">← Choose a project</Link>
        </Button>
        <p className="mt-4 font-mono text-xs text-primary">
          Preview → Assemble → Predict → Test → Compare
        </p>
        <h1 className="mt-2 text-3xl font-bold">{initial.title}</h1>
        <p className="mt-3 text-muted-foreground">{initial.objective}</p>
        {initial.kind === "lamp" && (
          <div
            className="mt-5 flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Lamp view"
          >
            <Button
              variant={view === "2d" ? "default" : "outline"}
              aria-pressed={view === "2d"}
              onClick={() => setView("2d")}
            >
              2D circuit
            </Button>
            <Button
              variant={view === "3d" ? "default" : "outline"}
              aria-pressed={view === "3d"}
              onClick={() => setView("3d")}
            >
              3D assembly
            </Button>
            <span className="text-xs text-muted-foreground">Same parts, settings and results.</span>
          </div>
        )}
        <div
          className="mt-3 h-64 overflow-hidden rounded-xl border"
          role="region"
          aria-label={
            initial.kind === "lamp" && view === "3d" ? "Lamp 3D assembly" : "Project diagram"
          }
        >
          {initial.kind === "lamp" && view === "3d" ? (
            <Scene
              mode="lamp"
              step={phase === "assemble" ? step : 3}
              {...(phase === "assemble" ? { done } : {})}
              settings={settings}
            />
          ) : (
            <ActivityPicture
              kind={initial.kind}
              step={phase === "assemble" ? step : 3}
              {...(phase === "assemble" ? { done } : {})}
              settings={settings}
              gap={gap}
            />
          )}
        </div>
        {initial.kind === "lamp" && view === "3d" && (
          <p className="mt-2 text-xs text-muted-foreground">
            Drag to rotate · scroll or pinch to zoom.{" "}
            {phase === "assemble" && step < 3 ? "Incomplete circuit" : lampResult(settings).status}.{" "}
            {lampResult({
              ...settings,
              connected: settings.connected && (phase !== "assemble" || step >= 3),
            }).currentMa.toFixed(2)}{" "}
            mA at {settings.resistance} Ω. The two views show the same teaching model.
          </p>
        )}
        {phase === "preview" && (
          <section className="mt-5 rounded-xl border bg-card p-5">
            <h2 className="text-xl font-semibold">See what you will build</h2>
            <p className="mt-2">{project.summary}</p>
            <p className="mt-2 text-sm">
              <strong>Parts:</strong> {project.parts.join(", ")}
            </p>
            <Button
              className="mt-4"
              disabled={!ready}
              onClick={() => {
                setPhase("assemble");
                setDone([]);
              }}
            >
              Start building
            </Button>
          </section>
        )}
        {phase === "assemble" && (
          <section className="mt-5 rounded-xl border bg-card p-5">
            <p className="text-sm text-primary">{step} of 3 connections made</p>
            <h2 className="mt-2 text-xl font-semibold">
              {step < 3 ? "Wire it your way" : "Your build is connected"}
            </h2>
            <p className="mt-2">
              {step < 3
                ? "Make the connections in any order. Current flows only when the loop is complete."
                : "You’re ready to predict and test."}
            </p>
            {initial.kind === "lamp" && (
              <div className="mt-4 rounded-lg border p-3 text-sm">
                <p className="mb-2 font-semibold">Choose your components</p>
                <LampChoices
                  spec={initial}
                  settings={settings}
                  onChange={setSettings}
                  idPrefix="build"
                />
              </div>
            )}
            {step < 3 && (
              <div className="mt-4 rounded-lg bg-accent p-3 text-sm">
                <p className="font-semibold">Connections left to make</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {activityTray(initial.kind, done).map((label) => (
                    <Button
                      key={label}
                      variant="outline"
                      onClick={() => {
                        const result = activityPick(initial.kind, done, label);
                        setBuildNote(result);
                        if (result.ok) setDone([...done, result.index]);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {buildNote && (
              <p
                role="status"
                className={`mt-3 rounded-lg p-3 text-sm ${buildNote.ok ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}
              >
                {buildNote.message}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                disabled={step === 0}
                variant="outline"
                onClick={() => setDone(done.slice(0, -1))}
              >
                Undo last connection
              </Button>
              {step >= 3 && (
                <Button onClick={() => setPhase("experiment")}>Experiment with my build</Button>
              )}
              <Button variant="ghost" onClick={() => setDone([])}>
                Start over
              </Button>
            </div>
          </section>
        )}
        {phase === "experiment" && (
          <>
            <section className="mt-5 rounded-xl border bg-card p-5">
              <h2 className="text-xl font-semibold">Change one setting</h2>
              <p className="mt-2">{initial.question}</p>
              <fieldset disabled={moving || runs.length >= 2} className="mt-4 space-y-4">
                {initial.kind === "lamp" ? (
                  <>
                    <div>
                      <LampChoices
                        spec={initial}
                        settings={settings}
                        onChange={setSettings}
                        idPrefix="test"
                      />
                      {limited && (
                        <p className="mt-1 text-xs font-medium">
                          Allowed by your teacher: {resistorChoices(initial).join(", ")} Ω
                        </p>
                      )}
                    </div>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings.closed}
                        onChange={(e) => setSettings((s) => ({ ...s, closed: e.target.checked }))}
                      />
                      Switch closed
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings.connected}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, connected: e.target.checked }))
                        }
                      />
                      Return wire connected
                    </label>
                  </>
                ) : (
                  <>
                    <Label htmlFor="stop-distance">Stop distance: {settings.stopCm} cm</Label>
                    <input
                      id="stop-distance"
                      type="range"
                      min={stopRange(initial).min}
                      max={stopRange(initial).max}
                      step="10"
                      className="block w-full accent-primary"
                      value={settings.stopCm}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, stopCm: Number(e.target.value) }))
                      }
                    />
                    {limited && (
                      <p className="text-xs font-medium">
                        Allowed by your teacher: {stopRange(initial).min}–{stopRange(initial).max}{" "}
                        cm
                      </p>
                    )}
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings.sensor}
                        onChange={(e) => setSettings((s) => ({ ...s, sensor: e.target.checked }))}
                      />
                      Distance sensor connected
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings.connected}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, connected: e.target.checked }))
                        }
                      />
                      Powered drive connected
                    </label>
                  </>
                )}
              </fieldset>
              <p className="mt-4 text-sm text-muted-foreground">
                {runs.length === 0
                  ? "Test 1: try the starting settings."
                  : runs.length === 1
                    ? "Test 2: change just one setting and predict again."
                    : "Both tests are recorded. Compare before starting again."}
              </p>
            </section>
            <section className="mt-4 rounded-xl border bg-card p-5">
              <h2 className="text-xl font-semibold">Make a prediction</h2>
              <p className="mt-2">
                {initial.kind === "lamp"
                  ? "Will the LED light with these connections?"
                  : "Will the robot move and stop closer to the block?"}
              </p>
              <fieldset
                disabled={moving || runs.length >= 2}
                className="mt-3 flex flex-wrap gap-5"
                aria-label="Prediction"
              >
                {(["yes", "no", "unsure"] as const).map((value) => (
                  <label key={value} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="simple-prediction"
                      value={value}
                      checked={prediction === value}
                      onChange={() => setPrediction(value)}
                    />
                    {value === "yes" ? "Yes" : value === "no" ? "No" : "Not sure"}
                  </label>
                ))}
              </fieldset>
              <Button
                className="mt-4"
                disabled={!prediction || moving || runs.length >= 2}
                onClick={run}
              >
                {moving ? "Robot is moving…" : "Lock prediction and test"}
              </Button>
              {initial.kind === "robot" && (
                <div className="mt-4 rounded-lg border bg-accent p-3" aria-label="Robot live view">
                  <p className="font-mono text-sm" role="status">
                    Sensor: {settings.sensor ? `${gap.toFixed(0)} cm to the block` : "no reading"} ·
                    Controller:{" "}
                    {moving
                      ? "gap is bigger than the stop distance → keep driving"
                      : gap < 100
                        ? "gap reached the stop distance → stop"
                        : "waiting"}{" "}
                    · Motor: {moving ? "on" : "off"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={moving}
                      onClick={() => play(settings)}
                    >
                      Watch it drive (not recorded)
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={moving || !last}
                      onClick={() => last && play(last.settings)}
                    >
                      Replay last test
                    </Button>
                  </div>
                </div>
              )}
            </section>
            <section className="mt-5 rounded-xl border bg-card p-5" aria-label="Recorded results">
              <h2 className="text-xl font-semibold">Your two tests</h2>
              {!runs.length && (
                <p className="mt-2 text-muted-foreground">
                  Record your first test to see its result.
                </p>
              )}
              <div className="mt-3 space-y-3">
                {runs.map((trial, i) => {
                  const lamp = lampResult(trial.settings);
                  const robot = robotResult(trial.settings);
                  const actual = initial.kind === "lamp" ? lamp.lit : robot.travelCm > 0;
                  return (
                    <div key={i} className="rounded-lg border p-3">
                      <h3 className="font-semibold">Test {i + 1}</h3>
                      <p className="text-sm">
                        {initial.kind === "lamp"
                          ? `${trial.settings.resistance} Ω · ${lamp.currentMa.toFixed(2)} mA · ${lamp.status}`
                          : `${trial.settings.stopCm} cm setting · ${robot.gapCm} cm gap · ${robot.seconds.toFixed(1)} s · ${robot.status}`}
                      </p>
                      <p className="mt-1 text-sm">
                        Locked prediction:{" "}
                        {trial.prediction === "unsure" ? "Not sure" : trial.prediction}.{" "}
                        {trial.prediction === "unsure"
                          ? "Use this result to explain what happened."
                          : (trial.prediction === "yes") === actual
                            ? "Your prediction matched."
                            : "Your prediction did not match. What changed your thinking?"}
                      </p>
                    </div>
                  );
                })}
              </div>
              {moving && (
                <p role="status" className="mt-2">
                  Watch the robot move toward the block. These are the calculated final
                  measurements.
                </p>
              )}
              {comparison && (
                <p className="mt-4 font-semibold" role="status">
                  {comparison.text}{" "}
                  {comparison.fair && initial.kind === "lamp"
                    ? `Current changed from ${lampResult(runs[0]!.settings).currentMa.toFixed(2)} to ${lampResult(runs[1]!.settings).currentMa.toFixed(2)} mA.`
                    : comparison.fair
                      ? `Final gap changed from ${robotResult(runs[0]!.settings).gapCm} to ${robotResult(runs[1]!.settings).gapCm} cm.`
                      : ""}
                </p>
              )}
              {!!runs.length && (
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={moving}
                  onClick={() => {
                    setRuns([]);
                    setPrediction("");
                    setElapsed(0);
                  }}
                >
                  Start a new comparison
                </Button>
              )}
            </section>
            <section className="mt-4 rounded-xl border bg-card p-5">
              <Label htmlFor="simple-explanation">What changed, and why?</Label>
              <Textarea
                id="simple-explanation"
                className="mt-2"
                value={explanation}
                maxLength={500}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="I changed… The result was… I think this happened because…"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Saved in this browser tab only. Your explanation and tests are never put in lesson
                links.
              </p>
              {initial.kind === "lamp" && (
                <div className="mt-3">
                  <Button type="button" size="sm" variant="outline" onClick={exportLampNotebook}>
                    Export lab notebook
                  </Button>
                </div>
              )}
              <details className="mt-3">
                <summary className="cursor-pointer text-primary">Give me a hint</summary>
                <p className="mt-2 text-sm">
                  {initial.kind === "lamp"
                    ? "A complete loop lets current flow. With the same cell and LED, a larger resistor means less current and a dimmer LED."
                    : "The sensor measures the gap. The controller stops the motor when the gap reaches your setting. A larger setting stops the robot earlier. Missing sensor readings stop the robot at the start."}
                </p>
              </details>
            </section>
          </>
        )}
        {initial.kind === "lamp" && phase !== "preview" && (
          <section className="mt-5 rounded-xl border bg-accent p-4" aria-label="Learning companion">
            <h2 className="font-semibold">Think with your companion</h2>
            <ThoughtBox
              id="lamp-thought"
              question={initial.question}
              ideas={LAMP_IDEAS}
              explanation={LAMP_EXPLANATION}
            />
          </section>
        )}
        {initial.kind === "lamp" && (
          <section className="mt-5 rounded-xl border border-dashed bg-card p-5">
            <h2 className="text-xl font-semibold">Make it real</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              How to get the parts and wire them. General suggestions, not checked for safety: use
              only AA cells, never mains power.
            </p>
            <div className="mt-3 flex flex-wrap items-start gap-4 sm:flex-nowrap">
              <LampDrawing />
              <ul className="min-w-0 list-disc space-y-1 pl-5 text-sm">
                <li>
                  <strong>Cell:</strong> two AA cells in a holder with wire leads (3 V).
                </li>
                <li>
                  <strong>LED:</strong> a 5 mm {LED_TYPES[settings.led ?? "red"].name.toLowerCase()}
                  . The longer leg is positive (+).
                </li>
                <li>
                  <strong>Resistor:</strong> {settings.resistance} Ω, ¼ W. Colour bands:{" "}
                  {settings.resistance === 100
                    ? "brown, black, brown"
                    : settings.resistance === 220
                      ? "red, red, brown"
                      : "yellow, violet, brown"}
                  .
                </li>
                <li>
                  <strong>Switch:</strong> a small slide switch, or two paper fasteners and a paper
                  clip on card.
                </li>
                <li>
                  <strong>Wires:</strong> three 15 cm jumper wires or crocodile-clip leads.
                </li>
              </ul>
            </div>
            <div className="mt-4 rounded-lg border bg-background p-3">
              <Label htmlFor="real-lamp-ma">
                Compare with your real circuit (optional, mA)
              </Label>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Input
                  id="real-lamp-ma"
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="e.g. 4.2"
                  className="max-w-40 bg-card"
                  value={measuredMa}
                  onChange={(e) => setMeasuredMa(e.target.value)}
                />
                <span className="text-xs text-muted-foreground">
                  Measure in series with a multimeter set to mA under teacher supervision. Model
                  expects {lampResult(settings).currentMa.toFixed(2)} mA for current settings.
                </span>
              </div>
              {realLampCheck && (
                <p role="status" className="mt-2 rounded-md bg-accent p-2.5 text-sm">
                  {realLampCheck}
                </p>
              )}
            </div>
          </section>
        )}
        <details className="mt-5 rounded-xl border bg-card p-4">
          <summary className="cursor-pointer font-semibold">Teacher lesson setup</summary>
          <TeacherActivity initial={initial} />
        </details>
        <details className="mt-4 text-sm text-muted-foreground">
          <summary className="cursor-pointer">What this model assumes</summary>
          <p className="mt-2">
            {initial.kind === "lamp"
              ? "Ideal 3 V cell and a fixed forward voltage for the chosen LED (typical values: red 2.0 V, green 2.2 V, blue 3.0 V). Current = (3 V − LED voltage) / resistance. LED polarity is fixed correctly. Brightness is a current proxy, not measured light output. No heating or battery drain is modeled."
              : "Straight-line motion at 20 cm/s, starting 100 cm from the block. Ideal distance sensor, exact readings and instant stopping. No turns, braking distance or sensor noise. A missing sensor or drive stops the robot at the start."}{" "}
            This is a virtual learning activity, not a verified physical build.
          </p>
        </details>
      </div>
    </main>
  );
}
