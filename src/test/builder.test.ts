import { expect, it } from "vitest";
import { lessonDraftSchema, buildRequestSchema } from "@/lib/builder";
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
