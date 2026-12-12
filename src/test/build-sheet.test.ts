import { describe, expect, it } from "vitest";
import { buildSheet, buildSheetHtml } from "@/lib/build-sheet";
import { kitFinishTime, type BuildSpec } from "@/lib/kit";

const cart: BuildSpec = {
  title: "Cart <script>",
  summary: "s",
  question: "How does drive change the time?",
  parts: ["chassis", "wheels", "battery", "motor", "gears"],
  drive: 4,
};
const rocket: BuildSpec = {
  title: "Rocket",
  summary: "s",
  question: "How does water fill change peak height?",
  parts: ["bottle", "nozzle", "nose"],
  drive: 4,
  water: 30,
  pressure: 300,
};

describe("build sheet", () => {
  it("carries the design, parts and simulated value for a cart", () => {
    const s = buildSheet(cart);
    expect(s.simulated?.value).toBe(`${kitFinishTime(cart).toFixed(2)} s`);
    expect(s.parts.map((p) => p.name)).toContain("Chassis");
    expect(s.measure.unit).toBe("s");
    expect(s.leftOut.join(" ")).toMatch(/Friction/);
  });

  it("gives rocket fill, pressure and launch safety, without the safety line as a cause", () => {
    const s = buildSheet(rocket);
    expect(s.measure.how).toContain("600 mL");
    expect(s.measure.how).toContain("300 kPa");
    expect(s.safety.join(" ")).toMatch(/eye protection/);
    expect(s.leftOut.join(" ")).not.toMatch(/safely/);
  });

  it("has no simulated value for an unfinished build", () => {
    expect(buildSheet({ ...cart, parts: ["chassis"] }).simulated).toBeNull();
  });

  it("escapes text and has three trial rows", () => {
    const html = buildSheetHtml(buildSheet(cart));
    expect(html).not.toContain("<script>");
    expect(html).toContain("Cart &lt;script&gt;");
    expect(html.match(/<tr><td>\d<\/td>/g)).toHaveLength(3);
    expect(html).toContain("Teacher approval");
  });
});
