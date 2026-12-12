import { BUOY, parseBuoyText, type RealWind } from "./real-wind";

export type RealWindResult = { ok: true; wind: RealWind } | { ok: false; message: string };

const CACHE_MS = 10 * 60 * 1000;
const STALE_MS = 3 * 60 * 60 * 1000;
let cache: { at: number; result: RealWindResult } | null = null;

/** Latest buoy wind, cached for 10 minutes. Never throws; failures return a plain message. */
export async function latestBuoyWind(now = Date.now()): Promise<RealWindResult> {
  if (cache && now - cache.at < CACHE_MS) return cache.result;
  let result: RealWindResult;
  try {
    const res = await fetch(`https://www.ndbc.noaa.gov/data/realtime2/${BUOY.id}.txt`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "text/plain" },
    });
    if (!res.ok) throw new Error(`NOAA returned ${res.status}`);
    const wind = parseBuoyText((await res.text()).slice(0, 200_000));
    result = !wind
      ? { ok: false, message: "The buoy has no recent wind reading." }
      : now - Date.parse(wind.at) > STALE_MS
        ? { ok: false, message: "The buoy's latest wind reading is more than 3 hours old." }
        : { ok: true, wind };
  } catch {
    result = { ok: false, message: "Real wind data could not be reached right now." };
  }
  cache = { at: now, result };
  return result;
}
