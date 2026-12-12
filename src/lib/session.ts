import { useCallback, useEffect, useState } from "react";
import type { QuizAnswer } from "./quiz";
import { compareDesigns, minimumForceEvidence, predictionCorrect, type Trial } from "./physics";

export const LESSON_ID = "parcel-car-v1";
const KEY = `makerlab:${LESSON_ID}`;

export type Stage = "pre" | "assemble" | "bench" | "claim" | "post" | "done";
export type Claim = { a: number; b: number; text: string };
export type Session = {
  stage: Stage;
  built: number;
  trials: Trial[];
  hints: string[];
  claim: Claim | null;
  sample?: boolean;
  /** How many times this learner has asked the AI coach. */
  aiAsks?: number;
  /** The learner's answers to the sled activity (before) and the cart activity (after). */
  quiz?: { pre?: QuizAnswer; post?: QuizAnswer };
};

export const emptySession = (): Session => ({
  stage: "pre",
  built: 0,
  trials: [],
  hints: [],
  claim: null,
});

export const sampleSession = (): Session => ({
  stage: "done",
  built: 4,
  sample: true,
  quiz: {
    pre: {
      pair: "AC",
      faster: "C",
      reason: "C has the biggest push so it must be the fastest one.",
    },
    post: {
      pair: "AB",
      faster: "B",
      reason:
        "A and B both get a 6 N push, so only the mass is different. B is lighter and reached 2 m/s, A only 1 m/s.",
    },
  },
  trials: [
    { id: 1, loaded: false, force: 4, prediction: "yes" },
    { id: 2, loaded: true, force: 4, prediction: "yes" },
    { id: 3, loaded: true, force: 6, prediction: "yes" },
    { id: 4, loaded: true, force: 5, prediction: "unsure" },
  ],
  hints: ["You know 6 N works with the parcel. What run would show whether 5 N is enough?"],
  claim: {
    a: 2,
    b: 4,
    text: "5 N is the lowest setting that works. With the parcel on, 4 N took 4.47 s and was late, but 5 N took exactly 4.00 s. I only changed the force between those runs.",
  },
});

/** Work stays in this browser tab only; two learners never share state. */
export function useLessonSession() {
  const [session, setSession] = useState<Session>(emptySession);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Session;
        // Answers saved by an earlier version of the activity can't be scored: drop them.
        if (Array.isArray(saved.quiz?.pre) || Array.isArray(saved.quiz?.post)) delete saved.quiz;
        setSession(saved);
      }
    } catch {
      // unreadable saved work: start fresh
    }
    setReady(true);
  }, []);

  const update = useCallback((fn: (s: Session) => Session) => {
    setSession((prev) => {
      const next = fn(prev);
      try {
        window.sessionStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // storage unavailable: keep working in memory
      }
      return next;
    });
  }, []);

  return { session, update, ready };
}

export function summarize(s: Session) {
  const steps = { fair: 0, unfair: 0, same: 0 };
  for (let i = 1; i < s.trials.length; i++) {
    const prev = s.trials[i - 1];
    const cur = s.trials[i];
    if (prev && cur) steps[compareDesigns(prev, cur).verdict]++;
  }
  const judged = s.trials.map(predictionCorrect).filter((r) => r !== null);
  const a = s.claim ? s.trials.find((t) => t.id === s.claim?.a) : undefined;
  const b = s.claim ? s.trials.find((t) => t.id === s.claim?.b) : undefined;
  const claimPair = a && b ? { a, b, ...compareDesigns(a, b) } : null;
  return {
    steps,
    predictions: { right: judged.filter(Boolean).length, judged: judged.length },
    evidence: minimumForceEvidence(s.trials),
    claimPair,
  };
}
