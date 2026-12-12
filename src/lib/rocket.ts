import { isRocket, kitMass, rocketSettings, validateKitBuild, type KitDesign } from "./kit";

export const ROCKET_TARGET_M = 10;
const DT = 0.005;
const VOLUME = 0.002;
const ATM = 101325;
const AREA = Math.PI * 0.006 ** 2;
const G = 9.81;

export type FlightPoint = {
  t: number;
  height: number;
  speed: number;
  thrust: number;
  waterKg: number;
};
export type Flight = {
  points: FlightPoint[];
  peak: number;
  peakTime: number;
  duration: number;
  peakThrust: number;
};

/** Educational vertical flight: expanding air expels water, then a short air pulse.
 * Gravity and quadratic drag act throughout; no wind, tumbling or material failure.
 * This is not a pressure-vessel design tool or a physical launch recommendation.
 */
export function simulateRocket(build: KitDesign): Flight {
  const settings = rocketSettings(build);
  let waterKg = (settings.water / 100) * VOLUME * 1000;
  const initialAir = VOLUME - waterKg / 1000;
  const initialPressure = ATM + settings.pressure * 1000;
  const dryMass = kitMass(build);
  const points: FlightPoint[] = [{ t: 0, height: 0, speed: 0, thrust: 0, waterKg }];
  let height = 0,
    speed = 0,
    peak = 0,
    peakTime = 0,
    peakThrust = 0;
  let airTime = 0;
  const valid = isRocket(build) && validateKitBuild(build).length === 0;
  const dragCd =
    (build.parts.includes("nose") ? 0.35 : 0.65) + (build.parts.includes("fins") ? 0.04 : 0);
  for (let step = 1; step <= 6000 && valid; step++) {
    const t = step * DT;
    const airVolume = VOLUME - waterKg / 1000;
    const pressure = initialPressure * (initialAir / airVolume) ** 1.4;
    const gauge = Math.max(0, pressure - ATM);
    let thrust = 0;
    if (waterKg > 0.00001 && gauge > 0) {
      const exhaust = Math.sqrt((2 * gauge) / 1000);
      const expelled = Math.min(waterKg, 0.8 * AREA * exhaust * 1000 * DT);
      thrust = (expelled / DT) * exhaust;
      waterKg -= expelled;
    } else {
      airTime += DT;
      // A deliberately approximate compressed-air tail, clearly disclosed in the UI.
      thrust = gauge * AREA * Math.exp(-airTime / 0.08);
    }
    const drag = 0.5 * 1.225 * dragCd * Math.PI * 0.05 ** 2 * speed * Math.abs(speed);
    speed +=
      (thrust / Math.max(0.01, dryMass + waterKg) - G - drag / Math.max(0.01, dryMass + waterKg)) *
      DT;
    height = Math.max(0, height + speed * DT);
    if (height === 0 && speed < 0) speed = 0;
    if (height > peak) {
      peak = height;
      peakTime = t;
    }
    peakThrust = Math.max(peakThrust, thrust);
    const landed = height === 0 && t > 0.3 && thrust < (dryMass + waterKg) * G;
    if (step % 4 === 0 || landed) points.push({ t, height, speed, thrust, waterKg });
    if (landed) break;
  }
  return { points, peak, peakTime, duration: points.at(-1)?.t ?? 0, peakThrust };
}

export function flightAt(flight: Flight, time: number): FlightPoint {
  const t = Math.max(0, Math.min(time, flight.duration));
  const index = Math.min(flight.points.length - 1, Math.floor(t / 0.02));
  const a = flight.points[index] ?? flight.points[0]!;
  const b = flight.points[index + 1] ?? a;
  const fraction = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
  return {
    t,
    height: a.height + (b.height - a.height) * fraction,
    speed: a.speed + (b.speed - a.speed) * fraction,
    thrust: a.thrust + (b.thrust - a.thrust) * fraction,
    waterKg: a.waterKg + (b.waterKg - a.waterKg) * fraction,
  };
}
