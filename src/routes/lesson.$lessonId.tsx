import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  Check,
  Lightbulb,
  Play,
  RotateCcw,
  Scale,
  Sparkles,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RunStage, type Lane } from "@/components/makerlab/RunStage";
import { Scene, usePrefersReducedMotion } from "@/components/makerlab/Scene";
import {
  MAX_FORCE_N,
  MIN_FORCE_N,
  compareDesigns,
  comparisonHint,
  describeDesign,
  finishTimeOf,
  guidedDesign,
  massOf,
  meetsDeadline,
  minimumForceEvidence,
  nextStepHint,
  predictionCorrect,
  rateNextTest,
  type Prediction,
  type Trial,
} from "@/lib/physics";
import { COACH_ASKS_MAX, COACH_TEXT_MAX, type CoachResult } from "@/lib/coach";
import { explainTransmission } from "@/lib/coach.functions";
import {
  ACTIVITIES,
  PAIRS,
  pairOf,
  scoreActivity,
  speedAfter1s,
  type Faster,
  type PairId,
} from "@/lib/quiz";
import { LESSON_ID, emptySession, useLessonSession, type Session, type Stage } from "@/lib/session";

export const Route = createFileRoute("/lesson/$lessonId")({
  head: () => ({
    meta: [
      { title: "The parcel car — Science Simulator" },
      {
        name: "description",
        content:
          "Build a parcel car in 3D, test it, and prove the lowest push that delivers on time.",
      },
      { property: "og:title", content: "The parcel car — Science Simulator" },
      {
        property: "og:description",
        content:
          "Build a parcel car in 3D, test it, and prove the lowest push that delivers on time.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Lesson,
});

type Update = (fn: (s: Session) => Session) => void;

const STAGES: { id: Stage; label: string }[] = [
  { id: "pre", label: "Warm-up" },
  { id: "assemble", label: "Build" },
  { id: "bench", label: "Experiment" },
  { id: "claim", label: "Explain" },
  { id: "post", label: "Check" },
  { id: "done", label: "Done" },
];

function Lesson() {
  const { lessonId } = Route.useParams();
  const { session, update, ready } = useLessonSession();

  if (lessonId !== LESSON_ID) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold">This lesson isn't available</h1>
        <p className="mt-2 text-muted-foreground">
          The pilot has one reviewed lesson: the parcel car.
        </p>
        <Button asChild className="mt-6">
          <Link to="/lesson/$lessonId" params={{ lessonId: LESSON_ID }}>
            Open the parcel car
          </Link>
        </Button>
      </main>
    );
  }

  const current = STAGES.findIndex((s) => s.id === session.stage);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex flex-wrap items-center gap-1 text-sm">
          {STAGES.map((s, i) => (
            <li
              key={s.id}
              aria-current={i === current ? "step" : undefined}
              className={`rounded-full px-3 py-1 ${
                i === current
                  ? "bg-primary text-primary-foreground"
                  : i < current
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground"
              }`}
            >
              {i + 1}. {s.label}
            </li>
          ))}
        </ol>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (window.confirm("Clear all your work in this tab and start again?"))
              update(() => emptySession());
          }}
        >
          <RotateCcw /> Reset my work
        </Button>
      </div>

      {!ready ? (
        <p className="mt-10 text-muted-foreground">Loading your work…</p>
      ) : session.stage === "pre" || session.stage === "post" ? (
        <QuizStage key={session.stage} when={session.stage} update={update} />
      ) : session.stage === "assemble" ? (
        <Assemble session={session} update={update} />
      ) : session.stage === "bench" ? (
        <Bench session={session} update={update} />
      ) : session.stage === "claim" ? (
        <ClaimStage session={session} update={update} />
      ) : (
        <Done session={session} update={update} />
      )}
    </main>
  );
}

function QuizStage({ when, update }: { when: "pre" | "post"; update: Update }) {
  const { noun, plural, vehicles } = ACTIVITIES[when];
  const [pair, setPair] = useState<PairId | "">("");
  const [faster, setFaster] = useState<Faster | "">("");
  const [locked, setLocked] = useState(false);
  const [reason, setReason] = useState("");
  const chosen = pair ? pairOf(when, pair) : null;
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
  const choice =
    "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 font-normal has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent has-data-disabled:cursor-default";

  const save = () => {
    if (!pair || !faster) return;
    const answer = { pair, faster, reason: reason.trim() };
    update((s) =>
      when === "pre"
        ? { ...s, stage: "assemble", quiz: { ...s.quiz, pre: answer } }
        : { ...s, stage: "done", quiz: { ...s.quiz, post: answer } },
    );
  };

  return (
    <section className="mx-auto mt-6 max-w-3xl">
      <h1 className="text-3xl font-bold">
        {when === "pre" ? "Before you start: three sleds" : "One more: three carts"}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {when === "pre"
          ? "Do this one on your own, without hints. Pick what you think right now."
          : "Do this one on your own, without hints. It's like the sleds at the start, with new numbers."}{" "}
        Each {noun} starts from rest on level ground and gets a steady push.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {vehicles.map((v) => (
          <div
            key={v.name}
            data-testid={`vehicle-${v.name}`}
            className={`rounded-xl border bg-card p-4 ${chosen?.some((c) => c.name === v.name) ? "border-primary shadow-sm" : ""}`}
          >
            <p className="font-semibold capitalize">
              {noun} {v.name}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 text-sm">
              <dt className="text-muted-foreground">Mass</dt>
              <dd className="font-mono">{v.kg} kg</dd>
              <dt className="text-muted-foreground">Push</dt>
              <dd className="font-mono">{v.force} N</dd>
              {locked && (
                <>
                  <dt className="text-muted-foreground">Speed at 1 s</dt>
                  <dd className="font-mono font-semibold text-primary">{speedAfter1s(v)} m/s</dd>
                </>
              )}
            </dl>
          </div>
        ))}
      </div>

      <fieldset className="mt-4 rounded-xl border bg-card p-5">
        <legend className="float-left mb-3 w-full text-base font-medium">
          1. You want to find out what mass does. Which two {plural} make a fair test?
        </legend>
        <RadioGroup
          className="clear-both grid gap-2 sm:grid-cols-3"
          value={pair}
          disabled={locked}
          onValueChange={(v) => {
            setPair(v as PairId);
            setFaster("");
          }}
        >
          {PAIRS.map((p) => (
            <Label key={p} htmlFor={`pair-${p}`} className={choice}>
              <RadioGroupItem id={`pair-${p}`} value={p} />
              {p[0]} and {p[1]}
            </Label>
          ))}
        </RadioGroup>
      </fieldset>

      {chosen && (
        <fieldset className="mt-4 rounded-xl border bg-card p-5">
          <legend className="float-left mb-3 w-full text-base font-medium">
            2. Of {noun} {chosen[0].name} and {noun} {chosen[1].name}, which gains speed faster?
          </legend>
          <RadioGroup
            className="clear-both grid gap-2 sm:grid-cols-2"
            value={faster}
            disabled={locked}
            onValueChange={(v) => setFaster(v as Faster)}
          >
            {(
              [
                [chosen[0].name, `${Noun} ${chosen[0].name}`],
                [chosen[1].name, `${Noun} ${chosen[1].name}`],
                ["same", "They gain speed equally fast"],
                ["unsure", "I'm not sure"],
              ] as const
            ).map(([value, text]) => (
              <Label key={value} htmlFor={`faster-${value}`} className={choice}>
                <RadioGroupItem id={`faster-${value}`} value={value} />
                {text}
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
      )}

      {!locked ? (
        <Button
          size="lg"
          className="mt-5"
          disabled={!pair || !faster}
          onClick={() => setLocked(true)}
        >
          Lock my answers and show the speeds
        </Button>
      ) : (
        <div className="mt-4 rounded-xl border bg-card p-5">
          <Label htmlFor="quiz-reason" className="text-base">
            3. The speeds after 1 second are now on the cards above. What do they tell you, and why?
          </Label>
          <Textarea
            id="quiz-reason"
            className="mt-2 min-h-24 bg-background"
            maxLength={400}
            placeholder="Use the numbers on the cards in your answer."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button size="lg" className="mt-4" disabled={reason.trim().length < 10} onClick={save}>
            {when === "pre" ? "Start building" : "Finish"} <ArrowRight />
          </Button>
        </div>
      )}
    </section>
  );
}

const STEPS = [
  {
    action: "Attach the wheels",
    title: "Wheels onto the chassis",
    does: "Wheels let the chassis roll instead of scraping along the ground.",
  },
  {
    action: "Connect battery to motor",
    title: "Battery to motor",
    does: "The battery powers the motor. Together they are the drive: the part that pushes.",
  },
  {
    action: "Mount the drive",
    title: "Drive onto the rolling chassis",
    does: "The drive now rides on the car, but the motor isn't turning the wheels yet.",
  },
  {
    action: "Connect the gears",
    title: "Gears from motor to rear axle",
    does: "The motor's small gear turns the big gear on the rear axle. That is the transmission: it carries the motor's turning to the wheels, so the car is pushed forward.",
  },
] as const;

function Assemble({ session, update }: { session: Session; update: Update }) {
  const [explode, setExplode] = useState(false);
  const [labels, setLabels] = useState(true);
  const reduced = usePrefersReducedMotion();
  const built = session.built;
  const step = STEPS[built];

  return (
    <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        <div className="relative h-72 overflow-hidden rounded-xl border sm:h-[30rem]">
          <Scene mode="assemble" built={built} explode={explode} labels={labels} still={reduced} />
          <p className="pointer-events-none absolute bottom-2 right-3 text-xs text-muted-foreground">
            Drag to look around
          </p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2">
            <Switch id="explode" checked={explode} onCheckedChange={setExplode} />
            <Label htmlFor="explode">Pull the parts apart</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="labels" checked={labels} onCheckedChange={setLabels} />
            <Label htmlFor="labels">Show labels</Label>
          </div>
        </div>
      </div>

      <div>
        <h1 className="text-3xl font-bold">Build the parcel car</h1>
        <p className="mt-2 text-muted-foreground">
          Four connections. Each one adds something the car needs.
        </p>
        <ol className="mt-5 space-y-2">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className={`rounded-xl border p-4 ${i === built ? "border-primary bg-card shadow-sm" : "bg-card/60"}`}
            >
              <div className="flex items-center gap-2 font-medium">
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-xs ${
                    i < built
                      ? "bg-success text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {i < built ? <Check className="size-3.5" /> : i + 1}
                </span>
                {s.title}
              </div>
              {i <= built && <p className="mt-1.5 pl-8 text-sm text-muted-foreground">{s.does}</p>}
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap gap-2">
          {step ? (
            <Button size="lg" onClick={() => update((s) => ({ ...s, built: s.built + 1 }))}>
              {step.action}
            </Button>
          ) : (
            <Button size="lg" onClick={() => update((s) => ({ ...s, stage: "bench" }))}>
              Take it to the track <ArrowRight />
            </Button>
          )}
          <Button
            size="lg"
            variant="outline"
            disabled={built === 0}
            onClick={() => update((s) => ({ ...s, built: Math.max(0, s.built - 1) }))}
          >
            <Undo2 /> Undo
          </Button>
        </div>
        {!step && <p className="mt-3 text-sm text-success">The car is complete. It weighs 2 kg.</p>}
      </div>
    </section>
  );
}

function Verdict({ a, b }: { a: Trial; b: Trial }) {
  const { changed, verdict } = compareDesigns(a, b);
  if (verdict === "fair") {
    const what =
      changed[0] === "force"
        ? `only the push changed (${a.force} N → ${b.force} N)`
        : `only the load changed (${massOf(a)} kg → ${massOf(b)} kg)`;
    return (
      <div
        className="flex gap-2 rounded-lg bg-success-soft p-3 text-sm text-success"
        data-testid="verdict"
        data-verdict="fair"
      >
        <Scale className="mt-0.5 size-4 shrink-0" />
        <p>
          <strong>Fair test:</strong> {what}. Any difference comes from that one change.
        </p>
      </div>
    );
  }
  if (verdict === "unfair") {
    return (
      <div
        className="flex gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning"
        data-testid="verdict"
        data-verdict="unfair"
      >
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
        <p>
          <strong>Not a fair test:</strong> the load and the push both changed, so you can't tell
          which one made the difference.
        </p>
      </div>
    );
  }
  return (
    <div
      className="flex gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground"
      data-testid="verdict"
      data-verdict="same"
    >
      <Scale className="mt-0.5 size-4 shrink-0" />
      <p>
        <strong>Same design:</strong> nothing changed between these runs, so there's nothing to
        compare.
      </p>
    </div>
  );
}

function RunPicker({
  label,
  value,
  trials,
  onChange,
}: {
  label: string;
  value: number;
  trials: Trial[];
  onChange: (id: number) => void;
}) {
  return (
    <div className="min-w-0 flex-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger aria-label={label} className="mt-1 w-full bg-card">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {trials.map((t) => (
            <SelectItem key={t.id} value={String(t.id)}>
              #{t.id} · {describeDesign(t)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Bench({ session, update }: { session: Session; update: Update }) {
  const trials = session.trials;
  const last = trials[trials.length - 1];
  const [loaded, setLoaded] = useState(last?.loaded ?? false);
  const [force, setForce] = useState(last?.force ?? 4);
  const [prediction, setPrediction] = useState<Prediction | "">("");
  const [playKey, setPlayKey] = useState(0);
  const [pick, setPick] = useState<{ a: number; b: number } | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const find = (id: number | undefined) => trials.find((t) => t.id === id);
  const prev = trials[trials.length - 2];
  const a = find(pick?.a) ?? prev ?? last;
  const b = find(pick?.b) ?? last;
  const lanes = useMemo<Lane[]>(() => {
    if (!a || !b) return [];
    return a.id === b.id
      ? [{ label: "A", trial: a }]
      : [
          { label: "A", trial: a },
          { label: "B", trial: b },
        ];
  }, [a, b]);

  // The lesson sets the first two runs; after that the learner's own controls apply.
  const guided = guidedDesign(trials);
  const draft = guided ?? { loaded, force };
  const sinceLast = last ? compareDesigns(last, draft) : null;
  const evidence = minimumForceEvidence(trials);

  const run = () => {
    if (!prediction) return;
    const id = (last?.id ?? 0) + 1;
    update((s) => ({ ...s, trials: [...s.trials, { id, ...draft, prediction }] }));
    setLoaded(draft.loaded);
    setForce(draft.force);
    setPick(last ? { a: last.id, b: id } : null);
    setPrediction("");
    setHint(null);
    setPlayKey((k) => k + 1);
  };

  const showHint = (text: string) => {
    setHint(text);
    update((s) => (s.hints.includes(text) ? s : { ...s, hints: [...s.hints, text] }));
  };

  return (
    <section className="mt-5 space-y-5">
      <div className="rounded-xl border bg-card p-4">
        <p className="font-mono text-xs uppercase tracking-widest text-primary">Your mission</p>
        <h1 className="mt-1 text-xl font-semibold sm:text-2xl">
          Find the lowest push that carries the 2 kg parcel across 10 m in 4 seconds or less.
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          To prove it's the lowest, you also need to show that one newton less is not enough.
        </p>
      </div>

      <RunStage lanes={lanes} playKey={playKey} />

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Set up run #{(last?.id ?? 0) + 1}</h2>
          {guided && (
            <p
              className="mt-3 rounded-lg bg-accent p-3 text-sm text-accent-foreground"
              data-testid="guided"
            >
              {trials.length === 0
                ? `This run is set for you: the empty car at ${guided.force} N. It's the run you'll compare everything else against.`
                : `This run is set for you too: the same ${guided.force} N push, now with the parcel. Only one thing changes, so it's a fair test. After this, you choose.`}
            </p>
          )}

          <div className="mt-4 flex items-center justify-between gap-3">
            <Label htmlFor="parcel" className="text-base">
              Parcel on the car <span className="text-muted-foreground">(adds 2 kg)</span>
            </Label>
            <Switch
              id="parcel"
              checked={draft.loaded}
              disabled={!!guided}
              onCheckedChange={setLoaded}
            />
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <Label className="text-base">Push from the drive</Label>
              <span className="font-mono text-lg font-semibold" data-testid="force-value">
                {draft.force} N
              </span>
            </div>
            <Slider
              className="mt-3"
              aria-label="Push in newtons"
              min={MIN_FORCE_N}
              max={MAX_FORCE_N}
              step={1}
              value={[draft.force]}
              disabled={!!guided}
              onValueChange={(v) => setForce(v[0] ?? force)}
            />
            <div className="mt-3 flex gap-2">
              {[4, 5].map((n) => (
                <Button
                  key={n}
                  size="sm"
                  variant={draft.force === n ? "default" : "outline"}
                  disabled={!!guided}
                  onClick={() => setForce(n)}
                >
                  {n} N drive
                </Button>
              ))}
            </div>
          </div>

          {sinceLast && !guided && (
            <p
              data-testid="since-last"
              className={`mt-4 rounded-lg p-3 text-sm ${
                sinceLast.verdict === "fair"
                  ? "bg-success-soft text-success"
                  : sinceLast.verdict === "unfair"
                    ? "bg-warning-soft text-warning"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {sinceLast.verdict === "fair" &&
                `One change since run #${last?.id}: the ${sinceLast.changed[0] === "force" ? "push" : "load"}. This will be a fair test.`}
              {sinceLast.verdict === "unfair" &&
                `Two changes since run #${last?.id}: the load and the push. You won't be able to tell which one mattered.`}
              {sinceLast.verdict === "same" &&
                `Same design as run #${last?.id}. Change one thing to learn something new.`}
            </p>
          )}

          <fieldset className="mt-5">
            <legend className="text-base font-medium">
              Your guess: will it arrive within 4 seconds?
            </legend>
            <RadioGroup
              className="mt-2 flex flex-wrap gap-2"
              value={prediction}
              onValueChange={(v) => setPrediction(v as Prediction)}
            >
              {(
                [
                  ["yes", "Yes, on time"],
                  ["no", "No, too late"],
                  ["unsure", "Not sure"],
                ] as const
              ).map(([value, text]) => (
                <Label
                  key={value}
                  htmlFor={`guess-${value}`}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent"
                >
                  <RadioGroupItem id={`guess-${value}`} value={value} />
                  {text}
                </Label>
              ))}
            </RadioGroup>
          </fieldset>

          <Button size="lg" className="mt-5 w-full" disabled={!prediction} onClick={run}>
            <Play /> {prediction ? "Lock my guess and run" : "Make a guess to run"}
          </Button>
          <p className="mt-3 text-xs text-muted-foreground">
            This model uses a steady push on a level track. It leaves out friction and how real
            motors behave.
          </p>
        </div>

        <div className="space-y-5">
          <div className="rounded-xl border bg-card p-5">
            <h2 className="text-lg font-semibold">Compare two runs</h2>
            {a && b && trials.length >= 2 ? (
              <>
                <div className="mt-3 flex gap-3">
                  <RunPicker
                    label="Run A"
                    value={a.id}
                    trials={trials}
                    onChange={(id) => setPick({ a: id, b: b.id })}
                  />
                  <RunPicker
                    label="Run B"
                    value={b.id}
                    trials={trials}
                    onChange={(id) => setPick({ a: a.id, b: id })}
                  />
                </div>
                <div className="mt-3">
                  <Verdict a={a} b={b} />
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                After two runs you can put them side by side here.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {a && b && trials.length >= 2 && (
                <Button size="sm" variant="outline" onClick={() => showHint(comparisonHint(a, b))}>
                  <Lightbulb /> Hint about these runs
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => showHint(nextStepHint(trials))}>
                <Lightbulb /> What should I try next?
              </Button>
            </div>
            {hint && (
              <p className="mt-3 rounded-lg border border-dashed p-3 text-sm" data-testid="hint">
                <span className="mr-2 rounded bg-accent px-1.5 py-0.5 font-mono text-[11px] text-accent-foreground">
                  Built-in hint
                </span>
                {hint}
              </p>
            )}
          </div>

          <AiCoach
            session={session}
            update={update}
            onSetUp={(d) => {
              setLoaded(d.loaded);
              setForce(d.force);
            }}
          />

          <div className="rounded-xl border bg-card p-5">
            <h2 className="text-lg font-semibold">Your runs</h2>
            {trials.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Nothing yet. Every run is saved here with your guess.
              </p>
            ) : (
              <TrialTable trials={trials} />
            )}
            {evidence && (
              <p
                className="mt-3 rounded-lg bg-success-soft p-3 text-sm text-success"
                data-testid="evidence-ready"
              >
                You have the proof: with the parcel, {evidence.fail.force} N is late and{" "}
                {evidence.pass.force} N is on time.
              </p>
            )}
            <Button
              className="mt-4 w-full"
              variant={evidence ? "default" : "outline"}
              disabled={trials.length < 2}
              onClick={() => update((s) => ({ ...s, stage: "claim" }))}
            >
              Write my claim <ArrowRight />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function AiCoach({
  session,
  update,
  onSetUp,
}: {
  session: Session;
  update: Update;
  onSetUp: (d: { loaded: boolean; force: number }) => void;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<CoachResult | null>(null);
  const ask = useServerFn(explainTransmission);
  const used = session.aiAsks ?? 0;
  const left = COACH_ASKS_MAX - used;
  const trials = session.trials;

  const mutation = useMutation({
    mutationFn: () => ask({ data: { description: text, trials } }),
    onSuccess: (r) => {
      setResult(r);
      if (!r.ok) return;
      const note = `AI coach suggested: ${r.next.loaded ? "parcel on" : "no parcel"}, ${r.next.force} N. ${r.next.reason}`;
      update((s) => ({ ...s, aiAsks: (s.aiAsks ?? 0) + 1, hints: [...s.hints, note] }));
    },
    onError: () =>
      setResult({
        ok: false,
        message: "The AI coach isn't available right now. Use a built-in hint instead.",
      }),
  });

  const rating = result?.ok ? rateNextTest(trials, result.next) : null;
  const canAsk = trials.length > 0 && left > 0 && text.trim().length >= 5 && !mutation.isPending;

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Sparkles className="size-4 text-primary" /> Ask the AI coach about the gears
        </h2>
        <span className="shrink-0 font-mono text-xs text-muted-foreground">
          {Math.max(left, 0)} left
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Describe how the motor, gears and wheels are connected, and what happened in your runs. The
        coach explains what the gears did and suggests a next test.
      </p>
      <Label htmlFor="coach-text" className="sr-only">
        Describe your gear setup and results
      </Label>
      <Textarea
        id="coach-text"
        className="mt-3 min-h-24 bg-background"
        maxLength={COACH_TEXT_MAX}
        placeholder="The small gear on the motor turns the big gear on the back axle. With the parcel on at 4 N my car was…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Button className="mt-3" disabled={!canAsk} onClick={() => mutation.mutate()}>
        <Sparkles /> {mutation.isPending ? "The coach is thinking…" : "Ask the coach"}
      </Button>
      {trials.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Do at least one run first.</p>
      )}
      {trials.length > 0 && left <= 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          You've used all your AI coach questions. Built-in hints still work.
        </p>
      )}

      {result && !result.ok && (
        <p className="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning" role="alert">
          {result.message}
        </p>
      )}
      {result?.ok && (
        <div
          className="mt-3 space-y-3 rounded-lg border border-dashed p-3 text-sm"
          data-testid="ai-coach-reply"
        >
          <p>
            <span className="mr-2 rounded bg-primary px-1.5 py-0.5 font-mono text-[11px] text-primary-foreground">
              AI coach
            </span>
            {result.explanation}
          </p>
          <div className="rounded-lg bg-accent p-3 text-accent-foreground">
            <p className="font-medium">
              Next test: {result.next.loaded ? "parcel on" : "no parcel"}, {result.next.force} N
            </p>
            <p className="mt-1">{result.next.reason}</p>
            <p className="mt-2 text-xs">
              {rating?.repeat
                ? "Checked: this repeats a run you've already done."
                : rating?.fairWith
                  ? `Checked: this is a fair test against run #${rating.fairWith.id}.`
                  : "Checked: this changes two things from every run you've done, so it won't be a fair test."}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-2 bg-card"
              onClick={() => onSetUp(result.next)}
            >
              Set up this test
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Written by AI from your saved runs. It can be wrong, so check it against your own
            results.
          </p>
        </div>
      )}
    </div>
  );
}

function TrialTable({ trials }: { trials: Trial[] }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="py-1.5 pr-3 font-medium">#</th>
            <th className="py-1.5 pr-3 font-medium">Design</th>
            <th className="py-1.5 pr-3 font-medium">Guess</th>
            <th className="py-1.5 pr-3 font-medium">Time</th>
            <th className="py-1.5 font-medium">Result</th>
          </tr>
        </thead>
        <tbody>
          {trials.map((t) => {
            const right = predictionCorrect(t);
            return (
              <tr key={t.id} className="border-b last:border-0">
                <td className="py-1.5 pr-3 font-mono">{t.id}</td>
                <td className="py-1.5 pr-3">{describeDesign(t)}</td>
                <td className="py-1.5 pr-3">
                  {t.prediction === "yes" ? "On time" : t.prediction === "no" ? "Late" : "Not sure"}
                  {right === false && <span className="ml-1.5 text-warning">· surprise</span>}
                </td>
                <td className="py-1.5 pr-3 font-mono">{finishTimeOf(t).toFixed(2)} s</td>
                <td className={`py-1.5 ${meetsDeadline(t) ? "text-success" : "text-destructive"}`}>
                  {meetsDeadline(t) ? "On time" : "Late"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ClaimStage({ session, update }: { session: Session; update: Update }) {
  const trials = session.trials;
  const evidence = minimumForceEvidence(trials);
  const first = trials[0];
  const lastTrial = trials[trials.length - 1];
  const [aId, setA] = useState(session.claim?.a ?? evidence?.fail.id ?? first?.id ?? 0);
  const [bId, setB] = useState(session.claim?.b ?? evidence?.pass.id ?? lastTrial?.id ?? 0);
  const [text, setText] = useState(session.claim?.text ?? "");
  const a = trials.find((t) => t.id === aId);
  const b = trials.find((t) => t.id === bId);

  return (
    <section className="mx-auto mt-6 max-w-3xl">
      <h1 className="text-3xl font-bold">Explain what you found</h1>
      <p className="mt-2 text-muted-foreground">
        Pick the two runs that back up your answer, then write your claim in your own words.
      </p>

      <div className="mt-5 rounded-xl border bg-card p-5">
        <div className="flex gap-3">
          <RunPicker label="First run" value={aId} trials={trials} onChange={setA} />
          <RunPicker label="Second run" value={bId} trials={trials} onChange={setB} />
        </div>
        {a && b && (
          <div className="mt-3 space-y-3">
            <Verdict a={a} b={b} />
            <TrialTable trials={a.id === b.id ? [a] : [a, b]} />
          </div>
        )}
        {!evidence && (
          <p className="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning">
            Your runs don't prove a lowest push yet. You need a run with the parcel that's on time,
            and one newton less that's late.
          </p>
        )}

        <Label htmlFor="claim" className="mt-5 block text-base">
          My claim
        </Label>
        <Textarea
          id="claim"
          className="mt-2 min-h-32 bg-background"
          placeholder="The lowest push that works is … because in run # … and in run # …"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => update((s) => ({ ...s, stage: "bench" }))}>
            Back to the track
          </Button>
          <Button
            disabled={text.trim().length < 10 || !a || !b}
            onClick={() =>
              update((s) => ({
                ...s,
                stage: s.quiz?.post ? "done" : "post",
                claim: { a: aId, b: bId, text: text.trim() },
              }))
            }
          >
            Save my claim <ArrowRight />
          </Button>
        </div>
      </div>
    </section>
  );
}

function Done({ session, update }: { session: Session; update: Update }) {
  const before = scoreActivity("pre", session.quiz?.pre);
  const after = scoreActivity("post", session.quiz?.post);
  return (
    <section className="mx-auto mt-10 max-w-2xl text-center">
      <h1 className="text-3xl font-bold">Nice work. Your experiment is saved.</h1>
      <p className="mt-3 text-muted-foreground">
        You ran {session.trials.length} tests and wrote a claim.
      </p>
      <blockquote className="mt-6 rounded-xl border bg-card p-5 text-left">
        “{session.claim?.text}”
      </blockquote>
      {after !== null && (
        <p className="mt-4 font-mono text-sm" data-testid="quiz-result">
          Fair-test activity: {before === null ? "" : `${before.points} of 2 before, `}
          {after.points} of 2 after.
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={() => update((s) => ({ ...s, stage: "claim" }))}>
          Edit my claim
        </Button>
      </div>
    </section>
  );
}
