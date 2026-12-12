import { z } from "zod";
import { MAX_FORCE_N, MIN_FORCE_N } from "./physics";

export const COACH_TEXT_MAX = 600;
export const COACH_ASKS_MAX = 3;

export const coachInput = z.object({
  description: z.string().trim().min(5).max(COACH_TEXT_MAX),
  trials: z
    .array(
      z.object({
        id: z.number().int().min(1).max(999),
        loaded: z.boolean(),
        force: z.number().int().min(MIN_FORCE_N).max(MAX_FORCE_N),
        prediction: z.enum(["yes", "no", "unsure"]),
      }),
    )
    .min(1)
    .max(30),
});
export type CoachInput = z.infer<typeof coachInput>;

export type CoachResult =
  | { ok: true; explanation: string; next: { loaded: boolean; force: number; reason: string } }
  | { ok: false; message: string };
