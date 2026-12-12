import { expect, it } from "vitest";
import { BEGINNER_CAR } from "@/lib/assembly";
import { companionInput, reviewedCompanion } from "@/lib/companion";
it("asks only at meaningful stages and uses actual differences", () => {
  expect(reviewedCompanion(BEGINNER_CAR, 0, null, []).moment).toBe("start");
  expect(reviewedCompanion(BEGINNER_CAR, 3, "motor", []).moment).toBe("motor");
  const runs = [
    { id: 1, build: BEGINNER_CAR, prediction: "yes" as const },
    { id: 2, build: { ...BEGINNER_CAR, drive: 5 }, prediction: "yes" as const },
  ];
  expect(reviewedCompanion(BEGINNER_CAR, 5, null, runs).hint).toContain("drive setting");
  expect(
    companionInput.safeParse({
      build: BEGINNER_CAR,
      step: 1,
      selected: null,
      runs: [...runs, runs[0]],
      intent: "hint",
    }).success,
  ).toBe(false);
});

import { checkThought } from "@/lib/companion";
import { describe } from "vitest";
describe("checking a student's written thinking", () => {
  const rocket = {
    parts: ["bottle", "nozzle", "fins", "nose"] as const,
    drive: 4,
    pressure: 250,
    water: 35,
  };
  const ideas = reviewedCompanion({ ...rocket, parts: [...rocket.parts] }, 0, null, []).ideas;
  it("asks for a real sentence first", () => {
    expect(checkThought(ideas, "more water").ready).toBe(false);
  });
  it("names the key ideas covered and the ones still missing", () => {
    const partial = checkThought(
      ideas,
      "More water makes the rocket heavier so it is harder to lift.",
    );
    expect(partial.found).toEqual(["more water means more mass to lift"]);
    expect(partial.missing).toHaveLength(3);
    const full = checkThought(
      ideas,
      "More water adds mass but also gives more to push out for thrust, and leaves less room for compressed air, so there is a best fill.",
    );
    expect(full.missing).toEqual([]);
  });
});
