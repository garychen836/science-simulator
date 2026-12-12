import { z } from "zod";
import { DEADLINE_S, MAX_FORCE_N, MIN_FORCE_N, TRACK_M, accelFrom } from "./physics";

/** The modular workshop kit. AI and students both use these exact parts. */
export const PART_IDS = [
  "chassis",
  "wheels",
  "battery",
  "motor",
  "gears",
  "propeller",
  "balloon",
  "sail",
  "parcel",
  "bottle",
  "nozzle",
  "fins",
  "nose",
  "payload",
] as const;

export const partIdSchema = z.enum(PART_IDS);
export type PartId = z.infer<typeof partIdSchema>;

export const PARTS: Record<PartId, { name: string; kg: number; description: string }> = {
  bottle: {
    name: "Pressure bottle",
    kg: 0.15,
    description: "A virtual 2 L chamber for air and water.",
  },
  nozzle: {
    name: "Rocket nozzle",
    kg: 0.02,
    description: "Directs escaping water downward to push upward.",
  },
  fins: {
    name: "Rocket fins",
    kg: 0.03,
    description: "A connected fin set; adds mass and drag in this vertical model.",
  },
  nose: { name: "Nose cone", kg: 0.025, description: "Reduces aerodynamic drag." },
  payload: { name: "Light payload", kg: 0.05, description: "Adds 50 g without adding thrust." },
  chassis: { name: "Chassis", kg: 1.2, description: "The frame that holds every other part." },
  wheels: { name: "Wheels & axles", kg: 0.4, description: "Let the build roll along the track." },
  battery: { name: "Battery", kg: 0.4, description: "Powers the motor." },
  motor: { name: "Motor", kg: 0.3, description: "Turns electrical power into spinning." },
  gears: { name: "Gears", kg: 0.1, description: "Carry the motor's turning to the rear axle." },
  propeller: { name: "Propeller", kg: 0.1, description: "A motor-driven fan that pushes the car." },
  balloon: {
    name: "Balloon",
    kg: 0.1,
    description: "Air rushing backward pushes the car forward.",
  },
  sail: { name: "Sail", kg: 0.2, description: "Catches the workshop fan's steady wind." },
  parcel: { name: "2 kg load", kg: 2, description: "Adds mass without adding any push." },
};

export const kitDesignSchema = z.object({
  parts: z.array(partIdSchema).max(PART_IDS.length),
  drive: z.number().int().min(MIN_FORCE_N).max(MAX_FORCE_N),
  pressure: z.number().int().min(100).max(400).optional(),
  water: z.number().int().min(0).max(80).optional(),
});
export type KitDesign = z.infer<typeof kitDesignSchema>;

export const buildSpecSchema = kitDesignSchema.extend({
  title: z.string().trim().min(3).max(80),
  summary: z.string().trim().min(10).max(500),
  question: z.string().trim().min(10).max(300),
  objective: z.string().trim().min(10).max(300).optional(),
  guidance: z.enum(["off", "standard", "more"]).optional(),
  /** Teacher limits on the motor drive students may choose. */
  driveMin: z.number().int().min(MIN_FORCE_N).max(MAX_FORCE_N).optional(),
  driveMax: z.number().int().min(MIN_FORCE_N).max(MAX_FORCE_N).optional(),
  /** Teacher limits on the Rocket's virtual air pressure and water fill. */
  pressureMin: z.number().int().min(100).max(400).optional(),
  pressureMax: z.number().int().min(100).max(400).optional(),
  waterMin: z.number().int().min(0).max(80).optional(),
  waterMax: z.number().int().min(0).max(80).optional(),
});
export type BuildSpec = z.infer<typeof buildSpecSchema>;

export type KitPrediction = "yes" | "no" | "unsure";
export type KitTrial = { id: number; build: KitDesign; prediction: KitPrediction };

export const kitTrialSchema: z.ZodType<KitTrial> = z.object({
  id: z.number().int().min(1).max(999),
  build: kitDesignSchema,
  prediction: z.enum(["yes", "no", "unsure"]),
});

export const workshopSessionSchema = z.object({
  spec: buildSpecSchema,
  runs: z.array(kitTrialSchema).max(50),
});
export type WorkshopSession = z.infer<typeof workshopSessionSchema>;

export const EMPTY_BUILD: BuildSpec = {
  title: "My workshop build",
  summary:
    "Start with a chassis, add a way to roll and a way to push, then test one change at a time.",
  question: `Which design can cross ${TRACK_M} m in ${DEADLINE_S} seconds or less?`,
  parts: ["chassis"],
  drive: 4,
};

/** The motor drive range students may use; the whole range unless the teacher narrowed it. */
export function driveRange(spec: { driveMin?: number | undefined; driveMax?: number | undefined }) {
  const a = spec.driveMin ?? MIN_FORCE_N;
  const b = spec.driveMax ?? MAX_FORCE_N;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}
/** Sets the teacher's limits and keeps the current drive inside them. */
export function withDriveRange(spec: BuildSpec, min: number, max: number): BuildSpec {
  const clamp = (n: number) => Math.min(MAX_FORCE_N, Math.max(MIN_FORCE_N, Math.round(n)));
  const range = driveRange({ driveMin: clamp(min), driveMax: clamp(max) });
  return {
    ...spec,
    driveMin: range.min,
    driveMax: range.max,
    drive: Math.min(range.max, Math.max(range.min, spec.drive)),
  };
}

export const ROCKET_LIMITS = {
  pressure: { min: 100, max: 400, step: 25 },
  water: { min: 0, max: 80, step: 5 },
} as const;
type RocketLimits = {
  pressureMin?: number | undefined;
  pressureMax?: number | undefined;
  waterMin?: number | undefined;
  waterMax?: number | undefined;
};
const ordered = (a: number, b: number) => ({ min: Math.min(a, b), max: Math.max(a, b) });
/** The pressure and water ranges students may use; the whole range unless the teacher narrowed it. */
export function rocketRange(spec: RocketLimits) {
  const L = ROCKET_LIMITS;
  return {
    pressure: ordered(spec.pressureMin ?? L.pressure.min, spec.pressureMax ?? L.pressure.max),
    water: ordered(spec.waterMin ?? L.water.min, spec.waterMax ?? L.water.max),
    limited: [spec.pressureMin, spec.pressureMax, spec.waterMin, spec.waterMax].some(
      (n) => n !== undefined,
    ),
  };
}
/** Sets the teacher's Rocket limits and keeps the current settings inside them. */
export function withRocketRange(spec: BuildSpec, patch: RocketLimits): BuildSpec {
  const snap = (n: number, l: { min: number; max: number; step: number }) =>
    Math.min(l.max, Math.max(l.min, Math.round(n / l.step) * l.step));
  const now = rocketRange(spec);
  const pressure = ordered(
    snap(patch.pressureMin ?? now.pressure.min, ROCKET_LIMITS.pressure),
    snap(patch.pressureMax ?? now.pressure.max, ROCKET_LIMITS.pressure),
  );
  const water = ordered(
    snap(patch.waterMin ?? now.water.min, ROCKET_LIMITS.water),
    snap(patch.waterMax ?? now.water.max, ROCKET_LIMITS.water),
  );
  const current = rocketSettings(spec);
  const inside = (n: number, r: { min: number; max: number }) =>
    Math.min(r.max, Math.max(r.min, n));
  return {
    ...spec,
    pressureMin: pressure.min,
    pressureMax: pressure.max,
    waterMin: water.min,
    waterMax: water.max,
    pressure: inside(current.pressure, pressure),
    water: inside(current.water, water),
  };
}

export const isRocket = (d: KitDesign) => d.parts.includes("bottle");
export const rocketSettings = (d: KitDesign) => ({
  pressure: d.pressure ?? 250,
  water: d.water ?? 35,
});

const has = (d: KitDesign, part: PartId) => d.parts.includes(part);
const unique = (parts: PartId[]) => [...new Set(parts)];

export function normalizeKitDesign<T extends KitDesign>(design: T): T {
  return { ...design, parts: unique(design.parts) };
}

/** Connection rules are shared by the builder, AI output validation and test button. */
export function validateKitBuild(design: KitDesign): string[] {
  const d = normalizeKitDesign(design);
  const problems: string[] = [];
  const rocketParts: PartId[] = ["bottle", "nozzle", "fins", "nose", "payload"];
  if (isRocket(d)) {
    if (!has(d, "nozzle")) problems.push("Connect a nozzle to the pressure bottle.");
    if (d.parts.some((id) => !rocketParts.includes(id)))
      problems.push("Rocket parts launch vertically; remove the rolling-vehicle parts.");
    return problems;
  }
  if (d.parts.some((id) => rocketParts.includes(id)))
    problems.push("Rocket attachments need a pressure bottle, not a vehicle chassis.");
  if (!has(d, "chassis")) problems.push("Add a chassis to hold the parts.");
  if (!has(d, "wheels")) problems.push("Add wheels and axles so it can roll.");
  if ((has(d, "motor") || has(d, "propeller")) && !has(d, "battery"))
    problems.push("Connect a battery to power the motor.");
  if (has(d, "gears") && !has(d, "motor")) problems.push("The gears need a motor to turn them.");
  if (has(d, "propeller") && !has(d, "motor"))
    problems.push("The propeller needs a motor to spin it.");
  if (has(d, "motor") && !has(d, "gears") && !has(d, "propeller"))
    problems.push("Connect the motor to gears or a propeller; spinning alone cannot push the car.");
  if (kitThrust(d) === 0)
    problems.push(
      "Add a working drive: motor and gears, motor and propeller, a balloon, or a sail.",
    );
  return problems;
}

/** Total mass is derived from parts, never supplied by AI or the browser controls. */
export function kitMass(design: KitDesign): number {
  return unique(design.parts).reduce((sum, id) => sum + PARTS[id].kg, 0);
}

/** Steady-force model: multiple working drives add their pushes. */
export function kitThrust(design: KitDesign): number {
  const d = normalizeKitDesign(design);
  let force = 0;
  if (has(d, "battery") && has(d, "motor") && has(d, "gears")) force += d.drive;
  if (has(d, "battery") && has(d, "motor") && has(d, "propeller")) force += d.drive * 0.75;
  if (has(d, "balloon")) force += 5;
  if (has(d, "sail")) force += 2.5;
  return Math.round(force * 100) / 100;
}

export function kitAcceleration(design: KitDesign): number {
  const kg = kitMass(design);
  return kg > 0 ? accelFrom(kitThrust(design), kg) : 0;
}

export function kitFinishTime(design: KitDesign): number {
  const a = kitAcceleration(design);
  return a > 0 ? Math.sqrt((2 * TRACK_M) / a) : Number.POSITIVE_INFINITY;
}

export function kitMeetsDeadline(design: KitDesign): boolean {
  return kitFinishTime(design) <= DEADLINE_S;
}

export function kitPositionAt(design: KitDesign, t: number): number {
  const finish = kitFinishTime(design);
  if (!Number.isFinite(finish)) return 0;
  const clamped = Math.min(Math.max(t, 0), finish);
  return Math.min(TRACK_M, 0.5 * kitAcceleration(design) * clamped * clamped);
}

export function kitSpeedAt(design: KitDesign, t: number): number {
  const finish = kitFinishTime(design);
  if (!Number.isFinite(finish)) return 0;
  return kitAcceleration(design) * Math.min(Math.max(t, 0), finish);
}

export function describeKitDesign(design: KitDesign): string {
  const names = unique(design.parts).map((id) => PARTS[id].name);
  if (isRocket(design)) {
    const settings = rocketSettings(design);
    return `${names.join(" + ")} · ${settings.pressure} kPa · ${settings.water}% water`;
  }
  return `${names.join(" + ") || "No parts"} · drive ${design.drive} N`;
}

export function compareKitDesigns(a: KitDesign, b: KitDesign) {
  const changes: string[] = [];
  for (const id of PART_IDS) {
    if (a.parts.includes(id) !== b.parts.includes(id)) changes.push(PARTS[id].name);
  }
  if (isRocket(a) && isRocket(b)) {
    if (rocketSettings(a).pressure !== rocketSettings(b).pressure) changes.push("air pressure");
    if (rocketSettings(a).water !== rocketSettings(b).water) changes.push("water fill");
  } else if (a.drive !== b.drive) changes.push("drive setting");
  return {
    changes,
    verdict:
      changes.length === 1
        ? ("fair" as const)
        : changes.length === 0
          ? ("same" as const)
          : ("unfair" as const),
  };
}

/** A build travels in the URL, so a teacher can share it without a class database. */
export function encodeBuildSpec(spec: BuildSpec): string {
  return JSON.stringify(normalizeKitDesign(buildSpecSchema.parse(spec)));
}

export function decodeBuildSpec(raw: string | undefined): BuildSpec | null {
  if (!raw || raw.length > 5000) return null;
  try {
    const parsed = buildSpecSchema.safeParse(JSON.parse(raw));
    return parsed.success ? normalizeKitDesign(parsed.data) : null;
  } catch {
    return null;
  }
}

/**
 * How a student could get or make each part for a real build. General classroom
 * suggestions only: not checked for safety, and no shops or prices.
 */
export const REAL_PART: Record<PartId, string> = {
  bottle:
    "A clean 2 L fizzy-drink bottle, about 32 cm tall and 10.5 cm across. Use only bottles made for carbonated drinks, with no dents, scratches or heat damage.",
  nozzle:
    "The bottle's own neck works as the nozzle: its opening is about 2.2 cm across. Launch only from a launcher your teacher provides or approves.",
  fins: "Cut three or four identical fins (12 cm at the root, 6 cm at the tip, 8 cm out) from corrugated plastic, a plastic folder or stiff card, and tape them evenly around the lower bottle.",
  nose: "Cut the top 12 cm off a second bottle, or roll a 12 cm cone from card, and tape it over the base of the pressure bottle. Never cut the pressure bottle itself.",
  payload:
    "A 50 g ball of modelling clay (about 3 cm across) or a few coins taped inside the nose cone.",
  chassis: "A rectangle of corrugated cardboard, foam board or thin plywood, about 10 × 20 cm.",
  wheels:
    "Four 3 cm bottle caps for wheels, two 12 cm wooden skewers for axles, and 8 cm drinking straws taped under the chassis as bearings.",
  battery: "Two AA cells (3 V) in a battery holder with wire leads, about 6 × 3 cm.",
  motor:
    "A small 3 V hobby motor (about 2.5 cm across, 2 mm shaft), for example from a broken toy or a classroom electronics kit.",
  gears:
    "Plastic gears from an old toy or a hobby gear set. A rubber band over two pulleys is a simpler stand-in.",
  propeller:
    "A push-on plastic propeller about 8 cm across from a hobby kit, or blades cut from a plastic bottle and glued to a cork hub.",
  balloon: "A 23 cm party balloon taped to a 10 cm bendy straw, with the straw pointing backward.",
  sail: "A 15 cm square of paper or cut plastic bag on a 20 cm skewer mast pushed into the chassis.",
  parcel:
    "A small sealed bag of rice, sand or coins, about 8 × 6 cm. Weigh it so you know the mass you added.",
};

export const ROCKET_PARTS: PartId[] = ["bottle", "nozzle", "fins", "nose", "payload"];

/** The component library for the kind of build on the bench: rocket parts or vehicle parts, never mixed. */
export function libraryFor(parts: readonly PartId[]): {
  family: "rocket" | "vehicle";
  parts: PartId[];
} {
  const rocket = parts.includes("bottle");
  return {
    family: rocket ? "rocket" : "vehicle",
    parts: PART_IDS.filter((id) => ROCKET_PARTS.includes(id) === rocket),
  };
}

/** Drops parts that cannot attach to this kind of build, such as fins on a cart. */
export function familyParts(parts: readonly PartId[]): PartId[] {
  const allowed = libraryFor(parts).parts;
  return parts.filter((id) => allowed.includes(id));
}
