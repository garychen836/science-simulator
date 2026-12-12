import { PARTS, PART_IDS, type BuildSpec, type KitDesign, type PartId } from "./kit";

export const CONNECTIONS: Record<PartId, string> = {
  chassis: "The frame carries the motor cradle and two axle bearings.",
  wheels: "Each wheel fits an axle; bearing blocks hold both axles beneath the chassis.",
  battery: "Two insulated wires connect the battery terminals to the motor terminals.",
  motor:
    "A bolted cradle holds the motor on the chassis. Its shaft connects to the selected drive.",
  gears: "The motor pinion meshes with the gear fixed to the rear axle.",
  propeller:
    "The propeller hub fits directly onto the motor shaft. It pushes air backward; the wheels roll freely.",
  balloon: "The balloon neck rests in its chassis holder and releases air backward.",
  sail: "The mast sits in the chassis socket and carries the sail above it.",
  parcel: "The load rests on the chassis without changing the drive.",
  bottle: "The bottle neck fits the nozzle seal; fins and nose attach to the bottle body.",
  nozzle: "A threaded collar and seal join the nozzle to the bottle neck.",
  fins: "Four brackets fasten the fins around the bottle body.",
  nose: "A collar attaches the nose cone to the top of the bottle.",
  payload: "The light payload sits inside the nose section.",
};

export type AssemblyStep = { title: string; parts: PartId[]; explanation: string };
export function assemblySteps(build: KitDesign): AssemblyStep[] {
  const groups: PartId[][] = build.parts.includes("bottle")
    ? [["bottle"], ["nozzle"], ["fins", "nose"], ["payload"]]
    : [
        ["chassis"],
        ["wheels"],
        ["motor"],
        ["battery"],
        ["gears", "propeller", "balloon", "sail"],
        ["parcel"],
      ];
  return groups
    .map((parts) => parts.filter((id) => build.parts.includes(id)))
    .filter((parts) => parts.length)
    .map((parts) => ({
      title: `Attach ${parts.map((id) => PARTS[id].name.toLowerCase()).join(" and ")}`,
      parts,
      explanation: parts.map((id) => CONNECTIONS[id]).join(" "),
    }));
}

export function assemblyDesign(build: KitDesign, count: number): KitDesign {
  const steps = assemblySteps(build);
  return {
    ...build,
    parts: steps.slice(0, Math.max(0, Math.min(count, steps.length))).flatMap((step) => step.parts),
  };
}

export function assemblyAdvance(
  count: number,
  total: number,
  action: "next" | "back" | "replay",
): number {
  return action === "replay"
    ? 0
    : Math.max(0, Math.min(total, count + (action === "next" ? 1 : -1)));
}

export const BEGINNER_CAR: BuildSpec = {
  title: "Air-powered explorer car",
  summary:
    "A battery turns a motor and propeller. The propeller pushes air backward, moving the car forward while its wheels roll.",
  objective:
    "Trace energy from the battery to the propeller, then test how one change affects motion.",
  question: "How does the motor drive setting change the time to cross 10 metres?",
  parts: ["chassis", "wheels", "motor", "battery", "propeller"],
  drive: 4,
};

export const KIT_POINTS = {
  motor: [0.32, 0.48, 0],
  motorLength: 0.26,
  shaftStart: 0.45,
  shaftEnd: 0.72,
  propeller: [0.72, 0.48, 0],
} as const;

export function powerPath(build: KitDesign): string {
  if (build.parts.includes("propeller"))
    return "Battery → two wires → motor → shaft → propeller → air pushed backward. The wheels roll; they are not powered by the propeller.";
  if (build.parts.includes("gears"))
    return "Battery → two wires → motor → gears → rear axle → wheels.";
  if (build.parts.includes("balloon"))
    return "Stored air → balloon opening → air pushed backward → car moves forward.";
  if (build.parts.includes("sail"))
    return "Workshop fan → wind → sail and mast → chassis → rolling wheels.";
  return "Connect a working drive to trace its energy path.";
}

export function knownParts(parts: PartId[]) {
  return PART_IDS.filter((id) => parts.includes(id));
}

/** Short places a part can go; shown as choices, so they stay distinct. */
export const WHERE: Record<PartId, string> = {
  chassis: "Flat on the workbench",
  wheels: "On the two axles under the chassis",
  motor: "In the bolted cradle on top of the chassis",
  battery: "On the chassis, wired to the motor terminals",
  gears: "Between the motor shaft and the rear axle",
  propeller: "On the end of the motor shaft",
  balloon: "In the holder on the chassis, opening facing backward",
  sail: "In the mast socket on the chassis",
  parcel: "Resting on top of the chassis",
  bottle: "Upright on the launch pad",
  nozzle: "On the bottle neck, with its seal",
  fins: "Around the lower bottle body",
  nose: "On top of the bottle",
  payload: "Inside the nose section",
};

/** Which kit parts physically touch or are wired to each other. */
const LINKS: [PartId, PartId][] = [
  ["wheels", "chassis"],
  ["motor", "chassis"],
  ["battery", "chassis"],
  ["battery", "motor"],
  ["propeller", "motor"],
  ["gears", "motor"],
  ["gears", "wheels"],
  ["balloon", "chassis"],
  ["sail", "chassis"],
  ["parcel", "chassis"],
  ["nozzle", "bottle"],
  ["fins", "bottle"],
  ["nose", "bottle"],
  ["payload", "nose"],
];
export function neighboursOf(build: KitDesign, part: PartId): PartId[] {
  return LINKS.flatMap(([x, y]) => (x === part ? [y] : y === part ? [x] : [])).filter((id) =>
    build.parts.includes(id),
  );
}

/** The build with only the parts placed so far, in the kit's own order. */
export function placedDesign(build: KitDesign, placed: PartId[]): KitDesign {
  return { ...build, parts: knownParts(build.parts).filter((id) => placed.includes(id)) };
}

/** Parts still in the tray, in name order. */
export function trayParts(build: KitDesign, placed: PartId[]): PartId[] {
  const left = knownParts(build.parts).filter((id) => !placed.includes(id));
  return [...left].sort((a, b) => PARTS[a].name.localeCompare(PARTS[b].name));
}

/**
 * Free assembly: any part can start the build; after that a part can go on
 * whenever something it connects to is already on the workbench.
 */
export function pickPart(
  build: KitDesign,
  placed: PartId[],
  pick: PartId,
): { ok: boolean; message: string } {
  const near = neighboursOf(build, pick);
  if (placed.length === 0 || near.length === 0 || near.some((id) => placed.includes(id)))
    return { ok: true, message: "" };
  return {
    ok: false,
    message: `Nothing on the workbench connects to the ${PARTS[pick].name.toLowerCase()} yet. You can build in any order, but each part needs something to connect to.`,
  };
}

/**
 * What the picked part could connect to: every part on the workbench. Each one it
 * really touches is correct, so there can be several right answers. No question
 * is asked when only one part is on the workbench.
 */
export function placeChoices(
  build: KitDesign,
  placed: PartId[],
  pick: PartId,
): { id: PartId; text: string; correct: boolean }[] {
  if (placed.length < 2) return [];
  const near = neighboursOf(build, pick);
  return knownParts(build.parts)
    .filter((id) => placed.includes(id))
    .map((id) => ({ id, text: PARTS[id].name, correct: near.includes(id) }));
}
