import { describe, expect, it } from "vitest";
import {
  compareRealLampCurrent,
  formatLabNotebook,
  formatLampNotebook,
  notebookFilename,
  verifyWindEvidence,
} from "@/lib/evidence";
import type { WindRun } from "@/lib/turbine";

const base: WindRun = { wind: 5, blade: 30, count: 3, pitch: 15, yaw: 0, rpm: 477 };

describe("verifyWindEvidence", () => {
  it("verifies single-variable wind, blade, pitch, and yaw claims", () => {
    expect(verifyWindEvidence(base, { ...base, wind: 8 }, "wind_cubic").ok).toBe(true);
    expect(verifyWindEvidence(base, { ...base, blade: 40 }, "blade_area").ok).toBe(true);
    expect(verifyWindEvidence(base, { ...base, pitch: 45 }, "pitch_capture").ok).toBe(true);
    expect(verifyWindEvidence(base, { ...base, yaw: 30 }, "yaw_headon").ok).toBe(true);
  });

  it("rejects mismatched single-variable claims with escalated hints", () => {
    const res = verifyWindEvidence(base, { ...base, wind: 8 }, "blade_area");
    expect(res.ok).toBe(false);
    expect(res.depth1Hint.length).toBeGreaterThan(10);
    expect(res.depth2Hint.length).toBeGreaterThan(10);
  });

  it("accepts unfair_test and rejects single-cause claims when multiple variables change", () => {
    const bothChanged: WindRun = { ...base, wind: 8, blade: 40 };
    expect(verifyWindEvidence(base, bothChanged, "unfair_test").ok).toBe(true);
    expect(verifyWindEvidence(base, bothChanged, "wind_cubic").ok).toBe(false);
  });

  it("rejects identical runs and blade-count-only pairs", () => {
    expect(verifyWindEvidence(base, base, "wind_cubic").ok).toBe(false);
    expect(verifyWindEvidence(base, { ...base, count: 4 }, "wind_cubic").ok).toBe(false);
  });

  it("rejects pairs where neither run generates power", () => {
    const low1: WindRun = { ...base, wind: 1, rpm: 0 };
    const low2: WindRun = { ...base, wind: 1.5, rpm: 0 };
    const res = verifyWindEvidence(low1, low2, "wind_cubic");
    expect(res.ok).toBe(false);
    expect(res.feedback).toMatch(/neither cited test generated electrical power/i);
  });
});

describe("formatLabNotebook and notebookFilename", () => {
  it("formats a complete markdown notebook and clean filename", () => {
    expect(notebookFilename("Wind turbine: from wind to electricity")).toBe(
      "science-simulator-notebook-wind-turbine-from-wind-to-electricity.md",
    );

    const md = formatLabNotebook({
      title: "Wind turbine",
      grade: "Grade 7",
      objective: "Explain wind energy transfer.",
      teacherLimits: "wind 0–12 m/s · blades 15–40 cm",
      prediction: "faster",
      runs: [base, { ...base, wind: 8, rpm: 764 }],
      proof: {
        runAIndex: 0,
        runBIndex: 1,
        claimId: "wind_cubic",
        claimLabel: "Only wind speed changed — faster wind produces sharply more power (speed cubed).",
      },
      explanation: "Doubling wind speed raises power strongly.",
      realObservation: "Box fan gave 2.4 V.",
      assumptions: ["Air density is 1.2 kg/m³."],
    });

    expect(md).toContain("# Science Simulator Lab Notebook: Wind turbine");
    expect(md).toContain("Teacher limits:");
    expect(md).toContain("| 1 | 5 |");
    expect(md).toContain("Test 1 vs. Test 2");
    expect(md).toContain("Doubling wind speed raises power strongly.");
    expect(md).toContain("Box fan gave 2.4 V.");
    expect(md).toContain("Air density is 1.2 kg/m³.");
  });
});

describe("compareRealLampCurrent and formatLampNotebook", () => {
  it("explains close, lower, higher, and zero multimeter readings", () => {
    expect(compareRealLampCurrent(4.5, 4.4)).toMatch(/close to the model/i);
    expect(compareRealLampCurrent(4.5, 3.1)).toMatch(/battery internal resistance|contact resistance/i);
    expect(compareRealLampCurrent(4.5, 5.8)).toMatch(/above 3\.0 V/i);
    expect(compareRealLampCurrent(0, 0)).toMatch(/measured 0 mA/i);
    expect(compareRealLampCurrent(0, 1.2)).toMatch(/3\.1–3\.2 V/i);
  });

  it("formats a complete Lamp markdown notebook with real multimeter comparison", () => {
    const md = formatLampNotebook({
      title: "Lamp",
      objective: "Explain why resistance changes current.",
      allowedResistors: [100, 220],
      runs: [
        {
          prediction: "yes",
          settings: {
            resistance: 220,
            led: "red",
            closed: true,
            sensor: true,
            stopCm: 20,
            connected: true,
          },
        },
      ],
      explanation: "Larger resistance reduced current.",
      measuredMa: 4.1,
      assumptions: "Ideal 3 V cell.",
    });

    expect(md).toContain("# Science Simulator Lab Notebook: Lamp");
    expect(md).toContain("100, 220 Ω");
    expect(md).toContain("4.55 mA");
    expect(md).toContain("4.1 mA");
    expect(md).toContain("Larger resistance reduced current.");
    expect(md).toContain("Ideal 3 V cell.");
  });
});
