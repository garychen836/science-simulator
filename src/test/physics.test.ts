import { describe, expect, it } from "vitest";
import {
  compareDesigns,
  deadlinePaceAt,
  guidedDesign,
  finishTimeOf,
  meetsDeadline,
  minimumForceEvidence,
  nextStepHint,
  rateNextTest,
  positionAt,
  type Trial,
} from "@/lib/physics";
import {
  ACTIVITIES,
  PAIRS,
  fasterOf,
  pairOf,
  scoreActivity,
  speedAfter1s,
  testsMassFairly,
} from "@/lib/quiz";
import { matchTeacherRequest } from "@/lib/teacher-match";

const run = (id: number, loaded: boolean, force: number): Trial => ({
  id,
  loaded,
  force,
  prediction: "unsure",
});

describe("parcel car physics", () => {
  it("matches the three reference times", () => {
    expect(finishTimeOf({ loaded: false, force: 4 })).toBeCloseTo(3.16, 2);
    expect(finishTimeOf({ loaded: true, force: 4 })).toBeCloseTo(4.47, 2);
    expect(finishTimeOf({ loaded: true, force: 5 })).toBe(4);
  });

  it("matches the reference positions at 2 s and 4 s", () => {
    expect(positionAt({ loaded: false, force: 4 }, 2)).toBe(4);
    expect(positionAt({ loaded: true, force: 4 }, 2)).toBe(2);
    expect(positionAt({ loaded: true, force: 4 }, 4)).toBe(8);
    expect(positionAt({ loaded: true, force: 5 }, 4)).toBe(10);
  });

  it("judges all 14 load and force combinations against the inclusive 4 s deadline", () => {
    const passing: string[] = [];
    for (const loaded of [false, true]) {
      for (let force = 2; force <= 8; force++) {
        if (meetsDeadline({ loaded, force })) passing.push(`${loaded ? "L" : "E"}${force}`);
      }
    }
    expect(passing).toEqual(["E3", "E4", "E5", "E6", "E7", "E8", "L5", "L6", "L7", "L8"]);
  });
});

describe("fair test", () => {
  it("is fair only when exactly one thing changes", () => {
    expect(compareDesigns(run(1, true, 4), run(2, true, 5)).verdict).toBe("fair");
    expect(compareDesigns(run(1, false, 4), run(2, true, 4)).verdict).toBe("fair");
    expect(compareDesigns(run(1, false, 4), run(2, true, 8)).verdict).toBe("unfair");
    expect(compareDesigns(run(1, true, 4), run(2, true, 4)).verdict).toBe("same");
  });

  it("doubling both mass and force ties, so it cannot isolate mass", () => {
    expect(finishTimeOf({ loaded: false, force: 4 })).toBe(
      finishTimeOf({ loaded: true, force: 8 }),
    );
  });
});

describe("lowest-setting evidence", () => {
  it("needs the loaded pass and the loaded fail one newton lower", () => {
    expect(minimumForceEvidence([run(1, true, 5)])).toBeNull();
    expect(minimumForceEvidence([run(1, true, 4), run(2, true, 6)])).toBeNull();
    expect(minimumForceEvidence([run(1, false, 4), run(2, true, 5)])).toBeNull();
    const ok = minimumForceEvidence([run(1, true, 4), run(2, true, 5)]);
    expect(ok?.pass.force).toBe(5);
    expect(ok?.fail.force).toBe(4);
  });

  it("the hint points at the missing run", () => {
    expect(nextStepHint([run(1, true, 4), run(2, true, 6)])).toContain("5 N");
  });
});

describe("teacher request matching", () => {
  it("routes the three reference requests", () => {
    expect(matchTeacherRequest("Build a car to explore mass")).toBe("match");
    expect(matchTeacherRequest("Teach forces")).toBe("vague");
    expect(matchTeacherRequest("Show how a car brakes")).toBe("unsupported");
    expect(matchTeacherRequest("Build a suspension bridge")).toBe("unsupported");
  });
});

describe("suggested next test", () => {
  it("flags repeats and names the saved run it is a fair test against", () => {
    const runs = [run(1, false, 4), run(2, true, 4)];
    expect(rateNextTest(runs, { loaded: true, force: 4 }).repeat).toBe(true);
    const next = rateNextTest(runs, { loaded: true, force: 5 });
    expect(next.repeat).toBe(false);
    expect(next.fairWith?.id).toBe(2);
    expect(rateNextTest([run(1, false, 4)], { loaded: true, force: 6 }).fairWith).toBeNull();
  });
});

describe("deadline pace line", () => {
  it("reaches the finish exactly at 4 s and matches the 5 N loaded car all the way", () => {
    expect(deadlinePaceAt(0)).toBe(0);
    expect(deadlinePaceAt(4)).toBe(10);
    expect(deadlinePaceAt(9)).toBe(10);
    expect(deadlinePaceAt(2)).toBe(positionAt({ loaded: true, force: 5 }, 2));
  });

  it("is ahead of every late car and never ahead of an on-time car", () => {
    for (const loaded of [false, true]) {
      for (let force = 2; force <= 8; force++) {
        const d = { loaded, force };
        expect(positionAt(d, 2) >= deadlinePaceAt(2)).toBe(meetsDeadline(d));
      }
    }
  });
});

describe("guided first runs", () => {
  it("sets run 1 to the empty car at 4 N and run 2 to the same push with the parcel, then lets the learner choose", () => {
    expect(guidedDesign([])).toEqual({ loaded: false, force: 4 });
    const second = guidedDesign([run(1, false, 4)]);
    expect(second).toEqual({ loaded: true, force: 4 });
    expect(compareDesigns(run(1, false, 4), second ?? run(0, false, 0)).verdict).toBe("fair");
    expect(guidedDesign([run(1, false, 4), run(2, true, 4)])).toBeNull();
  });
});

describe("before-and-after activity", () => {
  const fairPairs = (when: "pre" | "post") =>
    PAIRS.filter((p) => {
      const pair = pairOf(when, p);
      return pair !== null && testsMassFairly(pair[0], pair[1]);
    });

  it("offers sleds A (2 kg, 4 N), B (4 kg, 4 N), C (4 kg, 8 N) before and carts A (6 kg, 6 N), B (3 kg, 6 N), C (6 kg, 3 N) after", () => {
    expect(ACTIVITIES.pre.vehicles.map((v) => [v.name, v.kg, v.force])).toEqual([
      ["A", 2, 4],
      ["B", 4, 4],
      ["C", 4, 8],
    ]);
    expect(ACTIVITIES.post.vehicles.map((v) => [v.name, v.kg, v.force])).toEqual([
      ["A", 6, 6],
      ["B", 3, 6],
      ["C", 6, 3],
    ]);
  });

  it("has exactly one pair that tests mass fairly in each set: A and B", () => {
    expect(fairPairs("pre")).toEqual(["AB"]);
    expect(fairPairs("post")).toEqual(["AB"]);
  });

  it("reveals the speeds at 1 s", () => {
    expect(ACTIVITIES.pre.vehicles.map(speedAfter1s)).toEqual([2, 1, 2]);
    expect(ACTIVITIES.post.vehicles.map(speedAfter1s)).toEqual([1, 2, 0.5]);
  });

  it("knows the lighter one gains speed faster, and that doubling mass and push is a tie", () => {
    const sleds = ACTIVITIES.pre.vehicles;
    const carts = ACTIVITIES.post.vehicles;
    expect(fasterOf(sleds[0]!, sleds[1]!)).toBe("A");
    expect(fasterOf(sleds[0]!, sleds[2]!)).toBe("same");
    expect(fasterOf(carts[0]!, carts[1]!)).toBe("B");
  });

  it("awards one point for a controlled comparison and one for a correct prediction", () => {
    expect(scoreActivity("pre", { pair: "AB", faster: "A", reason: "" })).toEqual({
      controlled: true,
      predicted: true,
      points: 2,
    });
    expect(scoreActivity("pre", { pair: "AB", faster: "B", reason: "" })?.points).toBe(1);
    expect(scoreActivity("pre", { pair: "AC", faster: "same", reason: "" })).toEqual({
      controlled: false,
      predicted: true,
      points: 1,
    });
    expect(scoreActivity("post", { pair: "BC", faster: "unsure", reason: "" })?.points).toBe(0);
    expect(scoreActivity("post", undefined)).toBeNull();
  });
});
