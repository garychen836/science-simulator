import { describe, expect, it } from "vitest";
import {
  EMPTY_BUILD,
  compareKitDesigns,
  decodeBuildSpec,
  driveRange,
  withDriveRange,
  rocketRange,
  withRocketRange,
  rocketSettings,
  encodeBuildSpec,
  kitFinishTime,
  kitMass,
  kitPositionAt,
  kitThrust,
  validateKitBuild,
  type BuildSpec,
  type KitDesign,
} from "@/lib/kit";

const geared: KitDesign = {
  parts: ["chassis", "wheels", "battery", "motor", "gears"],
  drive: 4,
};

describe("workshop kit connections", () => {
  it("does not let an empty chassis or an unpowered motor run", () => {
    expect(validateKitBuild(EMPTY_BUILD)).toContain("Add wheels and axles so it can roll.");
    expect(
      validateKitBuild({ parts: ["chassis", "wheels", "motor", "gears"], drive: 4 }),
    ).toContain("Connect a battery to power the motor.");
    expect(
      validateKitBuild({ parts: ["chassis", "wheels", "battery", "motor"], drive: 4 }),
    ).toContain("Connect the motor to gears or a propeller; spinning alone cannot push the car.");
  });

  it("accepts a complete geared drive and derives its mass and acceleration", () => {
    expect(validateKitBuild(geared)).toEqual([]);
    expect(kitMass(geared)).toBeCloseTo(2.4);
    expect(kitThrust(geared)).toBe(4);
    expect(kitFinishTime(geared)).toBeCloseTo(Math.sqrt(12), 8);
  });

  it("adds independent pushes and the parcel's 2 kg without trusting a supplied measurement", () => {
    const hybrid: KitDesign = { ...geared, parts: [...geared.parts, "balloon", "sail", "parcel"] };
    expect(kitThrust(hybrid)).toBe(11.5);
    expect(kitMass(hybrid)).toBeCloseTo(4.7);
  });

  it("a build with no working drive never moves", () => {
    const stuck: KitDesign = { parts: ["chassis", "wheels", "parcel"], drive: 8 };
    expect(kitThrust(stuck)).toBe(0);
    expect(kitPositionAt(stuck, 10)).toBe(0);
    expect(kitFinishTime(stuck)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("workshop fair tests", () => {
  it("changing exactly one part is fair", () => {
    expect(
      compareKitDesigns(geared, { ...geared, parts: [...geared.parts, "parcel"] }).verdict,
    ).toBe("fair");
    expect(compareKitDesigns(geared, { ...geared, drive: 5 }).verdict).toBe("fair");
  });

  it("changing a part and the drive together is not fair", () => {
    const changed: KitDesign = { ...geared, drive: 5, parts: [...geared.parts, "parcel"] };
    expect(compareKitDesigns(geared, changed).verdict).toBe("unfair");
    expect(compareKitDesigns(geared, geared).verdict).toBe("same");
  });
});

describe("shareable builds", () => {
  it("round-trips a validated build and removes duplicate parts", () => {
    const spec: BuildSpec = { ...EMPTY_BUILD, ...geared, parts: [...geared.parts, "motor"] };
    expect(decodeBuildSpec(encodeBuildSpec(spec))?.parts).toEqual(geared.parts);
    expect(decodeBuildSpec("not json")).toBeNull();
  });
});

describe("teacher limits on motor drive", () => {
  it("uses the whole range until the teacher narrows it", () => {
    expect(driveRange({})).toEqual({ min: 2, max: 8 });
  });
  it("keeps the drive inside the teacher's range and survives a shared link", () => {
    const limited = withDriveRange({ ...EMPTY_BUILD, drive: 8 }, 3, 5);
    expect(limited.drive).toBe(5);
    expect(driveRange(decodeBuildSpec(encodeBuildSpec(limited))!)).toEqual({ min: 3, max: 5 });
  });
  it("orders a reversed range", () => {
    expect(driveRange(withDriveRange(EMPTY_BUILD, 7, 3))).toEqual({ min: 3, max: 7 });
  });
});

describe("teacher limits on Rocket settings", () => {
  const rocket: BuildSpec = {
    ...EMPTY_BUILD,
    parts: ["bottle", "nozzle"],
    pressure: 400,
    water: 0,
  };
  it("allows the whole range until the teacher narrows it", () => {
    expect(rocketRange(rocket)).toEqual({
      pressure: { min: 100, max: 400 },
      water: { min: 0, max: 80 },
      limited: false,
    });
  });
  it("keeps the current pressure and water inside the limits and survives the lesson link", () => {
    const limited = withRocketRange(
      withRocketRange(rocket, { pressureMin: 200, pressureMax: 300 }),
      { waterMin: 20, waterMax: 50 },
    );
    expect(rocketSettings(limited)).toEqual({ pressure: 300, water: 20 });
    const range = rocketRange(decodeBuildSpec(encodeBuildSpec(limited))!);
    expect(range.pressure).toEqual({ min: 200, max: 300 });
    expect(range.water).toEqual({ min: 20, max: 50 });
    expect(range.limited).toBe(true);
  });
  it("fixes pressure when lowest and highest are equal, and snaps to slider steps", () => {
    const fixed = withRocketRange(rocket, { pressureMin: 270, pressureMax: 270 });
    expect(rocketRange(fixed).pressure).toEqual({ min: 275, max: 275 });
    expect(rocketSettings(fixed).pressure).toBe(275);
  });
});

import { familyParts, libraryFor } from "@/lib/kit";
describe("component library by kind of build", () => {
  it("offers rocket parts only once a pressure bottle is on the bench", () => {
    expect(libraryFor(["chassis"]).parts).not.toContain("fins");
    expect(libraryFor(["chassis"]).parts).toContain("propeller");
    expect(libraryFor(["bottle"])).toMatchObject({ family: "rocket" });
    expect(libraryFor(["bottle"]).parts).toEqual(["bottle", "nozzle", "fins", "nose", "payload"]);
  });
  it("drops rocket attachments left on a cart", () => {
    expect(familyParts(["chassis", "nozzle", "fins"])).toEqual(["chassis"]);
    expect(familyParts(["bottle", "fins", "wheels"])).toEqual(["bottle", "fins"]);
  });
});
