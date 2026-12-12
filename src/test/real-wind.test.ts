import { describe, expect, it } from "vitest";
import { compass, minutesAgo, parseBuoyText, windForSlider } from "@/lib/real-wind";

const SAMPLE = `#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD   PRES  ATMP  WTMP  DEWP  VIS PTDY  TIDE
#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT   hPa  degC  degC  degC  nmi  hPa    ft
2026 12 12 20 50  MM   MM   MM    MM    MM    MM  MM 1022.1   8.3  10.1  -1.1   MM   MM    MM
2026 12 12 20 40 270  6.0  8.0    MM    MM    MM  MM 1022.1   8.3  10.1  -1.1   MM   MM    MM
2026 12 12 20 30 270  5.5  7.0    MM    MM    MM  MM 1021.8   8.2  10.1  -0.8   MM   MM    MM
`;

describe("real wind", () => {
  it("reads the newest row that has a wind speed", () => {
    expect(parseBuoyText(SAMPLE)).toEqual({
      station: "44013",
      at: "2026-12-12T20:40:00.000Z",
      speed: 6,
      gust: 8,
      fromDeg: 270,
    });
  });

  it("returns null for missing or unexpected data", () => {
    expect(parseBuoyText("")).toBeNull();
    expect(parseBuoyText("<html>Service unavailable</html>")).toBeNull();
    expect(parseBuoyText(SAMPLE.split("\n").slice(0, 3).join("\n"))).toBeNull();
  });

  it("fits a real speed onto the student's slider within teacher limits", () => {
    expect(windForSlider(6.2, 2, 12)).toEqual({ value: 6, clipped: false });
    expect(windForSlider(6.3, 2, 12)).toEqual({ value: 6.5, clipped: false });
    expect(windForSlider(15, 2, 12)).toEqual({ value: 12, clipped: true });
    expect(windForSlider(0.4, 2, 12)).toEqual({ value: 2, clipped: true });
  });

  it("describes direction and age in plain words", () => {
    expect(compass(270)).toBe("west");
    expect(compass(350)).toBe("north");
    expect(minutesAgo("2026-12-12T20:40:00.000Z", Date.parse("2026-12-12T21:05:00Z"))).toBe(25);
  });
});

describe("latestBuoyWind", () => {
  it("returns the reading, caches it, and reports failures without throwing", async () => {
    const { vi } = await import("vitest");
    const now = Date.parse("2026-12-12T21:00:00Z");
    const fetchMock = vi.fn(async () => new Response(SAMPLE, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules();
    const { latestBuoyWind } = await import("@/lib/real-wind.server");
    const first = await latestBuoyWind(now);
    expect(first).toMatchObject({ ok: true, wind: { speed: 6 } });
    await latestBuoyWind(now + 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    const fresh = await import("@/lib/real-wind.server");
    expect(await fresh.latestBuoyWind(now)).toEqual({
      ok: false,
      message: "Real wind data could not be reached right now.",
    });

    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(SAMPLE, { status: 200 })),
    );
    const stale = await import("@/lib/real-wind.server");
    expect(await stale.latestBuoyWind(now + 5 * 3600_000)).toMatchObject({ ok: false });
    vi.unstubAllGlobals();
  });
});
