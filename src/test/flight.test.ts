import { describe, expect, it } from "vitest";
import { isAirplaneRequest } from "@/lib/studio.server";
import { allowedPlane, comparePlanes, flightResult } from "@/lib/flight";
import {
  AIRPLANE_TEMPLATE,
  checkProject,
  graphProjectSchema,
  planeOf,
  withWing,
} from "@/lib/graph";

const run = (thrust: number, span: number, chord: number) => {
  const r = flightResult({ thrust, span, chord });
  return {
    thrust,
    span,
    chord,
    takeoffSpeed: r.takeoffSpeed,
    topSpeed: r.topSpeed,
    flies: r.flies,
  };
};

describe("illustrative level flight", () => {
  // Hand calculation for 1 N thrust, 80 cm span, 15 cm chord:
  // area 0.12 m²; mass 0.15 + 0.6 × 0.12 = 0.222 kg; weight 2.178 N;
  // take-off speed √(2 × 2.178 / (1.2 × 0.12)) = 5.50 m/s;
  // drag area 0.12 × 0.08 + 0.002 = 0.0116 m²; top speed √(2 / (1.2 × 0.0116)) = 11.99 m/s;
  // thrust needed 0.6 × 30.25 × 0.0116 = 0.2105 N.
  it("matches the hand-calculated reference flight", () => {
    const r = flightResult({ thrust: 1, span: 80, chord: 15 });
    expect(r.area).toBeCloseTo(0.12, 6);
    expect(r.mass).toBeCloseTo(0.222, 6);
    expect(r.takeoffSpeed).toBeCloseTo(5.5, 2);
    expect(r.topSpeed).toBeCloseTo(11.99, 2);
    expect(r.thrustNeeded).toBeCloseTo(0.2105, 3);
    expect(r.flies).toBe(true);
  });
  it("too little thrust cannot reach take-off speed", () => {
    const r = flightResult({ thrust: 0.1, span: 40, chord: 8 });
    expect(r.flies).toBe(false);
    expect(r.runway).toBe(Infinity);
  });
  it("a bigger wing takes off slower and tops out slower", () => {
    const small = flightResult({ thrust: 1, span: 60, chord: 10 });
    const big = flightResult({ thrust: 1, span: 120, chord: 20 });
    expect(big.takeoffSpeed).toBeLessThan(small.takeoffSpeed);
    expect(big.topSpeed).toBeLessThan(small.topSpeed);
  });
  it("keeps settings inside the allowed ranges", () => {
    expect(allowedPlane({ thrust: 9, span: 5, chord: 99 })).toEqual({
      thrust: 2,
      span: 40,
      chord: 25,
    });
  });
  it("explains a one-change comparison and flags two changes", () => {
    expect(comparePlanes(run(0.5, 80, 15), run(1, 80, 15))).toContain(
      "More thrust raised the top speed",
    );
    expect(comparePlanes(run(1, 60, 15), run(1, 100, 15))).toContain(
      "bigger wing takes off more slowly",
    );
    expect(comparePlanes(run(0.5, 60, 15), run(1, 100, 15))).toContain("one thing at a time");
  });
});

describe("reviewed airplane build", () => {
  it("is valid, connected and free of overlaps", () => {
    expect(graphProjectSchema.safeParse(AIRPLANE_TEMPLATE).success).toBe(true);
    expect(checkProject(AIRPLANE_TEMPLATE)).toEqual([]);
  });
  it("has a wing the flight test can read and resize", () => {
    expect(planeOf(AIRPLANE_TEMPLATE)).toMatchObject({ span: 80, chord: 15 });
    const wider = withWing(AIRPLANE_TEMPLATE, { span: 120, chord: 20 });
    expect(planeOf(wider)).toMatchObject({ span: 120, chord: 20 });
    expect(checkProject(wider)).toEqual([]);
  });
  it("the turbine has no wing, so it gets no flight test", () => {
    expect(
      planeOf({
        ...AIRPLANE_TEMPLATE,
        components: AIRPLANE_TEMPLATE.components.filter((c) => c.id !== "wing"),
        connections: [],
      }),
    ).toBeNull();
  });
});

describe("airplane requests", () => {
  const ask = (title: string) => ({ title, objective: "Explain how it works.", concept: "" });
  it("start from the reviewed airplane, other requests do not", () => {
    expect(isAirplaneRequest(ask("How does an airplane fly?"))).toBe(true);
    expect(isAirplaneRequest(ask("Glider wings"))).toBe(true);
    expect(isAirplaneRequest(ask("Wind turbine"))).toBe(false);
    expect(isAirplaneRequest(ask("Planetary gears"))).toBe(false);
  });
});
