# MakerLab: shared workshop, circuit-first release

## Goal

Build a shared maker workshop inspired by MIT, LEGO and KiwiCo. Teachers author lessons; students independently build, predict, change, test and explain.

Next: a complete 2D DC lesson with cell, switch, resistor, wires and LED. Preserve cars/rockets; pause expansion until team approval.

## 1. Existing work to reuse

Inspection confirmed:

- Reuse React/TanStack Start, MakerLab styling, navigation and tests.
- Reuse car lesson assembly, undo, predictions, comparisons and evidence patterns—not car-specific calculations.
- `kit.ts` shares parts and rules between student/AI creation, but uses attached part lists rather than placed instances and terminals.
- The workshop has editable cars/rockets, design links and tab-local runs. Rocket browser checks, real AI generation and 35 tests passed before this brief.
- Links carry designs, not answers. Preserve that separation and the car evidence page; add circuit evidence.
- Reuse coach input/output validation, server-recomputed results and offline hints. Preserve models and limits: 600 characters, 30 submitted runs, three requests. No explicit output-token cap was found.
- No circuit module, React Flow, connected data service or sign-in was found. Durable lesson saving needs Lovable Cloud after approval.

## 2. Teacher and student flows

```text
Teacher
Circuit / blank bench / describe idea
 → add, place and connect parts → switch and test → inspect science
 → author title, objective, steps and student question
 → preview student copy → save draft → publish → share lesson link

Student
Open lesson → independent working copy
 → visual steps with Back, Undo and Replay
 → predict switch outcome → lock prediction → test
 → change a supported property/connection → predict → test
 → compare → explain change and observation → save locally
```

Use a parts tray, central canvas, science/testing panel and teacher/student toolbar. Stack on narrow screens. Clearly label polarity, resistor value and switch contacts; wires meet terminals.

Support drag or click placement/connections, keyboard controls, wheel/pinch zoom, pan and Fit view. Preview never modifies the lesson. Edits mark results stale; tests retain exact designs and locked predictions.

AI starting designs are optional. Manual authoring remains complete; unsupported requests are not silently substituted.

## 3. Component and project structure

Keep reviewed definitions separate from teacher-authored text and instances.

```text
Reviewed component definition
 typeId, version, name, category, 2D visual key, optional future 3D asset
 ports: id, label, connection type, polarity, position
 properties: unit, default, allowed values/range
 model/version, assumptions, science explanation, source URLs
 optional reviewed physical materials/guidance

Project
 schemaVersion, model family/version, title
 components: instanceId, typeId/version, position, settings
 wires: wireId, from(instanceId, portId), to(instanceId, portId)
 steps: title, instruction, validated operations, highlighted parts
 learningObjective, studentQuestion, initialSettings
 private ownership and publication metadata

Student activity — never in a lesson link
 activityId, lessonVersion, working design, step position, undo history
 tests: design snapshot, prediction, deterministic result, changes
 explanation, hints used
```

Allow reversed LED experiments. Reject unknown terminals, duplicate wires and invalid values; diagnose unsupported topology when testing.

Use a common project envelope and adapters for validation, simulation, comparison and explanations. Implement circuits first; preserve legacy cars/rockets via adapters. Shared structure does not imply arbitrary physics.

### Saving and privacy

Proposed default: signed-in teachers save owner-only Cloud drafts. Publish immutable sanitized snapshots with unguessable IDs. Public reads exclude identities, drafts and student work. Check ownership server-side and in data policies.

Students need no account; work stays in their tab and survives refresh. Another learner receives an independent copy. Label saving as tab-local; no class dashboard/submissions.

Links contain lesson IDs only. Warn against personal information in public text. Validate projects/operations on save/load and cap parts, wires and steps.

## 4. Deterministic simulation and verification

Use a pure TypeScript educational DC model, not an AI answer or a general electronics engine.

Support one source, switch, resistor and LED in a series loop with ideal wires. Connectivity comes from terminals, not positions. Diagnose open paths, shorts, missing/bypassed parts and unsupported branches.

Proposed teaching parameters:

- Source: 1.5 or 3.0 V; default 3.0 V.
- Resistance: 100, 220, 470 or 1000 Ω; default 220 Ω.
- LED: fixed 2.0 V forward drop and zero reverse current. This is a model assumption, not a claim about every real LED.
- Closed forward loop: current = `(source voltage − 2.0 V) / resistance`, clamped to zero below threshold.
- Open switch, broken loop or reverse LED: zero current, LED off and state-specific explanation.
- Show current in mA, resistor voltage and conduction. Brightness, if shown, is an illustrative monotonic scale, not a calibrated light measurement.
- Short or missing resistor: no successful calculation or infinite current; show unsupported/unsafe-topology guidance. No heat, damage, AC, capacitors or mains simulation.

Ohm’s law/series current: OpenStax. LED/settings: proposed assumptions for review. [1](https://openstax.org/books/college-physics-2e/pages/20-2-ohms-law-resistance-and-simple-circuits) [2](https://openstax.org/books/university-physics-volume-2/pages/10-2-resistors-in-series-and-parallel)

Hand-calculated references: 3 V, 2 V LED and 220 Ω gives 4.54545 mA; 100 Ω gives 10 mA; 470 Ω gives 2.12766 mA. Open switch, reversed LED and 1.5 V source each give zero. Test units, voltage sums and failures; moving parts/reordering wires must not change results, and greater resistance lowers current.

Explain actual test states. AI receives validated designs and server-recomputed results without identities; validate reviewed-hint selections and numbers. AI off never blocks progress; preserve safeguards/budgets.

“Make it real” stays unavailable until a physical version is reviewed. Simulated success never verifies a physical design.

## Tools: contribution, remaining work and release decision

| Tool | Provides | Still required | License / decision |
|---|---|---|---|
| React Flow | Placed nodes, handles, wires, viewport and keyboard support | Visuals, rules, simulation and lessons | MIT; retain notices. Use now; no paid Pro feature needed. |
| CircuitJS | Broad circuit engine and comparison reference | Workbench, lessons and model alignment | Repository includes GPL v2. Do not copy/bundle it now; embedding or distribution needs separate review. |
| Blender | Reusable GLB assets | Connections, optimization and rules | GPL software; original artwork is not automatically GPL. Later asset tool. |
| FreeCAD | Dimensioned CAD | Reviewed builds and web conversion | Main license LGPL 2.1; review bundled modules separately. Later. |
| Rapier | Mechanical rigid bodies, joints and collisions | Teaching rules, electronics and authoring | Apache 2.0; retain notices. Later mechanical work, not DC circuits. |
| Playwright | Teacher/student behavior and privacy checks | Fixtures and independent tests | Already used here; keep for acceptance checks. |

Licenses: React Flow [1](https://github.com/wbkd/react-flow/blob/main/LICENSE), CircuitJS [2](https://github.com/pfalstad/circuitjs1/blob/master/COPYING.txt), FreeCAD [3](https://github.com/FreeCAD/FreeCAD/blob/main/LICENSE), Rapier [4](https://github.com/dimforge/rapier/blob/master/LICENSE), Blender [5](https://www.blender.org/about/license/). Not legal advice. React Flow supplies UI validation/accessibility, not electrical semantics. [1](https://reactflow.dev/examples/interaction/validation) [2](https://reactflow.dev/learn/advanced-use/accessibility)

## 5. Implementation sequence and acceptance checks

1. **Schema/rules.** Literal reference and failure tests pass; car/rocket tests stay green.
2. **Manual workbench.** Placement, connections, switching and science work by click/keyboard, with clear terminals and usable narrow-screen zoom/pan.
3. **Teacher authoring.** Save metadata and visual steps; preview independently. Back/Undo/Replay do not duplicate tests or alter the lesson.
4. **Cloud sharing.** Enable after approval. Verify owner-only drafts, immutable publication, rejected student writes and public responses without private fields.
5. **Student evidence.** Lock predictions, compare snapshots and save explanations. Separate browser contexts never share answers; refresh restores only that activity.
6. **Optional AI/full demo.** Validate a real generated circuit and coach reply; reject malformed/injected output. Complete the teacher/student flow with AI off. Run unit, build and browser checks including legacy regressions.

## 6. Open questions and limitations

- Confirm DC settings, LED assumptions and audience. Grades 4–8 with guidance is proposed, not confirmed.
- Confirm teacher sign-in/private Cloud drafts. Encoded designs alone are not durable private lesson saving.
- Collecting student explanations for teachers needs separately approved results storage; this scope saves locally.
- Cars/rockets are not yet general placement engines. First release supports one circuit family, not arbitrary electronics.
- Physical guidance awaits a reviewed circuit/materials guide; none was provided.
- Blender was evaluated, not used for current parts. Extra modeling/physics tool installs are unnecessary now.
- Classroom timing, real-device touch feel and school deployment need team/learner checks.

Approval authorizes this sequence. Until then, no circuit code, Cloud enablement, sign-in or tool installation changes.
