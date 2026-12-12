import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  DEADLINE_S,
  TRACK_M,
  describeDesign,
  finishTimeOf,
  meetsDeadline,
  positionAt,
  speedAt,
  type Trial,
} from "@/lib/physics";
import { Scene, usePrefersReducedMotion } from "./Scene";
import type { TrackLane, TrackView } from "./Scene3D";

export type Lane = { label: "A" | "B"; trial: Trial };

const VIEWS: { id: TrackView; label: string }[] = [
  { id: "track", label: "Whole track" },
  { id: "follow", label: "Follow the cars" },
  { id: "finish", label: "Finish line" },
];
const SLOW_RATE = 0.25;

const toneText = { A: "text-run-a", B: "text-run-b" } as const;
const toneStroke = { A: "stroke-run-a", B: "stroke-run-b" } as const;

function SpeedGraph({ lanes, t, tMax }: { lanes: Lane[]; t: number; tMax: number }) {
  const W = 340;
  const H = 170;
  const pad = { l: 34, r: 10, t: 10, b: 26 };
  const vMax = Math.max(6, ...lanes.map((l) => speedAt(l.trial, finishTimeOf(l.trial))));
  const x = (s: number) => pad.l + (s / tMax) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / vMax) * (H - pad.t - pad.b);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Speed against time for the runs shown"
    >
      <line x1={pad.l} y1={y(0)} x2={W - pad.r} y2={y(0)} className="stroke-border" />
      <line x1={pad.l} y1={pad.t} x2={pad.l} y2={y(0)} className="stroke-border" />
      <line
        x1={x(DEADLINE_S)}
        y1={pad.t}
        x2={x(DEADLINE_S)}
        y2={y(0)}
        className="stroke-destructive"
        strokeDasharray="4 3"
      />
      <text
        x={x(DEADLINE_S) - 4}
        y={pad.t + 9}
        textAnchor="end"
        className="fill-destructive font-mono text-[9px]"
      >
        4 s deadline
      </text>
      {Array.from({ length: Math.floor(tMax) + 1 }, (_, s) => (
        <text
          key={s}
          x={x(s)}
          y={H - 10}
          textAnchor="middle"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          {s}
        </text>
      ))}
      <text x={W - pad.r} y={H - 1} textAnchor="end" className="fill-muted-foreground text-[9px]">
        time (s)
      </text>
      <text x={4} y={pad.t + 8} className="fill-muted-foreground text-[9px]">
        m/s
      </text>
      <text
        x={pad.l - 5}
        y={y(vMax) + 12}
        textAnchor="end"
        className="fill-muted-foreground font-mono text-[9px]"
      >
        {vMax.toFixed(0)}
      </text>
      {lanes.map((l) => {
        const end = Math.min(t, finishTimeOf(l.trial));
        return (
          <g key={l.label}>
            <line
              x1={x(0)}
              y1={y(0)}
              x2={x(end)}
              y2={y(speedAt(l.trial, end))}
              className={toneStroke[l.label]}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <circle
              cx={x(end)}
              cy={y(speedAt(l.trial, end))}
              r={3.5}
              className={`${toneStroke[l.label]} fill-card`}
              strokeWidth={2}
            />
          </g>
        );
      })}
    </svg>
  );
}

export function RunStage({ lanes, playKey }: { lanes: Lane[]; playKey: number }) {
  const tEnd = Math.max(DEADLINE_S, ...lanes.map((l) => finishTimeOf(l.trial)));
  const clock = useRef(tEnd);
  const [t, setT] = useState(tEnd);
  const [playing, setPlaying] = useState(false);
  const [showForces, setShowForces] = useState(true);
  const [showPace, setShowPace] = useState(true);
  const [showMarks, setShowMarks] = useState(true);
  const [view, setView] = useState<TrackView>("track");
  const [slow, setSlow] = useState(false);
  const [playId, setPlayId] = useState(0);
  const motion = useRef({ from: 0, to: tEnd, rate: 1 });
  const reduced = usePrefersReducedMotion();

  const setClock = useCallback((v: number) => {
    clock.current = v;
    setT(v);
  }, []);

  // One clock drives the 3D cars, the graph and the table.
  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    let raf = 0;
    const { from, to, rate } = motion.current;
    const tick = (now: number) => {
      const at = from + ((now - start) / 1000) * rate;
      if (at >= to) {
        setClock(to);
        setPlaying(false);
        return;
      }
      setClock(at);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, playId, setClock]);

  const start = useCallback(
    (from: number, to: number, rate: number) => {
      setSlow(rate !== 1);
      if (reduced) {
        setPlaying(false);
        setClock(to);
        return;
      }
      motion.current = { from, to, rate };
      setClock(from);
      setPlaying(true);
      setPlayId((n) => n + 1);
    },
    [reduced, setClock],
  );

  const play = useCallback(() => start(0, tEnd, 1), [start, tEnd]);

  // Replays the last half second before the first car finishes, at quarter speed, from the finish line.
  const slowFinish = () => {
    const finishes = lanes.map((l) => finishTimeOf(l.trial));
    setView("finish");
    start(
      Math.max(0, Math.min(...finishes) - 0.5),
      Math.min(tEnd, Math.max(...finishes) + 0.2),
      SLOW_RATE,
    );
  };

  const laneKey = lanes.map((l) => l.trial.id).join("-");
  useEffect(() => {
    setPlaying(false);
    setClock(tEnd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laneKey]);
  useEffect(() => {
    if (playKey > 0) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey]);

  const jump = (v: number) => {
    setSlow(false);
    setPlaying(false);
    setClock(Math.min(v, tEnd));
  };

  const sceneLanes = useMemo<TrackLane[]>(
    () =>
      lanes.map((l) => ({
        key: `${l.label}-${l.trial.id}`,
        label: `Run ${l.label}`,
        design: { loaded: l.trial.loaded, force: l.trial.force },
        tone: l.label === "A" ? "a" : "b",
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [laneKey],
  );

  if (lanes.length === 0) {
    return (
      <div className="paper-grid flex h-64 items-center justify-center rounded-xl border text-center text-sm text-muted-foreground sm:h-80">
        Make a guess and press Run. Your car will drive here.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative h-64 overflow-hidden rounded-xl border sm:h-[26rem]">
        <Scene
          mode="track"
          view={view}
          lanes={sceneLanes}
          clock={clock}
          showForces={showForces}
          showPace={showPace}
          showMarks={showMarks}
          still={reduced}
        />
        <div className="pointer-events-none absolute left-3 top-3 rounded-lg border bg-card/95 px-3 py-1.5 font-mono text-sm shadow-xs">
          t = <span data-testid="clock">{t.toFixed(2)}</span> s
          {slow && playing && <span className="ml-2 text-primary">slow motion ×{SLOW_RATE}</span>}
        </div>
        <p className="pointer-events-none absolute bottom-2 right-3 text-xs text-muted-foreground">
          Drag to look around
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={play} disabled={playing}>
          <Play /> Replay
        </Button>
        <Button size="sm" variant="outline" onClick={slowFinish} disabled={playing}>
          <Timer /> Slow-motion finish
        </Button>
        <Button size="sm" variant="outline" onClick={() => jump(2)}>
          Jump to 2 s
        </Button>
        <Button size="sm" variant="outline" onClick={() => jump(4)}>
          Jump to 4 s
        </Button>
        <Button size="sm" variant="outline" onClick={() => jump(tEnd)}>
          Finish
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Camera view">
          {VIEWS.map((v) => (
            <Button
              key={v.id}
              size="sm"
              variant={view === v.id ? "secondary" : "ghost"}
              aria-pressed={view === v.id}
              onClick={() => setView(v.id)}
            >
              {v.label}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Switch id="pace" checked={showPace} onCheckedChange={setShowPace} />
          <Label htmlFor="pace" className="text-sm">
            Deadline line
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="marks" checked={showMarks} onCheckedChange={setShowMarks} />
          <Label htmlFor="marks" className="text-sm">
            1-second marks
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="forces" checked={showForces} onCheckedChange={setShowForces} />
          <Label htmlFor="forces" className="text-sm">
            Push arrows
          </Label>
        </div>
      </div>
      {showPace && (
        <p className="text-xs text-muted-foreground">
          The red deadline line reaches the finish at exactly 4 s. A car that stays ahead of it
          arrives on time.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="px-3 py-2 font-medium">Run</th>
                <th className="px-3 py-2 font-medium">Design</th>
                <th className="px-3 py-2 font-medium">Distance now</th>
                <th className="px-3 py-2 font-medium">Speed now</th>
                <th className="px-3 py-2 font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {lanes.map((l) => {
                const fin = finishTimeOf(l.trial);
                const done = t >= fin;
                const ok = meetsDeadline(l.trial);
                return (
                  <tr
                    key={l.label}
                    className="border-b last:border-0"
                    data-testid={`lane-${l.label}`}
                  >
                    <td className={`px-3 py-2 font-bold ${toneText[l.label]}`}>
                      {l.label}{" "}
                      <span className="font-normal text-muted-foreground">#{l.trial.id}</span>
                    </td>
                    <td className="px-3 py-2 font-sans">{describeDesign(l.trial)}</td>
                    <td className="px-3 py-2">
                      {positionAt(l.trial, t).toFixed(2)} / {TRACK_M} m
                    </td>
                    <td className="px-3 py-2">{speedAt(l.trial, t).toFixed(2)} m/s</td>
                    <td className="px-3 py-2">
                      {!done ? (
                        <span className="text-muted-foreground">driving…</span>
                      ) : ok ? (
                        <span className="text-success">{fin.toFixed(2)} s · on time</span>
                      ) : (
                        <span className="text-destructive">
                          {fin.toFixed(2)} s · {(fin - DEADLINE_S).toFixed(2)} s late
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="rounded-xl border bg-card p-2">
          <SpeedGraph lanes={lanes} t={t} tMax={Math.ceil(tEnd)} />
        </div>
      </div>
    </div>
  );
}
