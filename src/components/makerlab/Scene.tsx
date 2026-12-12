import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import type { Scene3DProps } from "./Scene3D";

const Scene3D = lazy(() => import("./Scene3D"));

function Loading() {
  return (
    <div className="paper-grid flex size-full items-center justify-center text-sm text-muted-foreground">
      Loading the 3D view…
    </div>
  );
}

export function Scene(props: Scene3DProps) {
  return (
    <ClientOnly fallback={<Loading />}>
      <Suspense fallback={<Loading />}>
        <Scene3D {...props} />
      </Suspense>
    </ClientOnly>
  );
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
