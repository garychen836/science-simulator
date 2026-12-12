import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Wind } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BUOY, compass, minutesAgo, windForSlider } from "@/lib/real-wind";
import { getRealWind } from "@/lib/real-wind.functions";

/**
 * "Real wind today": fetches the latest NOAA buoy reading on request and offers to put it on
 * the student's wind slider. It only sets an input; the result still comes from the model.
 */
export function RealWindPanel({
  min,
  max,
  onUse,
}: {
  min: number;
  max: number;
  onUse: (speed: number) => void;
}) {
  const fetchWind = useServerFn(getRealWind);
  const load = useMutation({ mutationFn: () => fetchWind() });
  const result = load.data;
  const fit = result?.ok ? windForSlider(result.wind.speed, min, max) : null;

  return (
    <div className="rounded-lg border border-dashed p-3 text-sm" data-testid="real-wind">
      <p className="flex items-center gap-2 font-medium">
        <Wind className="size-4 text-primary" aria-hidden /> Real wind today
      </p>
      {!result ? (
        <>
          <p className="mt-1 text-muted-foreground">
            Test your turbine at a wind speed someone actually measured.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            disabled={load.isPending}
            onClick={() => load.mutate()}
          >
            {load.isPending ? "Checking the buoy…" : "Get the latest Boston wind"}
          </Button>
          {load.isError && (
            <p className="mt-2 text-warning" role="status">
              Real wind data could not be reached right now. Keep using the slider.
            </p>
          )}
        </>
      ) : !result.ok ? (
        <p className="mt-1 text-warning" role="status">
          {result.message} Keep using the slider.
        </p>
      ) : (
        <div role="status">
          <p className="mt-1">
            <strong className="font-mono">{result.wind.speed.toFixed(1)} m/s</strong>
            {result.wind.fromDeg !== null ? ` from the ${compass(result.wind.fromDeg)}` : ""}
            {result.wind.gust !== null ? `, gusts to ${result.wind.gust.toFixed(1)} m/s` : ""},
            measured {minutesAgo(result.wind.at)} minutes ago.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Source:{" "}
            <a href={BUOY.url} target="_blank" rel="noreferrer noopener" className="underline">
              {BUOY.name}
            </a>
            , about {BUOY.heightM} m above the sea. Wind at your school, and higher up where real
            turbines sit, will be different.
          </p>
          {fit && (
            <>
              <Button size="sm" className="mt-2" onClick={() => onUse(fit.value)}>
                Use {fit.value} m/s in my test
              </Button>
              {fit.clipped && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Your teacher's limit is {min}–{max} m/s, so the slider uses {fit.value} m/s.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
