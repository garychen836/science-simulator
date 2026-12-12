import { z } from "zod";

/**
 * Shared component-and-connection graph for teacher-created projects.
 * The graph is the single source of truth for the 3D scene, the guided steps,
 * the connection checks and the companion's questions.
 */
export const SHAPE_IDS = ["cylinder", "box", "shell", "blades"] as const;
export type ShapeId = (typeof SHAPE_IDS)[number];
export const ANCHORS = ["top", "bottom", "front", "back", "left", "right", "center"] as const;
export type Anchor = (typeof ANCHORS)[number];
export const AXES = ["up", "front", "side"] as const;
export const COLORS = ["white", "steel", "dark", "wood", "red", "blue", "green", "amber"] as const;
export const JOINTS = ["fixed", "rotating"] as const;
export type Joint = (typeof JOINTS)[number];

type Field = { key: "w" | "h" | "d"; label: string; unit: "cm" };
/** Approved primitives, with the properties and units each one supports. */
export const SHAPES: Record<ShapeId, { label: string; turns: boolean; fields: Field[] }> = {
  cylinder: {
    label: "Cylinder (pole, shaft or drum)",
    turns: true,
    fields: [
      { key: "w", label: "Diameter", unit: "cm" },
      { key: "h", label: "Length", unit: "cm" },
    ],
  },
  box: {
    label: "Solid block",
    turns: false,
    fields: [
      { key: "w", label: "Width", unit: "cm" },
      { key: "h", label: "Height", unit: "cm" },
      { key: "d", label: "Depth", unit: "cm" },
    ],
  },
  shell: {
    label: "See-through housing",
    turns: false,
    fields: [
      { key: "w", label: "Width", unit: "cm" },
      { key: "h", label: "Height", unit: "cm" },
      { key: "d", label: "Depth", unit: "cm" },
    ],
  },
  blades: {
    label: "Blade set",
    turns: true,
    fields: [
      { key: "w", label: "Blade length", unit: "cm" },
      { key: "d", label: "Thickness", unit: "cm" },
    ],
  },
};
export const SIZE_MIN = 0.5;
export const SIZE_MAX = 200;
export const NUDGE_MAX = 40;

const id = z.string().regex(/^[a-z0-9-]{1,24}$/);
const cm = z.number().min(SIZE_MIN).max(SIZE_MAX);
const nudge = z.number().min(-NUDGE_MAX).max(NUDGE_MAX);

export const portSchema = z.object({
  at: z.enum(ANCHORS),
  name: z.string().min(1).max(40),
  joints: z.array(z.enum(JOINTS)).min(1).max(2),
});
export const componentSchema = z.object({
  id,
  name: z.string().min(1).max(40),
  purpose: z.string().min(1).max(160),
  explanation: z.string().min(1).max(240),
  shape: z.enum(SHAPE_IDS),
  size: z.object({ w: cm, h: cm, d: cm }),
  axis: z.enum(AXES),
  count: z.number().int().min(2).max(4),
  color: z.enum(COLORS),
  nudge: z.tuple([nudge, nudge, nudge]),
  ports: z.array(portSchema).max(7),
  /** Blade sets only: degrees between each blade and the plane it spins in. */
  pitch: z.number().min(0).max(60).optional(),
  /** Optional real-world stand-in the teacher suggests, shown only with the reviewed materials. */
  real: z.string().max(120).optional(),
  reviewed: z.object({ visual: z.boolean(), connections: z.boolean() }),
  source: z.object({
    origin: z.enum(["ai", "makerlab", "teacher", "external"]),
    license: z.string().max(80),
  }),
});
export type GraphComponent = z.infer<typeof componentSchema>;

export const connectionSchema = z.object({
  a: id,
  aPort: z.enum(ANCHORS),
  b: id,
  bPort: z.enum(ANCHORS),
  joint: z.enum(JOINTS),
});
export type GraphConnection = z.infer<typeof connectionSchema>;

export const questionSchema = z.object({
  about: z.string().max(24),
  question: z.string().min(3).max(200),
  hint: z.string().min(3).max(240),
  explanation: z.string().min(3).max(300),
});
export type GraphQuestion = z.infer<typeof questionSchema>;

/** What the teacher lets students change, and within which limits. */
export const controlsSchema = z.object({
  windMin: z.number().min(0).max(12),
  windMax: z.number().min(0).max(12),
  /** Blade length changes the rotor test. */
  bladeEdit: z.boolean(),
  bladeMin: cm,
  bladeMax: cm,
  /** Number of blades is visual only: the rotor model does not use it. */
  countEdit: z.boolean(),
  /** Blade pitch range in degrees; open (0–45) when not set. */
  pitchMin: z.number().min(0).max(60).optional(),
  pitchMax: z.number().min(0).max(60).optional(),
  /** Largest angle between the rotor and the wind students may test; 60 when not set. */
  yawMax: z.number().min(0).max(60).optional(),
  /** Optional class challenge: reach at least this many turns a minute in a saved test. */
  targetRpm: z.number().min(1).max(5000).optional(),
});
export type Controls = z.infer<typeof controlsSchema>;
export const DEFAULT_CONTROLS: Controls = {
  windMin: 0,
  windMax: 12,
  bladeEdit: true,
  bladeMin: 15,
  bladeMax: 40,
  countEdit: true,
};

export const graphProjectSchema = z
  .object({
    v: z.literal(1),
    title: z.string().min(3).max(80),
    grade: z.string().min(1).max(40),
    objective: z.string().min(10).max(300),
    summary: z.string().min(10).max(600),
    components: z.array(componentSchema).min(1).max(12),
    connections: z.array(connectionSchema).max(20),
    questions: z.array(questionSchema).max(6),
    controls: controlsSchema,
    materials: z.string().max(800),
    materialsReviewed: z.boolean(),
    lessonGuide: z.object({
      steps: z.array(z.string().max(200)).max(6),
      questions: z.array(z.string().max(200)).max(3),
      evidence: z.array(z.string().max(160)).max(4),
      materials: z.array(z.string().max(120)).max(8),
      reviewed: z.boolean().optional(),
    }).optional(),
  })
  .refine((p) => new Set(p.components.map((c) => c.id)).size === p.components.length, {
    message: "Component ids must be unique",
  });
export type GraphProject = z.infer<typeof graphProjectSchema>;

export type V3 = [number, number, number];
const UNIT: Record<Anchor, V3> = {
  top: [0, 1, 0],
  bottom: [0, -1, 0],
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  center: [0, 0, 0],
};

/** Half of the part's outer box in cm, after its direction is applied. */
export function halfSize(c: GraphComponent): V3 {
  const { w, h, d } = c.size;
  if (c.shape === "box" || c.shape === "shell") return [w / 2, h / 2, d / 2];
  if (c.shape === "cylinder") {
    if (c.axis === "up") return [w / 2, h / 2, w / 2];
    return c.axis === "front" ? [w / 2, w / 2, h / 2] : [h / 2, w / 2, w / 2];
  }
  if (c.axis === "up") return [w, d / 2, w];
  return c.axis === "front" ? [w, w, d / 2] : [d / 2, w, w];
}

function offset(c: GraphComponent, at: Anchor): V3 {
  const half = halfSize(c);
  const u = UNIT[at];
  return [u[0] * half[0], u[1] * half[1], u[2] * half[2]];
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export type Layout = {
  /** Centre of each part in cm; the first part stands on the workbench. */
  at: Record<string, V3>;
  /** Parts in the order they can be attached, starting from the base. */
  order: string[];
  /** Parts that no chain of connections joins to the base. */
  loose: string[];
};

/** Positions come from the connections: joined attachment points meet exactly. */
export function layoutOf(project: GraphProject): Layout {
  const byId = new Map(project.components.map((c) => [c.id, c]));
  const at: Record<string, V3> = {};
  const order: string[] = [];
  const base = project.components[0];
  if (!base) return { at, order, loose: [] };
  at[base.id] = add([0, halfSize(base)[1], 0], base.nudge);
  order.push(base.id);
  let grew = true;
  while (grew) {
    grew = false;
    for (const link of project.connections) {
      const a = byId.get(link.a);
      const b = byId.get(link.b);
      if (!a || !b || a.id === b.id) continue;
      const pa = at[a.id];
      const pb = at[b.id];
      if (pa && !pb) {
        at[b.id] = add(sub(add(pa, offset(a, link.aPort)), offset(b, link.bPort)), b.nudge);
        order.push(b.id);
        grew = true;
      } else if (pb && !pa) {
        at[a.id] = add(sub(add(pb, offset(b, link.bPort)), offset(a, link.aPort)), a.nudge);
        order.push(a.id);
        grew = true;
      }
    }
  }
  const loose = project.components.filter((c) => !at[c.id]).map((c) => c.id);
  loose.forEach((cid, i) => {
    const c = byId.get(cid);
    if (c) at[cid] = add([60 + i * 45, halfSize(c)[1], 0], c.nudge);
  });
  return { at, order, loose };
}

export type Spots = Record<string, V3>;
const BENCH_HALF = 160;

/** Every part side by side along the workbench, before anything is joined. */
export function scatter(project: GraphProject): Spots {
  const GAP = 10;
  const widths = project.components.map((c) => halfSize(c)[0] * 2);
  let x = -(widths.reduce((sum, w) => sum + w, 0) + GAP * (widths.length - 1)) / 2;
  const spots: Spots = {};
  project.components.forEach((c, i) => {
    const w = widths[i] ?? 0;
    spots[c.id] = [x + w / 2, halfSize(c)[1], 0];
    x += w + GAP;
  });
  return spots;
}

/** The parts joined to a part through any chain of connections, itself included. */
export function clusterOf(links: readonly GraphConnection[], cid: string): string[] {
  const seen = [cid];
  for (let i = 0; i < seen.length; i++)
    for (const l of links) {
      const other = l.a === seen[i] ? l.b : l.b === seen[i] ? l.a : null;
      if (other && !seen.includes(other)) seen.push(other);
    }
  return seen;
}

/**
 * A free workbench: each group of joined parts sits where the student left it
 * (`spots`, in cm) and rests on the bench; inside a group, joined points meet.
 * A group is placed by its first part that has a spot. The biggest group comes first in `order`.
 */
export function benchLayout(project: GraphProject, spots: Spots): Layout {
  const byId = new Map(project.components.map((c) => [c.id, c]));
  const start = scatter(project);
  const at: Record<string, V3> = {};
  const groups: string[][] = [];
  const roots = [
    ...project.components.filter((c) => spots[c.id]),
    ...project.components.filter((c) => !spots[c.id]),
  ];
  for (const root of roots) {
    if (at[root.id]) continue;
    const spot = spots[root.id] ?? start[root.id] ?? [0, 0, 0];
    const clamp = (n: number) => Math.min(BENCH_HALF, Math.max(-BENCH_HALF, n));
    at[root.id] = [clamp(spot[0]), spot[1], clamp(spot[2])];
    const members = [root.id];
    let grew = true;
    while (grew) {
      grew = false;
      for (const link of project.connections) {
        const a = byId.get(link.a);
        const b = byId.get(link.b);
        if (!a || !b || a.id === b.id) continue;
        const pa = at[a.id];
        const pb = at[b.id];
        if (pa && !pb && members.includes(a.id)) {
          at[b.id] = add(sub(add(pa, offset(a, link.aPort)), offset(b, link.bPort)), b.nudge);
          members.push(b.id);
          grew = true;
        } else if (pb && !pa && members.includes(b.id)) {
          at[a.id] = add(sub(add(pb, offset(b, link.bPort)), offset(a, link.aPort)), a.nudge);
          members.push(a.id);
          grew = true;
        }
      }
    }
    const low = Math.min(
      ...members.map((m) => (at[m]?.[1] ?? 0) - (byId.get(m) ? halfSize(byId.get(m)!)[1] : 0)),
    );
    for (const m of members) {
      const p = at[m];
      if (p) at[m] = [p[0], p[1] - low, p[2]];
    }
    groups.push(members);
  }
  groups.sort((a, b) => b.length - a.length);
  return { at, order: groups.flat(), loose: groups.slice(1).flat() };
}

const OPPOSITE: Record<Anchor, Anchor | null> = {
  top: "bottom",
  bottom: "top",
  front: "back",
  back: "front",
  left: "right",
  right: "left",
  center: null,
};
/** How naturally two attachment points meet: 0 when they face each other, 1 when one is a centre, 2 otherwise. */
export function facing(a: Anchor, b: Anchor): number {
  if (OPPOSITE[a] === b) return 0;
  return a === "center" || b === "center" ? 1 : 2;
}

export type Snap = { aPort: Anchor; b: string; bPort: Anchor; dist: number };
/** Among attachment points close enough to snap, prefer pairs that face each other, then the nearest. */
export function bestSnap(candidates: readonly Snap[], radius: number): Snap | null {
  let best: Snap | null = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    if (c.dist > radius) continue;
    const score = c.dist + facing(c.aPort, c.bPort) * radius * 0.5;
    if (score < bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

/**
 * The kind of joint two attachment points make: the only kind both accept; when both
 * kinds fit, the kind the sample assembly uses between these two parts, else fixed.
 * Null when the two points accept no common kind.
 */
export function jointFor(
  a: GraphComponent,
  aPort: Anchor,
  b: GraphComponent,
  bPort: Anchor,
  sample: readonly GraphConnection[] = [],
): Joint | null {
  const pa = a.ports.find((p) => p.at === aPort);
  const pb = b.ports.find((p) => p.at === bPort);
  if (!pa || !pb) return null;
  const common = JOINTS.filter((j) => pa.joints.includes(j) && pb.joints.includes(j));
  if (common.length <= 1) return common[0] ?? null;
  const known = sample.find(
    (l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id),
  );
  return known?.joint ?? "fixed";
}

/** Join two parts; any earlier join between the same two parts is replaced. */
export function joinParts(
  links: readonly GraphConnection[],
  link: GraphConnection,
): GraphConnection[] {
  return [
    ...links.filter(
      (l) => !((l.a === link.a && l.b === link.b) || (l.a === link.b && l.b === link.a)),
    ),
    link,
  ];
}

export function detachPart(links: readonly GraphConnection[], cid: string): GraphConnection[] {
  return links.filter((l) => l.a !== cid && l.b !== cid);
}

/** How far a student may resize one dimension: half to double the designed size. */
export function sizeRange(designed: number): { min: number; max: number } {
  return {
    min: Math.max(SIZE_MIN, Math.round(designed * 5) / 10),
    max: Math.min(SIZE_MAX, Math.round(designed * 2)),
  };
}

export type Sizes = Record<string, { w: number; h: number; d: number }>;
/** The build with the student's part sizes, each held between half and double the design. */
export function withSizes(project: GraphProject, sizes: Sizes): GraphProject {
  return {
    ...project,
    components: project.components.map((c) => {
      const mine = sizes[c.id];
      if (!mine) return c;
      const fit = (key: "w" | "h" | "d") => {
        const r = sizeRange(c.size[key]);
        return Math.min(r.max, Math.max(r.min, mine[key]));
      };
      return { ...c, size: { w: fit("w"), h: fit("h"), d: fit("d") } };
    }),
  };
}

export function portAt(c: GraphComponent, centre: V3, at: Anchor): V3 {
  return add(centre, offset(c, at));
}

export type Problem = { text: string; ids: string[] };

/** Missing, mismatched, separated and overlapping connections a teacher should fix. */
export function checkProject(project: GraphProject): Problem[] {
  const problems: Problem[] = [];
  const byId = new Map(project.components.map((c) => [c.id, c]));
  const layout = layoutOf(project);
  const name = (cid: string) => byId.get(cid)?.name ?? cid;
  for (const cid of layout.loose) {
    const linked = project.connections.some((l) => l.a === cid || l.b === cid);
    problems.push({
      text: linked
        ? `${name(cid)} is not joined to the ${name(layout.order[0] ?? "")} through any chain of connections.`
        : `${name(cid)} is not connected to anything.`,
      ids: [cid],
    });
  }
  const direct = new Set<string>();
  for (const link of project.connections) {
    const a = byId.get(link.a);
    const b = byId.get(link.b);
    if (!a || !b || a.id === b.id) {
      problems.push({
        text:
          a && b
            ? `${a.name} is connected to itself. Remove that connection.`
            : "A connection points to a part that no longer exists.",
        ids: a && b ? [a.id] : [],
      });
      continue;
    }
    direct.add(`${a.id}|${b.id}`).add(`${b.id}|${a.id}`);
    for (const [c, at] of [
      [a, link.aPort],
      [b, link.bPort],
    ] as const) {
      const port = c.ports.find((p) => p.at === at);
      if (!port)
        problems.push({ text: `${c.name} has no attachment point at its ${at}.`, ids: [c.id] });
      else if (!port.joints.includes(link.joint))
        problems.push({
          text: `${c.name}'s ${port.name} does not accept a ${link.joint} connection.`,
          ids: [c.id],
        });
    }
    const pa = layout.at[a.id];
    const pb = layout.at[b.id];
    if (!pa || !pb) continue;
    const gap = Math.hypot(...sub(portAt(a, pa, link.aPort), portAt(b, pb, link.bPort)));
    if (gap > 0.5)
      problems.push({
        text: `${a.name} and ${b.name} are ${gap.toFixed(1)} cm apart where they should join.`,
        ids: [a.id, b.id],
      });
  }
  const solid = project.components.filter((c) => c.shape !== "shell");
  solid.forEach((a, i) => {
    for (const b of solid.slice(i + 1)) {
      if (direct.has(`${a.id}|${b.id}`)) continue;
      const pa = layout.at[a.id];
      const pb = layout.at[b.id];
      if (!pa || !pb) continue;
      const ha = halfSize(a);
      const hb = halfSize(b);
      const inside = [0, 1, 2].every(
        (k) => Math.abs((pa[k] ?? 0) - (pb[k] ?? 0)) < (ha[k] ?? 0) + (hb[k] ?? 0) - 0.5,
      );
      if (inside) problems.push({ text: `${a.name} overlaps ${b.name}.`, ids: [a.id, b.id] });
    }
  });
  for (const c of project.components) {
    const p = layout.at[c.id];
    if (p && p[1] - halfSize(c)[1] < -0.5)
      problems.push({ text: `${c.name} dips below the workbench.`, ids: [c.id] });
  }
  return problems;
}

export type Rotor = {
  /** Parts that turn together. Empty when nothing can turn. */
  spins: string[];
  blades: GraphComponent | null;
  /** Names along the energy path from the blades to the part they drive. */
  path: string[];
  /** True when the turning parts reach a part held still by a fixed connection. */
  driven: boolean;
  generator: GraphComponent | null;
  reason: string;
};

/**
 * Which parts turn. A part turns only if every one of its connections is a
 * rotating one and a chain of rotating connections joins it to the blades.
 */
/**
 * Interim name rule for the turbine power test and the real-build guide: a part counts as a
 * generator when its name says generator, dynamo or alternator ("Generator 1", "DC generator"),
 * unless it is a housing, cover, case or mount for one.
 */
export const GENERATOR_NAME =
  /^(?!.*\b(?:housing|cover|case|casing|mount|bracket)\b).*\b(?:generator|dynamo|alternator)s?\b/i;
export const isGeneratorName = (name: string) => GENERATOR_NAME.test(name.trim());

export function rotorOf(project: GraphProject): Rotor {
  const blades = project.components.find((c) => c.shape === "blades") ?? null;
  const none = (reason: string): Rotor => ({ spins: [], blades, path: [], driven: false, generator: null, reason });
  if (!blades) return none("This project has no blades for the wind to push.");
  const links = (cid: string) => project.connections.filter((l) => l.a === cid || l.b === cid);
  const free = (cid: string) => {
    const own = links(cid);
    return own.length > 0 && own.every((l) => l.joint === "rotating");
  };
  const name = (cid: string) => project.components.find((c) => c.id === cid)?.name ?? cid;
  if (links(blades.id).length === 0) return none(`The ${blades.name} is not connected.`);
  if (!free(blades.id))
    return none(`The ${blades.name} is held by a fixed connection, so it cannot turn.`);
  const spins = [blades.id];
  const path = [blades.name];
  let driven = false;
  let generator: GraphComponent | null = null;
  const seen = new Set(spins);
  const queue = [blades.id];
  while (queue.length > 0) {
    const cid = queue.shift();
    if (!cid) break;
    for (const link of links(cid)) {
      const other = link.a === cid ? link.b : link.a;
      if (seen.has(other)) continue;
      seen.add(other);
      if (free(other)) {
        spins.push(other);
        path.push(name(other));
        queue.push(other);
      } else {
        const endpoint = project.components.find((c) => c.id === other);
        if (link.joint === "rotating" && endpoint?.shape === "cylinder" && isGeneratorName(endpoint.name)) generator = endpoint;
        if (!driven) {
          driven = true;
          path.push(name(other));
        }
      }
    }
  }
  return {
    spins,
    blades,
    path,
    driven,
    generator,
    reason: driven
      ? generator
        ? ""
        : "Nothing named “Generator” is turned by the shaft. Connect the shaft to a stationary cylinder named “Generator” with a turning joint."
      : "The turning parts do not reach a part that is held still, so nothing is being driven.",
  };
}

export type GraphStep = {
  id: string;
  title: string;
  text: string;
  explanation: string;
  joins: { other: string; point: string; otherPoint: string; joint: Joint }[];
};

/** The step for attaching one part to the parts already on the workbench. */
export function describeStep(
  project: GraphProject,
  placed: string[],
  cid: string,
): GraphStep | null {
  const byId = new Map(project.components.map((c) => [c.id, c]));
  const c = byId.get(cid);
  if (!c) return null;
  const joins = project.connections.flatMap((l) => {
    const mine = l.a === cid ? l.aPort : l.b === cid ? l.bPort : null;
    const otherId = l.a === cid ? l.b : l.a;
    const other = byId.get(otherId);
    if (!mine || !other || !placed.includes(otherId)) return [];
    const theirs = l.a === cid ? l.bPort : l.aPort;
    return [
      {
        other: other.name,
        point: c.ports.find((p) => p.at === mine)?.name ?? mine,
        otherPoint: other.ports.find((p) => p.at === theirs)?.name ?? theirs,
        joint: l.joint,
      },
    ];
  });
  return {
    id: cid,
    title: placed.length === 0 ? `Put the ${c.name} on the workbench` : `Attach the ${c.name}`,
    text:
      joins.length === 0
        ? `The ${c.name} is the first part on the workbench.`
        : joins
            .map(
              (j) =>
                `Its ${j.point} joins the ${j.other}'s ${j.otherPoint} with a ${
                  j.joint === "rotating" ? "connection that turns" : "fixed connection"
                }.`,
            )
            .join(" "),
    explanation: c.explanation,
    joins,
  };
}

/** Guided steps, one per part, in an order the connections allow. */
export function stepsOf(project: GraphProject): GraphStep[] {
  const placed: string[] = [];
  const steps: GraphStep[] = [];
  for (const cid of layoutOf(project).order) {
    const step = describeStep(project, placed, cid);
    if (step) steps.push(step);
    placed.push(cid);
  }
  return steps;
}

/**
 * Free assembly: the first part can be any part; after that a part can go on
 * whenever something it connects to is already on the workbench.
 */
export function canAttach(
  project: GraphProject,
  placed: string[],
  cid: string,
): { ok: boolean; message: string } {
  const c = project.components.find((o) => o.id === cid);
  if (!c || placed.includes(cid))
    return { ok: false, message: "That part is already on the build." };
  if (placed.length === 0) return { ok: true, message: "" };
  if ((describeStep(project, placed, cid)?.joins.length ?? 0) > 0) return { ok: true, message: "" };
  const neighbours = project.connections
    .filter((l) => l.a === cid || l.b === cid)
    .map((l) => project.components.find((o) => o.id === (l.a === cid ? l.b : l.a))?.name)
    .filter((n): n is string => Boolean(n));
  return {
    ok: false,
    message: neighbours.length
      ? `Nothing on the workbench connects to the ${c.name} yet. You can build in any order, but each part needs something to connect to.`
      : `The ${c.name} is not connected to anything in this project.`,
  };
}

/**
 * Every open attachment point on the workbench the chosen part could be offered to.
 * All points that the part really joins are correct, so there can be several right answers.
 */
export function attachChoices(
  project: GraphProject,
  placed: string[],
  cid: string,
): { text: string; correct: boolean }[] {
  const joins = describeStep(project, placed, cid)?.joins ?? [];
  if (joins.length === 0) return [];
  const right = new Set(joins.map((j) => `The ${j.other}'s ${j.otherPoint}`));
  const options: { text: string; correct: boolean }[] = [];
  for (const c of project.components) {
    if (c.id === cid || !placed.includes(c.id)) continue;
    for (const port of c.ports) {
      const text = `The ${c.name}'s ${port.name}`;
      if (!options.some((o) => o.text === text)) options.push({ text, correct: right.has(text) });
    }
  }
  for (const text of right)
    if (!options.some((o) => o.text === text)) options.push({ text, correct: true });
  return options.length > 1 ? options.sort((a, b) => a.text.localeCompare(b.text)) : [];
}

/** Built-in questions written from the actual connections, used when none are supplied. */
export function defaultQuestions(project: GraphProject): GraphQuestion[] {
  const out: GraphQuestion[] = [];
  const rotor = rotorOf(project);
  for (const c of project.components) {
    const others = project.connections
      .filter((l) => l.a === c.id || l.b === c.id)
      .map((l) => project.components.find((o) => o.id === (l.a === c.id ? l.b : l.a))?.name)
      .filter((n): n is string => Boolean(n));
    if (others.length === 2 && c.shape === "cylinder" && rotor.spins.includes(c.id))
      out.push({
        about: c.id,
        question: `What does the ${c.name} connect?`,
        hint: `Look at both ends of the ${c.name}. Which part touches each end?`,
        explanation: `The ${c.name} joins the ${others[0]} to the ${others[1]}, so when one turns the other turns too.`,
      });
  }
  if (rotor.blades)
    out.push({
      about: rotor.blades.id,
      question: `What might happen if the ${rotor.blades.name} cannot turn?`,
      hint: "Follow the parts joined to the blades. What would each one do?",
      explanation:
        rotor.path.length > 1
          ? `Nothing along the path ${rotor.path.join(" → ")} would turn, so no energy would be passed on.`
          : "Nothing joined to the blades would turn, so no energy would be passed on.",
    });
  return out.slice(0, 6);
}

const PORT_NAMES: Record<Anchor, string> = {
  top: "Top",
  bottom: "Base",
  front: "Front end",
  back: "Back end",
  left: "Left side",
  right: "Right side",
  center: "Centre",
};

/** A new teacher-added part with general attachment points on every side. */
export function newComponent(project: GraphProject, shape: ShapeId): GraphComponent {
  let n = project.components.length + 1;
  while (project.components.some((c) => c.id === `part-${n}`)) n += 1;
  return {
    id: `part-${n}`,
    name: `New ${shape === "blades" ? "blade set" : shape === "shell" ? "housing" : shape}`,
    purpose: "Describe what this part does.",
    explanation: "Explain this part in words your students would use.",
    shape,
    size: shape === "blades" ? { w: 20, h: 1, d: 2 } : { w: 8, h: 20, d: 8 },
    axis: shape === "blades" ? "front" : "up",
    count: 3,
    color: "steel",
    nudge: [0, 0, 0],
    ports: ANCHORS.map((at) => ({ at, name: PORT_NAMES[at], joints: [...JOINTS] })),
    reviewed: { visual: false, connections: false },
    source: { origin: "teacher", license: "Built-in MakerLab shape" },
  };
}

/** Makes sure both ends of every connection have a named attachment point. */
export function withPorts(project: GraphProject): GraphProject {
  const components = project.components.map((c) => {
    const ports = [...c.ports];
    for (const l of project.connections) {
      const at = l.a === c.id ? l.aPort : l.b === c.id ? l.bPort : null;
      if (!at) continue;
      const port = ports.find((p) => p.at === at);
      if (!port) ports.push({ at, name: PORT_NAMES[at], joints: [l.joint] });
    }
    return { ...c, ports };
  });
  return { ...project, components };
}

export function removeComponent(project: GraphProject, cid: string): GraphProject {
  return {
    ...project,
    components: project.components.filter((c) => c.id !== cid),
    connections: project.connections.filter((l) => l.a !== cid && l.b !== cid),
    questions: project.questions.filter((q) => q.about !== cid),
  };
}

export function reviewCount(project: GraphProject): { done: number; total: number } {
  return {
    done: project.components.filter((c) => c.reviewed.visual && c.reviewed.connections).length,
    total: project.components.length,
  };
}

const part = (
  cid: string,
  name: string,
  shape: ShapeId,
  size: [number, number, number],
  axis: (typeof AXES)[number],
  color: (typeof COLORS)[number],
  purpose: string,
  explanation: string,
  ports: [Anchor, string, Joint][],
): GraphComponent => ({
  id: cid,
  name,
  purpose,
  explanation,
  shape,
  size: { w: size[0], h: size[1], d: size[2] },
  axis,
  count: 3,
  color,
  nudge: [0, 0, 0],
  ports: ports.map(([at, n, joint]) => ({ at, name: n, joints: [joint] })),
  reviewed: { visual: false, connections: false },
  source: { origin: "makerlab", license: "Built-in MakerLab shape" },
});

/** Reviewed fallback used when the AI cannot produce a valid turbine. */
export const TURBINE_TEMPLATE: GraphProject = {
  v: 1,
  title: "Wind turbine: from wind to electricity",
  grade: "Grade 7",
  objective: "Explain how a wind turbine passes the wind's energy to a generator.",
  summary:
    "Moving air pushes the blades, so the rotor hub turns. The shaft carries that turning motion into the housing, where it turns the generator. A real generator changes turning motion into electrical energy.",
  components: [
    part(
      "tower",
      "Tower",
      "cylinder",
      [8, 90, 8],
      "up",
      "white",
      "Holds the turning parts high up where the wind is steadier.",
      "A tall pole that lifts the blades clear of the ground.",
      [["top", "Top flange", "fixed"]],
    ),
    part(
      "housing",
      "Generator housing",
      "shell",
      [14, 14, 30],
      "up",
      "steel",
      "Protects and supports the generator and the shaft.",
      "A box on top of the tower, also called the nacelle. It is drawn see-through so you can look inside.",
      [
        ["bottom", "Base plate", "fixed"],
        ["center", "Inside mount", "fixed"],
      ],
    ),
    part(
      "generator",
      "Generator",
      "cylinder",
      [9, 12, 9],
      "front",
      "amber",
      "Is turned by the shaft. A real one changes turning motion into electrical energy.",
      "The part that makes electricity when something turns it.",
      [
        ["center", "Mounting bracket", "fixed"],
        ["front", "Input coupling", "rotating"],
      ],
    ),
    part(
      "shaft",
      "Shaft",
      "cylinder",
      [2, 20, 2],
      "front",
      "dark",
      "Carries turning motion from the rotor hub to the generator.",
      "A rod that turns. Whatever is fixed to one end turns with the other end.",
      [
        ["back", "Generator end", "rotating"],
        ["front", "Hub end", "rotating"],
      ],
    ),
    part(
      "hub",
      "Rotor hub",
      "cylinder",
      [8, 6, 8],
      "front",
      "red",
      "Holds the blades and passes their turning to the shaft.",
      "The round centre that the blades are fixed to.",
      [
        ["back", "Shaft socket", "rotating"],
        ["center", "Blade roots", "rotating"],
      ],
    ),
    part(
      "blades",
      "Blades",
      "blades",
      [30, 1, 2],
      "front",
      "white",
      "Catch the moving air so the wind makes the rotor turn.",
      "Long, slightly tilted surfaces that the wind pushes around.",
      [["center", "Blade roots", "rotating"]],
    ),
  ],
  connections: [
    { a: "tower", aPort: "top", b: "housing", bPort: "bottom", joint: "fixed" },
    { a: "housing", aPort: "center", b: "generator", bPort: "center", joint: "fixed" },
    { a: "generator", aPort: "front", b: "shaft", bPort: "back", joint: "rotating" },
    { a: "shaft", aPort: "front", b: "hub", bPort: "back", joint: "rotating" },
    { a: "hub", aPort: "center", b: "blades", bPort: "center", joint: "rotating" },
  ],
  questions: [],
  controls: DEFAULT_CONTROLS,
  materials: "",
  materialsReviewed: false,
};

/** Reviewed airplane used for airplane requests, so the build always looks like an airplane. */
export const AIRPLANE_TEMPLATE: GraphProject = {
  v: 1,
  title: "Model airplane: thrust, lift and drag",
  grade: "Grades 9–12",
  objective: "Explain how engine thrust and wing size decide whether an airplane can take off.",
  summary:
    "The motor turns the propeller, which pushes air backward and the airplane forward. As it speeds up, air flowing over the wing makes lift. The airplane takes off when lift equals its weight, and it stops speeding up when drag equals thrust.",
  components: [
    part(
      "gear",
      "Landing gear",
      "box",
      [20, 10, 4],
      "up",
      "dark",
      "Holds the airplane off the ground so the propeller can spin and the airplane can roll.",
      "The legs and wheels the airplane stands and rolls on.",
      [["top", "Gear mount", "fixed"]],
    ),
    part(
      "fuselage",
      "Fuselage",
      "cylinder",
      [8, 60, 8],
      "front",
      "white",
      "Joins the wing, tail and engine into one airplane and carries the load.",
      "The long body of the airplane.",
      [
        ["bottom", "Belly mount", "fixed"],
        ["top", "Wing saddle", "fixed"],
        ["back", "Tail mount", "fixed"],
        ["front", "Nose mount", "fixed"],
      ],
    ),
    part(
      "wing",
      "Wing",
      "box",
      [80, 1.5, 15],
      "up",
      "blue",
      "Makes lift from the air flowing over it. A bigger wing lifts more at the same speed.",
      "The wide flat surface that holds the airplane up.",
      [["bottom", "Wing root", "fixed"]],
    ),
    part(
      "tailplane",
      "Tailplane",
      "box",
      [28, 1, 8],
      "up",
      "blue",
      "Keeps the nose from pitching up or down.",
      "The small horizontal wing at the back.",
      [
        ["front", "Tailplane root", "fixed"],
        ["top", "Fin mount", "fixed"],
      ],
    ),
    part(
      "fin",
      "Fin",
      "box",
      [1, 12, 8],
      "up",
      "red",
      "Keeps the nose pointing straight ahead.",
      "The upright surface on the tail.",
      [["bottom", "Fin root", "fixed"]],
    ),
    part(
      "motor",
      "Motor",
      "cylinder",
      [5, 6, 5],
      "front",
      "amber",
      "Turns the propeller. More engine output means more thrust.",
      "The engine of the model airplane.",
      [
        ["back", "Motor mount", "fixed"],
        ["front", "Motor shaft", "rotating"],
      ],
    ),
    part(
      "spinner",
      "Propeller hub",
      "cylinder",
      [3, 3, 3],
      "front",
      "dark",
      "Holds the propeller blades on the motor shaft.",
      "The small round centre of the propeller.",
      [
        ["back", "Shaft socket", "rotating"],
        ["center", "Blade roots", "rotating"],
      ],
    ),
    {
      ...part(
        "propeller",
        "Propeller",
        "blades",
        [12, 1, 1.5],
        "front",
        "dark",
        "Pushes air backward, which pushes the airplane forward. That push is thrust.",
        "Two twisted blades that spin and throw air backward.",
        [["center", "Blade roots", "rotating"]],
      ),
      count: 2,
    },
  ],
  connections: [
    { a: "gear", aPort: "top", b: "fuselage", bPort: "bottom", joint: "fixed" },
    { a: "fuselage", aPort: "top", b: "wing", bPort: "bottom", joint: "fixed" },
    { a: "fuselage", aPort: "back", b: "tailplane", bPort: "front", joint: "fixed" },
    { a: "tailplane", aPort: "top", b: "fin", bPort: "bottom", joint: "fixed" },
    { a: "fuselage", aPort: "front", b: "motor", bPort: "back", joint: "fixed" },
    { a: "motor", aPort: "front", b: "spinner", bPort: "back", joint: "rotating" },
    { a: "spinner", aPort: "center", b: "propeller", bPort: "center", joint: "rotating" },
  ],
  questions: [],
  controls: DEFAULT_CONTROLS,
  materials: "",
  materialsReviewed: false,
};

/** The wing a flight test reads: the widest part whose name says wing. Null when there is none. */
export function planeOf(
  project: GraphProject,
): { wing: GraphComponent; span: number; chord: number } | null {
  const wings = project.components.filter(
    (c) => /wing/i.test(c.name) && !/tail/i.test(c.name) && c.shape === "box",
  );
  const wing = wings.sort((a, b) => Math.max(b.size.w, b.size.d) - Math.max(a.size.w, a.size.d))[0];
  if (!wing) return null;
  return {
    wing,
    span: Math.max(wing.size.w, wing.size.d),
    chord: Math.min(wing.size.w, wing.size.d),
  };
}

/** The build with its wing resized to the student's span and chord. */
export function withWing(
  project: GraphProject,
  size: { span: number; chord: number },
): GraphProject {
  const plane = planeOf(project);
  if (!plane) return project;
  const wide = plane.wing.size.w >= plane.wing.size.d;
  return {
    ...project,
    components: project.components.map((c) =>
      c.id === plane.wing.id
        ? {
            ...c,
            size: {
              ...c.size,
              w: wide ? size.span : size.chord,
              d: wide ? size.chord : size.span,
            },
          }
        : c,
    ),
  };
}

export type StudentSettings = {
  wind: number;
  blade: number;
  count: number;
  pitch: number;
  yaw: number;
};
export const PITCH_DEFAULT = 15;
/** The teacher's pitch and wind-angle limits, with the open defaults filled in. */
export function aimLimits(k: Controls): { pitchMin: number; pitchMax: number; yawMax: number } {
  return { pitchMin: k.pitchMin ?? 0, pitchMax: k.pitchMax ?? 45, yawMax: k.yawMax ?? 60 };
}
const within = (n: number, lo: number, hi: number) =>
  Math.min(Math.max(lo, hi), Math.max(Math.min(lo, hi), n));

/** Student choices, held inside the teacher's limits; fixed values stay the teacher's. */
/** A moderate breeze, so a student's first look shows the rotor turning (kept within teacher limits). */
export const STARTING_WIND_MS = 6;

export function allowedSettings(
  project: GraphProject,
  wanted: Partial<StudentSettings>,
): StudentSettings {
  const blades = project.components.find((c) => c.shape === "blades");
  const k = project.controls;
  const blade = blades?.size.w ?? 0;
  const count = blades?.count ?? 3;
  const aim = aimLimits(k);
  return {
    pitch: Math.round(
      within(wanted.pitch ?? blades?.pitch ?? PITCH_DEFAULT, aim.pitchMin, aim.pitchMax),
    ),
    yaw: Math.round(within(wanted.yaw ?? 0, 0, aim.yawMax)),
    wind: within(wanted.wind ?? STARTING_WIND_MS, k.windMin, k.windMax),
    blade: k.bladeEdit && blades ? within(wanted.blade ?? blade, k.bladeMin, k.bladeMax) : blade,
    count: k.countEdit && blades ? within(Math.round(wanted.count ?? count), 2, 4) : count,
  };
}

/** The student's copy of the build with their allowed choices applied. */
export function withSettings(project: GraphProject, settings: StudentSettings): GraphProject {
  return {
    ...project,
    components: project.components.map((c) =>
      c.shape === "blades"
        ? {
            ...c,
            size: { ...c.size, w: settings.blade },
            count: settings.count,
            pitch: settings.pitch,
          }
        : c,
    ),
  };
}

/** The six connected views of one project, in the order teachers and students see them. */
export const VIEWS = [
  { id: "overview", label: "Overview" },
  { id: "parts", label: "Parts" },
  { id: "connections", label: "Connections" },
  { id: "build", label: "Build" },
  { id: "test", label: "Test and learn" },
  { id: "real", label: "Make it real" },
] as const;

/** How many of a part the build uses: blade sets count their blades, everything else is one. */
export function quantityOf(c: GraphComponent): number {
  return c.shape === "blades" ? c.count : 1;
}

/** Each connection in words, using the current part and attachment-point names. */
export function describeConnections(
  project: GraphProject,
): { id: string; text: string; ids: string[] }[] {
  const part = (cid: string) => project.components.find((c) => c.id === cid);
  return project.connections.map((l, i) => {
    const a = part(l.a);
    const b = part(l.b);
    const port = (c: GraphComponent | undefined, at: string) =>
      c?.ports.find((p) => p.at === at)?.name ?? at;
    return {
      id: `c${i}`,
      ids: [l.a, l.b],
      text: `${b?.name ?? l.b} (${port(b, l.bPort)}) joins ${a?.name ?? l.a} (${port(a, l.aPort)}) with a ${
        l.joint === "rotating" ? "joint that turns" : "fixed joint"
      }.`,
    };
  });
}

/**
 * After a part is renamed, rewrites the old name wherever saved wording mentions it
 * (how-it-works text and companion questions). Steps and connections read names live.
 */
export function renameReferences(project: GraphProject, from: string, to: string): GraphProject {
  const old = from.trim();
  const next = to.trim();
  if (old.length < 3 || next.length === 0 || old === next) return project;
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
    "giu",
  );
  const swap = (text: string, max: number) => {
    const out = text.replace(pattern, next);
    return out.length <= max ? out : text;
  };
  return {
    ...project,
    summary: swap(project.summary, 600),
    questions: project.questions.map((q) => ({
      ...q,
      question: swap(q.question, 200),
      hint: swap(q.hint, 240),
      explanation: swap(q.explanation, 300),
    })),
  };
}

/** Working parts that cannot be cut from card: what to get and how to fit it, step by step. */
const WORKING_PARTS: {
  kind: "motor" | "battery" | "light";
  match: RegExp;
  text: string;
  steps: string[];
}[] = [
  {
    kind: "motor",
    match: GENERATOR_NAME,
    text: "Use a small 3–6 V DC hobby motor as the generator (about 2.5 cm across, 2 mm shaft), from a broken toy or an electronics kit. Turning its shaft makes a voltage across its two terminals.",
    steps: [
      "Hold the motor inside the housing with tape or a cable tie, shaft pointing at the rotor.",
      "Join the motor shaft to the rotor shaft with a 2 cm sleeve of tight rubber or silicone tube, so they turn together without wobbling.",
      "Strip 1 cm of insulation from two 20 cm wires and twist one onto each motor terminal (solder them if your teacher allows).",
      "Connect the wires to a multimeter set to DC volts, or to a red LED.",
      "Spin the rotor by hand. An LED lights in one direction only, so swap the wires if it stays dark.",
      "Measure the voltage in a steady wind. Voltage alone is not power; compare trends with the model, not the numerical values.",
    ],
  },
  {
    kind: "motor",
    match: /\b(?:motor|engine)\s*$/i,
    text: "A small 3 V DC hobby motor (about 2.5 cm across, 2 mm shaft), from a broken toy or an electronics kit.",
    steps: [
      "Fix the motor in place with tape or a cable tie, shaft pointing the way the turning part faces.",
      "Push the propeller or hub onto the 2 mm shaft. It should grip without glue.",
      "Twist one 20 cm wire onto each motor terminal (solder them if your teacher allows).",
      "Connect the wires to a holder with two AA cells (3 V), with a switch in one wire.",
      "Switch on briefly. If it turns the wrong way, swap the two wires.",
    ],
  },
  {
    kind: "battery",
    match: /batter|cell\b|power (source|pack)/i,
    text: "Two AA cells in a holder with wire leads (3 V), about 6 × 3 cm.",
    steps: [
      "Fix the holder where its weight sits low and central.",
      "Join the red lead to the positive side of the circuit and the black lead to the negative side.",
      "Take one cell out whenever you are not testing.",
    ],
  },
  {
    kind: "light",
    match: /\bled\b|lamp|bulb|light/i,
    text: "A 5 mm LED with a 220 Ω resistor in series. The LED’s longer leg is positive (+).",
    steps: [
      "Twist the resistor onto the LED’s longer leg.",
      "Join the free end of the resistor to the positive wire and the LED’s shorter leg to the negative wire.",
      "If it stays dark, turn the LED around.",
    ],
  },
];
const workingPart = (c: GraphComponent) => WORKING_PARTS.find((p) => p.match.test(c.name));

/** Which drawing fits a part's real-life version: a known working part, or its plain shape. */
export function realKind(c: GraphComponent): "motor" | "battery" | "light" | "shape" {
  return c.real?.trim() ? "shape" : (workingPart(c)?.kind ?? "shape");
}

/** Step-by-step fitting guide for working parts such as a motor or generator; empty for simple shapes. */
export function realSteps(c: GraphComponent): string[] {
  return c.real?.trim() ? [] : (workingPart(c)?.steps ?? []);
}

/**
 * How a student could get or make a part for a real build: the teacher's own note
 * when there is one, then a known working part (motor, generator, battery, LED),
 * otherwise a general suggestion from the part's shape and size.
 * Suggestions are not checked for safety.
 */
export function realSuggestion(c: GraphComponent): string {
  if (c.real?.trim()) return c.real.trim();
  const working = workingPart(c);
  if (working) return working.text;
  const { w, h, d } = c.size;
  const n = (v: number) => String(Math.round(v));
  if (/hub|spinner/i.test(c.name))
    return `A cork or a plastic bottle cap about ${n(Math.min(w, d))} cm across, with a centred hole that grips the shaft.`;
  if (c.shape === "blades")
    return `Cut ${c.count} identical blades, each about ${n(w)} cm long, from the curved wall of a plastic drink bottle or from stiff card, and fix them evenly around the hub.`;
  if (c.shape === "cylinder") {
    const length = Math.max(w, h, d);
    const across = Math.min(w, h, d);
    return across <= 2
      ? `A wooden skewer, dowel or metal rod about ${n(length)} cm long.`
      : `A cardboard tube, PVC pipe or bottle section about ${n(across)} cm across, cut to ${n(length)} cm.`;
  }
  if (c.shape === "shell")
    return `A cover cut from a plastic bottle or a small box, about ${n(w)} × ${n(h)} × ${n(d)} cm, with one side left open.`;
  return `A block or folded box of corrugated cardboard, foam board or scrap wood, about ${n(w)} × ${n(h)} × ${n(d)} cm.`;
}
