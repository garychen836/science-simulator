<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## MakerLab
- All lesson rules (motion, deadline, fair-test verdict, lowest-push evidence, hints) live in `src/lib/physics.ts` with tests in `src/test/physics.test.ts`; UI and 3D only draw them. Why: one source of truth for every view.
- three.js code stays in `src/components/makerlab/Scene3D.tsx`, loaded via `Scene.tsx` (lazy + ClientOnly). Why: the app server-renders and three.js is browser-only.
- The before-and-after questions and their scoring live in `src/lib/quiz.ts`, with right answers derived from `physics.ts` where possible. Why: the lesson page and the evidence card must score the same way.
- Learner work is tab-local (`src/lib/session.ts`, sessionStorage). Why: two learners on one link must never see each other's work.
- The AI coach (`src/lib/coach.*`) receives only run designs and the learner's short text; the server recomputes every measurement from `physics.ts` and validates the model's reply before showing it. Why: model input and output are untrusted.
- Shared parts, connection checks and fair-test comparisons live in `src/lib/kit.ts`; vertical flight lives in pure `src/lib/rocket.ts`, with tests in `src/test/rocket.test.ts`. Why: AI and student creation must use identical rules, and 3D only draws calculated motion.
- `src/lib/projects.ts` contains editable starting-point data, never separate lesson implementations. Why: new projects must expand the common kit rather than fragment the workshop.
- `src/lib/assembly.ts` owns guided steps, connection descriptions and motor/propeller alignment coordinates; partial scenes receive the final layout so mounts never jump as parts are added. Why: Back, Undo, Replay and completed views must show one coherent assembly.
- Group variants within Cart, Rocket and Lamp families instead of making variant cards. Why: beginner entry stays small.
- Teacher planning returns bounded lesson metadata from the existing planner; unsupported ideas become unverified `/project-draft` guides and never pass through the simulation builder. Why: a useful teaching plan must not imply missing physics exists.
- `companion.*` selects reviewed text from validated designs and at most two server-recomputed trials; UI asks only on meaningful moments and never auto-calls AI. Why: guidance stays private, deterministic and token-conscious.
- Shared lesson URLs use TanStack Router serialization; workshop storage is namespaced by incoming lesson and teacher preview opens separately with no opener. Why: links must parse correctly and student work must not cross lessons or previews.
- Rocket geometry is parametric in `Scene3D.tsx`; water level and flight position update through refs. Why: changing parts and fill must change the visible assembly, not swap a fixed model.
- AI build generation is two stages in `src/lib/builder.server.ts`: `openai/gpt-6.2-sol` plans the teaching goal, then `openai/gpt-6.1-terra` assembles constrained kit parts; the server validates the result before returning it. Why: the user wants stronger reasoning for planning and a lighter model for construction.

- Lamp uses `activities.ts` contracts and `SimpleWorkshop.tsx` at `/workshop`; their pure rules never use vehicle finish-time physics. Why: circuit current needs explicit assumptions.
- Simple Lamp requests use the reviewed template, no AI call.
- Delegate reviews in parallel; edit and test centrally. Why: one owner.
- Lamp 2D/3D both draw the same settings and `lampResult`. Why: views must agree.
- Teacher-created projects are a component-and-connection graph in `src/lib/graph.ts` (approved shapes, attachment points, layout from connections, checks, steps, turning parts, student limits); `Scene3D` graph mode, `/studio/$projectId` and `/build/$projectId` only draw it. Why: scene, steps and checks must agree.
- AI creates graph parts in `studio.server.ts` (one `openai/gpt-6.1-terra` call each); the server validates replies and ignores model positions or measurements. Students may ask AI for ≤3 draft parts (tab-local). Why: untrusted output, token budget.
- Saved projects live in `maker_projects`, reachable only through the `get/create/update_maker_project` database functions; edits need the teacher's key (hash stored); student links carry only the id. publishing lists a project on the home page. Why: no accounts.
- Numbers come only from pure tested models (`turbine.ts`, `flight.ts`); visual-only properties never change results; turbine power is the illustrative `windPower` chain. Why: no implied physics.
- Teacher-made projects are built on a free workbench: pure `benchLayout`/`bestSnap`/`jointFor`/`joinParts`/`withSizes` in `graph.ts` decide where groups sit, which points snap and how parts join; `Scene3D` only handles the drag. Cart, Rocket and Lamp still use pick-and-place rules (`pickPart`/`placeChoices`, `activityPick`). Why: students build freely, and the scene never owns a rule.
- Teacher limits and challenges are pure tested functions beside each model, carried in the lesson link or saved project. Why: student controls never exceed them.
- `my-projects.ts` keeps a teacher's project ids and edit keys in localStorage only. Why: reopen without accounts.
- Launch boards store only nicknames and design codes; results come from `simulateRocket`. Why: one shared sim.
