import { createFileRoute, Link } from "@tanstack/react-router";
import { lessonDraftSchema } from "@/lib/builder";
import { DraftConcept } from "@/components/makerlab/TeacherDesign";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/project-draft")({
  validateSearch: (s): { draft?: string } =>
    typeof s["draft"] === "string" ? { draft: s["draft"] } : {},
  head: () => ({
    meta: [
      { title: "Unverified project guide — Science Simulator" },
      {
        name: "description",
        content:
          "A teacher-authored project concept, not an interactive simulation or reviewed physical build.",
      },
      { property: "og:title", content: "Project concept — Science Simulator" },
      {
        property: "og:description",
        content: "Review the proposed parts, steps and questions. Simulation is unavailable.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProjectDraft,
});
function ProjectDraft() {
  const { draft: raw } = Route.useSearch();
  const parsed = (() => {
    try {
      return raw && raw.length < 10000 ? lessonDraftSchema.safeParse(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  })();
  if (!parsed?.success)
    return (
      <main className="mx-auto max-w-3xl p-6">
        <h1 className="text-2xl font-bold">This draft link is invalid</h1>
        <Button asChild>
          <Link to="/">Choose a project</Link>
        </Button>
      </main>
    );
  const draft = parsed.data;
  return (
    <main className="mx-auto max-w-3xl space-y-5 p-6">
      <Button asChild variant="ghost">
        <Link to="/">Choose a project</Link>
      </Button>
      <p className="font-mono text-xs text-warning">
        Unverified visual guide · no interactive simulation
      </p>
      <h1 className="text-3xl font-bold">{draft.title}</h1>
      <p>
        {/^grade/i.test(draft.grade) ? draft.grade : `Grade ${draft.grade}`} · {draft.objective}
      </p>
      <DraftConcept draft={draft} />
      <h2 className="text-xl font-semibold">Proposed steps for discussion</h2>
      <ol className="list-decimal space-y-2 pl-5">
        {draft.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <h2 className="text-xl font-semibold">Questions</h2>
      <ul className="list-disc pl-5">
        {draft.questions.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ul>
      <p className="text-warning">
        Missing: {draft.missing.join(", ")}. This guide does not certify a physical build or supply
        simulated measurements.
      </p>
    </main>
  );
}
