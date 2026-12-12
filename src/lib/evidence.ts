import { BEST_PITCH_DEG, formatWatts, windPower, type WindRun } from "./turbine";
import { LED_TYPES, lampResult, type ActivityRun } from "./activities";

export const EVIDENCE_CLAIMS = [
  {
    id: "wind_cubic",
    label: "Only wind speed changed — faster wind produces sharply more power (speed cubed).",
  },
  {
    id: "blade_area",
    label: "Only blade length changed — longer blades sweep a larger circle and capture more wind.",
  },
  {
    id: "pitch_capture",
    label: `Only blade pitch changed — blades near ${BEST_PITCH_DEG}° capture the most; flat or steep blades lose power.`,
  },
  {
    id: "yaw_headon",
    label: "Only the angle to the wind changed — turning away reduces the head-on wind speed.",
  },
  {
    id: "unfair_test",
    label: "More than one setting changed — this pair cannot isolate a single cause yet.",
  },
] as const;

export type EvidenceClaimId = (typeof EVIDENCE_CLAIMS)[number]["id"];

export type VerifiedProof = {
  runAIndex: number;
  runBIndex: number;
  claimId: EvidenceClaimId;
  claimLabel: string;
};

export type EvidenceVerification = {
  ok: boolean;
  feedback: string;
  depth1Hint: string;
  depth2Hint: string;
};

const pitchOf = (run: WindRun) => run.pitch ?? BEST_PITCH_DEG;
const yawOf = (run: WindRun) => run.yaw ?? 0;

export function electricalPowerOf(run: WindRun): number {
  return windPower(run.wind, run.blade ?? 0, { pitch: pitchOf(run), yaw: yawOf(run) }).electrical;
}

export function verifyWindEvidence(
  a: WindRun,
  b: WindRun,
  claim: EvidenceClaimId,
): EvidenceVerification {
  const changed: Exclude<EvidenceClaimId, "unfair_test">[] = [];
  if (a.wind !== b.wind) changed.push("wind_cubic");
  if (a.blade !== b.blade) changed.push("blade_area");
  if (pitchOf(a) !== pitchOf(b)) changed.push("pitch_capture");
  if (yawOf(a) !== yawOf(b)) changed.push("yaw_headon");

  if (changed.length === 0) {
    return {
      ok: false,
      feedback: "No modelled setting changed between those two tests.",
      depth1Hint:
        "Compare the wind, blade length, pitch, and angle columns for your two chosen tests. Did any modelled setting change?",
      depth2Hint:
        "Choose two tests where one modelled setting differs. Remember this model does not use blade count.",
    };
  }

  if (changed.length > 1) {
    if (claim === "unfair_test") {
      return {
        ok: true,
        feedback:
          "Right — more than one setting changed, so this pair cannot isolate a single cause. Run a pair where only one setting changes.",
        depth1Hint: "",
        depth2Hint: "",
      };
    }
    return {
      ok: false,
      feedback: "Check whether your two cited tests actually kept every other setting fixed.",
      depth1Hint:
        "Look across all four setting columns for the two tests you chose. How many settings changed?",
      depth2Hint:
        "A fair test changes only one modelled setting at a time. Either pick a single-variable pair or select the unfair-test claim.",
    };
  }

  const pa = electricalPowerOf(a);
  const pb = electricalPowerOf(b);

  if (pa === 0 && pb === 0) {
    return {
      ok: false,
      feedback:
        "Neither cited test generated electrical power, so this pair cannot confirm a power-change claim yet.",
      depth1Hint:
        "Look at the electrical power column for both tests. Did the rotor turn and generate power?",
      depth2Hint:
        "Record at least one test above 2 m/s with non-flat blade pitch so you can compare non-zero power.",
    };
  }

  const expected = changed[0];
  if (claim === expected) {
    return {
      ok: true,
      feedback:
        "Your cited tests and explanation match. You isolated one variable and backed your claim with data.",
      depth1Hint: "",
      depth2Hint: "",
    };
  }

  return {
    ok: false,
    feedback: "Your cited tests do not match that explanation yet.",
    depth1Hint:
      "Check which single column changed between your two cited tests, then compare the electrical power column.",
    depth2Hint:
      "Match the explanation to the one setting that differed between Test A and Test B (wind speed, blade length, blade pitch, or angle to the wind).",
  };
}

export function notebookFilename(title: string): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "experiment";
  return `science-simulator-notebook-${slug}.md`;
}

export function formatLabNotebook(input: {
  title: string;
  grade: string;
  objective: string;
  teacherLimits: string;
  prediction: string | null;
  runs: readonly WindRun[];
  proof: VerifiedProof | null;
  explanation: string;
  realObservation: string;
  assumptions: readonly string[];
}): string {
  const lines: string[] = [
    `# Science Simulator Lab Notebook: ${input.title}`,
    "",
    `- **Grade level:** ${input.grade}`,
    `- **Learning objective:** ${input.objective}`,
    `- **Teacher limits:** ${input.teacherLimits}`,
    `- **Initial prediction:** ${input.prediction ?? "Not recorded"}`,
    "",
    "## Saved Virtual Tests",
    "",
  ];

  if (input.runs.length === 0) {
    lines.push("_No virtual tests recorded yet._", "");
  } else {
    lines.push(
      "| Test | Wind (m/s) | Blades | Pitch (°) | Off wind (°) | Rotor speed (RPM) | Electrical power |",
      "| --- | --- | --- | --- | --- | --- | --- |",
    );
    input.runs.forEach((run, index) => {
      const watts = formatWatts(electricalPowerOf(run));
      lines.push(
        `| ${index + 1} | ${run.wind} | ${run.count ?? 3} × ${run.blade ?? 0} cm | ${pitchOf(run)} | ${yawOf(run)} | ${Math.round(run.rpm)} | ${watts} |`,
      );
    });
    lines.push("");
  }

  lines.push("## Evidence-Cited Proof", "");
  if (input.proof) {
    lines.push(
      `- **Cited runs:** Test ${input.proof.runAIndex + 1} vs. Test ${input.proof.runBIndex + 1}`,
      `- **Verified claim:** ${input.proof.claimLabel}`,
      "",
    );
  } else {
    lines.push("_No cited proof verified yet._", "");
  }

  lines.push(
    "## Student Explanation",
    "",
    input.explanation.trim() || "_Not recorded yet._",
    "",
    "## Real-World Build Observation",
    "",
    input.realObservation.trim() || "_Not recorded yet._",
    "",
    "## Model Assumptions",
    "",
  );

  if (input.assumptions.length === 0) {
    lines.push("_No electrical power model attached._");
  } else {
    for (const assumption of input.assumptions) {
      lines.push(`- ${assumption}`);
    }
  }
  lines.push("");

  return lines.join("\n");
}

export function compareRealLampCurrent(simulatedMa: number, measuredMa: number): string {
  if (!Number.isFinite(measuredMa) || measuredMa < 0) return "";
  if (simulatedMa === 0 && measuredMa === 0) {
    return "Both the model and your circuit measured 0 mA. Check whether the loop is open or whether the cell voltage is below the LED's forward voltage.";
  }
  if (simulatedMa === 0 && measuredMa > 0) {
    return `The model predicted 0 mA, while your circuit measured ${measuredMa.toFixed(1)} mA. Two fresh AA cells often measure 3.1–3.2 V rather than exactly 3.0 V — could that extra voltage explain the difference?`;
  }
  const relDiff = (measuredMa - simulatedMa) / simulatedMa;
  if (Math.abs(relDiff) <= 0.15) {
    return `Your real reading (${measuredMa.toFixed(1)} mA) is close to the model (${simulatedMa.toFixed(1)} mA). Small differences are expected from ±5% resistor tolerance and LED forward-voltage spread.`;
  }
  if (relDiff < -0.15) {
    return `Your real reading (${measuredMa.toFixed(1)} mA) is lower than the model (${simulatedMa.toFixed(1)} mA). What real-world effects — such as battery internal resistance, clip contact resistance, or a higher LED voltage drop — could reduce current?`;
  }
  return `Your real reading (${measuredMa.toFixed(1)} mA) is higher than the model (${simulatedMa.toFixed(1)} mA). Fresh AA cells can start above 3.0 V and real resistors have ±5% tolerance — what would measuring the cell voltage directly tell you?`;
}

export function formatLampNotebook(input: {
  title: string;
  objective: string;
  allowedResistors: readonly number[];
  runs: readonly ActivityRun[];
  explanation: string;
  measuredMa?: number | null;
  assumptions: string;
}): string {
  const lines: string[] = [
    `# Science Simulator Lab Notebook: ${input.title}`,
    "",
    `- **Learning objective:** ${input.objective}`,
    `- **Teacher-allowed resistors:** ${input.allowedResistors.join(", ")} Ω`,
    "",
    "## Saved Circuit Tests",
    "",
  ];

  if (input.runs.length === 0) {
    lines.push("_No circuit tests recorded yet._", "");
  } else {
    lines.push(
      "| Test | LED | Resistor | Switch | Return wire | Prediction | Calculated current | Status |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
    );
    input.runs.forEach((trial, index) => {
      const lamp = lampResult(trial.settings);
      const ledLabel = LED_TYPES[trial.settings.led ?? "red"].name;
      lines.push(
        `| ${index + 1} | ${ledLabel} | ${trial.settings.resistance} Ω | ${trial.settings.closed ? "Closed" : "Open"} | ${trial.settings.connected ? "Connected" : "Open"} | ${trial.prediction} | ${lamp.currentMa.toFixed(2)} mA | ${lamp.status} |`,
      );
    });
    lines.push("");
  }

  lines.push(
    "## Student Explanation",
    "",
    input.explanation.trim() || "_Not recorded yet._",
    "",
  );

  if (typeof input.measuredMa === "number" && Number.isFinite(input.measuredMa) && input.measuredMa >= 0) {
    const referenceRun = input.runs.at(-1);
    const simulatedMa = referenceRun ? lampResult(referenceRun.settings).currentMa : 0;
    const comparison = compareRealLampCurrent(simulatedMa, input.measuredMa);
    lines.push(
      "## Real Circuit Comparison",
      "",
      `- **Measured current:** ${input.measuredMa.toFixed(1)} mA`,
      ...(comparison ? [`- **Comparison:** ${comparison}`] : []),
      "",
    );
  }

  lines.push("## Model Assumptions", "", input.assumptions.trim(), "");
  return lines.join("\n");
}
