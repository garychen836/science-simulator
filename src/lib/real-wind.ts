import { z } from "zod";

/**
 * Real wind measured by a NOAA National Data Buoy Center station. Pure helpers only;
 * the network fetch lives in `real-wind.server.ts`. A measurement is context for a test,
 * never a result: the turbine numbers still come from `turbine.ts`.
 */
export const BUOY = {
  id: "44013",
  name: "Boston buoy (NOAA 44013), 16 nautical miles east of Boston",
  heightM: 4,
  url: "https://www.ndbc.noaa.gov/station_page.php?station=44013",
};

export const realWindSchema = z.object({
  station: z.string(),
  /** ISO time of the reading, UTC. */
  at: z.string(),
  speed: z.number().min(0).max(80),
  gust: z.number().min(0).max(100).nullable(),
  /** Degrees the wind comes FROM, 0 = north. */
  fromDeg: z.number().min(0).max(360).nullable(),
});
export type RealWind = z.infer<typeof realWindSchema>;

const num = (s: string | undefined) =>
  s && s !== "MM" && Number.isFinite(Number(s)) ? Number(s) : null;

/** Latest row with a wind speed from an NDBC `realtime2/<id>.txt` file (newest rows first). */
export function parseBuoyText(text: string, station = BUOY.id): RealWind | null {
  const lines = text.split(/\r?\n/);
  const header = lines.find((l) => l.startsWith("#YY"));
  if (!header) return null;
  const cols = header.replace(/^#/, "").trim().split(/\s+/);
  const at = (name: string) => cols.indexOf(name);
  const [iY, iM, iD, iH, iMin, iSpd, iGst, iDir] = [
    "YY",
    "MM",
    "DD",
    "hh",
    "mm",
    "WSPD",
    "GST",
    "WDIR",
  ].map(at);
  if ([iY, iM, iD, iH, iMin, iSpd].some((i) => i! < 0)) return null;
  for (const line of lines) {
    if (!line.trim() || line.startsWith("#")) continue;
    const f = line.trim().split(/\s+/);
    const speed = num(f[iSpd!]);
    if (speed === null) continue;
    const parts = [iY, iM, iD, iH, iMin].map((i) => Number(f[i!]));
    if (parts.some((p) => !Number.isFinite(p))) continue;
    const [y, mo, d, h, mi] = parts as [number, number, number, number, number];
    const parsed = realWindSchema.safeParse({
      station,
      at: new Date(Date.UTC(y, mo - 1, d, h, mi)).toISOString(),
      speed,
      gust: iGst! >= 0 ? num(f[iGst!]) : null,
      fromDeg: iDir! >= 0 ? num(f[iDir!]) : null,
    });
    if (parsed.success) return parsed.data;
  }
  return null;
}

/** Puts a real speed onto the student's slider: within the teacher's limits, on the 0.5 m/s step. */
export function windForSlider(speed: number, min: number, max: number, step = 0.5) {
  const snapped = Math.round(speed / step) * step;
  const value = Math.min(max, Math.max(min, snapped));
  return { value, clipped: value !== snapped };
}

const COMPASS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];
export const compass = (deg: number) => COMPASS[Math.round(deg / 45) % 8]!;

/** Minutes between the reading and now, for an honest "measured N minutes ago". */
export const minutesAgo = (iso: string, now = Date.now()) =>
  Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
