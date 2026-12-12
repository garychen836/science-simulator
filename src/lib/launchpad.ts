import { z } from "zod";
import { PARTS, validateKitBuild, type KitDesign, type PartId } from "./kit";
import { simulateRocket } from "./rocket";

/**
 * A rocket design as a short code a student can share, such as R1-BNFO-250-35:
 * parts (Bottle, Nozzle, Fins, nOse, Payload), air pressure in kPa and water fill in %.
 * It holds the design only, never who made it.
 */
const LETTERS: [PartId, string][] = [
  ["bottle", "B"],
  ["nozzle", "N"],
  ["fins", "F"],
  ["nose", "O"],
  ["payload", "P"],
];
export const PRESSURE_MAX_KPA = 400;
export const WATER_MAX_PERCENT = 90;

export function designCode(build: KitDesign): string | null {
  if (!build.parts.includes("bottle") || validateKitBuild(build).length > 0) return null;
  const letters = LETTERS.filter(([id]) => build.parts.includes(id))
    .map(([, l]) => l)
    .join("");
  return `R1-${letters}-${Math.round(build.pressure ?? 250)}-${Math.round(build.water ?? 35)}`;
}

export function readDesignCode(code: string): KitDesign | null {
  const m = /^R1-([BNFOP]{1,5})-(\d{1,3})-(\d{1,3})$/.exec(code.trim().toUpperCase());
  if (!m) return null;
  const parts = LETTERS.filter(([, l]) => m[1]!.includes(l)).map(([id]) => id);
  if (new Set(m[1]).size !== m[1]!.length) return null;
  const pressure = Number(m[2]);
  const water = Number(m[3]);
  if (pressure < 50 || pressure > PRESSURE_MAX_KPA || water > WATER_MAX_PERCENT) return null;
  const build: KitDesign = { parts, drive: 4, pressure, water };
  return validateKitBuild(build).length === 0 && parts.includes("bottle") ? build : null;
}

export const boardIdSchema = z.object({ id: z.string().uuid() });
export const createBoardSchema = z.object({ title: z.string().trim().min(1).max(80) });
export const addEntrySchema = z.object({
  id: z.string().uuid(),
  nickname: z.string().trim().min(1).max(24),
  code: z.string().trim().max(40),
});
export const removeEntrySchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(20).max(100),
  entry: z.string().uuid(),
});
export const boardSchema = z.object({
  title: z.string(),
  entries: z.array(z.object({ id: z.string(), nickname: z.string(), code: z.string() })),
});
export type Board = z.infer<typeof boardSchema>;

export type BoardResult = {
  id: string;
  nickname: string;
  code: string;
  parts: string;
  pressure: number;
  water: number;
  peak: number;
  peakTime: number;
  rank: number;
};

/**
 * Flies every entry in the same simulation. With `commonPressure`, every rocket is
 * pumped to that pressure, so only the build and the water fill differ.
 */
export function boardResults(entries: Board["entries"], commonPressure?: number): BoardResult[] {
  const flown = entries.flatMap((e) => {
    const build = readDesignCode(e.code);
    if (!build) return [];
    const fair = commonPressure === undefined ? build : { ...build, pressure: commonPressure };
    const flight = simulateRocket(fair);
    return [
      {
        id: e.id,
        nickname: e.nickname,
        code: e.code,
        parts: build.parts.map((id) => PARTS[id].name).join(", "),
        pressure: fair.pressure ?? 0,
        water: fair.water ?? 0,
        peak: flight.peak,
        peakTime: flight.peakTime,
        rank: 0,
      },
    ];
  });
  const sorted = [...flown].sort((a, b) => b.peak - a.peak);
  return sorted
    .map((r, i) => ({
      ...r,
      rank: i > 0 && Math.abs(sorted[i - 1]!.peak - r.peak) < 0.005 ? -1 : i + 1,
    }))
    .map((r, i, all) =>
      r.rank === -1
        ? {
            ...r,
            rank:
              all
                .slice(0, i)
                .reverse()
                .find((o) => o.rank !== -1)?.rank ?? 1,
          }
        : r,
    );
}
