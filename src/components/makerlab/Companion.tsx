import { useEffect, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  checkThought,
  reviewedCompanion,
  type CompanionReply,
  type KeyIdea,
} from "@/lib/companion";
import { askWorkshopCompanion } from "@/lib/companion.functions";
import { COACH_ASKS_MAX } from "@/lib/coach";
import type { KitDesign, KitTrial, PartId } from "@/lib/kit";

export function Companion({
  build,
  step,
  selected,
  runs,
  guidance,
}: {
  build: KitDesign;
  step: number;
  selected: PartId | null;
  runs: KitTrial[];
  guidance: "off" | "standard" | "more";
}) {
  const reviewed = reviewedCompanion(build, step, selected, runs.slice(-2));
  const [skipped, setSkipped] = useState(false);
  const [reply, setReply] = useState<CompanionReply | null>(null);
  const [ai, setAI] = useState(false);
  const [asks, setAsks] = useState(0);
  const ask = useServerFn(askWorkshopCompanion);
  const mutation = useMutation({
    mutationFn: (intent: "hint" | "explain" | "unsure") =>
      ask({ data: { build, step, selected, runs: runs.slice(-2), intent } }),
    onSuccess: setReply,
    onError: () => setReply({ text: reviewed.hint, source: "built-in" }),
  });
  useEffect(() => {
    setSkipped(false);
    setReply(null);
  }, [reviewed.moment]);
  const respond = (intent: "hint" | "explain") => {
    setReply({
      text: intent === "explain" ? reviewed.explanation : reviewed.hint,
      source: "built-in",
    });
    if (ai && asks < COACH_ASKS_MAX && !mutation.isPending) {
      setAsks((n) => n + 1);
      mutation.mutate(intent);
    }
  };
  if (guidance === "off" || skipped) return null;
  return (
    <ThoughtBox
      id="companion-thought"
      key={reviewed.moment}
      question={reviewed.question}
      ideas={reviewed.ideas}
      explanation={reviewed.explanation}
      hint={reviewed.hint}
      open={guidance === "more"}
      onHelp={(kind) => respond(kind)}
      helpText={reply?.text ?? null}
      onSkip={() => setSkipped(true)}
    >
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <Switch id="companion-ai" checked={ai} onCheckedChange={setAI} />
        <Label htmlFor="companion-ai" className="text-xs font-normal">
          Let AI pick the hint ({asks}/{COACH_ASKS_MAX} used
          {mutation.isPending ? ", choosing…" : ""}
          ). No student identity is sent.
        </Label>
      </div>
    </ThoughtBox>
  );
}

/**
 * One compact question: a line to answer in, one button to check the answer against
 * reviewed key ideas, and one link for a hint (then the explanation). Checking uses no AI
 * and nothing leaves the tab.
 */
export function ThoughtBox({
  id,
  question,
  ideas,
  explanation,
  hint,
  open = false,
  onHelp,
  helpText,
  onSkip,
  children,
}: {
  id: string;
  question: string;
  ideas: readonly KeyIdea[];
  explanation: string;
  hint?: string;
  /** Show the hint straight away. */
  open?: boolean;
  onHelp?: (kind: "hint" | "explain") => void;
  /** Replaces the built-in hint or explanation, for example with an AI-chosen one. */
  helpText?: string | null;
  onSkip?: () => void;
  children?: ReactNode;
}) {
  const [thought, setThought] = useState("");
  const [check, setCheck] = useState<ReturnType<typeof checkThought> | null>(null);
  const [help, setHelp] = useState<"hint" | "explain" | null>(open && hint ? "hint" : null);
  const next = help === null && hint ? "hint" : help === "explain" ? null : "explain";
  return (
    <section
      className="mt-3 rounded-lg border bg-accent px-3 py-2 text-sm"
      aria-label="Learning companion"
    >
      <div className="flex items-start justify-between gap-2">
        <Label htmlFor={id} className="font-medium leading-snug">
          {question}
        </Label>
        {onSkip && (
          <button
            type="button"
            className="shrink-0 text-xs text-muted-foreground underline"
            onClick={onSkip}
          >
            Skip
          </button>
        )}
      </div>
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setCheck(checkThought(ideas, thought));
        }}
      >
        <Input
          id={id}
          className="h-8 min-w-0 flex-1 bg-card"
          maxLength={400}
          placeholder="What do you think, and why?"
          value={thought}
          onChange={(e) => {
            setThought(e.target.value);
            setCheck(null);
          }}
        />
        <Button type="submit" size="sm">
          Check
        </Button>
        {next && (
          <button
            type="button"
            className="shrink-0 text-xs text-primary underline"
            onClick={() => {
              setHelp(next);
              onHelp?.(next);
            }}
          >
            {next === "hint" ? "Hint" : "Explanation"}
          </button>
        )}
      </form>
      {check && (
        <p className="mt-2 rounded-md bg-card p-2" role="status" data-testid="thought-check">
          {!check.ready
            ? check.text
            : ideas.length === 0
              ? `Compare your answer with this: ${explanation}`
              : `${check.text}${check.missing.length === 0 ? ` ${explanation}` : ""}`}{" "}
          <span className="text-xs text-muted-foreground">Key ideas only, not graded.</span>
        </p>
      )}
      {help && (
        <p className="mt-2 rounded-md bg-card p-2" role="status" data-testid="thought-help">
          {help === "explain" ? explanation : (helpText ?? hint)}
        </p>
      )}
      {children}
    </section>
  );
}
