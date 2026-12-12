/**
 * Illustrative level-flight model for a small propeller model airplane.
 * Teaching model only: steady air, straight and level flight, fixed lift and
 * drag coefficients, and a wing whose mass grows with its area. It is not a
 * design tool and says nothing about stability or control.
 */
export const AIR = 1.2; // kg per cubic metre
export const G = 9.81; // m/s²
export const LIFT_COEFF = 1.0; // highest lift coefficient before the wing stalls
export const WING_DRAG_COEFF = 0.08; // wing drag at take-off attitude
export const BODY_DRAG_AREA = 0.002; // m², fuselage, tail and landing gear together
export const BODY_MASS = 0.15; // kg, everything except the wing
export const WING_MASS_PER_M2 = 0.6; // kg per square metre of wing

export const PLANE_RANGE = {
  thrust: { min: 0.1, max: 2, step: 0.1 }, // newtons
  span: { min: 40, max: 120, step: 5 }, // cm
  chord: { min: 8, max: 25, step: 1 }, // cm
} as const;

export const FLIGHT_ASSUMPTIONS = [
  "Lift = ½ × air density × speed² × wing area × lift coefficient (1.0 at most).",
  "Drag = ½ × air density × speed² × (wing area × 0.08 + 0.002 m² for the body).",
  "The engine gives the same thrust at every speed.",
  "A bigger wing is heavier: 0.6 kg for each square metre, on top of a 0.15 kg body.",
  "Steady air, straight and level flight. Stability, turning and landing are not modelled.",
];

export type PlaneSettings = { thrust: number; span: number; chord: number };
export type PlaneResult = {
  area: number; // m²
  mass: number; // kg
  weight: number; // N
  takeoffSpeed: number; // m/s, slowest speed at which lift equals weight
  topSpeed: number; // m/s, where drag equals thrust
  thrustNeeded: number; // N, drag at take-off speed
  flies: boolean;
  runway: number; // m of ground roll to reach take-off speed; Infinity when it cannot
};

const clamp = (n: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, n));
export function allowedPlane(s: Partial<PlaneSettings>): PlaneSettings {
  return {
    thrust: clamp(s.thrust ?? 1, PLANE_RANGE.thrust),
    span: clamp(s.span ?? 80, PLANE_RANGE.span),
    chord: clamp(s.chord ?? 15, PLANE_RANGE.chord),
  };
}

export function flightResult(settings: PlaneSettings): PlaneResult {
  const { thrust, span, chord } = allowedPlane(settings);
  const area = (span / 100) * (chord / 100);
  const mass = BODY_MASS + WING_MASS_PER_M2 * area;
  const weight = mass * G;
  const dragArea = area * WING_DRAG_COEFF + BODY_DRAG_AREA;
  const takeoffSpeed = Math.sqrt((2 * weight) / (AIR * area * LIFT_COEFF));
  const topSpeed = Math.sqrt((2 * thrust) / (AIR * dragArea));
  const thrustNeeded = 0.5 * AIR * takeoffSpeed ** 2 * dragArea;
  const flies = thrust >= thrustNeeded;
  // Ground roll with the average drag taken as half the drag at take-off speed.
  const push = thrust - thrustNeeded / 2;
  const runway = flies && push > 0 ? (mass * takeoffSpeed ** 2) / (2 * push) : Infinity;
  return { area, mass, weight, takeoffSpeed, topSpeed, thrustNeeded, flies, runway };
}

export type PlaneRun = PlaneSettings & { takeoffSpeed: number; topSpeed: number; flies: boolean };

/** What two saved flights show, when exactly one thing was changed. */
export function comparePlanes(a: PlaneRun, b: PlaneRun): string {
  const changed = (["thrust", "span", "chord"] as const).filter((k) => a[k] !== b[k]);
  if (changed.length === 0)
    return "Both tests used the same settings. Change one thing to compare.";
  if (changed.length > 1 && !(changed.length === 2 && !changed.includes("thrust")))
    return "More than one thing changed, so you cannot tell which one caused the difference. Change one thing at a time.";
  const f = (n: number) => n.toFixed(1);
  if (changed[0] === "thrust") {
    const [lo, hi] = a.thrust < b.thrust ? [a, b] : [b, a];
    return `More thrust raised the top speed from ${f(lo.topSpeed)} to ${f(hi.topSpeed)} m/s. The take-off speed stayed ${f(hi.takeoffSpeed)} m/s, because it depends on the wing and the weight, not the engine.${lo.flies === hi.flies ? "" : ` With ${f(lo.thrust)} N it could not reach take-off speed; with ${f(hi.thrust)} N it could.`}`;
  }
  const areaOf = (r: PlaneRun) => r.span * r.chord;
  const [small, big] = areaOf(a) < areaOf(b) ? [a, b] : [b, a];
  if (changed.length === 2 && areaOf(a) === areaOf(b))
    return "Span and chord both changed but the wing area stayed the same, so this model gives the same result.";
  return `The bigger wing takes off more slowly (${f(big.takeoffSpeed)} instead of ${f(small.takeoffSpeed)} m/s) because it makes the same lift at a lower speed, but its top speed is lower (${f(big.topSpeed)} instead of ${f(small.topSpeed)} m/s) because it also makes more drag.`;
}
