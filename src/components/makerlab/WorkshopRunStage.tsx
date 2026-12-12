import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEADLINE_S, TRACK_M } from "@/lib/physics";
import {
  describeKitDesign,
  isRocket,
  kitFinishTime,
  kitMeetsDeadline,
  kitPositionAt,
  kitSpeedAt,
  type KitTrial,
} from "@/lib/kit";
import { simulateRocket, flightAt, ROCKET_TARGET_M } from "@/lib/rocket";
import { Scene, usePrefersReducedMotion } from "./Scene";
import type { TrackLane, TrackView } from "./Scene3D";

export function WorkshopRunStage({ runs, playKey }: { runs: KitTrial[]; playKey: number }) {
  const rocket = Boolean(runs.at(-1) && isRocket(runs.at(-1)!.build));
  const shown = useMemo(
    () => runs.filter((r) => isRocket(r.build) === rocket).slice(-2),
    [runs, rocket],
  );
  const flights = useMemo(
    () => shown.map((r) => ({ build: r.build, flight: simulateRocket(r.build) })),
    [shown],
  );
  const runKey = runs.map((r) => r.id).join("-");
  const tEnd = Math.max(
    DEADLINE_S,
    ...shown.map((r, i) => (rocket ? (flights[i]?.flight.duration ?? 0) : kitFinishTime(r.build))),
  );
  const safeEnd = Number.isFinite(tEnd) ? tEnd : DEADLINE_S;
  const clock = useRef(safeEnd);
  const [t, setT] = useState(safeEnd);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [view, setView] = useState<TrackView>("track");
  const reduced = usePrefersReducedMotion();
  const cancelAnimation = useRef<(() => void) | null>(null);

  const setClock = useCallback((value: number) => {
    clock.current = value;
    setT(value);
  }, []);

  const start = useCallback(
    (from: number, to: number, rate = 1) => {
      cancelAnimation.current?.();
      if (reduced) {
        setClock(to);
        return;
      }
      setSlow(rate !== 1);
      setClock(from);
      setPlaying(true);
      const began = performance.now();
      let raf = 0;
      const tick = (now: number) => {
        const at = from + ((now - began) / 1000) * rate;
        if (at >= to) {
          setClock(to);
          setPlaying(false);
          cancelAnimation.current = null;
          return;
        }
        setClock(at);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      cancelAnimation.current = () => cancelAnimationFrame(raf);
    },
    [reduced, setClock],
  );

  useEffect(() => () => cancelAnimation.current?.(), []);

  useEffect(() => {
    cancelAnimation.current?.();
    setPlaying(false);
    setClock(safeEnd);
  }, [runKey, safeEnd, setClock]);

  useEffect(() => {
    if (playKey > 0 && shown.length > 0) start(0, safeEnd);
  }, [playKey, shown.length, safeEnd, start]);

  const lanes = useMemo<TrackLane[]>(
    () =>
      shown.map((run, index) => ({
        key: `kit-${run.id}`,
        label: `Run ${shown.length === 1 || index === 0 ? "A" : "B"}`,
        design: { loaded: false, force: 0 },
        kit: run.build,
        tone: index === 0 && shown.length === 2 ? "a" : "b",
      })),
    [shown],
  );

  if (shown.length === 0) {
    return (
      <div className="paper-grid flex h-64 items-center justify-center rounded-xl border px-6 text-center text-sm text-muted-foreground sm:h-80">
        Connect a working drive, make a guess, then run your build here.
      </div>
    );
  }

  const replay = () => start(0, safeEnd);
  const slowFinish = () => {
    const first = Math.min(
      ...shown.map((r, i) =>
        rocket ? (flights[i]?.flight.peakTime ?? 0) : kitFinishTime(r.build),
      ),
    );
    if (!Number.isFinite(first)) return;
    setView("finish");
    start(Math.max(0, first - 0.5), Math.min(safeEnd, first + 0.7), 0.25);
  };

  return (
    <div className="space-y-3">
      <div className="relative h-64 overflow-hidden rounded-xl border sm:h-[24rem]">
        {rocket ? (
          <Scene mode="flight" flights={flights} clock={clock} still={reduced} />
        ) : (
          <Scene
            mode="track"
            view={view}
            lanes={lanes}
            clock={clock}
            showForces
            showPace
            showMarks
            still={reduced}
          />
        )}
        <div className="pointer-events-none absolute left-3 top-3 rounded-lg border bg-card/95 px-3 py-1.5 font-mono text-sm">
          t = <span data-testid="workshop-clock">{t.toFixed(2)}</span> s
          {slow && playing ? " · slow motion" : ""}
        </div>
        <p className="pointer-events-none absolute bottom-2 right-3 text-xs text-muted-foreground">
          Drag to look around
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={replay} disabled={playing}>
          <Play /> Replay
        </Button>
        <Button size="sm" variant="outline" onClick={slowFinish} disabled={playing}>
          <Timer /> {rocket ? "Slow-motion peak" : "Slow-motion finish"}
        </Button>
        {!rocket &&
          (["track", "follow", "finish"] as const).map((id) => (
            <Button
              key={id}
              size="sm"
              variant={view === id ? "secondary" : "ghost"}
              onClick={() => setView(id)}
            >
              {id === "track" ? "Whole track" : id === "follow" ? "Follow" : "Finish line"}
            </Button>
          ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="px-3 py-2 font-medium">Run</th>
              <th className="px-3 py-2 font-medium">Design</th>
              <th className="px-3 py-2 font-medium">Now</th>
              <th className="px-3 py-2 font-medium">Result</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((run, index) => {
              const finish = kitFinishTime(run.build);
              const flight = flights[index]?.flight;
              const state = flight ? flightAt(flight, t) : null;
              if (rocket && flight && state)
                return (
                  <tr key={run.id} className="border-b last:border-0">
                    <td className="px-3 py-2 font-mono">#{run.id}</td>
                    <td className="max-w-72 px-3 py-2">{describeKitDesign(run.build)}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {state.height.toFixed(2)} m · {state.speed.toFixed(2)} m/s
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {flight.peak.toFixed(2)} m peak ·{" "}
                      {flight.peak >= ROCKET_TARGET_M ? "target reached" : "below target"}
                    </td>
                  </tr>
                );
              return (
                <tr key={run.id} className="border-b last:border-0">
                  <td className="px-3 py-2 font-mono">#{run.id}</td>
                  <td className="max-w-72 px-3 py-2">{describeKitDesign(run.build)}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono">
                    {kitPositionAt(run.build, t).toFixed(2)} m ·{" "}
                    {kitSpeedAt(run.build, t).toFixed(2)} m/s
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2 font-mono ${kitMeetsDeadline(run.build) ? "text-success" : "text-destructive"}`}
                  >
                    {Number.isFinite(finish)
                      ? `${finish.toFixed(2)} s · ${kitMeetsDeadline(run.build) ? "on time" : "late"}`
                      : "cannot move"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        {rocket ? (
          "The red height marker is the 10 m target. Compare peak height, not a vehicle finish time. This is a virtual launch only."
        ) : (
          <>
            The red deadline line reaches {TRACK_M} m at exactly {DEADLINE_S} s. Staying ahead of it
            means arriving on time.
          </>
        )}
      </p>
    </div>
  );
}
