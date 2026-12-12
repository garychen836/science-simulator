import {
  AIR_DENSITY,
  BEST_PITCH_DEG,
  GENERATOR_SHARE,
  START_WIND_MS,
  WIND_MAX_MS,
  formatWatts,
  windPower,
} from "@/lib/turbine";

/**
 * Shows how wind speed and blade length set the power: the three stages in watts,
 * the formula with the current numbers, and a power curve with the current point.
 * It only draws `windPower`; it holds no rule of its own.
 */
export function PowerPanel({
  wind,
  blade,
  pitch = BEST_PITCH_DEG,
  yaw = 0,
  driven = "generator",
  reveal = true,
}: {
  wind: number;
  blade: number;
  /** Blade pitch in degrees. */
  pitch?: number;
  /** Angle between the rotor's axis and the wind, in degrees. */
  yaw?: number;
  driven?: string;
  /** Open the "how power scales" explanation. Lessons pass false until the student has tested. */
  reveal?: boolean;
}) {
  const aim = { pitch, yaw };
  const power = windPower(wind, blade, aim);
  const top = Math.max(1, windPower(WIND_MAX_MS, blade).electrical);
  const X = (v: number) => 34 + (v / WIND_MAX_MS) * 250;
  const Y = (w: number) => 118 - (w / top) * 100;
  const curve = Array.from({ length: 49 }, (_, i) => (i * WIND_MAX_MS) / 48)
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"}${X(v).toFixed(1)} ${Y(windPower(v, blade, aim).electrical).toFixed(1)}`,
    )
    .join(" ");
  const stages = [
    {
      label: "In the wind",
      watts: power.wind,
      note: yaw > 0 ? `head-on part: ${power.headOn.toFixed(1)} m/s` : "crossing the blade circle",
    },
    {
      label: "Rotor",
      watts: power.rotor,
      note: `captures ${Math.round(power.share * 100)}% at ${pitch}° pitch`,
    },
    {
      label: "Electrical",
      watts: power.electrical,
      note: `${driven} converts ${GENERATOR_SHARE * 100}%`,
    },
  ];
  return (
    <div className="rounded-lg border bg-card p-3" data-testid="power">
      <h4 className="font-semibold">Wind, blades and aim → power</h4>
      <p className="mt-1 text-sm text-muted-foreground">
        {wind} m/s wind on {blade} cm blades (blade circle {power.area.toFixed(3)} m²), pitched{" "}
        {pitch}°, rotor turned {yaw}° from the wind
      </p>
      <svg
        viewBox="0 0 300 70"
        className="mt-2 w-full max-w-sm text-foreground"
        role="img"
        aria-label={`Seen from above: the wind blows from the left and the rotor is turned ${yaw} degrees away from it. Seen along a blade: the blade is tilted ${pitch} degrees from the plane it spins in.`}
      >
        {[22, 35, 48].map((y) => (
          <path key={y} d={`M6 ${y}h44m-7 -4l7 4l-7 4`} fill="none" className="stroke-primary" />
        ))}
        <g transform={`rotate(${-yaw} 96 35)`}>
          <line x1={96} y1={9} x2={96} y2={61} stroke="currentColor" strokeWidth={4} />
          <rect
            x={96}
            y={30}
            width={34}
            height={10}
            rx={3}
            className="fill-accent"
            stroke="currentColor"
          />
        </g>
        <text x={6} y={68} fontSize={9} className="fill-muted-foreground">
          seen from above · {yaw}° off the wind
        </text>
        <line x1={222} y1={8} x2={222} y2={58} strokeDasharray="3 3" stroke="currentColor" />
        <line
          x1={222 - 24 * Math.sin((pitch * Math.PI) / 180)}
          y1={33 - 24 * Math.cos((pitch * Math.PI) / 180)}
          x2={222 + 24 * Math.sin((pitch * Math.PI) / 180)}
          y2={33 + 24 * Math.cos((pitch * Math.PI) / 180)}
          className="stroke-primary"
          strokeWidth={4}
          strokeLinecap="round"
        />
        <text x={176} y={68} fontSize={9} className="fill-muted-foreground">
          blade end-on · {pitch}° pitch
        </text>
      </svg>
      <ol className="mt-3 grid gap-2 sm:grid-cols-3">
        {stages.map((s, i) => (
          <li key={s.label} className={`rounded-lg border p-2 ${i === 2 ? "bg-accent" : ""}`}>
            <span className="block text-xs text-muted-foreground">
              {i + 1} · {s.label}
            </span>
            <strong className="block text-lg">{formatWatts(s.watts)}</strong>
            <span className="block text-xs text-muted-foreground">{s.note}</span>
          </li>
        ))}
      </ol>
      <svg
        viewBox="0 0 300 148"
        className="mt-3 w-full text-foreground"
        role="img"
        aria-label={`Electrical power against wind speed for ${blade} cm blades: zero below ${START_WIND_MS} m/s, rising steeply to ${formatWatts(top)} at ${WIND_MAX_MS} m/s. Now ${formatWatts(power.electrical)} at ${wind} m/s.`}
      >
        <line x1={34} y1={118} x2={284} y2={118} stroke="currentColor" strokeWidth={1} />
        <line x1={34} y1={14} x2={34} y2={118} stroke="currentColor" strokeWidth={1} />
        <path d={curve} fill="none" className="stroke-primary" strokeWidth={2} />
        <line
          x1={X(wind)}
          y1={118}
          x2={X(wind)}
          y2={Y(power.electrical)}
          className="stroke-primary"
          strokeDasharray="3 3"
        />
        <circle cx={X(wind)} cy={Y(power.electrical)} r={4.5} className="fill-primary" />
        <text
          x={Math.min(X(wind) + 7, 236)}
          y={Math.max(Y(power.electrical) - 6, 12)}
          fontSize={10}
          fill="currentColor"
        >
          {formatWatts(power.electrical)}
        </text>
        {[0, 4, 8, 12].map((v) => (
          <text
            key={v}
            x={X(v)}
            y={131}
            fontSize={9}
            textAnchor="middle"
            className="fill-muted-foreground"
          >
            {v}
          </text>
        ))}
        <text x={159} y={145} fontSize={9} textAnchor="middle" className="fill-muted-foreground">
          wind speed (m/s)
        </text>
        <text x={30} y={18} fontSize={9} textAnchor="end" className="fill-muted-foreground">
          {Math.round(top)}
        </text>
        <text x={38} y={12} fontSize={9} className="fill-muted-foreground">
          electrical power (W)
        </text>
      </svg>
      <p className="mt-2 text-sm">
        {power.electrical === 0
          ? power.headOn < START_WIND_MS
            ? `Below ${START_WIND_MS} m/s the wind is too weak to start the rotor, so no power is generated.`
            : "The current blade settings capture no power in this model. Try changing the blade angle."
          : power.electrical < 1
            ? "Under 1 W — enough for a dim indicator LED (~0.02–0.1 W), not a full 1 W lamp."
            : `That would light about ${Math.floor(power.electrical)} small 1 W LED ${Math.floor(power.electrical) === 1 ? "lamp" : "lamps"}.`}
      </p>
      <p className="mt-2 text-sm">
        Power in the wind = ½ × air density × blade circle area × wind speed³
      </p>
      <p className="mt-1 font-mono text-xs">
        ½ × {AIR_DENSITY} kg/m³ × {power.area.toFixed(3)} m² × (
        {yaw > 0 ? `${wind} × cos ${yaw}° = ${power.headOn.toFixed(2)}` : wind} m/s)³ ={" "}
        {formatWatts(power.wind)}
      </p>
      <details className="mt-1 text-sm text-muted-foreground" open={reveal}>
        <summary className="cursor-pointer">
          {reveal
            ? "How the model scales power"
            : "How the model scales power (predict and test first, then check here)"}
        </summary>
        <p className="mt-1">
          Blade circle area = π × blade length². Double the wind speed and the power is 8 times
          larger. Double the blade length and it is 4 times larger. Turn the rotor away from the
          wind and only wind speed × cos(angle) counts, so power falls with cos³. Blade pitch sets
          how much the rotor captures: none when flat, most near {BEST_PITCH_DEG}°, less again when
          steep. Illustrative model, not a real turbine’s output.
        </p>
      </details>
    </div>
  );
}
