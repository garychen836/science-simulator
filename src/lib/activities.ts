import { z } from "zod";

export const activityKind = z.enum(["lamp", "robot"]);
export type ActivityKind = z.infer<typeof activityKind>;
export const activitySpecSchema = z.object({
  kind: activityKind,
  title: z.string().trim().min(3).max(80),
  objective: z.string().trim().min(10).max(300),
  question: z.string().trim().min(10).max(300),
  /** Teacher limits: Robot stop distances and Lamp resistors students may choose. */
  stopMin: z.number().int().min(10).max(50).optional(),
  stopMax: z.number().int().min(10).max(50).optional(),
  resistors: z
    .array(z.union([z.literal(100), z.literal(220), z.literal(470)]))
    .min(2)
    .max(3)
    .optional(),
});
export type ActivitySpec = z.infer<typeof activitySpecSchema>;
export const ACTIVITIES: Record<
  ActivityKind,
  {
    spec: ActivitySpec;
    summary: string;
    concept: string;
    parts: string[];
    steps: { title: string; explanation: string; pick: string; clue: string }[];
  }
> = {
  lamp: {
    spec: {
      kind: "lamp",
      title: "Lamp",
      objective: "Explain why a complete circuit lights an LED and how resistance changes current.",
      question: "Will a larger resistor make the LED dimmer?",
    },
    summary:
      "Connect a small LED lamp. Close its switch, then change the resistor to compare brightness.",
    concept: "Complete circuits · current · resistance",
    parts: ["3 V cell", "switch", "resistor", "LED", "wires"],
    steps: [
      {
        title: "Connect the cell and switch",
        pick: "Cell and switch",
        clue: "Start with what supplies the energy and what switches it on and off.",
        explanation:
          "Connect the cell’s positive terminal to the switch. An open switch breaks the path.",
      },
      {
        title: "Add the resistor and LED",
        pick: "Resistor and LED",
        clue: "Current needs something to limit it and something to light up.",
        explanation:
          "Connect switch → resistor → LED. The resistor limits current; the LED faces forward.",
      },
      {
        title: "Complete the return wire",
        pick: "Return wire",
        clue: "The loop is still open. What closes it back to the cell?",
        explanation:
          "Connect the LED back to the cell’s negative terminal. Now you have one complete loop.",
      },
    ],
  },
  robot: {
    spec: {
      kind: "robot",
      title: "Robot",
      objective: "Explain how a distance reading controls a robot’s motor and stopping point.",
      question: "Will a larger stop distance make the robot stop farther from the block?",
    },
    summary:
      "Assemble a wheeled robot with a distance sensor. Set how close it can get to a block before stopping.",
    concept: "Sensors · input and output · simple control",
    parts: ["chassis and wheels", "battery and motor", "distance sensor", "stop controller"],
    steps: [
      {
        title: "Attach the chassis and wheels",
        pick: "Chassis and wheels",
        clue: "Start with what the robot rolls on.",
        explanation: "Mount two axles in the chassis and fit the wheels so the robot can roll.",
      },
      {
        title: "Connect the powered drive",
        pick: "Battery, controller and motor",
        clue: "It can roll, but nothing drives it. What makes it move?",
        explanation: "Connect battery → controller → motor. The motor turns the drive axle.",
      },
      {
        title: "Connect the distance sensor",
        pick: "Distance sensor",
        clue: "It moves, but cannot tell how far the block is. What measures that?",
        explanation:
          "Mount the sensor at the front and connect its signal to the controller. Stop when distance ≤ your setting.",
      },
    ],
  },
};
export function decodeActivity(raw?: string): ActivitySpec | null {
  try {
    const parsed = raw && raw.length < 3000 ? activitySpecSchema.safeParse(JSON.parse(raw)) : null;
    return parsed?.success && parsed.data.kind !== "robot" ? parsed.data : null;
  } catch {
    return null;
  }
}
export function requestedActivity(request: string): ActivityKind | null {
  if (/\b(lamp|led|light circuit)\b/i.test(request)) return "lamp";
  return null;
}
export const activitySettingsSchema = z.object({
  resistance: z.union([z.literal(100), z.literal(220), z.literal(470)]),
  led: z.enum(["red", "green", "blue"]).default("red"),
  closed: z.boolean(),
  sensor: z.boolean(),
  stopCm: z.number().int().min(10).max(50),
  connected: z.boolean(),
});
export type ActivitySettings = z.infer<typeof activitySettingsSchema>;
export const INITIAL_SETTINGS: ActivitySettings = {
  resistance: 220,
  led: "red",
  closed: true,
  sensor: true,
  stopCm: 20,
  connected: true,
};
export const RESISTORS = [100, 220, 470] as const;
export const CELL_VOLTS = 3;
/** Typical forward voltages; real LEDs vary by part and current. */
export const LED_TYPES = {
  red: { name: "Red LED", volts: 2.0, hex: "#f4b62f" },
  green: { name: "Green LED", volts: 2.2, hex: "#4ec46a" },
  blue: { name: "Blue LED", volts: 3.0, hex: "#4d8df7" },
} as const;
export type LedType = keyof typeof LED_TYPES;
type ActivityLimits = Pick<ActivitySpec, "stopMin" | "stopMax" | "resistors">;
/** Stop distances the student may choose, in 10 cm steps; the whole range unless narrowed. */
export function stopRange(spec: ActivityLimits) {
  const tens = (n: number) => Math.min(50, Math.max(10, Math.round(n / 10) * 10));
  const a = tens(spec.stopMin ?? 10);
  const b = tens(spec.stopMax ?? 50);
  return { min: Math.min(a, b), max: Math.max(a, b) };
}
/** Resistors the student may choose, smallest first; all three unless the teacher picked fewer. */
export function resistorChoices(spec: ActivityLimits) {
  const picked = RESISTORS.filter((r) => spec.resistors?.includes(r));
  return picked.length >= 2 ? picked : [...RESISTORS];
}
/** Any settings, held inside the teacher's limits. */
export function allowedActivity(
  spec: ActivityLimits,
  settings: ActivitySettings,
): ActivitySettings {
  const range = stopRange(spec);
  const choices = resistorChoices(spec);
  return {
    ...settings,
    resistance: choices.includes(settings.resistance) ? settings.resistance : choices[0]!,
    stopCm: Math.min(range.max, Math.max(range.min, settings.stopCm)),
  };
}
/**
 * Ideal series circuit: 3 V source and a fixed forward voltage for the chosen LED.
 * Current = (3 V − LED voltage) / resistance. Brightness is a current proxy, not lumens.
 */
export function lampResult(settings: ActivitySettings) {
  const led = LED_TYPES[settings.led ?? "red"];
  const spare = Math.max(0, CELL_VOLTS - led.volts);
  const currentMa =
    settings.connected && settings.closed ? (spare * 1000) / settings.resistance : 0;
  return {
    currentMa,
    lit: currentMa > 0,
    brightness: currentMa / 10,
    status: !settings.connected
      ? "Incomplete circuit"
      : !settings.closed
        ? "Switch open · LED off"
        : currentMa > 0
          ? "Complete circuit · LED on"
          : `Complete circuit · LED off: the ${CELL_VOLTS} V cell cannot reach this LED’s ${led.volts.toFixed(1)} V`,
  };
}
/** Ideal 1D robot: starts 100 cm from obstacle, travels 20 cm/s, stops instantly at threshold. */
export function robotResult(settings: ActivitySettings) {
  const moves = settings.connected && settings.sensor;
  return {
    gapCm: moves ? settings.stopCm : 100,
    travelCm: moves ? 100 - settings.stopCm : 0,
    seconds: moves ? (100 - settings.stopCm) / 20 : 0,
    status: !settings.connected
      ? "Drive disconnected · stopped"
      : !settings.sensor
        ? "Sensor disconnected · stopped"
        : "Stopped at the selected distance",
  };
}
export function robotAt(settings: ActivitySettings, seconds: number) {
  const result = robotResult(settings);
  return 100 - Math.min(result.travelCm, Math.max(0, seconds) * 20);
}
export function compareActivity(kind: ActivityKind, a: ActivitySettings, b: ActivitySettings) {
  const keys: (keyof ActivitySettings)[] =
    kind === "lamp"
      ? ["resistance", "led", "closed", "connected"]
      : ["stopCm", "sensor", "connected"];
  const names = {
    resistance: "resistance",
    led: "LED type",
    closed: "switch",
    connected: "connections",
    stopCm: "stop distance",
    sensor: "sensor connection",
  };
  const changes = keys.filter((k) => a[k] !== b[k]).map((k) => names[k]);
  return {
    changes,
    fair: changes.length === 1,
    text:
      changes.length === 1
        ? `Fair comparison: only ${changes[0]} changed.`
        : changes.length === 0
          ? "Same settings: change one setting for your next test."
          : "More than one thing changed. Keep all but one setting the same.",
  };
}
export const activityRunSchema = z.object({
  settings: activitySettingsSchema,
  prediction: z.enum(["yes", "no", "unsure"]),
});
export type ActivityRun = z.infer<typeof activityRunSchema>;
export const activitySessionSchema = z.object({
  settings: activitySettingsSchema,
  runs: z.array(activityRunSchema).max(2),
  explanation: z.string().max(500),
});

/** Connections still waiting in the tray, in name order. `done` holds finished step numbers. */
export function activityTray(kind: ActivityKind, done: readonly number[]): string[] {
  return ACTIVITIES[kind].steps
    .filter((_, i) => !done.includes(i))
    .map((s) => s.pick)
    .sort((a, b) => a.localeCompare(b));
}
/** Free assembly: the connections can be made in any order. */
export function activityPick(kind: ActivityKind, done: readonly number[], pick: string) {
  const index = ACTIVITIES[kind].steps.findIndex((s) => s.pick === pick);
  const step = ACTIVITIES[kind].steps[index];
  if (!step || done.includes(index))
    return { ok: false, index: -1, message: "That is already connected." };
  const left = ACTIVITIES[kind].steps.length - done.length - 1;
  return {
    ok: true,
    index,
    message: `Connected. ${step.explanation}${left > 0 ? ` The loop is still open: ${left} more to connect.` : ""}`,
  };
}
