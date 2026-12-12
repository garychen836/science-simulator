import { z } from "zod";
import { graphProjectSchema, type GraphProject } from "./graph";
import { lessonDraftSchema } from "./builder";

/** The teacher's plan that the component creator works from. */
export const createProjectSchema = z.object({
  title: z.string().min(3).max(80),
  grade: z.string().min(1).max(40),
  objective: z.string().min(10).max(300),
  concept: z.string().max(500),
  components: z.array(z.string().min(1).max(80)).min(1).max(10),
  questions: z.array(z.string().min(1).max(200)).max(3),
  steps: lessonDraftSchema.shape.steps.optional(),
  evidence: lessonDraftSchema.shape.evidence.optional(),
  materials: lessonDraftSchema.shape.materials.optional(),
  /** Start from MakerLab's reviewed example instead of asking the AI. */
  example: z.boolean().optional(),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export type CreateProjectResult =
  { ok: true; id: string; key: string; origin: "ai" | "template" } | { ok: false; message: string };

export const projectIdSchema = z.object({ id: z.string().uuid() });
export const saveProjectSchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(20).max(100),
  project: graphProjectSchema,
});
export type SaveProjectResult = { ok: true } | { ok: false; message: string };
export type LoadedProject = GraphProject | null;

export const addPartSchema = z.object({
  project: graphProjectSchema,
  request: z.string().trim().min(3).max(200),
});
export type AddPartResult =
  { ok: true; project: GraphProject; added: string } | { ok: false; message: string };

export const publishSchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(20).max(100),
  published: z.boolean(),
});
export const publishedListSchema = z
  .array(
    z.object({
      id: z.string().uuid(),
      title: z.string().max(80).catch("Untitled project"),
      grade: z.string().max(40).catch(""),
      objective: z.string().max(300).catch(""),
      summary: z.string().max(600).catch(""),
      parts: z.number().int().min(0).catch(0),
    }),
  )
  .max(24);
export type PublishedProject = z.infer<typeof publishedListSchema>[number];
