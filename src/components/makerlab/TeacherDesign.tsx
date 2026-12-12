import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { lessonDraftSchema, type LessonDraft } from "@/lib/builder";
import { buildSpecSchema, encodeBuildSpec, PARTS, type BuildSpec } from "@/lib/kit";
import { assemblySteps } from "@/lib/assembly";
import { createGraphProject } from "@/lib/studio.functions";
import { Scene } from "./Scene";

export function DraftConcept({ draft }: { draft: LessonDraft }) {
  return (
    <div
      className="paper-grid rounded-xl border p-5"
      role="img"
      aria-label="Draft visual concept, not a simulated assembly"
    >
      <p className="font-mono text-xs text-warning">Concept map · not a connected 3D build</p>
      <p className="mt-3 font-medium">{draft.concept}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {draft.components.map((part, index) => (
          <span
            key={`${part}-${index}`}
            className="rounded-lg border border-dashed bg-card px-3 py-2 text-sm"
          >
            {part}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        These are suggested components. Their connections and behavior have not been implemented or
        verified.
      </p>
    </div>
  );
}

export function TeacherDesign({
  initial,
  spec,
  limitation,
}: {
  initial: LessonDraft;
  spec?: BuildSpec;
  limitation?: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [approved, setApproved] = useState(false);
  const router = useRouter();
  const change = (next: LessonDraft) => {
    setDraft(next);
    setApproved(false);
  };
  const sharedSpec = spec
    ? {
        ...spec,
        title: draft.title,
        objective: draft.objective,
        question: draft.questions[0] ?? spec.question,
        guidance: "standard" as const,
      }
    : null;
  const valid =
    lessonDraftSchema.safeParse(draft).success &&
    (!sharedSpec || buildSpecSchema.safeParse(sharedSpec).success);
  const navigate = useNavigate();
  const createParts = useServerFn(createGraphProject);
  const creating = useMutation({
    mutationFn: () =>
      createParts({
        data: {
          title: draft.title,
          grade: draft.grade,
          objective: draft.objective,
          concept: draft.concept,
          components: draft.components,
          questions: draft.questions,
          steps: draft.steps,
          evidence: draft.evidence,
          materials: draft.materials,
        },
      }),
    onSuccess: (result) => {
      if (!result.ok) return void toast.error(result.message);
      if (result.origin === "template")
        toast.message("The AI could not finish, so Science Simulator's starter parts were used instead.");
      void navigate({
        to: "/studio/$projectId",
        params: { projectId: result.id },
        search: { k: result.key },
      });
    },
    onError: () => toast.error("The parts could not be created. Please try again."),
  });
  const share = async () => {
    if (!approved || !valid) return;
    const location = sharedSpec
      ? router.buildLocation({
          to: "/workshop",
          search: { spec: encodeBuildSpec(sharedSpec), guided: "yes" },
        })
      : router.buildLocation({ to: "/project-draft", search: { draft: JSON.stringify(draft) } });
    try {
      await navigator.clipboard.writeText(new URL(location.href, window.location.origin).href);
      toast.success("Approved lesson link copied");
    } catch {
      toast.error("Copying is unavailable. Use the preview link instead.");
    }
  };
  return (
    <section
      className="mt-8 rounded-2xl border bg-card p-5 sm:p-6"
      aria-label="Teacher lesson design preview"
    >
      <p className={`font-mono text-xs ${spec ? "text-success" : "text-warning"}`}>
        {spec
          ? "Interactive model available · teacher review still required"
          : "Unverified project draft · no simulation available"}
      </p>
      <h2 className="mt-2 text-2xl font-semibold">Review the project with your design agent</h2>
      {limitation && (
        <p className="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning">{limitation}</p>
      )}
      {spec ? (
        <div className="mt-4 h-64 overflow-hidden rounded-xl border">
          <Scene mode="workshop" build={spec} explode={false} labels={false} still />
        </div>
      ) : (
        <div className="mt-4">
          <DraftConcept draft={draft} />
        </div>
      )}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="draft-title">Project title</Label>
          <Input
            id="draft-title"
            value={draft.title}
            maxLength={80}
            onChange={(e) => change({ ...draft, title: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="draft-grade">Grade level</Label>
          <Input
            id="draft-grade"
            value={draft.grade}
            maxLength={40}
            onChange={(e) => change({ ...draft, grade: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="draft-objective">Learning objective</Label>
          <Textarea
            id="draft-objective"
            value={draft.objective}
            maxLength={300}
            onChange={(e) => change({ ...draft, objective: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="draft-concept">Visual concept</Label>
          <Textarea
            id="draft-concept"
            value={draft.concept}
            maxLength={500}
            onChange={(e) => change({ ...draft, concept: e.target.value })}
          />
        </div>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <h3 className="font-semibold">
            {spec ? "Implemented assembly steps" : "Proposed assembly steps"}
          </h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
            {(spec
              ? assemblySteps(spec).map((s) => `${s.title}: ${s.explanation}`)
              : draft.steps
            ).map((text, i) => (
              <li key={i}>
                {spec ? (
                  text
                ) : (
                  <Textarea
                    aria-label={`Proposed step ${i + 1}`}
                    value={text}
                    maxLength={200}
                    onChange={(e) =>
                      change({
                        ...draft,
                        steps: draft.steps.map((s, j) => (j === i ? e.target.value : s)),
                      })
                    }
                  />
                )}
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="font-semibold">Student experiment and companion questions</h3>
          {draft.questions.map((question, i) => (
            <Textarea
              key={i}
              className="mt-2"
              aria-label={`Companion question ${i + 1}`}
              value={question}
              maxLength={200}
              onChange={(e) =>
                change({
                  ...draft,
                  questions: draft.questions.map((q, j) => (j === i ? e.target.value : q)),
                })
              }
            />
          ))}
          <h3 className="mt-4 font-semibold">Evidence to review</h3>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {draft.evidence.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-5 text-sm">
        <strong>Components:</strong>{" "}
        {spec ? spec.parts.map((id) => PARTS[id].name).join(", ") : draft.components.join(", ")}
      </p>
      {!spec && (
        <p className="mt-2 text-sm text-warning">
          <strong>Missing capabilities:</strong>{" "}
          {draft.missing.join(", ") || "Project-specific connections and a defined simulation."}
        </p>
      )}
      <p className="mt-3 text-sm text-muted-foreground">
        <strong>Physical build:</strong> No reviewed guide is available.{" "}
        {draft.materials.length
          ? `Candidate materials for teacher review only: ${draft.materials.join(", ")}.`
          : "Materials and supervision need review before a physical build."}{" "}
        No power, load capacity, price or physical safety is certified by this draft.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {!spec && (
          <Button disabled={!valid || creating.isPending} onClick={() => creating.mutate()}>
            {creating.isPending ? "Creating the parts…" : "Create these parts with AI"}
          </Button>
        )}
        {sharedSpec && (
          <Button asChild variant="outline" disabled={!valid}>
            <Link
              to="/workshop"
              search={{
                spec: encodeBuildSpec(
                  buildSpecSchema.safeParse(sharedSpec).success ? sharedSpec : spec!,
                ),
                guided: "yes",
              }}
            >
              Try student preview
            </Link>
          </Button>
        )}
        <Button
          variant={spec ? "default" : "outline"}
          disabled={!valid}
          onClick={() => setApproved(true)}
        >
          {approved ? "Plan approved for sharing" : "Approve this lesson plan"}
        </Button>
        <Button variant="outline" disabled={!approved || !valid} onClick={share}>
          Copy approved lesson link
        </Button>
      </div>
      {!spec && (
        <p className="mt-3 text-sm">
          <strong>Next:</strong> “Create these parts with AI” builds each listed part from simple
          shapes, joins them, and opens a workbench where you can rename, resize, move, reconnect
          and save them.
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Approval is your authoring decision, not physical verification. Editing resets approval.
        Links contain lesson content only, never student work.
      </p>
    </section>
  );
}
