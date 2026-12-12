// Single source of truth for the parcel-car lesson: every drawing, graph,
// table and judgement reads these functions.
export const TRACK_M = 10;
export const DEADLINE_S = 4;
export const CAR_KG = 2;
export const PARCEL_KG = 2;
export const MIN_FORCE_N = 2;
export const MAX_FORCE_N = 8;
/** Transmission: the motor's small gear drives the big gear on the rear axle. */
export const MOTOR_GEAR_TEETH = 10;
export const AXLE_GEAR_TEETH = 26;
export const GEAR_RATIO = AXLE_GEAR_TEETH / MOTOR_GEAR_TEETH;

export type Design = { loaded: boolean; force: number };
export type Prediction = "yes" | "no" | "unsure";
export type Trial = Design & { id: number; prediction: Prediction };

export const massOf = (d: Design) => CAR_KG + (d.loaded ? PARCEL_KG : 0);
/** a = F / m, for anything pushed with a steady force. */
export const accelFrom = (force: number, kg: number) => force / kg;
export const accelOf = (d: Design) => accelFrom(d.force, massOf(d));
export const finishTimeOf = (d: Design) => Math.sqrt((2 * TRACK_M) / accelOf(d));
export const meetsDeadline = (d: Design) => finishTimeOf(d) <= DEADLINE_S;

export function positionAt(d: Design, t: number) {
  const clamped = Math.min(Math.max(t, 0), finishTimeOf(d));
  return Math.min(TRACK_M, 0.5 * accelOf(d) * clamped * clamped);
}

export function speedAt(d: Design, t: number) {
  return accelOf(d) * Math.min(Math.max(t, 0), finishTimeOf(d));
}

/** Where a car must be at time t to cross the line exactly on the deadline. A car ahead of this line is on time. */
export function deadlinePaceAt(t: number) {
  const clamped = Math.min(Math.max(t, 0), DEADLINE_S);
  return TRACK_M * (clamped / DEADLINE_S) ** 2;
}

/**
 * The lesson sets the first two runs so the first comparison is a fair one
 * (empty car, then the same push with the parcel). After that the learner chooses.
 */
export function guidedDesign(trials: Design[]): Design | null {
  const first = trials[0];
  if (!first) return { loaded: false, force: 4 };
  if (trials.length === 1) return { loaded: true, force: first.force };
  return null;
}

/** null when the learner said "not sure". */
export function predictionCorrect(t: Trial): boolean | null {
  if (t.prediction === "unsure") return null;
  return (t.prediction === "yes") === meetsDeadline(t);
}

export type Changed = "load" | "force";
export type FairVerdict = "fair" | "unfair" | "same";

/** A comparison is fair only when exactly one thing differs between the runs. */
export function compareDesigns(a: Design, b: Design): { changed: Changed[]; verdict: FairVerdict } {
  const changed: Changed[] = [];
  if (a.loaded !== b.loaded) changed.push("load");
  if (a.force !== b.force) changed.push("force");
  const verdict: FairVerdict =
    changed.length === 1 ? "fair" : changed.length === 0 ? "same" : "unfair";
  return { changed, verdict };
}

/**
 * The lowest-setting claim counts only with a loaded run that meets the
 * deadline AND the loaded run one newton lower that misses it.
 */
export function minimumForceEvidence(trials: Trial[]): { pass: Trial; fail: Trial } | null {
  const loaded = trials.filter((t) => t.loaded);
  for (const pass of loaded) {
    if (!meetsDeadline(pass)) continue;
    const fail = loaded.find((t) => t.force === pass.force - 1 && !meetsDeadline(t));
    if (fail) return { pass, fail };
  }
  return null;
}

export function describeDesign(d: Design) {
  return `${d.loaded ? "With parcel" : "Empty"}, ${d.force} N`;
}

/** Built-in hint about a pair of runs the learner is comparing. */
export function comparisonHint(a: Trial, b: Trial): string {
  const { changed, verdict } = compareDesigns(a, b);
  if (verdict === "same")
    return "These two runs use the same design. Choose one thing to change, then run again.";
  if (verdict === "unfair") {
    const tie = finishTimeOf(a) === finishTimeOf(b);
    return tie
      ? "Both the load and the push changed, and the cars tied. You can't tell what the parcel did. Pick one thing to keep the same."
      : "Both the load and the push changed. You can't tell which one made the difference. Pick one thing to keep the same.";
  }
  return changed[0] === "load"
    ? "Only the load changed. Jump to 2 s and compare how far each car has gone."
    : "Only the push changed. Compare which run crosses the line before 4 s.";
}

/** Built-in hint that reads the learner's run history, not their words. */
export function nextStepHint(trials: Trial[]): string {
  const loaded = trials.filter((t) => t.loaded);
  if (trials.length === 0)
    return "Start with the empty car at 4 N so you have something to compare against.";
  if (loaded.length === 0)
    return "Add the parcel and keep the push the same. What do you expect to happen?";
  const evidence = minimumForceEvidence(trials);
  if (evidence)
    return `You have the proof: ${evidence.fail.force} N misses and ${evidence.pass.force} N makes it, both with the parcel. Write your claim.`;
  const passes = loaded.filter(meetsDeadline).map((t) => t.force);
  const fails = loaded.filter((t) => !meetsDeadline(t)).map((t) => t.force);
  if (passes.length === 0) {
    const top = Math.max(...fails);
    return `With the parcel, ${top} N missed the deadline. Keep the parcel on and change only the push.`;
  }
  const low = Math.min(...passes);
  return `You know ${low} N works with the parcel. What run would show whether ${low - 1} N is enough?`;
}

/** How a proposed next run relates to the saved runs: a repeat, and which run it is a fair test against. */
export function rateNextTest(
  trials: Trial[],
  next: Design,
): { repeat: boolean; fairWith: Trial | null } {
  const repeat = trials.some((t) => compareDesigns(t, next).verdict === "same");
  const fairWith =
    [...trials].reverse().find((t) => compareDesigns(t, next).verdict === "fair") ?? null;
  return { repeat, fairWith };
}
