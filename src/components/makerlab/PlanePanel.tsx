import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  FLIGHT_ASSUMPTIONS,
  PLANE_RANGE,
  allowedPlane,
  comparePlanes,
  flightResult,
  type PlaneRun,
  type PlaneSettings,
} from "@/lib/flight";

/**
 * Flight test for a build with a wing: the student tunes engine thrust and wing
 * size, sees take-off speed against top speed, and records tests to compare.
 * It only draws `flightResult`; it holds no rule of its own.
 */
type PlanePrediction = "yes" | "no" | "unsure";
type RecordedPlaneRun = PlaneRun & { prediction?: PlanePrediction };

export function PlanePanel({
  settings,
  onChange,
  record = true,
}: {
  settings: PlaneSettings;
  onChange: (next: PlaneSettings) => void;
  record?: boolean;
}) {
  const s = allowedPlane(settings);
  const r = flightResult(s);
  const [runs, setRuns] = useState<RecordedPlaneRun[]>([]);
  const [prediction, setPrediction] = useState<PlanePrediction | null>(null);
  const last = runs.slice(-2);
  const scale = 30;
  const X = (v: number) => 10 + (Math.min(v, scale) / scale) * 280;
  const sliders = [
    ["thrust", "Engine thrust", "N", 1],
    ["span", "Wing span", "cm", 0],
    ["chord", "Wing chord (front to back)", "cm", 0],
  ] as const;
  return (
    <div className="rounded-lg border bg-card p-3" data-testid="plane">
      <h4 className="font-semibold">Engine thrust × wing size → flight</h4>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        {sliders.map(([key, label, unit, digits]) => (
          <div key={key}>
            <Label>
              {label}: {s[key].toFixed(digits)} {unit}
            </Label>
            <Slider
              className="mt-3"
              aria-label={label}
              min={PLANE_RANGE[key].min}
              max={PLANE_RANGE[key].max}
              step={PLANE_RANGE[key].step}
              value={[s[key]]}
              onValueChange={([v]) => onChange(allowedPlane({ ...s, [key]: v ?? s[key] }))}
            />
          </div>
        ))}
      </div>
      <p
        className={`mt-4 rounded-lg p-3 text-lg font-semibold ${r.flies ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}
        role="status"
      >
        {r.flies
          ? `It flies: take-off at ${r.takeoffSpeed.toFixed(1)} m/s after about ${r.runway.toFixed(1)} m of runway.`
          : `It cannot take off: it needs ${r.thrustNeeded.toFixed(2)} N of thrust to reach ${r.takeoffSpeed.toFixed(1)} m/s, and the engine gives ${s.thrust.toFixed(1)} N.`}
      </p>
      <svg
        viewBox="0 0 300 70"
        className="mt-3 w-full text-foreground"
        role="img"
        aria-label={`Speed scale: take-off speed ${r.takeoffSpeed.toFixed(1)} metres per second, top speed ${r.topSpeed.toFixed(1)} metres per second. It flies when top speed is at least take-off speed.`}
      >
        <line x1={10} y1={40} x2={290} y2={40} stroke="currentColor" strokeWidth={1} />
        {[0, 10, 20, 30].map((v) => (
          <text
            key={v}
            x={X(v)}
            y={62}
            fontSize={9}
            textAnchor="middle"
            className="fill-muted-foreground"
          >
            {v} m/s
          </text>
        ))}
        <rect
          x={X(r.takeoffSpeed)}
          y={34}
          width={Math.max(0, X(r.topSpeed) - X(r.takeoffSpeed))}
          height={12}
          className="fill-primary"
          opacity={0.25}
        />
        <line
          x1={X(r.takeoffSpeed)}
          y1={22}
          x2={X(r.takeoffSpeed)}
          y2={48}
          className="stroke-primary"
          strokeWidth={2}
        />
        <text x={X(r.takeoffSpeed)} y={10} fontSize={9} textAnchor="middle" fill="currentColor">
          take-off
        </text>
        <text x={X(r.takeoffSpeed)} y={20} fontSize={9} textAnchor="middle" fill="currentColor">
          {r.takeoffSpeed.toFixed(1)}
        </text>
        <circle cx={X(r.topSpeed)} cy={40} r={5} className="fill-primary" />
        <text x={X(r.topSpeed)} y={30} fontSize={9} textAnchor="middle" fill="currentColor">
          top {r.topSpeed.toFixed(1)}
        </text>
      </svg>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {[
          ["Wing area", `${r.area.toFixed(3)} m²`],
          ["Mass", `${(r.mass * 1000).toFixed(0)} g`],
          ["Weight to lift", `${r.weight.toFixed(2)} N`],
          ["Thrust needed", `${r.thrustNeeded.toFixed(2)} N`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border p-2">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm">
        Take-off happens when lift equals weight: speed = √(2 × weight ÷ (air density × wing area ×
        lift coefficient)). Top speed is where drag equals thrust.
      </p>
      {record && (
        <>
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">
              Predict first: will this airplane take off?
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ["yes", "Yes"],
                  ["no", "No"],
                  ["unsure", "Not sure"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={prediction === value ? "default" : "outline"}
                  aria-pressed={prediction === value}
                  onClick={() => setPrediction(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </fieldset>
          <Button
            className="mt-3"
            disabled={!prediction}
            onClick={() => {
              if (!prediction) return;
              setRuns(
                [
                  ...runs,
                  {
                    ...s,
                    takeoffSpeed: r.takeoffSpeed,
                    topSpeed: r.topSpeed,
                    flies: r.flies,
                    prediction,
                  },
                ].slice(-6),
              );
              setPrediction(null);
            }}
          >
            {prediction ? "Record this test" : "Predict before you record"}
          </Button>
          {runs.length > 0 && (
            <table className="mt-3 w-full text-left text-sm">
              <caption className="text-left font-medium">Your saved tests</caption>
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="col">Test</th>
                  <th scope="col">Thrust</th>
                  <th scope="col">Wing</th>
                  <th scope="col">Take-off</th>
                  <th scope="col">Top speed</th>
                  <th scope="col">Flies</th>
                  <th scope="col">Prediction</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run, i) => {
                  const outcome =
                    run.prediction === "unsure" || !run.prediction
                      ? "Not sure"
                      : (run.prediction === "yes") === run.flies
                        ? "Matched"
                        : "Surprise";
                  return (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{run.thrust.toFixed(1)} N</td>
                      <td>
                        {run.span} × {run.chord} cm
                      </td>
                      <td>{run.takeoffSpeed.toFixed(1)} m/s</td>
                      <td>{run.topSpeed.toFixed(1)} m/s</td>
                      <td>{run.flies ? "Yes" : "No"}</td>
                      <td>{outcome}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {last.length === 2 && last[0] && last[1] && (
            <p className="mt-3 rounded-lg bg-accent p-3 text-sm" role="status">
              <strong>Compare your last two tests:</strong> {comparePlanes(last[0], last[1])}
            </p>
          )}
        </>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium">What this model assumes</summary>
        <ul className="mt-1 list-disc pl-5 text-muted-foreground">
          {FLIGHT_ASSUMPTIONS.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
