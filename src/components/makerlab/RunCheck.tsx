import { useId, useState } from "react";
import { Check, CircleHelp, Info, Lightbulb, Printer, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BuildSpec, KitDesign, KitTrial } from "@/lib/kit";
import { buildSheet, buildSheetHtml } from "@/lib/build-sheet";
import { modelNotes, realComparison, runCheck, type WorkshopStep } from "@/lib/reflection";

/** Closes the predict → test loop: guess vs. result, then questions (no answers). */
export function RunCheck({
  last,
  previous,
}: {
  last?: KitTrial | undefined;
  previous?: KitTrial | undefined;
}) {
  if (!last) return null;
  const check = runCheck(last, previous);
  const tone =
    check.matched === false
      ? "border-warning/40 bg-warning-soft"
      : check.matched
        ? "border-success/40 bg-success-soft"
        : "bg-muted";
  return (
    <section
      className={`rounded-xl border p-5 ${tone}`}
      aria-live="polite"
      data-testid="run-check"
      data-matched={String(check.matched)}
    >
      <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
        Check your guess · run #{last.id}
      </p>
      <h2 className="mt-1 flex items-center gap-2 text-xl font-semibold">
        <Lightbulb className="size-5 text-primary" aria-hidden /> {check.headline}
      </h2>
      <p className="mt-1 text-sm">
        <strong>Result:</strong> {check.outcome}.
      </p>
      <ul className="mt-3 space-y-2 text-sm">
        {check.questions.map((q) => (
          <li key={q} className="flex gap-2">
            <CircleHelp className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>{q}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Plain-language list of what the virtual test includes and leaves out. */
export function ModelNotes({ build }: { build: KitDesign }) {
  const notes = modelNotes(build);
  return (
    <details className="rounded-xl border bg-card p-5" data-testid="model-notes">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold">
        <Info className="size-5 text-primary" aria-hidden /> What does this test include and leave
        out?
      </summary>
      <p className="mt-2 text-sm text-muted-foreground">
        This is a simplified model for comparing designs. It is not a measurement of a real build.
        Real results will be different.
      </p>
      <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <h3 className="font-medium">Included</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {notes.models.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-medium">Left out</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {notes.ignores.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}

/** After a supervised real build: enter one measurement and compare it with the model. */
export function RealCompare({ build, rocket }: { build: KitDesign; rocket: boolean }) {
  const id = useId();
  const [value, setValue] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const result = shown === null ? null : realComparison(build, shown);
  const label = rocket
    ? "Highest point you measured (metres)"
    : "Time to cross the track (seconds)";
  return (
    <div className="mt-5 border-t pt-4" data-testid="real-compare">
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <Ruler className="size-5 text-primary" aria-hidden /> After your real test: compare with the
        simulation
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Build the same design with your teacher, measure it, then enter what you measured. Real
        results are expected to differ; the interesting part is explaining why.
      </p>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setShown(Number(value));
        }}
      >
        <div className="grid gap-1">
          <Label htmlFor={id}>{label}</Label>
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            className="w-48"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={!(Number(value) > 0)}>
          Compare
        </Button>
      </form>
      {shown !== null && !result && (
        <p className="mt-3 text-sm text-warning" role="status">
          Finish a working design in the virtual test first, then compare.
        </p>
      )}
      {result && (
        <div className="mt-3 rounded-lg bg-muted p-3 text-sm" role="status">
          <p className="font-mono">
            Simulation: {result.simulated.toFixed(2)} {result.unit} · Your measurement:{" "}
            {result.measured.toFixed(2)} {result.unit}
          </p>
          <p className="mt-1 font-medium">{result.summary}</p>
          <ul className="mt-2 space-y-1">
            {result.questions.map((q) => (
              <li key={q} className="flex gap-2">
                <CircleHelp className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span>{q}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A compact "where am I" strip for the student path. */
export function StepGuide({ steps }: { steps: WorkshopStep[] }) {
  const current = steps.find((s) => s.state === "current");
  return (
    <nav aria-label="Your project steps" className="mt-4" data-testid="step-guide">
      <ol className="flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <li
            key={s.key}
            aria-current={s.state === "current" ? "step" : undefined}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
              s.state === "done"
                ? "border-success/40 bg-success-soft text-success"
                : s.state === "current"
                  ? "border-primary bg-accent font-semibold"
                  : "text-muted-foreground"
            }`}
          >
            {s.state === "done" ? (
              <Check className="size-3.5" aria-label="done" />
            ) : (
              <span className="font-mono text-xs">{i + 1}</span>
            )}
            {s.label}
          </li>
        ))}
      </ol>
      {current && (
        <p className="mt-2 text-sm text-muted-foreground">
          <strong className="text-foreground">Next:</strong> {current.hint}
        </p>
      )}
    </nav>
  );
}

/** Prints a one-page build sheet (parts, prediction, measurement table, safety) for the real build. */
export function PrintBuildSheet({ spec }: { spec: BuildSpec }) {
  const print = () => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    frame.srcdoc = buildSheetHtml(buildSheet(spec));
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => frame.remove(), 1000);
    };
    document.body.appendChild(frame);
  };
  return (
    <Button variant="outline" className="mt-3" onClick={print} data-testid="print-build-sheet">
      <Printer aria-hidden /> Print my build sheet
    </Button>
  );
}
