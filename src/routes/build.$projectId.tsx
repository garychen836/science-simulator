import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { GraphLesson } from "@/components/makerlab/GraphLesson";
import { loadGraphProject } from "@/lib/studio.functions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/build/$projectId")({
  loader: async ({ params }) => {
    if (!UUID.test(params.projectId)) throw notFound();
    const project = await loadGraphProject({ data: { id: params.projectId } });
    if (!project) throw notFound();
    return project;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Project guide"} — Science Simulator` },
      {
        name: "description",
        content: loaderData?.objective ?? "A guided maker project from your teacher.",
      },
      ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      { property: "og:title", content: `${loaderData?.title ?? "Project guide"} — Science Simulator` },
      {
        property: "og:description",
        content: loaderData?.objective ?? "A guided maker project from your teacher.",
      },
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
  component: Build,
});

function Build() {
  const project = Route.useLoaderData();
  const { projectId } = Route.useParams();
  return <GraphLesson key={projectId} id={projectId} project={project} />;
}
