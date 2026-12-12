/**
 * Illustrative rotor response for the wind-turbine project. This is a teaching
 * model, not turbine performance: it assumes the blade tips travel a fixed
 * multiple of the wind speed, with no load, and a start-up wind below which
 * the rotor does not turn. Power is modelled separately by `windPower` below.
 */
export const WIND_MAX_MS = 12;
export const START_WIND_MS = 2;
export const TIP_SPEED_RATIO = 3;

export const ROTOR_ASSUMPTIONS = [
  `The blade tips move ${TIP_SPEED_RATIO} times as fast as the wind.`,
  `Below ${START_WIND_MS} m/s the wind is too weak to start the rotor.`,
  "The wind is steady and blows straight at the rotor.",
  "Rotor speed ignores the load of the generator, and the number of blades is not modelled.",
  "Only the part of the wind blowing straight at the rotor drives it: head-on wind = wind speed × cos(angle to the wind).",
  "Blade pitch changes the captured power but not the modelled rotor speed, except that flat or edge-on blades do not turn at all. On a real rotor, steeper blades turn more slowly with more twisting force.",
];

/** Blade pitch (degrees between a blade and the plane it spins in) that captures the most here. */
export const BEST_PITCH_DEG = 15;
export const PITCH_MAX_DEG = 60;
export const YAW_MAX_DEG = 60;
/** How the rotor is aimed: blade pitch and the angle between the rotor's axis and the wind. */
export type Aim = { pitch?: number; yaw?: number };

/**
 * Share of the best capture a flat blade keeps at a given pitch. Illustrative:
 * 0 when flat (nothing pushes the blade round), 1 at 15°, falling to 0 edge-on at 60°.
 */
export function pitchShare(pitchDeg = BEST_PITCH_DEG): number {
  const p = Math.min(Math.max(pitchDeg, 0), PITCH_MAX_DEG);
  const off =
    p <= BEST_PITCH_DEG
      ? (BEST_PITCH_DEG - p) / BEST_PITCH_DEG
      : (p - BEST_PITCH_DEG) / (PITCH_MAX_DEG - BEST_PITCH_DEG);
  return Math.max(0, 1 - off * off);
}

/** The part of the wind (m/s) that blows straight at a rotor turned yawDeg away from it. */
export function headOnWind(windMs: number, yawDeg = 0): number {
  const yaw = Math.min(Math.max(yawDeg, 0), 90);
  return Math.min(Math.max(windMs, 0), WIND_MAX_MS) * Math.cos((yaw * Math.PI) / 180);
}

/** Rotor speed in turns per minute for a steady wind (m/s) and blade length (cm). */
export function rotorRpm(windMs: number, bladeCm: number, aim: Aim = {}): number {
  const wind = headOnWind(windMs, aim.yaw);
  if (!(wind >= START_WIND_MS) || !(bladeCm > 0) || pitchShare(aim.pitch) === 0) return 0;
  return (60 * TIP_SPEED_RATIO * wind) / (2 * Math.PI * (bladeCm / 100));
}

/** A saved attempt keeps the exact settings it was run with. */
export type WindRun = {
  wind: number;
  rpm: number;
  blade?: number;
  count?: number;
  pitch?: number;
  yaw?: number;
};
const aimOf = (r: WindRun): Aim => ({ pitch: r.pitch ?? BEST_PITCH_DEG, yaw: r.yaw ?? 0 });

export function compareWind(a: WindRun, b: WindRun): string {
  const bladeChanged = a.blade !== b.blade;
  const pitchChanged = aimOf(a).pitch !== aimOf(b).pitch;
  const yawChanged = aimOf(a).yaw !== aimOf(b).yaw;
  const changed = [a.wind !== b.wind, bladeChanged, pitchChanged, yawChanged].filter(Boolean);
  if (changed.length > 1 && (pitchChanged || yawChanged))
    return "More than one setting changed, so you cannot tell which one caused the difference. Change one thing at a time.";
  if ((pitchChanged || yawChanged) && a.blade !== undefined && b.blade !== undefined) {
    const watts = (r: WindRun) => formatWatts(windPower(r.wind, r.blade ?? 0, aimOf(r)).electrical);
    return pitchChanged
      ? `Only the blade pitch changed: ${aimOf(a).pitch}° gave ${watts(a)} and ${aimOf(b).pitch}° gave ${watts(b)}. Blades near ${BEST_PITCH_DEG}° catch the most: flat blades are not pushed round, and steep blades mostly block the wind.`
      : `Only the angle to the wind changed: ${aimOf(a).yaw}° gave ${watts(a)} and ${aimOf(b).yaw}° gave ${watts(b)}. Only the wind blowing straight at the rotor drives it (wind × cos angle), and power follows that speed cubed.`;
  }
  if (a.wind !== b.wind && bladeChanged)
    return "Wind speed and blade length both changed, so you cannot tell which one caused the difference. Change one thing at a time.";
  if (bladeChanged && a.blade !== undefined && b.blade !== undefined) {
    const [short, long] = a.blade < b.blade ? [a, b] : [b, a];
    if (long.rpm === 0) return "Neither rotor turned under these settings. Check the wind and blade orientation before drawing a conclusion.";
    return `In the same ${a.wind} m/s wind, the ${long.blade} cm blades turned more slowly (${Math.round(long.rpm)} turns a minute) than the ${short.blade} cm blades (${Math.round(short.rpm)}): longer blade tips travel a bigger circle.`;
  }
  if (a.wind === b.wind)
    return a.count !== b.count
      ? "Only the number of blades changed. This model does not use it, so the result is the same."
      : "Both tests used the same settings. Change one thing to compare.";
  const [slow, fast] = a.wind < b.wind ? [a, b] : [b, a];
  if (fast.rpm === 0) return "Neither rotor turned under these settings. Check the wind and blade orientation before drawing a conclusion.";
  if (slow.rpm === 0)
    return `At ${slow.wind} m/s the rotor did not start. At ${fast.wind} m/s it turned ${Math.round(fast.rpm)} times a minute.`;
  return `Faster wind turned the rotor faster: ${Math.round(slow.rpm)} turns a minute at ${slow.wind} m/s and ${Math.round(fast.rpm)} at ${fast.wind} m/s.`;
}

/** Whether any saved test reached the teacher's challenge, with the closest attempt so far. */
export function challengeResult(targetRpm: number, runs: readonly { rpm: number }[]) {
  const best = runs.reduce((top, r) => Math.max(top, r.rpm), 0);
  const met = runs.length > 0 && Math.round(best) >= Math.round(targetRpm);
  const goal = `at least ${Math.round(targetRpm)} turns a minute`;
  return {
    met,
    best,
    text: met
      ? `Challenge met: your best test reached ${Math.round(best)} turns a minute.`
      : runs.length === 0
        ? `Challenge: record a test that reaches ${goal}.`
        : `Not yet: your best test reached ${Math.round(best)} turns a minute. The challenge is ${goal}.`,
  };
}

/**
 * Illustrative power chain: wind → rotor → generator. Teaching model only.
 * Power in the wind = ½ × air density × swept area × wind speed³.
 */
export const AIR_DENSITY = 1.2; // kg per cubic metre
export const ROTOR_SHARE = 0.3; // share of the wind's power the rotor captures
export const BETZ_LIMIT = 0.593; // the most any rotor could capture
export const GENERATOR_SHARE = 0.8; // share of the rotor's power that becomes electrical

export const POWER_ASSUMPTIONS = [
  `Air has a density of ${AIR_DENSITY} kg per cubic metre.`,
  `With blades pitched at the best angle, the rotor captures ${ROTOR_SHARE * 100}% of the power in the wind passing through its circle; other pitches capture less. No rotor can capture more than ${(BETZ_LIMIT * 100).toFixed(0)}%, because the air must keep moving past it.`,
  `The generator turns ${GENERATOR_SHARE * 100}% of the rotor's power into electrical power. The rest becomes heat.`,
  "Power values are illustrative, not the output of a real turbine.",
];

export type WindPower = {
  area: number;
  /** Wind speed blowing straight at the rotor, m/s. */
  headOn: number;
  /** Share of the head-on wind's power the rotor captures at this blade pitch. */
  share: number;
  wind: number;
  rotor: number;
  electrical: number;
};

/** Power in watts at each stage for a steady wind (m/s) and blade length (cm). */
export function windPower(windMs: number, bladeCm: number, aim: Aim = {}): WindPower {
  const r = bladeCm > 0 ? bladeCm / 100 : 0;
  const area = Math.PI * r * r;
  const v = headOnWind(windMs, aim.yaw);
  const share = ROTOR_SHARE * pitchShare(aim.pitch);
  const wind = 0.5 * AIR_DENSITY * area * v ** 3;
  if (!(v >= START_WIND_MS) || area === 0)
    return { area, headOn: v, share, wind, rotor: 0, electrical: 0 };
  const rotor = wind * share;
  return { area, headOn: v, share, wind, rotor, electrical: rotor * GENERATOR_SHARE };
}

export function formatWatts(w: number): string {
  return `${w < 10 ? w.toFixed(1) : Math.round(w)} W`;
}

const times = (n: number) =>
  Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);

/** Why the electrical power changed between two tests, when only one thing changed. */
export function comparePower(a: WindRun, b: WindRun): string {
  if (a.blade === undefined || b.blade === undefined) return "";
  if (aimOf(a).pitch !== aimOf(b).pitch || aimOf(a).yaw !== aimOf(b).yaw) return "";
  const pa = windPower(a.wind, a.blade, aimOf(a)).electrical;
  const pb = windPower(b.wind, b.blade, aimOf(b)).electrical;
  if (pa === 0 || pb === 0 || pa === pb) return "";
  const [lo, hi, plo, phi] = pa < pb ? [a, b, pa, pb] : [b, a, pb, pa];
  const gain = `${times(phi / plo)} times the electrical power (${formatWatts(plo)} → ${formatWatts(phi)})`;
  if (a.blade === b.blade)
    return `Wind ${times(hi.wind / lo.wind)} times as fast gave ${gain}: power grows with wind speed × wind speed × wind speed.`;
  if (a.wind === b.wind)
    return `Blades ${times(hi.blade! / lo.blade!)} times as long gave ${gain}: longer blades sweep a bigger circle and catch more wind, even though they turn more slowly.`;
  return "";
}
