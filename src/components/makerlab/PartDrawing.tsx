import type { ReactNode } from "react";
import type { PartId } from "@/lib/kit";
import { realKind, type GraphComponent } from "@/lib/graph";

/** A dimension line with end ticks and a label. Horizontal when y1 === y2, otherwise vertical. */
function Dim({
  x1,
  y1,
  x2,
  y2,
  label,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
}) {
  const flat = y1 === y2;
  return (
    <g className="text-primary" stroke="currentColor" strokeWidth={0.8} fill="currentColor">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {flat ? (
        <>
          <line x1={x1} y1={y1 - 3} x2={x1} y2={y1 + 3} />
          <line x1={x2} y1={y2 - 3} x2={x2} y2={y2 + 3} />
          <text x={(x1 + x2) / 2} y={y1 - 3} textAnchor="middle" fontSize={8} stroke="none">
            {label}
          </text>
        </>
      ) : (
        <>
          <line x1={x1 - 3} y1={y1} x2={x1 + 3} y2={y1} />
          <line x1={x2 - 3} y1={y2} x2={x2 + 3} y2={y2} />
          <text x={x1 + 5} y={(y1 + y2) / 2 + 3} fontSize={8} stroke="none">
            {label}
          </text>
        </>
      )}
    </g>
  );
}

function Note({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <text x={x} y={y} fontSize={7.5} className="fill-muted-foreground">
      {children}
    </text>
  );
}

const ink = { stroke: "currentColor", strokeWidth: 1.5, strokeLinejoin: "round" as const };
const body = { ...ink, className: "fill-accent" };
const cut = { stroke: "currentColor", strokeWidth: 1, strokeDasharray: "4 3", fill: "none" };

const KIT: Record<PartId, { label: string; art: ReactNode }> = {
  bottle: {
    label: "A 2 litre fizzy-drink bottle, about 32 cm tall and 10.5 cm across",
    art: (
      <>
        <path
          {...body}
          d="M52 14h16v8c0 8 14 12 14 26v46a6 6 0 0 1-6 6H44a6 6 0 0 1-6-6V48c0-14 14-18 14-26Z"
        />
        <rect {...ink} x={51} y={9} width={18} height={6} rx={1.5} className="fill-card" />
        <Dim x1={96} y1={10} x2={96} y2={100} label="32 cm" />
        <Dim x1={38} y1={108} x2={82} y2={108} label="10.5 cm" />
        <Note x={104} y={30}>
          2 L, made for
        </Note>
        <Note x={104} y={39}>
          fizzy drinks
        </Note>
      </>
    ),
  },
  nozzle: {
    label: "The bottle's own neck is the nozzle: an opening about 2.2 cm across",
    art: (
      <>
        <path {...body} d="M30 20h80c0 26-28 34-28 52v14H58V72c0-18-28-26-28-52Z" />
        <path {...ink} fill="none" d="M56 78h28M56 84h28" />
        <Dim x1={58} y1={98} x2={82} y2={98} label="2.2 cm" />
        <Note x={92} y={84}>
          thread for the
        </Note>
        <Note x={92} y={93}>
          launcher seal
        </Note>
      </>
    ),
  },
  fins: {
    label:
      "Three or four identical fins: 12 cm at the root, 6 cm at the tip, 8 cm out from the bottle",
    art: (
      <>
        <path {...body} d="M30 92V24l52 30v38Z" />
        <Dim x1={22} y1={24} x2={22} y2={92} label="" />
        <Note x={2} y={60}>
          12 cm
        </Note>
        <Dim x1={90} y1={54} x2={90} y2={92} label="6 cm" />
        <Dim x1={30} y1={104} x2={82} y2={104} label="8 cm" />
        <Note x={104} y={30}>
          × 3 or 4,
        </Note>
        <Note x={104} y={39}>
          all the same
        </Note>
        <Note x={104} y={48}>
          taped edge ←
        </Note>
      </>
    ),
  },
  nose: {
    label:
      "A nose cone 12 cm tall with a 10.5 cm base, cut from a second bottle or rolled from card",
    art: (
      <>
        <path {...body} d="M60 14c14 12 24 40 24 70H36c0-30 10-58 24-70Z" />
        <line {...cut} x1={30} y1={84} x2={90} y2={84} />
        <Dim x1={98} y1={14} x2={98} y2={84} label="12 cm" />
        <Dim x1={36} y1={100} x2={84} y2={100} label="10.5 cm" />
        <Note x={104} y={30}>
          cut here from
        </Note>
        <Note x={104} y={39}>
          a second bottle
        </Note>
      </>
    ),
  },
  payload: {
    label: "A 50 g ball of modelling clay, about 3 cm across, inside the nose cone",
    art: (
      <>
        <circle {...body} cx={60} cy={56} r={22} />
        <Dim x1={38} y1={92} x2={82} y2={92} label="3 cm" />
        <Note x={94} y={54}>
          50 g: weigh it
        </Note>
      </>
    ),
  },
  chassis: {
    label: "A flat chassis, 20 cm long and 10 cm wide, from corrugated cardboard or foam board",
    art: (
      <>
        <rect {...body} x={20} y={30} width={100} height={50} rx={3} />
        <Dim x1={20} y1={22} x2={120} y2={22} label="20 cm" />
        <Dim x1={128} y1={30} x2={128} y2={80} label="10 cm" />
        <Note x={20} y={98}>
          cardboard, foam board or 3 mm plywood
        </Note>
      </>
    ),
  },
  wheels: {
    label: "Four 3 cm bottle caps on two 12 cm skewer axles, turning inside 8 cm straws",
    art: (
      <>
        <rect {...ink} x={36} y={50} width={64} height={8} className="fill-card" />
        <line {...ink} x1={18} y1={54} x2={118} y2={54} />
        <rect {...body} x={14} y={34} width={10} height={40} rx={3} />
        <rect {...body} x={112} y={34} width={10} height={40} rx={3} />
        <Dim x1={18} y1={24} x2={118} y2={24} label="12 cm skewer" />
        <Dim x1={36} y1={72} x2={100} y2={72} label="" />
        <Note x={48} y={84}>
          8 cm straw
        </Note>
        <Dim x1={130} y1={34} x2={130} y2={74} label="3 cm" />
        <Note x={18} y={100}>
          × 2 axles, 4 caps with a centred hole
        </Note>
      </>
    ),
  },
  battery: {
    label: "Two AA cells in a holder, about 6 cm by 3 cm, giving 3 V",
    art: (
      <>
        <rect {...body} x={24} y={36} width={84} height={42} rx={4} />
        <line {...ink} x1={24} y1={57} x2={108} y2={57} />
        <path {...ink} fill="none" d="M108 46h18M108 68h18" />
        <Dim x1={24} y1={28} x2={108} y2={28} label="6 cm" />
        <Dim x1={16} y1={36} x2={16} y2={78} label="" />
        <Note x={2} y={92}>
          3 cm
        </Note>
        <Note x={112} y={40}>
          + red
        </Note>
        <Note x={112} y={82}>
          − black
        </Note>
        <Note x={44} y={98}>
          2 × AA = 3 V
        </Note>
      </>
    ),
  },
  motor: {
    label: "A 3 V hobby motor, about 2.5 cm across and 3 cm long, with a 2 mm shaft",
    art: (
      <>
        <rect {...body} x={30} y={34} width={60} height={46} rx={8} />
        <rect {...ink} x={90} y={54} width={26} height={5} className="fill-card" />
        <Dim x1={30} y1={26} x2={90} y2={26} label="3 cm" />
        <Dim x1={22} y1={34} x2={22} y2={80} label="" />
        <Note x={0} y={94}>
          2.5 cm
        </Note>
        <Note x={94} y={48}>
          2 mm shaft
        </Note>
        <Note x={44} y={98}>
          3 V DC
        </Note>
      </>
    ),
  },
  gears: {
    label: "A 1 cm gear on the motor shaft driving a 3 cm gear on the rear axle",
    art: (
      <>
        <circle {...body} cx={84} cy={58} r={30} strokeDasharray="5 3" />
        <circle {...body} cx={40} cy={58} r={11} strokeDasharray="4 2.5" />
        <circle cx={84} cy={58} r={2.5} fill="currentColor" />
        <circle cx={40} cy={58} r={2} fill="currentColor" />
        <Dim x1={54} y1={100} x2={114} y2={100} label="3 cm · axle" />
        <Dim x1={29} y1={38} x2={51} y2={38} label="1 cm · motor" />
      </>
    ),
  },
  propeller: {
    label: "A two-blade propeller 8 cm across that pushes onto the 2 mm motor shaft",
    art: (
      <>
        <ellipse {...body} cx={42} cy={56} rx={28} ry={9} />
        <ellipse {...body} cx={98} cy={56} rx={28} ry={9} />
        <circle {...ink} cx={70} cy={56} r={6} className="fill-card" />
        <Dim x1={14} y1={34} x2={126} y2={34} label="8 cm" />
        <Note x={44} y={86}>
          hub hole: 2 mm, push fit
        </Note>
      </>
    ),
  },
  balloon: {
    label: "A 23 cm party balloon taped to a 10 cm bendy straw pointing backward",
    art: (
      <>
        <ellipse {...body} cx={52} cy={52} rx={34} ry={26} />
        <rect {...ink} x={84} y={49} width={44} height={6} className="fill-card" />
        <Dim x1={18} y1={18} x2={86} y2={18} label="23 cm inflated" />
        <Dim x1={84} y1={70} x2={128} y2={70} label="" />
        <Note x={88} y={82}>
          10 cm straw
        </Note>
        <Note x={30} y={98}>
          tape the neck airtight
        </Note>
      </>
    ),
  },
  sail: {
    label: "A 15 cm square paper sail on a 20 cm skewer mast",
    art: (
      <>
        <line {...ink} x1={50} y1={10} x2={50} y2={104} />
        <path {...body} d="M50 16h56v56H50Z" />
        <Dim x1={50} y1={84} x2={106} y2={84} label="" />
        <Note x={64} y={96}>
          15 cm
        </Note>
        <Dim x1={114} y1={16} x2={114} y2={72} label="15 cm" />
        <Dim x1={38} y1={10} x2={38} y2={104} label="" />
        <Note x={4} y={60}>
          20 cm
        </Note>
      </>
    ),
  },
  parcel: {
    label: "A small sealed bag of rice or sand, about 8 cm by 6 cm; weigh it before the test",
    art: (
      <>
        <path {...body} d="M30 40c10-8 60-8 70 0v40c-10 6-60 6-70 0Z" />
        <path {...ink} fill="none" d="M56 34l9 6 9-6" />
        <Dim x1={30} y1={24} x2={100} y2={24} label="8 cm" />
        <Dim x1={108} y1={40} x2={108} y2={80} label="6 cm" />
        <Note x={34} y={100}>
          write its mass on the bag
        </Note>
      </>
    ),
  },
};

function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 160 112"
      role="img"
      aria-label={label}
      className="h-36 w-52 shrink-0 rounded-lg border bg-card text-foreground"
    >
      {children}
    </svg>
  );
}

/** A dimensioned sketch of how to make one kit part in real life. */
export function PartDrawing({ part }: { part: PartId }) {
  return <Frame label={KIT[part].label}>{KIT[part].art}</Frame>;
}

/** A dimensioned sketch of a teacher-project part, drawn from its shape and saved size. */
export function ShapeDrawing({ part }: { part: GraphComponent }) {
  const kind = realKind(part);
  if (kind === "motor")
    return (
      <Frame label="A small DC hobby motor, 2.5 cm across and 3 cm long, with a 2 mm shaft and two wire terminals">
        <rect {...body} x={34} y={34} width={60} height={46} rx={8} />
        <rect {...ink} x={94} y={54} width={26} height={5} className="fill-card" />
        <path {...ink} fill="none" d="M34 46H16M34 68H16" />
        <Dim x1={34} y1={26} x2={94} y2={26} label="3 cm" />
        <Dim x1={130} y1={34} x2={130} y2={80} label="2.5 cm" />
        <Note x={96} y={70}>
          2 mm
        </Note>
        <Note x={96} y={78}>
          shaft
        </Note>
        <Note x={4} y={40}>
          wire +
        </Note>
        <Note x={4} y={82}>
          wire −
        </Note>
        <Note x={40} y={98}>
          3–6 V DC
        </Note>
      </Frame>
    );
  if (kind === "battery") return <PartDrawing part="battery" />;
  if (kind === "light")
    return (
      <Frame label="A 5 mm LED with a 220 ohm resistor on its longer, positive leg">
        <path {...body} d="M40 30h24v16a12 12 0 0 1-24 0Z" />
        <path {...ink} fill="none" d="M46 58v40M58 58v26" />
        <rect {...body} x={40} y={70} width={12} height={20} rx={3} />
        <Dim x1={40} y1={22} x2={64} y2={22} label="5 mm" />
        <Note x={70} y={78}>
          220 Ω on the long leg (+)
        </Note>
        <Note x={70} y={92}>
          short leg −
        </Note>
      </Frame>
    );
  const { w, h, d } = part.size;
  const n = (v: number) => `${Math.round(v * 10) / 10} cm`;
  if (part.shape === "blades")
    return (
      <Frame label={`${part.count} blades, each ${n(w)} long`}>
        <path {...body} d="M20 62c20-22 70-26 104-10-34 12-84 14-104 10Z" />
        <circle {...ink} cx={18} cy={60} r={5} className="fill-card" />
        <Dim x1={20} y1={30} x2={124} y2={30} label={n(w)} />
        <Note x={40} y={92}>
          × {part.count}, cut from a bottle wall
        </Note>
      </Frame>
    );
  if (part.shape === "cylinder") {
    const length = Math.max(w, h, d);
    const across = Math.min(w, h, d);
    return (
      <Frame label={`A tube or rod ${n(length)} long and ${n(across)} across`}>
        <rect {...body} x={62} y={14} width={22} height={76} rx={10} />
        <Dim x1={96} y1={14} x2={96} y2={90} label={n(length)} />
        <Dim x1={62} y1={104} x2={84} y2={104} label={n(across)} />
      </Frame>
    );
  }
  return (
    <Frame label={`A ${part.shape === "shell" ? "cover" : "block"} ${n(w)} by ${n(h)} by ${n(d)}`}>
      <path {...body} d="M30 44l16-14h60l-16 14Z" />
      <rect {...body} x={30} y={44} width={60} height={40} />
      <path {...body} d="M90 44l16-14v40l-16 14Z" />
      <Dim x1={30} y1={96} x2={90} y2={96} label={n(w)} />
      <Dim x1={22} y1={44} x2={22} y2={84} label="" />
      <Note x={0} y={38}>
        {n(h)}
      </Note>
      <Note x={112} y={54}>
        {n(d)} deep
      </Note>
      {part.shape === "shell" && (
        <Note x={30} y={108}>
          one side left open
        </Note>
      )}
    </Frame>
  );
}

/** The real launch setup: launcher, release cord, pump and the stand-back line. */
export function LaunchDrawing() {
  return (
    <svg
      viewBox="0 0 240 150"
      role="img"
      aria-label="Launch setup: the rocket stands on a launcher pointing straight up; the pump and the release cord are operated from behind a stand-back line"
      className="h-40 w-64 shrink-0 rounded-lg border bg-card text-foreground"
    >
      <line {...ink} x1={6} y1={128} x2={234} y2={128} />
      <path {...body} d="M40 40c7 8 9 18 9 28v40H31V68c0-10 2-20 9-28Z" />
      <path {...ink} className="fill-card" d="M31 92 22 110h9ZM49 92l9 18h-9Z" />
      <rect {...ink} x={28} y={110} width={24} height={18} className="fill-card" />
      <path {...cut} d="M40 34V8" />
      <path {...ink} fill="none" d="M36 14l4-7 4 7" />
      <Note x={48} y={16}>
        straight up
      </Note>
      <path {...cut} d="M52 120h118" />
      <Note x={78} y={116}>
        release cord
      </Note>
      <line {...ink} strokeDasharray="6 4" x1={150} y1={60} x2={150} y2={128} />
      <Note x={128} y={54}>
        stand-back line
      </Note>
      <rect {...ink} x={186} y={96} width={8} height={32} className="fill-accent" />
      <path {...ink} fill="none" d="M182 96h16M190 96V84" />
      <Note x={172} y={78}>
        pump + gauge
      </Note>
      <circle {...ink} cx={214} cy={92} r={6} className="fill-card" />
      <path {...ink} fill="none" d="M214 98v18M214 104l-10 6M214 116l-6 12M214 116l6 12" />
      <Dim x1={40} y1={142} x2={150} y2={142} label="distance your teacher sets" />
      <Note x={2} y={84}>
        water
      </Note>
      <path {...ink} fill="none" d="M24 82h8" />
    </svg>
  );
}

/** The real lamp circuit: cell holder, switch, resistor and LED in one loop. */
export function LampDrawing() {
  return (
    <svg
      viewBox="0 0 240 150"
      role="img"
      aria-label="Lamp circuit: a 3 volt cell holder, a switch, a resistor and an LED joined in one loop by three 15 centimetre wires; the LED's longer leg faces the positive side"
      className="h-40 w-64 shrink-0 rounded-lg border bg-card text-foreground"
    >
      <rect {...body} x={14} y={52} width={56} height={36} rx={4} />
      <Note x={20} y={74}>
        2 × AA · 3 V
      </Note>
      <Dim x1={14} y1={44} x2={70} y2={44} label="6 cm" />
      <path {...ink} fill="none" d="M70 60h24M110 52l14 8M124 60h18" />
      <circle cx={94} cy={60} r={2.5} fill="currentColor" />
      <circle cx={124} cy={60} r={2.5} fill="currentColor" />
      <Note x={92} y={46}>
        switch
      </Note>
      <rect {...body} x={142} y={54} width={34} height={12} rx={4} />
      <Note x={140} y={46}>
        resistor ¼ W
      </Note>
      <path {...ink} fill="none" d="M176 60h26v22" />
      <path {...body} d="M192 82h20v12a10 10 0 0 1-20 0Z" />
      <path {...ink} fill="none" d="M198 104v22M206 104v14" />
      <Note x={214} y={96}>
        LED
      </Note>
      <Note x={170} y={132}>
        long leg +
      </Note>
      <path {...ink} fill="none" d="M206 118v10H42V88" />
      <Dim x1={70} y1={142} x2={200} y2={142} label="each wire about 15 cm" />
      <Note x={72} y={56}>
        +
      </Note>
      <Note x={30} y={100}>
        −
      </Note>
    </svg>
  );
}
