import { describe, expect, it } from "vitest";
import {
  assemblyAdvance,
  assemblyDesign,
  assemblySteps,
  BEGINNER_CAR,
  KIT_POINTS,
  powerPath,
} from "@/lib/assembly";
import { pickPart, placeChoices, placedDesign, trayParts } from "@/lib/assembly";
import type { PartId } from "@/lib/kit";
import { decodeBuildSpec, encodeBuildSpec, kitMass, kitThrust, validateKitBuild } from "@/lib/kit";

describe("beginner assembly", () => {
  it("adds only the current step and back/undo removes that same step", () => {
    const steps = assemblySteps(BEGINNER_CAR);
    expect(assemblyDesign(BEGINNER_CAR, 0).parts).toEqual([]);
    expect(assemblyDesign(BEGINNER_CAR, 1).parts).toEqual(["chassis"]);
    let count = 0;
    for (const step of steps) {
      const before = assemblyDesign(BEGINNER_CAR, count).parts;
      count = assemblyAdvance(count, steps.length, "next");
      expect(assemblyDesign(BEGINNER_CAR, count).parts).toEqual([...before, ...step.parts]);
      expect(
        assemblyDesign(BEGINNER_CAR, assemblyAdvance(count, steps.length, "back")).parts,
      ).toEqual(before);
    }
    expect(assemblyDesign(BEGINNER_CAR, count).parts).toEqual(BEGINNER_CAR.parts);
    expect(assemblyAdvance(count, steps.length, "replay")).toBe(0);
    expect(assemblyAdvance(0, steps.length, "back")).toBe(0);
  });
  it("connects the propeller shaft directly to the motor output axis", () => {
    expect(KIT_POINTS.shaftStart).toBeCloseTo(KIT_POINTS.motor[0] + KIT_POINTS.motorLength / 2);
    expect(KIT_POINTS.shaftEnd).toBe(KIT_POINTS.propeller[0]);
    expect(KIT_POINTS.motor.slice(1)).toEqual(KIT_POINTS.propeller.slice(1));
  });
  it("uses propeller thrust rather than driven wheels with the existing defined model", () => {
    expect(validateKitBuild(BEGINNER_CAR)).toEqual([]);
    expect(kitThrust(BEGINNER_CAR)).toBe(3);
    expect(kitMass(BEGINNER_CAR)).toBeCloseTo(2.4);
    expect(powerPath(BEGINNER_CAR)).toContain("wheels roll");
  });
  it("shares teacher content without student answers", () => {
    const withPrivateData = { ...BEGINNER_CAR, prediction: "yes", explanation: "private answer" };
    const encoded = encodeBuildSpec(withPrivateData);
    expect(encoded).not.toContain("private answer");
    expect(encoded).not.toContain("prediction");
    expect(decodeBuildSpec(encoded)?.objective).toBe(BEGINNER_CAR.objective);
  });
});

describe("free assembly of kit parts", () => {
  const build = {
    parts: ["chassis", "wheels", "motor", "battery", "propeller"] as PartId[],
    drive: 4,
  };
  it("the tray holds only parts not yet placed, in name order", () => {
    expect(trayParts(build, [])).toEqual(["battery", "chassis", "motor", "propeller", "wheels"]);
    expect(trayParts(build, ["motor", "propeller"])).toEqual(["battery", "chassis", "wheels"]);
  });
  it("any part can start the build, and several parts are valid next", () => {
    for (const id of build.parts) expect(pickPart(build, [], id).ok).toBe(true);
    const next = build.parts.filter(
      (id) => id !== "chassis" && pickPart(build, ["chassis"], id).ok,
    );
    expect(next.sort()).toEqual(["battery", "motor", "wheels"]);
    expect(pickPart(build, ["motor"], "propeller").ok).toBe(true);
  });
  it("a part with nothing to connect to waits, without being told what to place", () => {
    const wrong = pickPart(build, ["chassis"], "propeller");
    expect(wrong.ok).toBe(false);
    expect(wrong.message).not.toMatch(/motor/i);
  });
  it("offers every part on the workbench, with every real connection correct", () => {
    expect(placeChoices(build, ["chassis"], "motor")).toEqual([]);
    const options = placeChoices(build, ["chassis", "wheels", "motor"], "battery");
    expect(options.map((o) => o.id)).toEqual(["chassis", "wheels", "motor"]);
    expect(options.filter((o) => o.correct).map((o) => o.id)).toEqual(["chassis", "motor"]);
  });
  it("shows only the placed parts", () => {
    expect(placedDesign(build, ["propeller", "motor"]).parts).toEqual(["motor", "propeller"]);
  });
});
