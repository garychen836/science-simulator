import { z } from "zod";

export const BUILD_REQUEST_MAX = 600;
export const buildRequestSchema = z.object({
  request: z.string().trim().min(10).max(BUILD_REQUEST_MAX),
  grade: z.string().max(40).optional(),
  objective: z.string().max(300).optional(),
});
export type BuildRequest = z.infer<typeof buildRequestSchema>;

export const lessonDraftSchema = z.object({
  title: z.string().min(3).max(80),
  grade: z.string().min(1).max(40),
  objective: z.string().min(10).max(300),
  concept: z.string().min(10).max(500),
  components: z.array(z.string().min(1).max(80)).min(1).max(10),
  steps: z.array(z.string().min(1).max(200)).min(1).max(6),
  questions: z.array(z.string().min(1).max(200)).min(2).max(3),
  evidence: z.array(z.string().min(1).max(160)).min(1).max(4),
  missing: z.array(z.string().min(1).max(120)).max(10),
  materials: z.array(z.string().min(1).max(120)).max(8),
});
export type LessonDraft = z.infer<typeof lessonDraftSchema>;

export type GenerateBuildResult =
  | { ok: true; spec: import("./kit").BuildSpec; plan: string; draft: LessonDraft }
  | { ok: false; message: string; draft?: LessonDraft };
