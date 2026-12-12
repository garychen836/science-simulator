import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Boxes, Check, Sparkles, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Scene } from "@/components/makerlab/Scene";
import { LESSON_ID } from "@/lib/session";
import { BUILD_REQUEST_MAX, type GenerateBuildResult, type LessonDraft } from "@/lib/builder";
import { generateBuild } from "@/lib/builder.functions";
import { TeacherDesign } from "@/components/makerlab/TeacherDesign";
import { Input } from "@/components/ui/input";
import { ActivityPicture, TeacherActivity } from "@/components/makerlab/SimpleWorkshop";
import { ACTIVITIES, requestedActivity, type ActivitySpec } from "@/lib/activities";
import { PROJECTS } from "@/lib/projects";
import { createGraphProject, listPublishedProjects } from "@/lib/studio.functions";
import { AIRPLANE_TEMPLATE, TURBINE_TEMPLATE } from "@/lib/graph";
import { forgetProject, readProjects, type MyProject } from "@/lib/my-projects";
import {
  PART_IDS,
  isRocket,
  rocketSettings,
  PARTS,
  encodeBuildSpec,
  kitMass,
  kitThrust,
} from "@/lib/kit";

export const Route = createFileRoute("/")({
  loader: () => listPublishedProjects(),
  errorComponent: () => (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold">The project list could not be loaded</h1>
      <p className="mt-2 text-muted-foreground">Please reload the page.</p>
    </main>
  ),
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold">Page not found</h1>
    </main>
  ),
  head: () => ({
    meta: [
      { title: "Choose a project — Science Simulator" },
      {
        name: "description",
        content:
          "A teacher describes an investigation for AI to plan and assemble, or students create their own rockets and vehicles from a shared 3D parts kit.",
      },
      { property: "og:title", content: "Choose a project — Science Simulator" },
      {
        property: "og:description",
        content:
          "AI-designed lessons and student-built projects share one 3D workshop, real connection rules and fair-test evidence.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TeacherEntry,
});

const EXAMPLE =
  "Build a water rocket so my class can test how changing water fill affects peak height, keeping air pressure fixed.";
const LAMP_EXAMPLE =
  "Build a simple LED lamp circuit so students can test how changing resistor values affects brightness.";
const SOLAR_OVEN_DRAFT: LessonDraft = {
  title: "Cardboard Solar Oven",
  grade: "Grades 6–8",
  objective:
    "Compare how reflector angle and insulation affect heat retention in a simple solar cooker.",
  concept:
    "Sunlight reflects off foil flaps through a clear plastic window onto a dark inner box, while insulation slows heat loss.",
  components: [
    "Outer cardboard box",
    "Inner dark-lined box",
    "Aluminum foil reflector flap",
    "Clear plastic window",
    "Newspaper insulation",
    "Prop stick",
  ],
  steps: [
    "Line the smaller inner box with matte black paper to absorb sunlight.",
    "Pack crumpled newspaper between the inner and outer boxes for insulation.",
    "Cover the inner opening with clear plastic film to trap warm air.",
    "Angle an aluminum-foil flap to bounce extra light into the box.",
  ],
  questions: [
    "Why does the inner box use matte dark paper instead of white paper?",
    "What changes if you leave a gap in the clear plastic cover?",
    "How would you test one reflector angle against another fairly?",
  ],
  evidence: [
    "Temperature readings over 15 minutes at two reflector angles",
    "Comparison of heat retention with and without insulation",
  ],
  missing: [
    "Thermal absorption and heat-loss physics model",
    "Real sunlight irradiance and ambient temperature inputs",
  ],
  materials: [
    "Two nested cardboard boxes",
    "Aluminum foil",
    "Black paper",
    "Clear plastic wrap",
    "Tape and scissors (with supervision)",
  ],
};

function TeacherEntry() {
  const published = Route.useLoaderData();
  const [text, setText] = useState("");
  const [grade, setGrade] = useState("");
  const [objective, setObjective] = useState("");
  const [simpleLesson, setSimpleLesson] = useState<ActivitySpec | null>(null);
  const [result, setResult] = useState<GenerateBuildResult | null>(null);
  const generate = useServerFn(generateBuild);
  const mutation = useMutation({
    mutationFn: (request: string) => generate({ data: { request, grade, objective } }),
    onSuccess: setResult,
    onError: () =>
      setResult({
        ok: false,
        message:
          "The AI builder could not be reached. Your text is still here; try again or use the parts kit.",
      }),
  });

  const navigate = useNavigate();
  const createExample = useServerFn(createGraphProject);
  const example = useMutation({
    mutationFn: (kind: "turbine" | "airplane" = "turbine") => {
      const template = kind === "airplane" ? AIRPLANE_TEMPLATE : TURBINE_TEMPLATE;
      return createExample({
        data: {
          title: template.title,
          grade: grade.trim() || template.grade,
          objective: objective.trim() || template.objective,
          concept: kind === "airplane" ? "model airplane glider" : "",
          components: ["example"],
          questions: [],
          example: true,
        },
      });
    },
    onSuccess: (made) => {
      if (!made.ok) return void toast.error(made.message);
      void navigate({
        to: "/studio/$projectId",
        params: { projectId: made.id },
        search: { k: made.key },
      });
    },
    onError: () => toast.error("The example could not be opened. Please try again."),
  });
  const [mine, setMine] = useState<MyProject[]>([]);
  useEffect(() => setMine(readProjects()), []);

  const submit = (value: string) => {
    if (value.trim().length < 10 || mutation.isPending) return;
    setText(value);
    setResult(null);
    const activity = requestedActivity(value);
    setSimpleLesson(
      activity
        ? {
            ...ACTIVITIES[activity].spec,
            ...(objective.trim().length >= 10 ? { objective: objective.trim() } : {}),
          }
        : null,
    );
    if (!activity) mutation.mutate(value);
  };

  return (
    <main className="paper-grid min-h-[calc(100vh-57px)]">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:py-16">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(16rem,2fr)] lg:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-primary">
              A hands-on science &amp; engineering workshop
            </p>
            <h1 className="mt-3 max-w-3xl text-4xl font-bold sm:text-6xl">
              Design it. Test it. Make it real.
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
              Create a project for your students, explore how its parts work together, and prepare
              to build it in the real world.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <a href="#teacher-create">Create a project <ArrowRight /></a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#project-ideas">Explore student projects</a>
              </Button>
            </div>
          </div>
          <div className="rounded-xl border bg-card p-5">
            <Boxes className="size-6 text-primary" />
            <h2 className="mt-3 text-xl font-semibold">Start from a project, or build freely</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Cart, Rocket and Lamp share one workshop. Free build opens the whole parts library, so
              you can try your own design and test it.
            </p>
            <Button asChild variant="outline" className="mt-4 w-full">
              <Link to="/workshop">
                <Wrench /> Free build with every part
              </Link>
            </Button>
            <Button asChild variant="ghost" className="mt-2 w-full">
              <Link to="/launch">Class launch board for rockets</Link>
            </Button>
          </div>
        </div>

        <section className="mt-8 rounded-xl border bg-card p-5" aria-label="How Science Simulator works">
          <h2 className="text-lg font-semibold">From an idea to a class project</h2>
          <ol className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <li><strong>1. Plan.</strong> A teacher describes what to build and what students should learn.</li>
            <li><strong>2. Design and share.</strong> The teacher reviews the parts, connections and available tests, then shares the saved project.</li>
            <li><strong>3. Build and investigate.</strong> Students assemble, predict and test, then use their observations to prepare for a real build.</li>
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">Available simulations depend on the project. AI suggestions and physical materials need teacher review.</p>
        </section>

        <section className="mt-10" aria-labelledby="project-ideas">
          <h2 id="project-ideas" className="text-2xl font-semibold">
            Choose a project
          </h2>
          <p className="mt-2 text-muted-foreground">
            Start with a project. Assemble its parts, predict what will happen, then change one
            setting and compare two tests.
          </p>
          <article className="mt-5 grid gap-5 rounded-xl border bg-card p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center">
            <div className="h-48 overflow-hidden rounded-lg border bg-[#123634]">
              <img
                src="/reactor-lab/media/intros/distek-intro.jpg"
                alt="Bioreactor schematic: a nutrient feed bottle, a 2 L glass vessel with cells, and a temperature controller"
                className="h-full w-full origin-[50%_74%] scale-[1.45] object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
            <div>
            <p className="font-mono text-xs uppercase text-primary">Biology · Reactor Studio</p>
            <h3 className="mt-2 text-xl font-semibold">Explore a bioreactor</h3>
            <p className="mt-2 text-sm text-muted-foreground">Investigate how a bioreactor makes and collects a product, take simulated samples, and explain your decisions. The demonstration uses synthetic teaching data.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild><a href="/reactor-lab/water-manufacturing.html?device=distek&amp;view=lessons">Explore reactor lessons <ArrowRight /></a></Button>
              <Button asChild variant="outline"><a href="/reactor-lab/water-manufacturing.html?device=cytiva">Try the collection simulation</a></Button>
              {import.meta.env.DEV && <Button asChild variant="outline"><a href="http://127.0.0.1:4176/">Open instrument workbench (local demo)</a></Button>}
            </div>
            </div>
          </article>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PROJECTS.map((project) => (
              <article key={project.id} className="flex flex-col rounded-xl border bg-card p-5">
                <div
                  className="h-48 overflow-hidden rounded-lg border"
                  role="img"
                  aria-label={`Finished ${project.spec.title}`}
                >
                  <Scene
                    mode="workshop"
                    build={project.spec}
                    explode={false}
                    labels={false}
                    still
                  />
                </div>
                <p className="mt-3 font-mono text-xs text-primary">
                  Grades {project.grades} ·{" "}
                  {isRocket(project.spec) ? "Vertical flight model" : "Motion & force model"}
                </p>
                <h3 className="mt-2 text-xl font-semibold">{project.spec.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{project.spec.summary}</p>
                <p className="mt-3 text-sm">
                  <strong>Learn:</strong> {project.concept}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  <strong>Main parts:</strong>{" "}
                  {project.spec.parts.map((id) => PARTS[id].name).join(", ")}
                </p>
                <p className="mt-3 grow text-sm">{project.nextTest}</p>
                <Button asChild variant="outline" className="mt-4">
                  <Link
                    to="/workshop"
                    search={{ spec: encodeBuildSpec(project.spec), guided: "yes" }}
                  >
                    Start building <ArrowRight />
                  </Link>
                </Button>
              </article>
            ))}
            {[ACTIVITIES.lamp].map((project) => (
              <article
                key={project.spec.kind}
                className="flex flex-col rounded-xl border bg-card p-5"
              >
                <div className="h-48 overflow-hidden rounded-lg border">
                  <ActivityPicture kind={project.spec.kind} />
                </div>
                <p className="mt-3 font-mono text-xs text-primary">
                  Grades 9–12 and college · Circuit &amp; current model
                </p>
                <h3 className="mt-2 text-xl font-semibold">{project.spec.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{project.summary}</p>
                <p className="mt-3 text-sm">
                  <strong>Learn:</strong> {project.concept}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  <strong>Main parts:</strong> {project.parts.join(", ")}
                </p>
                <p className="mt-3 grow text-sm">Three assembly steps, then compare two tests.</p>
                <Button asChild variant="outline" className="mt-4">
                  <Link to="/workshop" search={{ activity: JSON.stringify(project.spec) }}>
                    Start building <ArrowRight />
                  </Link>
                </Button>
              </article>
            ))}
            {published.map((project) => (
              <article
                key={project.id}
                data-testid="published-card"
                className="flex flex-col rounded-xl border bg-card p-5"
              >
                <div className="flex h-48 items-center justify-center rounded-lg border bg-accent">
                  <Boxes className="size-16 text-primary" aria-hidden />
                </div>
                <p className="mt-3 font-mono text-xs text-primary">
                  {project.grade ? `${project.grade} · ` : ""}Made by a teacher
                </p>
                <h3 className="mt-2 text-xl font-semibold">{project.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{project.summary}</p>
                <p className="mt-3 text-sm">
                  <strong>Learn:</strong> {project.objective}
                </p>
                <p className="mt-3 grow text-sm">
                  {project.parts} parts to assemble your own way, then test.
                </p>
                <Button asChild variant="outline" className="mt-4">
                  <Link to="/build/$projectId" params={{ projectId: project.id }}>
                    Start building <ArrowRight />
                  </Link>
                </Button>
              </article>
            ))}
          </div>
        </section>

        <section id="teacher-create" className="mt-10 scroll-mt-6" aria-labelledby="teacher-create-heading">
          <h2 id="teacher-create-heading" className="text-2xl font-semibold">
            Create a project for your class
          </h2>
          <form
            className="mt-10 rounded-2xl border bg-card p-4 shadow-sm sm:p-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit(text);
            }}
          >
            <h2 className="mb-3 text-xl font-semibold">Your project-design agent</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Describe what students will build and what they should learn. Review the plan, then
              edit the parts and connections before sharing it with your class.
            </p>
            <label htmlFor="build-request" className="text-base font-semibold">
              What should your class build and find out?
            </label>
            <Textarea
              id="build-request"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={BUILD_REQUEST_MAX}
              placeholder="For example: a water rocket to investigate water fill, or a wind-powered rover to test loads…"
              className="mt-3 min-h-28 bg-background text-base"
            />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                What grade is this for? (optional)
                <Input
                  value={grade}
                  maxLength={40}
                  onChange={(e) => setGrade(e.target.value)}
                  placeholder="Grades 6–8"
                />
              </label>
              <label className="text-sm">
                What should students learn? (optional)
                <Input
                  value={objective}
                  maxLength={300}
                  onChange={(e) => setObjective(e.target.value)}
                  placeholder="How mass affects motion"
                />
              </label>
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={() => setText(LAMP_EXAMPLE)}
                  className="text-left text-sm text-primary underline underline-offset-4"
                >
                  Try lamp circuit prompt (works locally)
                </button>
                <button
                  type="button"
                  onClick={() => setText(EXAMPLE)}
                  className="text-left text-sm text-primary underline underline-offset-4"
                >
                  Try water rocket prompt
                </button>
              </div>
              <Button
                type="submit"
                size="lg"
                disabled={text.trim().length < 10 || mutation.isPending}
              >
                <Sparkles />{" "}
                {mutation.isPending ? "Planning, then assembling…" : "Plan and build with AI"}
              </Button>
            </div>
          </form>
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <p className="text-sm">
              <strong>Start from a reviewed starter or honest draft (no AI needed):</strong>{" "}
              Open a simulated workbench or inspect how unsimulated projects stay visual-only.
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={example.isPending}
                onClick={() => example.mutate("turbine")}
              >
                <Wrench /> {example.isPending ? "Opening…" : "Wind turbine workbench"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={example.isPending}
                onClick={() => example.mutate("airplane")}
              >
                Model airplane workbench
              </Button>
              <Button asChild variant="ghost">
                <Link to="/project-draft" search={{ draft: JSON.stringify(SOLAR_OVEN_DRAFT) }}>
                  Preview unsimulated guide <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {mine.length > 0 && (
          <section className="mt-8" aria-labelledby="my-projects">
            <h2 id="my-projects" className="text-lg font-semibold">
              Your projects on this device
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Remembered in this browser only, so you can reopen and edit them. Anyone using this
              browser can edit them too; choose Forget on a shared computer.
            </p>
            <ul className="mt-3 space-y-2">
              {mine.map((p) => (
                <li
                  key={p.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border bg-card p-3"
                >
                  <span className="min-w-0 truncate font-medium">{p.title}</span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-2">
                    <Button asChild size="sm">
                      <Link
                        to="/studio/$projectId"
                        params={{ projectId: p.id }}
                        search={{ k: p.key }}
                      >
                        Edit
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link to="/build/$projectId" params={{ projectId: p.id }}>
                        Student view
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Forget ${p.title}`}
                      onClick={() => setMine(forgetProject(p.id))}
                    >
                      Forget
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {mutation.isPending && (
          <div className="mt-6 rounded-xl border bg-card p-5" role="status">
            <p className="font-medium">First the teaching plan, then the parts.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The agent is preparing a draft for your review. Available simulations depend on the project.
            </p>
          </div>
        )}

        {simpleLesson && (
          <TeacherActivity key={JSON.stringify(simpleLesson)} initial={simpleLesson} />
        )}
        {result && !result.ok && !result.draft && (
          <section className="mt-6 rounded-xl border bg-warning-soft p-5 text-warning" role="alert">
            <h2 className="text-lg font-semibold">The design agent could not finish</h2>
            <p className="mt-1 text-sm">{result.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => example.mutate("turbine")} disabled={example.isPending}>
                Open the example wind turbine
              </Button>
              <Button asChild variant="outline"><Link to="/workshop">Open the parts workshop</Link></Button>
            </div>
          </section>
        )}
        {result?.draft && (
          <TeacherDesign
            key={JSON.stringify(result.draft)}
            initial={result.draft}
            {...(result.ok ? { spec: result.spec } : { limitation: result.message })}
          />
        )}

        <section className="mt-12 flex flex-col gap-3 border-t pt-6 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">
            The original guided parcel-car lesson is still available, with its warm-up.
          </p>
          <Button asChild variant="link" className="px-0">
            <Link to="/lesson/$lessonId" params={{ lessonId: LESSON_ID }}>
              Open the parcel-car lesson <ArrowRight />
            </Link>
          </Button>
        </section>

        <section className="mt-8" aria-labelledby="resources">
          <h2 id="resources" className="text-lg font-semibold">
            Teacher resources
          </h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(
              [
                [
                  "https://pub.cba.mit.edu/863.26/site/",
                  "MIT: How To Make (almost) Anything",
                  "the maker course behind build, test, document",
                ],
                [
                  "https://ocw.mit.edu/courses/mas-863-how-to-make-almost-anything-fall-2002/pages/assignments/",
                  "MIT OpenCourseWare: assignments",
                  "how the course sets weekly making tasks",
                ],
                [
                  "https://openstax.org/books/physics/pages/4-3-newtons-second-law-of-motion",
                  "OpenStax Physics: Newton's second law",
                  "net force, mass and acceleration explained",
                ],
              ] as const
            ).map(([href, title, note]) => (
              <li key={href}>
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary underline underline-offset-4"
                >
                  {title}
                </a>
                <span className="text-muted-foreground"> — {note}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
