import { describe, expect, it } from "vitest";
import {
  INITIAL_SETTINGS as s,
  lampResult,
  robotResult,
  robotAt,
  compareActivity,
  decodeActivity,
  ACTIVITIES,
  allowedActivity,
  resistorChoices,
  stopRange,
} from "@/lib/activities";
it.each([
  [100, 10],
  [220, 1000 / 220],
  [470, 1000 / 470],
] as const)("lamp at %s ohms has reference current %s mA", (resistance, expected) => {
  expect(lampResult({ ...s, resistance }).currentMa).toBeCloseTo(expected, 8);
});
it("open switch means zero current", () => {
  expect(lampResult({ ...s, closed: false }).currentMa).toBe(0);
});
it("missing series connection is incomplete and cannot light", () => {
  expect(lampResult({ ...s, connected: false })).toMatchObject({
    currentMa: 0,
    lit: false,
    status: "Incomplete circuit",
  });
});
it("robot stops 20 cm from the obstacle after four seconds", () => {
  expect(robotResult(s)).toMatchObject({ gapCm: 20, travelCm: 80, seconds: 4 });
  expect(robotAt(s, 4)).toBe(20);
  expect(robotAt(s, 100)).toBe(20);
  expect(robotAt(s, 1)).toBe(80);
});
it("larger threshold stops farther away", () => {
  expect(robotResult({ ...s, stopCm: 50 })).toMatchObject({
    gapCm: 50,
    travelCm: 50,
    seconds: 2.5,
  });
});
it("missing sensor stops robot at start", () => {
  expect(robotResult({ ...s, sensor: false })).toMatchObject({
    gapCm: 100,
    travelCm: 0,
    seconds: 0,
  });
});
it("disconnected drive cannot move", () => {
  expect(robotResult({ ...s, connected: false }).travelCm).toBe(0);
});
it("fair tests need precisely one relevant change", () => {
  expect(compareActivity("lamp", s, { ...s, resistance: 470 }).fair).toBe(true);
  expect(compareActivity("lamp", s, { ...s, resistance: 470, closed: false }).fair).toBe(false);
  expect(compareActivity("robot", s, { ...s, stopCm: 40 }).fair).toBe(true);
  expect(compareActivity("robot", s, s).fair).toBe(false);
});
it("shared lesson validation rejects malformed input", () => {
  expect(decodeActivity(JSON.stringify(ACTIVITIES.lamp.spec))).toEqual(ACTIVITIES.lamp.spec);
  expect(decodeActivity('{"kind":"unknown"}')).toBeNull();
});

import { activityPick, activityTray } from "@/lib/activities";
describe("free wiring of the Lamp", () => {
  it("accepts the connections in any order and removes each from the tray", () => {
    expect(activityTray("lamp", [])).toEqual([
      "Cell and switch",
      "Resistor and LED",
      "Return wire",
    ]);
    const first = activityPick("lamp", [], "Return wire");
    expect(first).toMatchObject({ ok: true, index: 2 });
    expect(activityTray("lamp", [2])).toEqual(["Cell and switch", "Resistor and LED"]);
    expect(activityPick("lamp", [2], "Return wire").ok).toBe(false);
  });
});
it("the Robot project is no longer offered", () => {
  expect(decodeActivity(JSON.stringify(ACTIVITIES.robot.spec))).toBeNull();
});

it("holds Robot stop distance and Lamp resistor inside the teacher's limits", () => {
  expect(stopRange({ stopMin: 40, stopMax: 20 })).toEqual({ min: 20, max: 40 });
  expect(allowedActivity({ stopMin: 30, stopMax: 40 }, s).stopCm).toBe(30);
  expect(allowedActivity({ stopMin: 10, stopMax: 20 }, { ...s, stopCm: 50 }).stopCm).toBe(20);
  expect(resistorChoices({ resistors: [470, 100] })).toEqual([100, 470]);
  expect(allowedActivity({ resistors: [100, 470] }, s).resistance).toBe(100);
});
it("carries limits in the lesson link and rejects a single-resistor lesson", () => {
  const spec = { ...ACTIVITIES.lamp.spec, resistors: [100, 470] };
  expect(resistorChoices(decodeActivity(JSON.stringify(spec))!)).toEqual([100, 470]);
  expect(decodeActivity(JSON.stringify({ ...ACTIVITIES.lamp.spec, resistors: [100] }))).toBeNull();
});

import { lampResult as lamp, INITIAL_SETTINGS as base } from "@/lib/activities";
describe("choosing the LED", () => {
  // Hand calculation: (3 − 2.2) V / 220 Ω = 3.636 mA; (3 − 3.0) V leaves nothing to drive current.
  it("a green LED passes less current than a red one with the same resistor", () => {
    expect(lamp({ ...base, led: "red" }).currentMa).toBeCloseTo(4.545, 3);
    expect(lamp({ ...base, led: "green" }).currentMa).toBeCloseTo(3.636, 3);
  });
  it("a blue LED does not light from a 3 V cell, and the status says why", () => {
    const blue = lamp({ ...base, led: "blue" });
    expect(blue.lit).toBe(false);
    expect(blue.status).toContain("3.0 V");
  });
});
