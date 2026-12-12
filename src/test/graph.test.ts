import { headOnWind, pitchShare } from "@/lib/turbine";
import { describe, expect, it } from "vitest";
import {
  TURBINE_TEMPLATE,
  isGeneratorName,
  allowedSettings,
  attachChoices,
  canAttach,
  withSettings,
  checkProject,
  defaultQuestions,
  describeConnections,
  quantityOf,
  renameReferences,
  realSuggestion,
  realSteps,
  benchLayout,
  halfSize,
  portAt,
  bestSnap,
  clusterOf,
  detachPart,
  jointFor,
  joinParts,
  scatter,
  sizeRange,
  withSizes,
  realKind,
  graphProjectSchema,
  layoutOf,
  removeComponent,
  rotorOf,
  stepsOf,
  type GraphProject,
} from "@/lib/graph";
import { challengeResult, comparePower, compareWind, rotorRpm, windPower } from "@/lib/turbine";
import { withProject } from "@/lib/my-projects";
import { projectWithPart } from "@/lib/studio.server";

const T = TURBINE_TEMPLATE;
const edit = (id: string, change: Partial<GraphProject["components"][number]>): GraphProject => ({
  ...T,
  components: T.components.map((c) => (c.id === id ? { ...c, ...change } : c)),
});

describe("component graph", () => {
  it("the reviewed turbine is valid, connected and free of overlaps", () => {
    expect(graphProjectSchema.safeParse(T).success).toBe(true);
    expect(checkProject(T)).toEqual([]);
  });
  it("places parts where their attachment points meet", () => {
    const { at } = layoutOf(T);
    expect(at["tower"]).toEqual([0, 45, 0]);
    expect(at["housing"]).toEqual([0, 97, 0]);
    expect(at["generator"]).toEqual([0, 97, 0]);
    expect(at["shaft"]).toEqual([0, 97, 16]);
    expect(at["hub"]).toEqual([0, 97, 29]);
    expect(at["blades"]).toEqual([0, 97, 29]);
  });
  it("resizing the tower lifts everything joined to it", () => {
    const taller = edit("tower", { size: { w: 8, h: 120, d: 8 } });
    expect(layoutOf(taller).at["blades"]).toEqual([0, 127, 29]);
    expect(checkProject(taller)).toEqual([]);
  });
  it("reports a part moved away from its connection", () => {
    const moved = edit("hub", { nudge: [0, 0, 5] });
    expect(checkProject(moved).some((p) => p.text.includes("5.0 cm apart"))).toBe(true);
  });
  it("reports missing connections after a part is removed", () => {
    const noShaft = removeComponent(T, "shaft");
    const texts = checkProject(noShaft).map((p) => p.text);
    expect(texts.some((t) => t.startsWith("Rotor hub is not joined"))).toBe(true);
    expect(rotorOf(noShaft).driven).toBe(false);
  });
  it("steps follow the actual assembly order and connections", () => {
    const steps = stepsOf(T);
    expect(steps.map((s) => s.id)).toEqual([
      "tower",
      "housing",
      "generator",
      "shaft",
      "hub",
      "blades",
    ]);
    expect(steps[3]?.text).toContain("Generator's Input coupling");
  });
  it("blades, hub and shaft turn; tower, housing and generator body do not", () => {
    const rotor = rotorOf(T);
    expect([...rotor.spins].sort()).toEqual(["blades", "hub", "shaft"]);
    expect(rotor.path).toEqual(["Blades", "Rotor hub", "Shaft", "Generator"]);
    expect(rotor.driven).toBe(true);
    expect(rotor.generator?.name).toBe("Generator");
  });
  it("does not infer a generator from a stationary bearing", () => {
    const bearing: GraphProject = { ...T, components: T.components.map((c) => c.id === "generator" ? { ...c, name: "Bearing" } : c) };
    expect(rotorOf(bearing).driven).toBe(true);
    expect(rotorOf(bearing).generator).toBeNull();
  });
  it("a fixed joint on the blades stops the rotor", () => {
    const stuck: GraphProject = {
      ...T,
      connections: T.connections.map((l) => (l.b === "blades" ? { ...l, joint: "fixed" } : l)),
    };
    expect(rotorOf(stuck).spins).toEqual([]);
  });
  it("built-in questions name the parts in this build", () => {
    const questions = defaultQuestions(T);
    expect(questions[0]?.question).toBe("What does the Shaft connect?");
    expect(questions[0]?.explanation).toContain("Generator");
    expect(questions.some((q) => q.question.includes("Blades cannot turn"))).toBe(true);
  });
});

describe("teacher limits on student choices", () => {
  it("fixed properties keep the teacher's value", () => {
    const fixed = { ...T, controls: { ...T.controls, bladeEdit: false, countEdit: false } };
    expect(allowedSettings(fixed, { wind: 20, blade: 99, count: 2 })).toEqual({
      wind: 12,
      blade: 30,
      count: 3,
      pitch: 15,
      yaw: 0,
    });
    // Unless the teacher fixes them, blade length and count are the student's to tune.
    expect(allowedSettings(T, { blade: 99, count: 2 })).toMatchObject({ blade: 40, count: 2 });
  });
  it("enabled properties stay inside the allowed range", () => {
    const open: GraphProject = {
      ...T,
      controls: { ...T.controls, windMin: 3, windMax: 8, bladeEdit: true, countEdit: true },
    };
    expect(allowedSettings(open, { wind: 1, blade: 99, count: 4, pitch: 80, yaw: 99 })).toEqual({
      wind: 3,
      blade: 40,
      count: 4,
      pitch: 45,
      yaw: 60,
    });
    const built = withSettings(open, { wind: 5, blade: 40, count: 4, pitch: 15, yaw: 0 });
    expect(built.components.find((c) => c.id === "blades")?.size.w).toBe(40);
    expect(checkProject(built)).toEqual([]);
  });
  it("a visual-only change leaves the result unchanged and says so", () => {
    const a = { wind: 6, blade: 30, count: 3, rpm: rotorRpm(6, 30) };
    const b = { ...a, count: 4 };
    expect(b.rpm).toBe(a.rpm);
    expect(compareWind(a, b)).toContain("does not use it");
  });
  it("flags a test where two things changed", () => {
    expect(
      compareWind(
        { wind: 6, blade: 30, count: 3, rpm: rotorRpm(6, 30) },
        { wind: 8, blade: 40, count: 3, rpm: rotorRpm(8, 40) },
      ),
    ).toContain("one thing at a time");
  });
});

describe("illustrative rotor response", () => {
  // Hand calculation: 60 × 3 × 6 / (2π × 0.30) = 572.96 turns per minute.
  it("matches the hand-calculated reference values", () => {
    expect(rotorRpm(6, 30)).toBeCloseTo(572.96, 1);
    expect(rotorRpm(3, 30)).toBeCloseTo(286.48, 1);
    expect(rotorRpm(6, 60)).toBeCloseTo(286.48, 1);
  });
  it("does not start below 2 m/s and caps at 12 m/s", () => {
    expect(rotorRpm(1.9, 30)).toBe(0);
    expect(rotorRpm(20, 30)).toBe(rotorRpm(12, 30));
  });
  it("compares two wind tests in plain words", () => {
    const text = compareWind({ wind: 3, rpm: rotorRpm(3, 30) }, { wind: 6, rpm: rotorRpm(6, 30) });
    expect(text).toContain("286 turns a minute at 3 m/s and 573 at 6 m/s");
  });
});

describe("AI-added part", () => {
  const reply = {
    component: {
      id: "Tail vane",
      name: "Tail vane",
      purpose: "Keeps the rotor facing the wind.",
      explanation: "A flat fin at the back.",
      shape: "box",
      w: 1,
      h: 10,
      d: 12,
      axis: "up",
      count: 3,
      color: "blue",
    },
    to: "housing",
    part_point: "front",
    part_point_name: "Vane root",
    to_point: "back",
    to_point_name: "Rear mount",
    joint: "fixed",
  };
  it("joins the new draft part to an existing part without breaking the build", () => {
    const next = projectWithPart(T, reply);
    expect(next?.components.at(-1)).toMatchObject({ id: "tail-vane", source: { origin: "ai" } });
    expect(next?.components.at(-1)?.reviewed).toEqual({ visual: false, connections: false });
    expect(next && checkProject(next)).toEqual([]);
    expect(next && rotorOf(next).spins.length).toBe(3);
  });
  it("rejects a part joined to something that does not exist, and oversized values are clamped", () => {
    expect(projectWithPart(T, { ...reply, to: "wheel" })).toBeNull();
    const big = projectWithPart(T, { ...reply, component: { ...reply.component, h: 9999 } });
    expect(big?.components.at(-1)?.size.h).toBe(200);
  });
});

describe("free assembly of a teacher project", () => {
  it("can start with any part", () => {
    expect(canAttach(T, [], "blades").ok).toBe(true);
    expect(canAttach(T, [], "tower").ok).toBe(true);
  });
  it("a part goes on once something it joins is there, in any order", () => {
    expect(canAttach(T, ["blades"], "hub").ok).toBe(true);
    const wrong = canAttach(T, ["tower"], "shaft");
    expect(wrong.ok).toBe(false);
    expect(wrong.message).not.toContain("Generator");
    expect(canAttach(T, ["tower", "housing"], "generator").ok).toBe(true);
  });
  it("offers every attachment point on the workbench, with the real ones correct", () => {
    const options = attachChoices(T, ["tower", "housing", "generator"], "shaft");
    expect(options.filter((o) => o.correct)).toEqual([
      { text: "The Generator's Input coupling", correct: true },
    ]);
    expect(options.length).toBeGreaterThan(3);
    expect(options.every((o) => !o.text.includes("Rotor hub"))).toBe(true);
  });
});

describe("class challenge", () => {
  it("is met only by a saved test that reaches the teacher's target", () => {
    expect(challengeResult(300, []).met).toBe(false);
    expect(challengeResult(300, [{ rpm: rotorRpm(4, 40) }]).met).toBe(false); // 286 turns
    expect(challengeResult(300, [{ rpm: 286.48 }, { rpm: rotorRpm(8, 40) }]).met).toBe(true); // 573
    expect(challengeResult(300, [{ rpm: 286.48 }]).text).toContain("286");
  });
  it("is optional and saved with the project", () => {
    expect(graphProjectSchema.safeParse(T).success).toBe(true);
    const withGoal = { ...T, controls: { ...T.controls, targetRpm: 300 } };
    expect(graphProjectSchema.parse(withGoal).controls.targetRpm).toBe(300);
    expect(
      graphProjectSchema.safeParse({ ...T, controls: { ...T.controls, targetRpm: 0 } }).success,
    ).toBe(false);
  });
});

describe("a teacher project that is not a turbine", () => {
  const part = (id: string, name: string, shape: "box" | "cylinder", size: object, extra = {}) => ({
    ...T.components[0]!,
    id,
    name,
    shape,
    size: { ...T.components[0]!.size, ...size },
    ports: (["top", "bottom"] as const).map((at) => ({
      at,
      name: `${name} ${at}`,
      joints: ["fixed" as const],
    })),
    ...extra,
  });
  const lever: GraphProject = graphProjectSchema.parse({
    ...T,
    title: "Balance beam",
    objective: "Explain how a beam balances on a pivot.",
    summary: "A beam rests on a pivot post standing on a base.",
    components: [
      part("base", "Base", "box", { w: 30, h: 2, d: 20 }),
      part("post", "Pivot post", "box", { w: 4, h: 15, d: 4 }),
      part("beam", "Beam", "box", { w: 50, h: 2, d: 4 }),
    ],
    connections: [
      { id: "c1", a: "base", aPort: "top", b: "post", bPort: "bottom", joint: "fixed" },
      { id: "c2", a: "post", aPort: "top", b: "beam", bPort: "bottom", joint: "fixed" },
    ],
    questions: [],
  });
  it("is checked, laid out and turned into steps by the same rules", () => {
    expect(checkProject(lever)).toEqual([]);
    const steps = stepsOf(lever);
    expect(steps).toHaveLength(3);
    expect(steps.map((s) => s.title).join(" ")).toContain("Beam");
    expect(layoutOf(lever).at["beam"]![1]).toBeGreaterThan(layoutOf(lever).at["post"]![1]);
  });
  it("has no turning part, so no rotor test is offered", () => {
    const rotor = rotorOf(lever);
    expect(rotor.spins).toEqual([]);
    expect(rotor.blades).toBeFalsy();
  });
  it("reports a part left unattached", () => {
    const loose = { ...lever, connections: lever.connections.slice(0, 1) };
    expect(checkProject(loose).some((p) => p.ids.includes("beam"))).toBe(true);
  });
});

describe("the teacher's remembered projects", () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  it("keeps one entry per project, newest first, with the latest title", () => {
    const key = "k".repeat(32);
    const list = withProject(
      withProject([{ id: id(1), key, title: "Old" }], { id: id(2), key, title: "Two" }),
      { id: id(1), key, title: "Renamed" },
    );
    expect(list.map((p) => p.title)).toEqual(["Renamed", "Two"]);
  });
});

describe("wind power to electrical power", () => {
  // Hand calculation at 6 m/s with 30 cm blades: area = π × 0.3² = 0.28274 m²;
  // wind = ½ × 1.2 × 0.28274 × 216 = 36.64 W; rotor 30% = 10.99 W; electrical 80% = 8.79 W.
  it("matches the hand-calculated power chain", () => {
    const p = windPower(6, 30);
    expect(p.wind).toBeCloseTo(36.64, 2);
    expect(p.rotor).toBeCloseTo(10.99, 2);
    expect(p.electrical).toBeCloseTo(8.79, 2);
  });
  it("doubling wind gives 8 times the power, doubling blade length gives 4 times", () => {
    expect(windPower(6, 30).wind / windPower(3, 30).wind).toBeCloseTo(8, 6);
    expect(windPower(6, 60).wind / windPower(6, 30).wind).toBeCloseTo(4, 6);
  });
  it("generates nothing below the start-up wind and stops rising above 12 m/s", () => {
    expect(windPower(1.9, 30).electrical).toBe(0);
    expect(windPower(1.5, 30).wind).toBeCloseTo(0.5726, 3);
    expect(windPower(20, 30).electrical).toBe(windPower(12, 30).electrical);
  });
  it("explains a power change only when one thing changed", () => {
    const run = (wind: number, blade: number) => ({
      wind,
      blade,
      count: 3,
      rpm: rotorRpm(wind, blade),
    });
    expect(comparePower(run(3, 30), run(6, 30))).toContain("8 times the electrical power");
    expect(comparePower(run(6, 30), run(6, 60))).toContain("4 times the electrical power");
    expect(comparePower(run(3, 30), run(6, 60))).toBe("");
  });
});

describe("connected project views", () => {
  it("renaming a part updates saved wording, steps and connections", () => {
    const before = { ...T, questions: defaultQuestions(T) };
    const renamed = {
      ...before,
      components: before.components.map((c) => (c.id === "shaft" ? { ...c, name: "Axle" } : c)),
    };
    const project = renameReferences(renamed, "Shaft", "Axle");
    expect(project.questions[0]?.question).toBe("What does the Axle connect?");
    expect(project.summary).toContain("Axle");
    expect(
      stepsOf(project)
        .map((s) => s.text)
        .join(" "),
    ).toContain("Axle's");
    expect(describeConnections(project).some((c) => c.text.includes("Axle"))).toBe(true);
  });
  it("does not rewrite parts of longer words or very short names", () => {
    const p = { ...T, summary: "The shafts and the Shaft." };
    expect(renameReferences(p, "Shaft", "Axle").summary).toBe("The shafts and the Axle.");
    expect(renameReferences(p, "Sh", "Axle").summary).toBe(p.summary);
  });
  it("lists every connection and counts blades as their quantity", () => {
    expect(describeConnections(T)).toHaveLength(T.connections.length);
    expect(quantityOf(T.components.find((c) => c.id === "blades")!)).toBe(3);
    expect(quantityOf(T.components.find((c) => c.id === "tower")!)).toBe(1);
  });
});

describe("real-life suggestions for parts", () => {
  const blades = T.components.find((c) => c.id === "blades")!;
  it("suggests a way to make a part from its shape and size", () => {
    expect(realSuggestion(blades)).toContain("Cut 3 identical blades, each about 30 cm long");
    expect(realSuggestion(T.components.find((c) => c.id === "tower")!)).toMatch(/tube|rod|dowel/);
  });
  it("uses the teacher's own note when there is one", () => {
    expect(realSuggestion({ ...blades, real: "Cut from a 2 L cola bottle" })).toBe(
      "Cut from a 2 L cola bottle",
    );
  });
});

describe("working parts get a fitting guide", () => {
  const generator = T.components.find((c) => c.id === "generator")!;
  it("a generator is a small DC motor with wiring and test steps, not a tube", () => {
    expect(realKind(generator)).toBe("motor");
    expect(realSuggestion(generator)).toContain("DC hobby motor as the generator");
    expect(realSteps(generator).join(" ")).toMatch(/terminal.*multimeter|multimeter/);
    expect(realSteps(generator).length).toBeGreaterThanOrEqual(5);
    const housing = T.components.find((c) => c.id === "housing")!;
    expect(realKind(housing)).toBe("shape");
    expect(realSuggestion(housing)).toMatch(/cover|box/i);
    expect(realSteps(housing)).toEqual([]);
  });
  it("simple shapes and teacher-written notes have no extra steps", () => {
    expect(realSteps(T.components.find((c) => c.id === "tower")!)).toEqual([]);
    expect(realSteps({ ...generator, real: "Bike dynamo" })).toEqual([]);
    expect(realSuggestion(T.components.find((c) => c.id === "hub")!)).toMatch(/cork|cap/);
  });
});

describe("blade pitch and the angle to the wind", () => {
  it("pitch share is 0 flat, 1 at 15 degrees and 0 edge-on", () => {
    expect(pitchShare(0)).toBe(0);
    expect(pitchShare(15)).toBe(1);
    expect(pitchShare(7.5)).toBeCloseTo(0.75, 6); // 1 − (7.5/15)²
    expect(pitchShare(30)).toBeCloseTo(1 - 1 / 9, 6); // 1 − (15/45)²
    expect(pitchShare(60)).toBe(0);
  });
  it("only the head-on part of the wind drives the rotor, so power falls with cos cubed", () => {
    expect(headOnWind(6, 60)).toBeCloseTo(3, 6); // 6 × cos 60°
    expect(windPower(6, 30, { yaw: 60 }).wind / windPower(6, 30).wind).toBeCloseTo(0.125, 6);
    expect(rotorRpm(6, 30, { yaw: 60 })).toBeCloseTo(rotorRpm(3, 30), 6);
    expect(rotorRpm(3, 30, { yaw: 60 })).toBe(0); // 1.5 m/s head-on is below the start-up wind
  });
  it("defaults leave the earlier hand-checked values unchanged; flat blades give nothing", () => {
    expect(windPower(6, 30, { pitch: 15, yaw: 0 })).toEqual(windPower(6, 30));
    expect(windPower(6, 30, { pitch: 30 }).rotor).toBeCloseTo(windPower(6, 30).rotor * (8 / 9), 6);
    expect(windPower(6, 30, { pitch: 0 }).electrical).toBe(0);
    expect(rotorRpm(6, 30, { pitch: 0 })).toBe(0);
  });
  it("explains a pitch-only or angle-only change and flags mixed changes", () => {
    const run = (pitch: number, yaw: number, wind = 6) => ({
      wind,
      blade: 30,
      count: 3,
      pitch,
      yaw,
      rpm: 1,
    });
    expect(compareWind(run(15, 0), run(30, 0))).toContain("Only the blade pitch changed");
    expect(compareWind(run(15, 0), run(15, 30))).toContain("cos angle");
    expect(compareWind(run(15, 0), run(30, 0, 8))).toContain("one thing at a time");
    expect(comparePower(run(15, 0), run(30, 0))).toBe("");
  });
});

describe("free workbench", () => {
  const apart = { ...T, connections: [] };
  it("lays unjoined parts side by side, resting on the bench, without overlap", () => {
    const layout = benchLayout(apart, {});
    expect(layout.loose.length).toBe(T.components.length - 1);
    for (const c of T.components) expect(layout.at[c.id]![1]).toBeCloseTo(halfSize(c)[1], 6);
    expect(checkProject({ ...apart }).some((p) => p.text.includes("overlaps"))).toBe(false);
    expect(Object.keys(scatter(T))).toHaveLength(T.components.length);
  });
  it("a joined group stays where its placed part is and its points meet", () => {
    const first = T.connections[0]!;
    const joined = { ...T, connections: [first] };
    const spots = { [first.a]: [40, 0, 20] as [number, number, number] };
    const layout = benchLayout(joined, spots);
    expect(layout.at[first.a]![0]).toBe(40);
    expect(layout.at[first.a]![2]).toBe(20);
    const a = T.components.find((c) => c.id === first.a)!;
    const b = T.components.find((c) => c.id === first.b)!;
    const pa = portAt(a, layout.at[a.id]!, first.aPort);
    const pb = portAt(b, layout.at[b.id]!, first.bPort);
    expect(
      Math.hypot(
        pa[0] - pb[0] - b.nudge[0],
        pa[1] - pb[1] - b.nudge[1],
        pa[2] - pb[2] - b.nudge[2],
      ),
    ).toBeLessThan(1e-6);
    expect(layout.order.slice(0, 2).sort()).toEqual([first.a, first.b].sort());
    const lowest = Math.min(...[a, b].map((c) => layout.at[c.id]![1] - halfSize(c)[1]));
    expect(lowest).toBeCloseTo(0, 6);
  });
  it("the sample assembly on the free bench has every part in one group", () => {
    expect(benchLayout(T, {}).loose).toEqual([]);
    expect(clusterOf(T.connections, "blades").length).toBe(T.components.length);
  });
  it("prefers attachment points that face each other, within the snap radius", () => {
    const snap = bestSnap(
      [
        { aPort: "top", b: "x", bPort: "top", dist: 4 },
        { aPort: "bottom", b: "x", bPort: "top", dist: 9 },
        { aPort: "bottom", b: "y", bPort: "top", dist: 40 },
      ],
      26,
    );
    expect(snap).toMatchObject({ aPort: "bottom", b: "x" });
    expect(bestSnap([{ aPort: "top", b: "x", bPort: "bottom", dist: 30 }], 26)).toBeNull();
  });
  it("joins replace an earlier join between the same parts; detaching removes a part's joins", () => {
    const l = T.connections[0]!;
    const again = joinParts(T.connections, {
      ...l,
      a: l.b,
      b: l.a,
      aPort: l.bPort,
      bPort: l.aPort,
    });
    expect(again).toHaveLength(T.connections.length);
    expect(
      detachPart(T.connections, "blades").some((c) => c.a === "blades" || c.b === "blades"),
    ).toBe(false);
  });
  it("uses the only joint both points accept, or the sample's joint when both fit", () => {
    const l = T.connections.find((c) => c.joint === "rotating")!;
    const a = T.components.find((c) => c.id === l.a)!;
    const b = T.components.find((c) => c.id === l.b)!;
    expect(jointFor(a, l.aPort, b, l.bPort, T.connections)).toBe("rotating");
    const one = { ...a, ports: [{ at: l.aPort, name: "p", joints: ["fixed" as const] }] };
    const two = { ...b, ports: [{ at: l.bPort, name: "q", joints: ["rotating" as const] }] };
    expect(jointFor(one, l.aPort, two, l.bPort, T.connections)).toBeNull();
  });
  it("students resize a part between half and double its designed size", () => {
    expect(sizeRange(80)).toEqual({ min: 40, max: 160 });
    const tower = T.components.find((c) => c.id === "tower")!;
    const big = withSizes(T, { tower: { w: 999, h: 1, d: tower.size.d } });
    const t = big.components.find((c) => c.id === "tower")!;
    expect(t.size.w).toBe(sizeRange(tower.size.w).max);
    expect(t.size.h).toBe(sizeRange(tower.size.h).min);
  });
  it("recognises generator names but not housings", () => {
    for (const name of ["Generator", "Generator 1", "DC generator", "Dynamo", "Alternator (small)"])
      expect(isGeneratorName(name)).toBe(true);
    for (const name of ["Generator housing", "Generator mount", "Bearing", "DC motor"])
      expect(isGeneratorName(name)).toBe(false);
    const renamed: GraphProject = { ...T, components: T.components.map((c) => c.id === "generator" ? { ...c, name: "Generator 1" } : c) };
    expect(rotorOf(renamed).generator?.name).toBe("Generator 1");
    const housing: GraphProject = { ...T, components: T.components.map((c) => c.id === "generator" ? { ...c, name: "Generator housing" } : c) };
    expect(rotorOf(housing).reason).toMatch(/named “Generator”/);
  });
});

describe("starting wind", () => {
  it("starts students at a moderate breeze within teacher limits", () => {
    expect(allowedSettings(T, {}).wind).toBe(6);
    const calm = { ...T, controls: { ...T.controls, windMin: 0, windMax: 4 } };
    expect(allowedSettings(calm, {}).wind).toBe(4);
    expect(allowedSettings(T, { wind: 2 }).wind).toBe(2);
  });
});
