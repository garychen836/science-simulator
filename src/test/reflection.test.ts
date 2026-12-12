import { describe, expect, it } from "vitest";
import {
  kitGoalMet,
  kitPredictionCorrect,
  modelNotes,
  realComparison,
  runCheck,
  workshopSteps,
} from "@/lib/reflection";
import { kitFinishTime, kitMeetsDeadline, type KitDesign, type KitTrial } from "@/lib/kit";
import { simulateRocket, ROCKET_TARGET_M } from "@/lib/rocket";

const cart = (drive: number): KitDesign => ({
  parts: ["chassis", "wheels", "battery", "motor", "gears"],
  drive,
});
const rocket = (water: number): KitDesign =>
  ({
    parts: ["bottle", "nozzle", "nose"],
    drive: 4,
    water,
    pressure: 300,
  }) as KitDesign;
const trial = (id: number, build: KitDesign, prediction: KitTrial["prediction"]): KitTrial => ({
  id,
  build,
  prediction,
});

describe("reflection", () => {
  it("scores guesses against the shared models", () => {
    for (const drive of [2, 8]) {
      const met = kitMeetsDeadline(cart(drive));
      expect(kitGoalMet(cart(drive))).toBe(met);
      expect(kitPredictionCorrect(trial(1, cart(drive), met ? "yes" : "no"))).toBe(true);
      expect(kitPredictionCorrect(trial(1, cart(drive), met ? "no" : "yes"))).toBe(false);
      expect(kitPredictionCorrect(trial(1, cart(drive), "unsure"))).toBeNull();
    }
    const r = rocket(30);
    expect(kitGoalMet(r)).toBe(simulateRocket(r).peak >= ROCKET_TARGET_M);
  });

  it("asks about a fair change without naming the direction", () => {
    const check = runCheck(trial(2, cart(8), "yes"), trial(1, cart(2), "no"));
    const text = check.questions.join(" ");
    expect(text).toContain("Only the drive setting changed since run #1");
    expect(text).toMatch(/up or down/);
    expect(text).not.toMatch(/because/);
  });

  it("flags several changes and handles a first run", () => {
    const changed = { ...cart(8), parts: [...cart(8).parts, "propeller" as const] };
    expect(runCheck(trial(2, changed, "yes"), trial(1, cart(2), "no")).questions[1]).toMatch(
      /2 things changed/,
    );
    expect(runCheck(trial(1, cart(4), "unsure")).matched).toBeNull();
  });

  it("lists model limits for both project types", () => {
    expect(modelNotes(cart(4)).ignores.join(" ")).toMatch(/Friction/);
    expect(modelNotes(rocket(30)).ignores.join(" ")).toMatch(/safely hold/);
  });
});

describe("realComparison", () => {
  it("compares a real cart time with the model and asks about left-out effects", () => {
    const sim = kitFinishTime(cart(4));
    const slow = realComparison(cart(4), sim * 1.5)!;
    expect(slow.unit).toBe("s");
    expect(slow.summary).toMatch(/50% slower/);
    expect(slow.questions[0]).toMatch(/friction/);
    expect(realComparison(cart(4), sim * 1.05)!.summary).toMatch(/close/);
  });

  it("handles rockets, bad input and builds that cannot run", () => {
    const r = rocket(30);
    const peak = simulateRocket(r).peak;
    expect(realComparison(r, peak * 0.5)!.summary).toMatch(/lower/);
    expect(realComparison(r, peak * 0.5)!.questions.join(" ")).not.toMatch(/safely/);
    expect(realComparison(r, 0)).toBeNull();
    expect(realComparison(r, Number.NaN)).toBeNull();
    expect(realComparison({ parts: ["chassis"], drive: 4 }, 3)).toBeNull();
  });
});

describe("workshopSteps", () => {
  it("marks progress and points to the next step", () => {
    const state = (s: ReturnType<typeof workshopSteps>) => s.map((x) => x.state).join(",");
    expect(state(workshopSteps({ built: false, runs: [], explained: false }))).toBe(
      "current,todo,todo,todo,todo",
    );
    const one = [trial(1, cart(2), "no")];
    expect(state(workshopSteps({ built: true, runs: one, explained: false }))).toBe(
      "done,done,current,todo,todo",
    );
    const fair = [...one, trial(2, cart(8), "yes")];
    expect(state(workshopSteps({ built: true, runs: fair, explained: true }))).toBe(
      "done,done,done,done,current",
    );
  });
});
