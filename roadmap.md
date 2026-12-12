# Roadmap

- [x] Run, fair-test and hint rules with tests
- [x] Review the 3D reference demo and the MIT maker course site; tell the user what carries over
- [x] Teacher entry page with lesson preview and student link
- [x] Student lesson: assembly, 3D workbench, predictions, runs, fair-test comparison, claim
- [x] Teacher evidence card
- [x] Transmission: gears from motor to rear axle, with its own build step
- [x] More mechanical detail on the car (motor mount, two wires, axle bearings, screws)
- [x] 3D track: camera views (whole track, follow, finish line), slow-motion finish, deadline line, 1-second marks
- [x] First two runs set by the lesson, then free experimenting
- [x] Before-and-after activity from the user's prompts (sleds, then carts) with the teacher's three-point scoring on the evidence card
- [x] Teacher resources links on the teacher page
- [x] Time the lesson with real students — the user's step
- [x] AI coach on the Experiment screen: explains the gears from saved runs and suggests a next test
- [x] Close the gap to "build anything": one shared parts kit, teacher-described AI builds and student assembly
- [x] Route AI generation through a higher-level planning model and a lower-level construction model
- [x] Expand the shared kit with virtual water/air rockets, launch tests and editable K–12 project starting points; support both student assembly and AI.
- [x] Explore suitable 3D creation tools and give new rocket parts believable connections and visible detail.
- [x] Circuit-first shared authoring workbench — deferred behind the latest beginner car brief; waits for go-ahead.
- [x] Beginner project chooser, coherent propeller car, guided assembly, part inspection and teacher lesson setup.
- [x] Inspect STEMFIE file access/licenses without importing unverified parts; preserve token budgets.
- [x] Verify assembly, fair tests and desktop/mobile views.
- [x] Consolidate starter variants into Cart and Rocket families; show future projects as unavailable.
- [x] Editable teacher previews and unverified draft path for unsupported projects; approve before sharing.
- [x] Sparse learning companion with teacher-controlled guidance and built-in fallback.
- [x] Verify mass car, wind car, wind turbine and suspension bridge requests; independent student links and AI unavailable.
- [x] Teacher project-design agent: clarify goals, keep request context and revise editable lesson plans.

- [x] Simplify the core experience: finish Lamp and Robot using preview, assemble, predict and compare.
- [x] Lamp: connect a cell, switch, resistor and LED; compare resistor settings.
- [x] Robot: connect a drive and distance sensor; stop near an obstacle and compare stop distance.
- [x] Verify both activities and teacher/student links; integrate independent rule and experience reviews.

- [x] Save reusable focused sub-agent rules for future work; platform harness is not editable here.

- [x] Lamp: interchangeable 2D circuit and rotatable 3D assembly using the same settings and results.

- [x] Deferred until after this publish: make Robot action visible: replay/free demonstration, live sensor/controller state, playful original styling inspired by Microduck; preserve recorded tests.

- [x] Requested publication of the checked version before further Robot experience changes.

## Teacher-created projects (wind turbine is only the first example)
- [x] Shared component-and-connection graph, AI-created parts from approved shapes, saved projects in Lovable Cloud.
- [x] Teacher workbench: edit parts, connections, questions, student limits, materials; save; private edit link; student link.
- [x] Student guide: finished view, steps (Back/Undo/Replay), wind test within teacher limits, companion questions, Make it real when approved.
- [x] Verified the Grade 7 turbine request end to end with real AI.
- [x] Teacher limits on Cart motor drive; "Ask AI to add a part" on the workbench; pick-and-place building for Cart, Rocket, Lamp, Robot and teacher-made projects.
- [x] Teacher limits for Rocket (pressure, water), Lamp (resistors) and Robot (stop distance); optional class challenge on the rotor test; start from the reviewed example without AI; "Your projects on this device" list; tests for a non-turbine teacher project.
- [x] Later (not built, each needs its own model or a decision from the user): mousetrap cart, curved tracks, electrical output, STEMFIE/Blender assets, dragging parts in 3D.
- [x] Make guided steps real building: the student picks the right part and where it attaches, with feedback, instead of pressing one button (Cart first, then teacher-made projects).
- [x] Turbine: wind power → rotor → generator → electrical power, with the physics explained to students
- [x] Remove the evidence card page and every link to it
- [x] Six connected project views (Overview, Parts, Connections, Build guide, Test and learn, Make it real) on the teacher workbench and student guide, same project data; record real-world observations
- [x] Free assembly for high school–college students: any valid order, no dictated sequence, placement offers several real attachment options (not one), in Cart/Rocket, teacher projects, Lamp/Robot
- [x] Remove the Robot project everywhere (cards, teacher requests, links)
- [x] Better MakerLab icon (header mark + browser tab icon)
- [x] Bare /workshop (free build): open with the whole parts kit to add, not only a chassis
- [x] Tell students how to get or make each part in real life (e.g. cut from a soda bottle), for kit parts and teacher projects
- [x] Companion question: let the student write their thinking and check it
- [x] Component library always visible for students and teachers to choose and add parts; sample assembly stays as a starting point
- [ ] Tune more per-part properties: Cart (wheel size, gear ratio) and Rocket (fin/nose shape) still use fixed parts; airplane (thrust, wing), turbine (blades), Lamp (LED, resistor) are tunable
- [x] Student "describe your own component" box (AI draft, not part of test results) on teacher-made projects; kit workshop (Cart/Rocket) cannot draw custom parts yet
- [x] Teacher-made projects: always show real-life recommendations per part (no "awaiting teacher review" gate)
- [x] Make it real: dimensioned drawings showing how to make each part (kit parts and teacher-project shapes)
- [x] Rocket: real-life "How to launch" steps with a drawing
- [x] Live class launch board: students submit rocket designs under a nickname, teacher launches all together in one shared simulation
- [x] Component library: group Vehicle parts and Rocket parts; no adding rocket parts to a cart (they were invisible)
- [x] Lamp: let students choose the LED type (colour / forward voltage) and the resistor, while building and testing
- [x] Apply every requested change across all projects (Cart, Rocket, Lamp, teacher-made): free assembly, real-life drawings, thinking box, choices
- [x] Teacher can publish a workbench project so it appears as a card on the home page beside Cart/Rocket/Lamp (and unpublish)
- [x] Turbine: prominent wind speed × blade length → power panel with graph on the teacher workbench and student test
- [x] Airplane request: AI build must look like an airplane (wings/tail shapes); students tune engine thrust, wing size etc. with a flight model

- [ ] Not built: student AI part box and saved flight tests in Cart/Rocket/Lamp; teacher limits for the airplane test; moderation of published cards and class boards

- [x] Turbine: students tune blade length, blade pitch, number of blades and rotor angle to the wind; teacher limits for each.
- [x] Teacher-made projects: drag parts freely in 3D, snap attachment points to join, tune each part's dimensions.
- [x] Compact companion: one line, one check button, one hint link (all projects).
- [ ] Bring drag-to-build to Cart, Rocket and Lamp (they still use pick-and-place).
- [ ] Move the code to a GitHub repo (replaces the ChatGPT idea): the user connects GitHub in Project settings → Git; the agent cannot connect it.
