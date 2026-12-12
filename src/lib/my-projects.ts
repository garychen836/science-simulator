import { z } from "zod";

/**
 * The teacher's own projects, remembered on this device only so they can be
 * reopened without keeping the private edit link. Nothing is sent anywhere.
 */
const KEY = "makerlab-my-projects";
const entrySchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(20).max(100),
  title: z.string().min(1).max(80),
});
export type MyProject = z.infer<typeof entrySchema>;
export const MY_PROJECTS_MAX = 20;

/** Newest first, one entry per project, capped. */
export function withProject(list: readonly MyProject[], entry: MyProject): MyProject[] {
  return [entry, ...list.filter((p) => p.id !== entry.id)].slice(0, MY_PROJECTS_MAX);
}

export function readProjects(): MyProject[] {
  try {
    const parsed = z.array(entrySchema).safeParse(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
    return parsed.success ? parsed.data.slice(0, MY_PROJECTS_MAX) : [];
  } catch {
    return [];
  }
}
function write(list: MyProject[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage can be unavailable; the private edit link still works.
  }
}
export function rememberProject(entry: MyProject) {
  const parsed = entrySchema.safeParse(entry);
  if (parsed.success) write(withProject(readProjects(), parsed.data));
}
export function forgetProject(id: string): MyProject[] {
  const next = readProjects().filter((p) => p.id !== id);
  write(next);
  return next;
}
