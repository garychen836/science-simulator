import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { GraphStudio } from "@/components/makerlab/GraphStudio";
import { graphProjectPublished, loadGraphProject } from "@/lib/studio.functions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/studio/$projectId")({
  validateSearch: (s): { k?: string } => (typeof s["k"] === "string" ? { k: s["k"] } : {}),
  loader: async ({ params }) => {
    if (!UUID.test(params.projectId)) throw notFound();
    const [project, published] = await Promise.all([
      loadGraphProject({ data: { id: params.projectId } }),
      graphProjectPublished({ data: { id: params.projectId } }),
    ]);
    if (!project) throw notFound();
    return { project, published };
  },
  head: () => ({
    meta: [
      { title: "Teacher workbench — Science Simulator" },
      {
        name: "description",
        content: "Edit the parts, connections and questions of your project.",
      },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Teacher workbench — Science Simulator" },
      { property: "og:description", content: "Design a maker project with AI-created parts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold">The project could not be opened</h1>
      <p className="mt-2 text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl space-y-3 p-6">
      <h1 className="text-2xl font-bold">This project link is not valid</h1>
      <Button asChild>
        <Link to="/">Choose a project</Link>
      </Button>
    </main>
  ),
  component: Studio,
});

function Studio() {
  const { project, published } = Route.useLoaderData();
  const { projectId } = Route.useParams();
  const { k } = Route.useSearch();
  return (
    <GraphStudio
      id={projectId}
      editKey={k ?? null}
      initial={project}
      initialPublished={published}
    />
  );
}
