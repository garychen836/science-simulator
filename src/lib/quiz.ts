// The independent before-and-after activity: three sleds before the build,
// three carts after the claim. The learner picks the pair that tests mass
// fairly, predicts which of the pair gains speed faster, then gives a reason.
import { accelFrom } from "./physics";

export type When = "pre" | "post";
export type VehicleName = "A" | "B" | "C";
export type Vehicle = { name: VehicleName; kg: number; force: number };
export type PairId = "AB" | "AC" | "BC";
export type Faster = VehicleName | "same" | "unsure";
export type QuizAnswer = { pair: PairId; faster: Faster; reason: string };

export const PAIRS: PairId[] = ["AB", "AC", "BC"];

export const ACTIVITIES: Record<When, { noun: string; plural: string; vehicles: Vehicle[] }> = {
  pre: {
    noun: "sled",
    plural: "sleds",
    vehicles: [
      { name: "A", kg: 2, force: 4 },
      { name: "B", kg: 4, force: 4 },
      { name: "C", kg: 4, force: 8 },
    ],
  },
  post: {
    noun: "cart",
    plural: "carts",
    vehicles: [
      { name: "A", kg: 6, force: 6 },
      { name: "B", kg: 3, force: 6 },
      { name: "C", kg: 6, force: 3 },
    ],
  },
};

/** Speed one second after starting from rest. */
export const speedAfter1s = (v: Vehicle) => accelFrom(v.force, v.kg) * 1;

export function pairOf(when: When, pair: PairId): [Vehicle, Vehicle] | null {
  const find = (name: string | undefined) => ACTIVITIES[when].vehicles.find((v) => v.name === name);
  const a = find(pair[0]);
  const b = find(pair[1]);
  return a && b ? [a, b] : null;
}

/** A pair tests mass fairly when the push is the same and only the mass differs. */
export const testsMassFairly = (a: Vehicle, b: Vehicle) => a.force === b.force && a.kg !== b.kg;

export function fasterOf(a: Vehicle, b: Vehicle): VehicleName | "same" {
  const [sa, sb] = [speedAfter1s(a), speedAfter1s(b)];
  return sa === sb ? "same" : sa > sb ? a.name : b.name;
}

/**
 * Teacher rubric: one point for a controlled comparison and one for a correct
 * prediction. The third point, evidence-based reasoning, is the teacher's to give.
 */
export function scoreActivity(when: When, answer: QuizAnswer | undefined) {
  if (!answer) return null;
  const pair = pairOf(when, answer.pair);
  if (!pair) return null;
  const controlled = testsMassFairly(pair[0], pair[1]);
  const predicted = answer.faster === fasterOf(pair[0], pair[1]);
  return { controlled, predicted, points: Number(controlled) + Number(predicted) };
}
