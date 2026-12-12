import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  EVIDENCE_CLAIMS,
  electricalPowerOf,
  formatLabNotebook,
  notebookFilename,
  verifyWindEvidence,
  type EvidenceClaimId,
  type VerifiedProof,
} from "@/lib/evidence";
import { formatWatts, type WindRun } from "@/lib/turbine";

const SELECT = "w-full rounded-md border bg-background px-2.5 py-1.5 text-sm";

function runSummary(run: WindRun, index: number): string {
  const watts = formatWatts(electricalPowerOf(run));
  return `Test ${index + 1} · ${run.wind} m/s · ${run.blade ?? 0} cm · ${run.pitch ?? 15}° pitch · ${run.yaw ?? 0}° off wind → ${watts}`;
}

export function EvidenceProofPanel({
  runs,
  onVerified,
}: {
  runs: readonly WindRun[];
  onVerified: (proof: VerifiedProof) => void;
}) {
  const [runA, setRunA] = useState(0);
  const [runB, setRunB] = useState(1);
  const [claimId, setClaimId] = useState<EvidenceClaimId>(EVIDENCE_CLAIMS[0].id);
  const [depth, setDepth] = useState<0 | 1 | 2>(0);
  const [paused, setPaused] = useState(false);
  const [lastSignature, setLastSignature] = useState("");
  const [feedback, setFeedback] = useState("");
  const [hint, setHint] = useState("");
  const [verified, setVerified] = useState(false);

  if (runs.length < 2) return null;

  const safeA = Math.min(runA, runs.length - 1);
  const safeB = Math.min(runB, runs.length - 1);
  const a = runs[safeA];
  const b = runs[safeB];
  if (!a || !b) return null;

  const handleCheck = () => {
    const result = verifyWindEvidence(a, b, claimId);
    if (result.ok) {
      const claim = EVIDENCE_CLAIMS.find((c) => c.id === claimId)!;
      setVerified(true);
      setDepth(0);
      setHint("");
      setFeedback("Your cited tests and explanation match. What would you test next?");
      onVerified({
        runAIndex: safeA,
        runBIndex: safeB,
        claimId,
        claimLabel: claim.label,
      });
      return;
    }

    setVerified(false);
    setFeedback(result.feedback);
    const sig = `${safeA}:${safeB}:${claimId}`;
    let nextDepth = depth;
    if (sig !== lastSignature) {
      setLastSignature(sig);
      if (!paused) {
        nextDepth = Math.min(2, depth + 1) as 0 | 1 | 2;
        setDepth(nextDepth);
      }
    }
    setHint(
      paused || nextDepth === 0
        ? ""
        : nextDepth === 1
          ? result.depth1Hint
          : result.depth2Hint,
    );
  };

  return (
    <div className="mt-4 rounded-xl border bg-card p-4" data-testid="evidence-proof">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Back up a claim with two cited tests</h3>
        {depth > 0 && !verified && !paused && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setPaused(true);
              setDepth(0);
              setHint("");
            }}
          >
            Let me lead
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Choose two saved tests and the conclusion they actually prove together.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium">
          First cited test
          <select
            aria-label="First cited test"
            className={`${SELECT} mt-1`}
            value={safeA}
            onChange={(e) => {
              setRunA(Number(e.target.value));
              setVerified(false);
            }}
          >
            {runs.map((r, i) => (
              <option key={i} value={i}>
                {runSummary(r, i)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium">
          Second cited test
          <select
            aria-label="Second cited test"
            className={`${SELECT} mt-1`}
            value={safeB}
            onChange={(e) => {
              setRunB(Number(e.target.value));
              setVerified(false);
            }}
          >
            {runs.map((r, i) => (
              <option key={i} value={i}>
                {runSummary(r, i)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-3 block text-xs font-medium">
        What do these two tests prove?
        <select
          aria-label="Claim supported by cited tests"
          className={`${SELECT} mt-1`}
          value={claimId}
          onChange={(e) => {
            setClaimId(e.target.value as EvidenceClaimId);
            setVerified(false);
          }}
        >
          {EVIDENCE_CLAIMS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={handleCheck}>
          Check cited proof
        </Button>
        {paused && !verified && (
          <span className="text-xs text-muted-foreground">
            Hints paused — you are leading the investigation.
          </span>
        )}
      </div>
      {feedback && (
        <p
          role="status"
          className={`mt-3 rounded-lg p-3 text-sm ${
            verified ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
          }`}
        >
          {feedback}
        </p>
      )}
      {hint && !verified && (
        <p className="mt-2 rounded-lg border bg-background p-3 text-xs text-muted-foreground">
          <strong>Coach hint ({depth}/2):</strong> {hint}
        </p>
      )}
    </div>
  );
}

export function ExportNotebookButton(input: {
  title: string;
  grade: string;
  objective: string;
  teacherLimits: string;
  prediction: string | null;
  runs: readonly WindRun[];
  proof: VerifiedProof | null;
  explanation: string;
  realObservation: string;
  assumptions: readonly string[];
}) {
  const handleDownload = () => {
    const markdown = formatLabNotebook(input);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = notebookFilename(input.title);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Button type="button" variant="outline" onClick={handleDownload}>
      Export lab notebook
    </Button>
  );
}
