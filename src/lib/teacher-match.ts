export type TeacherMatch = "match" | "vague" | "unsupported";

const OUT_OF_SCOPE = /(brak|suspension|bridge|rocket|plane|boat|robot|drone|circuit|catapult)/i;
const VEHICLE = /\b(cars?|carts?|vehicles?|delivery|trucks?|buggy|buggies)\b/i;
const GOAL = /(mass|load|heav|weight|force|parcel|push|accelerat|motion|newton)/i;

/** Local rules only: the pilot supports one reviewed lesson, the parcel car. */
export function matchTeacherRequest(text: string): TeacherMatch {
  if (OUT_OF_SCOPE.test(text)) return "unsupported";
  if (VEHICLE.test(text)) return "match";
  if (GOAL.test(text)) return "vague";
  return "unsupported";
}
