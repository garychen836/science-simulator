import { describe, expect, it } from "vitest";
import { boardResults, designCode, readDesignCode } from "@/lib/launchpad";
import { simulateRocket } from "@/lib/rocket";

const rocket = {
  parts: ["bottle", "nozzle", "fins", "nose"] as const,
  drive: 4,
  pressure: 250,
  water: 35,
};
const build = { ...rocket, parts: [...rocket.parts] };

describe("rocket design codes", () => {
  it("round-trips a design without any personal data", () => {
    expect(designCode(build)).toBe("R1-BNFO-250-35");
    expect(readDesignCode("r1-bnfo-250-35 ")).toMatchObject({
      parts: ["bottle", "nozzle", "fins", "nose"],
      pressure: 250,
      water: 35,
    });
  });
  it("rejects incomplete rockets and out-of-range settings", () => {
    expect(designCode({ ...build, parts: ["bottle"] })).toBeNull();
    expect(readDesignCode("R1-BF-250-35")).toBeNull();
    expect(readDesignCode("R1-BN-999-35")).toBeNull();
    expect(readDesignCode("R1-BN-250-95")).toBeNull();
    expect(readDesignCode("R1-BBN-250-35")).toBeNull();
    expect(readDesignCode("hello")).toBeNull();
  });
});

describe("class launch board", () => {
  const entries = [
    { id: "a", nickname: "Team A", code: "R1-BNFO-250-35" },
    { id: "b", nickname: "Team B", code: "R1-BN-150-10" },
    { id: "c", nickname: "Broken", code: "nope" },
  ];
  it("flies every valid rocket in the same simulation and ranks by peak height", () => {
    const results = boardResults(entries);
    expect(results).toHaveLength(2);
    expect(results[0]?.peak).toBeGreaterThanOrEqual(results[1]!.peak);
    expect(results.map((r) => r.rank)).toEqual([1, 2]);
    const a = results.find((r) => r.id === "a")!;
    expect(a.peak).toBe(simulateRocket(build).peak);
  });
  it("a common pressure makes every rocket use the same pump setting", () => {
    const results = boardResults(entries, 200);
    expect(results.every((r) => r.pressure === 200)).toBe(true);
    expect(results.find((r) => r.id === "a")!.peak).toBe(
      simulateRocket({ ...build, pressure: 200 }).peak,
    );
  });
  it("identical designs share a rank", () => {
    const twins = boardResults([entries[0]!, { ...entries[0]!, id: "z", nickname: "Twin" }]);
    expect(twins.map((r) => r.rank)).toEqual([1, 1]);
  });
});
