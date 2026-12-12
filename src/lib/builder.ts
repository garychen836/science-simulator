import { z } from "zod";

export const BUILD_REQUEST_MAX = 600;
export const buildRequestSchema = z.object({
  request: z.string().trim().min(10).max(BUILD_REQUEST_MAX),
  grade: z.string().max(40).optional(),
  objective: z.string().max(300).optional(),
});
export type BuildRequest = z.infer<typeof buildRequestSchema>;

export const lessonDraftSchema = z.object({
  title: z.string().min(3).max(80),
  grade: z.string().min(1).max(40),
  objective: z.string().min(10).max(300),
  concept: z.string().min(10).max(500),
  components: z.array(z.string().min(1).max(80)).min(1).max(10),
  steps: z.array(z.string().min(1).max(200)).min(1).max(6),
  questions: z.array(z.string().min(1).max(200)).min(2).max(3),
  evidence: z.array(z.string().min(1).max(160)).min(1).max(4),
  missing: z.array(z.string().min(1).max(120)).max(10),
  materials: z.array(z.string().min(1).max(120)).max(8),
});
export type LessonDraft = z.infer<typeof lessonDraftSchema>;

export type GenerateBuildResult =
  | { ok: true; spec: import("./kit").BuildSpec; plan: string; draft: LessonDraft }
  | { ok: false; message: string; draft?: LessonDraft };

const WATER_OR_AIR_ROCKET_RE = /\b(water|bottle|air|pneumatic|stomp)\b/i;
const COMBUSTION_OR_SOLID_ROCKET_RE =
  /\b(gunpowder|black powder|solid[- ]?fuel|liquid[- ]?fuel|propellant|combustible|pyrotechnic|sugar rocket|estes|rocket motor|rocket engine|thruster)\b/i;
const WATER_BOTTLE_LEAK_RE =
  /\b(2\s*l|pressure bottle|water fill|air and water|water\/air rocket|water rocket)\b/i;

export function isWaterOrAirRocketRequest(request: string): boolean {
  return WATER_OR_AIR_ROCKET_RE.test(request);
}

export function isCombustionOrSolidRocketRequest(request: string): boolean {
  return COMBUSTION_OR_SOLID_ROCKET_RE.test(request) && !isWaterOrAirRocketRequest(request);
}

export function hasWaterBottleLeak(draft: LessonDraft): boolean {
  const haystack = `${draft.objective} ${draft.concept} ${draft.components.join(" ")}`;
  return WATER_BOTTLE_LEAK_RE.test(haystack);
}

export function buildSafeRocketConceptDraft(input: BuildRequest): LessonDraft {
  const objective = input.objective?.trim();
  return {
    title: "Rocket Propulsion: Thrust, Impulse & Stability",
    grade: input.grade?.trim() || "Grades 9–12",
    objective:
      objective && objective.length >= 10
        ? objective
        : "Analyze how exhaust momentum, thrust-to-weight ratio, and fin stability govern rocket flight without building a combustible motor.",
    concept:
      "A conceptual aerospace model showing how downward exhaust momentum produces upward thrust, while nose-cone drag and fin placement behind the center of mass keep flight stable.",
    components: [
      "Airframe body tube",
      "Aerodynamic nose cone",
      "Stabilizing fins",
      "Motor mount casing (conceptual only)",
      "Recovery parachute bay",
      "Center-of-mass & pressure markers",
    ],
    steps: [
      "Draw the rocket airframe, nose cone, fins, and recovery bay to compare how mass is distributed.",
      "Label gravity, aerodynamic drag, and thrust on a free-body diagram during powered ascent and coast.",
      "Inspect a published thrust-time curve to separate peak thrust from total impulse (area under the curve).",
      "Check where the center of mass sits relative to the fins and discuss why stability matters before recovery.",
    ],
    questions: [
      "How can two rocket motors have different peak thrust yet deliver the same total impulse?",
      "Why does a rocket's acceleration increase during a burn even if thrust stays roughly constant?",
      "Why must the center of mass sit ahead of the center of pressure (near the fins) for stable flight?",
    ],
    evidence: [
      "Labeled free-body force diagram during thrust and coast phases",
      "Written analysis of a thrust-time curve and momentum conservation",
    ],
    missing: [
      "Solid/liquid propulsion thrust-curve simulator",
      "Aerodynamic stability (CP/CG) and wind-drift model",
      "Real motor safety certification (no combustible motors are modeled or built here)",
    ],
    materials: [
      "Paper or cardboard airframe mockup for dry stability study (no motor or propellant)",
      "String for center-of-mass balance check",
      "Published thrust-time graph worksheet",
    ],
  };
}

export function reconcileUnsupportedPlan<
  T extends { supported: boolean; reason: string; draft: LessonDraft },
>(input: BuildRequest, plan: T): T {
  if (!isCombustionOrSolidRocketRequest(input.request)) return plan;
  const reason =
    "Science Simulator simulates virtual water and compressed-air rockets, not gunpowder or combustion rocket motors (and never provides instructions for making propellants or combustible motors). This conceptual aerospace draft focuses on rocket thrust, momentum, and stability instead of substituting a water bottle.";
  const draft =
    plan.supported || hasWaterBottleLeak(plan.draft)
      ? buildSafeRocketConceptDraft(input)
      : plan.draft;
  return {
    ...plan,
    supported: false,
    reason,
    draft,
  };
}
