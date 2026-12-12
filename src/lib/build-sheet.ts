import { DEADLINE_S, TRACK_M } from "./physics";
import {
  PARTS,
  REAL_PART,
  describeKitDesign,
  isRocket,
  kitFinishTime,
  normalizeKitDesign,
  rocketSettings,
  validateKitBuild,
  type BuildSpec,
} from "./kit";
import { modelNotes } from "./reflection";
import { simulateRocket, ROCKET_TARGET_M } from "./rocket";

export type BuildSheet = {
  title: string;
  question: string;
  design: string;
  parts: { name: string; real: string }[];
  /** null when the virtual build is not complete, so there is no simulated value to compare. */
  simulated: { label: string; value: string } | null;
  measure: { what: string; unit: string; how: string };
  leftOut: string[];
  safety: string[];
};

/** Everything a student needs on paper to repeat their virtual design for real. Pure. */
export function buildSheet(spec: BuildSpec): BuildSheet {
  const d = normalizeKitDesign(spec);
  const rocket = isRocket(d);
  const ready = validateKitBuild(d).length === 0;
  const simulated = !ready
    ? null
    : rocket
      ? { label: "Simulated peak height", value: `${simulateRocket(d).peak.toFixed(1)} m` }
      : Number.isFinite(kitFinishTime(d))
        ? {
            label: `Simulated time to cross ${TRACK_M} m`,
            value: `${kitFinishTime(d).toFixed(2)} s`,
          }
        : null;
  const settings = rocketSettings(d);
  return {
    title: spec.title,
    question: spec.question,
    design: describeKitDesign(d),
    parts: d.parts.map((id) => ({ name: PARTS[id].name, real: REAL_PART[id] })),
    simulated,
    measure: rocket
      ? {
          what: "Highest point",
          unit: "m",
          how: `Time launch to the top, or sight the top with an angle finder from a known distance. Use ${settings.water}% water (${settings.water * 20} mL in a 2 L bottle) and ${settings.pressure} kPa, never above the launcher's limit. Target: ${ROCKET_TARGET_M} m.`,
        }
      : {
          what: `Time to cross ${TRACK_M} m`,
          unit: "s",
          how: `Mark a straight, flat ${TRACK_M} m course. Start from rest and time with a stopwatch. Challenge: ${DEADLINE_S} s or less.`,
        },
    leftOut: modelNotes(d).ignores.filter((s) => !/safely/i.test(s)),
    safety: [
      "Build and test only with your teacher's approval and supervision.",
      ...(rocket
        ? [
            "Use only a launcher your teacher provides or approves. Everyone wears eye protection and stands behind the line.",
            "Never pressurize a damaged bottle, and never lean over a pressurized rocket.",
          ]
        : ["Keep fingers and hair away from spinning propellers and gears."]),
      "Parts suggestions are general and have not been checked for safety.",
    ],
  };
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** A self-contained printable page. All text is escaped; no scripts or external resources. */
export function buildSheetHtml(sheet: BuildSheet): string {
  const li = (items: string[]) => items.map((s) => `<li>${esc(s)}</li>`).join("");
  const rows = [1, 2, 3].map((n) => `<tr><td>${n}</td><td></td><td></td></tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(sheet.title)} · Build sheet</title>
<style>
body{font:14px/1.45 system-ui,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #999}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #777;padding:8px;text-align:left}
.line{border-bottom:1px solid #777;height:26px}.muted{color:#555}.box{border:1px solid #777;padding:8px}
@media print{body{margin:0}}
</style></head><body>
<p class="muted">Science Simulator · Build sheet · Name: ____________________ Date: __________</p>
<h1>${esc(sheet.title)}</h1>
<p><strong>Question:</strong> ${esc(sheet.question)}</p>
<p><strong>My virtual design:</strong> ${esc(sheet.design)}</p>
<h2>1. Parts to get or make</h2><ul>${sheet.parts.map((p) => `<li><strong>${esc(p.name)}:</strong> ${esc(p.real)}</li>`).join("")}</ul>
<h2>2. Before you build: predict</h2>
<p>${sheet.simulated ? `${esc(sheet.simulated.label)}: <strong>${esc(sheet.simulated.value)}</strong>. ` : "Finish the virtual build to get a simulated value. "}My prediction for the real build, and why:</p>
<div class="line"></div><div class="line"></div>
<h2>3. Test it: ${esc(sheet.measure.what)} (${esc(sheet.measure.unit)})</h2>
<p class="muted">${esc(sheet.measure.how)}</p>
<table><tr><th>Trial</th><th>Measured (${esc(sheet.measure.unit)})</th><th>Notes</th></tr>${rows}
<tr><td>Average</td><td></td><td></td></tr></table>
<h2>4. Compare and explain</h2>
<p>The simulation leaves out:</p><ul>${li(sheet.leftOut)}</ul>
<p>Was my real result higher or lower than the simulation? Which of these could explain the difference, and how could I test that with one change?</p>
<div class="line"></div><div class="line"></div><div class="line"></div>
<h2>Safety</h2><ul>${li(sheet.safety)}</ul>
<p class="box">Teacher approval to build and test: ______________________</p>
<p class="muted">The simulation is a simplified teaching model. It does not verify that a real build is safe or will work.</p>
</body></html>`;
}
