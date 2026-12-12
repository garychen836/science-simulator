import { describe, expect, it } from "vitest";
import { PROJECTS } from "@/lib/projects";
import {
  compareKitDesigns,
  decodeBuildSpec,
  encodeBuildSpec,
  validateKitBuild,
  type KitDesign,
} from "@/lib/kit";
import { flightAt, simulateRocket } from "@/lib/rocket";

const rocket: KitDesign = {
  parts: ["bottle", "nozzle", "fins", "nose"],
  drive: 4,
  pressure: 250,
  water: 35,
};

describe("modular rocket connections", () => {
  it("requires a bottle and connected nozzle, not wheels or a car chassis", () => {
    expect(validateKitBuild(rocket)).toEqual([]);
    expect(validateKitBuild({ ...rocket, parts: ["bottle", "fins"] })).toContain(
      "Connect a nozzle to the pressure bottle.",
    );
    expect(validateKitBuild({ ...rocket, parts: [...rocket.parts, "wheels"] })).toContain(
      "Rocket parts launch vertically; remove the rolling-vehicle parts.",
    );
    expect(
      validateKitBuild({ parts: ["chassis", "wheels", "balloon", "nozzle"], drive: 4 }),
    ).toContain("Rocket attachments need a pressure bottle, not a vehicle chassis.");
  });
  it("only returns valid editable project starts and preserves launch settings in sharing", () => {
    for (const project of PROJECTS) expect(validateKitBuild(project.spec)).toEqual([]);
    const spec = PROJECTS.find((p) => p.id === "rocket")!.spec;
    expect(decodeBuildSpec(encodeBuildSpec(spec))).toEqual(spec);
    expect(decodeBuildSpec(JSON.stringify({ ...spec, water: 100 }))).toBeNull();
  });
});

describe("virtual flight", () => {
  it("loses water during thrust, coasts to a peak and returns to the ground", () => {
    const flight = simulateRocket(rocket);
    expect(flight.peak).toBeGreaterThan(10);
    expect(flight.points[0]?.waterKg).toBeCloseTo(0.7);
    expect(flight.points.at(-1)?.waterKg).toBeLessThan(0.7);
    expect(flight.points.at(-1)?.height).toBe(0);
    expect(flight.duration).toBeGreaterThan(flight.peakTime);
    expect(flight.points.some((p) => p.speed < 0)).toBe(true);
    expect(flightAt(flight, -1).height).toBe(0);
    expect(flightAt(flight, 100).height).toBe(0);
  });
  it("higher pressure gives a higher peak with the same water and parts", () => {
    expect(simulateRocket({ ...rocket, pressure: 300 }).peak).toBeGreaterThan(
      simulateRocket({ ...rocket, pressure: 200 }).peak,
    );
  });
  it("the nose reduces drag and an unpowered payload increases mass", () => {
    expect(simulateRocket(rocket).peak).toBeGreaterThan(
      simulateRocket({ ...rocket, parts: rocket.parts.filter((p) => p !== "nose") }).peak,
    );
    expect(simulateRocket({ ...rocket, parts: [...rocket.parts, "payload"] }).peak).toBeLessThan(
      simulateRocket(rocket).peak,
    );
  });
  it("supports an air-only pulse and rejects an unconnected launch", () => {
    expect(simulateRocket({ ...rocket, water: 0 }).peak).toBeGreaterThan(0);
    expect(simulateRocket({ ...rocket, parts: ["bottle"] }).peak).toBe(0);
  });
  it("stays finite and nonnegative throughout the permitted fill and pressure ranges", () => {
    for (const water of [0, 5, 35, 80])
      for (const pressure of [100, 250, 400]) {
        const flight = simulateRocket({ ...rocket, water, pressure });
        expect(flight.duration).toBeLessThanOrEqual(30);
        expect(
          flight.points.every((p) => Number.isFinite(p.height) && p.height >= 0 && p.waterKg >= 0),
        ).toBe(true);
      }
  });
});

describe("fair rocket comparisons", () => {
  it("one pressure or fill change is fair, two changes are not", () => {
    expect(compareKitDesigns(rocket, { ...rocket, pressure: 300 }).verdict).toBe("fair");
    expect(compareKitDesigns(rocket, { ...rocket, water: 40 }).verdict).toBe("fair");
    expect(compareKitDesigns(rocket, { ...rocket, pressure: 300, water: 40 }).verdict).toBe(
      "unfair",
    );
  });
  it("does not count an unused motor setting as a rocket experiment", () => {
    expect(compareKitDesigns(rocket, { ...rocket, drive: 8 }).verdict).toBe("same");
  });
});
