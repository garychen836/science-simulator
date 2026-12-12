import { expect, it } from "vitest";
import {
  buildRequestSchema,
  isCombustionOrSolidRocketRequest,
  lessonDraftSchema,
  reconcileUnsupportedPlan,
} from "@/lib/builder";

it("bounds teacher requests and keeps conceptual drafts separate from simulated builds", () => {
  expect(buildRequestSchema.safeParse({ request: "a".repeat(601) }).success).toBe(false);
  const draft = {
    title: "Wind turbine",
    grade: "6–8",
    objective: "Trace energy transfer without invented power output.",
    concept: "Blades turn a rotor, shaft and generator on a tower.",
    components: ["blades", "rotor", "shaft", "tower", "generator"],
    steps: ["Discuss the rotor connection."],
    questions: ["What turns the shaft?", "Which model is missing?"],
    evidence: ["Student explanation"],
    missing: ["turbine simulation"],
    materials: [],
  };
  expect(lessonDraftSchema.parse(draft)).toEqual(draft);
  expect(lessonDraftSchema.safeParse({ ...draft, questions: [] }).success).toBe(false);
});

it("keeps gunpowder/combustion rocket requests conceptual without leaking 2 L water-bottle parts", () => {
  const leakedPlan = {
    supported: false,
    reason: "Unsupported motor",
    plan: "",
    goal: "",
    drive: "rocket" as const,
    include_load: false,
    draft: {
      title: "Rocket Science: From Exhaust to Thrust",
      grade: "Grade 11",
      objective:
        "Use conservation of momentum to explain rocket propulsion and investigate how water fill affects peak height in a virtual rocket.",
      concept:
        "Draw a rocket as a simple outline with arrows showing exhaust momentum downward and thrust upward. Use the virtual water/air rocket to observe the same propulsion principle without combustion.",
      components: ["Virtual 2 L pressure bottle", "Virtual nozzle", "Virtual air and water"],
      steps: ["Test water fill in the virtual rocket."],
      questions: ["What pushes the rocket upward?", "Why is combustion excluded?"],
      evidence: ["Comparison of momentum arrows"],
      missing: ["Combustion motor model"],
      materials: [],
    },
  };

  const reconciled = reconcileUnsupportedPlan(
    {
      request: "rocket with real gunpowder pushing motor",
      grade: "grade 11",
      objective: "rocket science",
    },
    leakedPlan,
  );

  expect(reconciled.supported).toBe(false);
  expect(reconciled.reason).toMatch(/instead of substituting a water bottle/i);
  expect(lessonDraftSchema.safeParse(reconciled.draft).success).toBe(true);
  const serialized = JSON.stringify(reconciled.draft);
  expect(serialized).not.toMatch(/2 L|water fill|air and water|pressure bottle/i);
  expect(serialized).not.toMatch(/mix gunpowder|pack propellant|ignite/i);
});

it("forces solid-fuel rocket plans to supported=false even if planner returned supported=true", () => {
  const errantPlan = {
    supported: true,
    reason: "Using rocket kit",
    plan: "Launch rocket",
    goal: "Peak height",
    drive: "rocket" as const,
    include_load: false,
    draft: {
      title: "Solid Rocket",
      grade: "Grade 10",
      objective: "Measure peak altitude with a virtual 2 L bottle.",
      concept: "Water and air push out of the nozzle.",
      components: ["bottle", "nozzle"],
      steps: ["Set pressure."],
      questions: ["What pushes up?", "What slows it down?"],
      evidence: ["Height chart"],
      missing: [],
      materials: [],
    },
  };

  const reconciled = reconcileUnsupportedPlan(
    { request: "solid fuel model rocket thrust study", grade: "10" },
    errantPlan,
  );

  expect(reconciled.supported).toBe(false);
  expect(lessonDraftSchema.safeParse(reconciled.draft).success).toBe(true);
  expect(reconciled.draft.components).not.toContain("bottle");
});

it("allows legitimate water and compressed-air rocket requests to remain supported", () => {
  const waterRequest = "Build a water rocket to investigate how water fill affects peak height";
  expect(isCombustionOrSolidRocketRequest(waterRequest)).toBe(false);
  const plan = {
    supported: true,
    reason: "Supported water rocket kit",
    plan: "Vary water fill",
    goal: "Reach 10 m",
    drive: "rocket" as const,
    include_load: false,
    draft: {
      title: "Water Rocket",
      grade: "7",
      objective: "Investigate how water fill affects peak height.",
      concept: "Compressed air expels water through the nozzle.",
      components: ["2 L pressure bottle", "Nozzle", "Fins"],
      steps: ["Attach fins."],
      questions: ["What happens at 0% water?", "Why does too much water hurt height?"],
      evidence: ["Two saved runs"],
      missing: [],
      materials: [],
    },
  };

  expect(reconcileUnsupportedPlan({ request: waterRequest }, plan)).toEqual(plan);
});
