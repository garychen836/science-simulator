import { DEADLINE_S, TRACK_M } from "./physics";
import {
  compareKitDesigns,
  isRocket,
  kitFinishTime,
  kitMeetsDeadline,
  type KitDesign,
  type KitTrial,
} from "./kit";
import { simulateRocket, ROCKET_TARGET_M } from "./rocket";

/** Did this design meet the challenge? Derived only from the shared models. */
export function kitGoalMet(build: KitDesign): boolean {
  return isRocket(build) ? simulateRocket(build).peak >= ROCKET_TARGET_M : kitMeetsDeadline(build);
}

/** null when the learner said "not sure". */
export function kitPredictionCorrect(trial: KitTrial): boolean | null {
  if (trial.prediction === "unsure") return null;
  return (trial.prediction === "yes") === kitGoalMet(trial.build);
}

export type RunCheck = {
  /** Plain outcome, e.g. "Reached the target" */
  outcome: string;
  /** Whether the guess matched; null for "not sure". */
  matched: boolean | null;
  headline: string;
  /** Questions that prompt reasoning without stating the cause. */
  questions: string[];
};

/**
 * Feedback after a run: says whether the guess matched, then asks questions.
 * It never names which change caused the result, so the learner still has to explain it.
 */
export function runCheck(last: KitTrial, previous?: KitTrial | undefined): RunCheck {
  const rocket = isRocket(last.build);
  const met = kitGoalMet(last.build);
  const matched = kitPredictionCorrect(last);
  const outcome = rocket
    ? met
      ? `Reached the ${ROCKET_TARGET_M} m target`
      : `Stayed below the ${ROCKET_TARGET_M} m target`
    : met
      ? `Finished within ${DEADLINE_S} s`
      : `Took longer than ${DEADLINE_S} s`;
  const headline =
    matched === null
      ? "You weren't sure, and now you have evidence."
      : matched
        ? "Your guess matched the result."
        : "The result was different from your guess.";

  const questions: string[] = [];
  if (matched === true)
    questions.push("What about this design made you expect that? Write down your reason.");
  else if (matched === false)
    questions.push(
      "That surprise is useful. Which part or setting do you now think mattered most?",
    );
  else questions.push("Looking at this result, what would you guess next time, and why?");

  const sameKind = previous && isRocket(previous.build) === rocket;
  const comparison = sameKind ? compareKitDesigns(previous.build, last.build) : null;
  if (comparison?.verdict === "fair") {
    const changed = comparison.changes[0];
    questions.push(
      rocket
        ? `Only the ${changed} changed since run #${previous!.id}. Did the peak go up or down? What could explain that?`
        : `Only the ${changed} changed since run #${previous!.id}. Did the time go up or down? What could explain that?`,
    );
  } else if (comparison?.verdict === "unfair") {
    questions.push(
      `${comparison.changes.length} things changed since run #${previous!.id}. Can you tell which one made the difference? Try changing just one.`,
    );
  } else if (comparison?.verdict === "same") {
    questions.push("This is the same design as last time. Did you get the same result?");
  } else {
    questions.push("Pick one thing to change. What do you predict will happen?");
  }
  return { outcome, matched, headline, questions };
}

/** What each simplified model includes and leaves out, shown beside the results. */
export function modelNotes(build: KitDesign): { models: string[]; ignores: string[] } {
  if (isRocket(build))
    return {
      models: [
        "Straight-up flight from rest, with gravity pulling down the whole time.",
        "Squeezed air pushing water out of the nozzle, then a short puff of air.",
        "Air resistance, which is lower with a nose cone.",
        "The mass of each part you add.",
      ],
      ignores: [
        "Wind, tilting or tumbling, and fins keeping the rocket straight.",
        "Leaks, bottle stretch, real nozzle shape and temperature changes.",
        "Whether a real bottle or launcher could safely hold that pressure.",
      ],
    };
  return {
    models: [
      `A ${TRACK_M} m flat, straight track, starting from rest.`,
      "A steady push from the drive, shared by the total mass of the parts.",
      "Heavier builds speed up more slowly with the same push.",
    ],
    ignores: [
      "Friction, air resistance and wheels slipping.",
      "Batteries running down or motors changing speed.",
      "Bumps, turns, and parts coming loose.",
    ],
  };
}

export type RealComparison = {
  unit: "s" | "m";
  simulated: number;
  measured: number;
  /** Measured minus simulated, as a share of the simulated value. */
  gap: number;
  summary: string;
  questions: string[];
};

/** Share of the simulated value treated as "close" for a hand-timed classroom measurement. */
export const CLOSE_SHARE = 0.15;

/**
 * Compares a student's real measurement with the simplified model and asks which
 * left-out effects could explain the gap. It never claims which effect caused it.
 */
export function realComparison(build: KitDesign, measured: number): RealComparison | null {
  if (!Number.isFinite(measured) || measured <= 0) return null;
  const rocket = isRocket(build);
  const simulated = rocket ? simulateRocket(build).peak : kitFinishTime(build);
  if (!Number.isFinite(simulated) || simulated <= 0) return null;
  const gap = (measured - simulated) / simulated;
  const unit = rocket ? "m" : "s";
  const close = Math.abs(gap) <= CLOSE_SHARE;
  const pct = Math.round(Math.abs(gap) * 100);
  const word = rocket ? (gap > 0 ? "higher" : "lower") : gap > 0 ? "slower" : "faster";
  const summary = close
    ? `Your real build was within ${pct}% of the simulation. That is close for a hand measurement.`
    : `Your real build was ${pct}% ${word} than the simulation.`;
  // Safety limits are not a cause of a different result, so they are not offered as one.
  const left = modelNotes(build).ignores.filter((s) => !/safely/i.test(s));
  const questions = close
    ? [
        "Would you get the same result if you measured again? Try two more runs.",
        `The simulation leaves out things like: ${left[0]!.toLowerCase()} Why might they matter less here?`,
      ]
    : [
        `The simulation leaves out: ${left.map((s) => s.replace(/\.$/, "").toLowerCase()).join("; ")}. Which of these could make your build ${word}?`,
        "How could you test that idea with one change?",
        "Could your measurement itself be off? How would you measure more carefully?",
      ];
  return { unit, simulated, measured, gap, summary, questions };
}

export type StepState = "done" | "current" | "todo";
export type WorkshopStep = { key: string; label: string; hint: string; state: StepState };

/**
 * The student path through a workshop project. Each step is marked done from real
 * progress, and the first unfinished step is "current" so students know where to go next.
 */
export function workshopSteps(p: {
  built: boolean;
  runs: KitTrial[];
  explained: boolean;
}): WorkshopStep[] {
  const last = p.runs.at(-1);
  const previous = p.runs.at(-2);
  const fair =
    last && previous && isRocket(last.build) === isRocket(previous.build)
      ? compareKitDesigns(previous.build, last.build).verdict === "fair"
      : false;
  const steps: Omit<WorkshopStep, "state">[] = [
    { key: "build", label: "Build", hint: "Connect every part." },
    { key: "predict", label: "Predict & test", hint: "Guess first, then run it." },
    { key: "compare", label: "Change one thing", hint: "Run again with one change." },
    { key: "explain", label: "Explain", hint: "Say what changed and why." },
    { key: "real", label: "Make it real", hint: "Build it with your teacher." },
  ];
  const done = [p.built, p.runs.length > 0, fair, p.explained, false];
  const current = done.indexOf(false);
  return steps.map((s, i) => ({
    ...s,
    state: done[i] ? "done" : i === current ? "current" : "todo",
  }));
}
