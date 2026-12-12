import { z } from "zod";
import { assemblySteps, CONNECTIONS } from "./assembly";
import {
  compareKitDesigns,
  isRocket,
  kitDesignSchema,
  kitTrialSchema,
  type KitDesign,
  type KitTrial,
  type PartId,
} from "./kit";

export const companionInput = z.object({
  build: kitDesignSchema,
  step: z.number().int().min(0).max(10),
  selected: z
    .enum([
      "chassis",
      "wheels",
      "battery",
      "motor",
      "gears",
      "propeller",
      "balloon",
      "sail",
      "parcel",
      "bottle",
      "nozzle",
      "fins",
      "nose",
      "payload",
    ])
    .nullable(),
  runs: z.array(kitTrialSchema).max(2),
  intent: z.enum(["hint", "explain", "unsure"]),
});
export type CompanionInput = z.infer<typeof companionInput>;
export type CompanionReply = { text: string; source: "ai-selected reviewed hint" | "built-in" };

export function companionMoment(build: KitDesign, step: number, runs: KitTrial[]) {
  if (runs.length >= 2) return "comparison";
  if (runs.length) return "result";
  const parts = assemblySteps(build)
    .slice(0, step)
    .flatMap((s) => s.parts);
  return parts.includes("motor") ? "motor" : "start";
}

export function reviewedCompanion(
  build: KitDesign,
  step: number,
  selected: PartId | null,
  runs: KitTrial[],
) {
  const moment = companionMoment(build, step, runs);
  const rocket = isRocket(build);
  const question =
    moment === "comparison"
      ? "What changed between your two designs?"
      : moment === "result"
        ? "Did the result match your prediction? What surprised you?"
        : moment === "motor"
          ? "What do you think the motor will make the propeller or gears do?"
          : rocket
            ? "What might change if you put more water in the same rocket?"
            : "Which part gives the cart its push, and which parts help it roll?";
  const comparison = runs.length >= 2 ? compareKitDesigns(runs[0]!.build, runs[1]!.build) : null;
  const hint = comparison
    ? comparison.verdict === "fair"
      ? `You changed only ${comparison.changes.join(", ")}. Compare the two recorded results.`
      : "Change only one part or setting to isolate the cause."
    : selected && build.parts.includes(selected)
      ? CONNECTIONS[selected]
      : rocket
        ? "Keep air pressure fixed and change only water fill. Use the recorded peak heights."
        : "Follow the energy path from battery to motor to drive. The wheels can roll without being powered.";
  const explanation = rocket
    ? "Escaping water and air push the rocket upward; gravity pulls it down. Our virtual model includes changing water mass and drag, not real-world safety or stability."
    : build.parts.includes("propeller")
      ? "The battery powers the motor through two wires. The shaft turns the propeller, which pushes air backward and the cart forward. Its wheels roll freely. The app uses a simplified steady-thrust model, not a calibrated motor."
      : "A working drive gives the cart a push. At the same push, adding mass reduces acceleration in this steady-force model. Use saved results rather than guessing measurements.";
  const ideas: KeyIdea[] =
    moment === "comparison"
      ? [
          {
            label: "what you changed",
            pattern: /chang|differ|more|less|add|remov|increas|decreas|heavier|lighter/i,
          },
          {
            label: "how the measured result changed",
            pattern: /time|height|fast|slow|high|low|second|met(re|er)|speed|accelerat/i,
          },
          {
            label: "a reason linking the two",
            pattern: /because|since|so\b|therefore|due to|caus|mass|force|thrust|drag|pressure/i,
          },
        ]
      : moment === "result"
        ? [
            {
              label: "whether it matched your prediction",
              pattern: /predict|expect|thought|guess|match|surpris|right|wrong/i,
            },
            {
              label: "a physical reason",
              pattern:
                /because|since|due to|caus|mass|force|thrust|drag|pressure|water|accelerat|friction/i,
            },
          ]
        : moment === "motor"
          ? [
              { label: "the motor makes it turn", pattern: /spin|turn|rotat/i },
              {
                label: "what that turning pushes on",
                pattern: /air|push|thrust|axle|wheel|backward|forward/i,
              },
            ]
          : rocket
            ? [
                { label: "more water means more mass to lift", pattern: /mass|heav|weigh/i },
                {
                  label: "water is what the rocket pushes out for thrust",
                  pattern: /thrust|push|react|propel|momentum|expel|exhaust|eject/i,
                },
                {
                  label: "more water leaves less room for compressed air",
                  pattern: /air|pressur|volume|space|room|energy/i,
                },
                {
                  label: "so there is a best fill, not simply more is better",
                  pattern:
                    /optim|best|trade|too much|too little|balance|middle|sweet spot|maximum|peak/i,
                },
              ]
            : [
                {
                  label: "which part provides the push",
                  pattern: /propeller|motor|thrust|balloon|sail|gear|drive|fan/i,
                },
                { label: "which parts let it roll", pattern: /wheel|axle|roll/i },
              ];
  return { moment, question, hint, explanation, ideas };
}

export type KeyIdea = { label: string; pattern: RegExp };

/**
 * Checks a student's written thinking against the reviewed key ideas for the question.
 * It looks for ideas, it does not grade wording, and it never calls AI.
 */
export function checkThought(ideas: readonly KeyIdea[], text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words < 4)
    return {
      ready: false,
      found: [],
      missing: ideas.map((i) => i.label),
      text: "Write a sentence or two first, then check it.",
    };
  const found = ideas.filter((i) => i.pattern.test(text)).map((i) => i.label);
  const missing = ideas.filter((i) => !i.pattern.test(text)).map((i) => i.label);
  return {
    ready: true,
    found,
    missing,
    text:
      missing.length === 0
        ? `Your thinking covers every key idea: ${found.join("; ")}.`
        : found.length === 0
          ? `Not there yet. Think about: ${missing.join("; ")}.`
          : `On the right track. You covered: ${found.join("; ")}. Still to consider: ${missing.join("; ")}.`,
  };
}

/** Key ideas for a question whose explanation names parts of the build: the answer should name them too. */
export function ideasFromParts(explanation: string, partNames: readonly string[]): KeyIdea[] {
  return partNames
    .filter((n) => n.length >= 3 && explanation.toLowerCase().includes(n.toLowerCase()))
    .slice(0, 4)
    .map((n) => ({
      label: `the ${n}`,
      pattern: new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
    }));
}

export const LAMP_IDEAS: KeyIdea[] = [
  {
    label: "current flows only around a complete loop",
    pattern: /loop|complete|closed|circuit|path/i,
  },
  {
    label: "a larger resistor lets less current through",
    pattern: /less|lower|smaller|reduc|decreas|drop|limit/i,
  },
  { label: "the LED’s brightness follows the current", pattern: /current|amp|mA\b/i },
  {
    label: "the cell’s voltage must exceed the LED’s forward voltage",
    pattern: /volt|\bV\b|forward/i,
  },
];
export const LAMP_EXPLANATION =
  "Current flows only around a complete loop. The cell’s 3 V first has to overcome the LED’s forward voltage; what is left drives current through the resistor, so current = (3 V − LED voltage) ÷ resistance. A larger resistor means less current and a dimmer LED, and an LED that needs 3 V or more does not light at all.";
