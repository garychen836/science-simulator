import { createServerFn } from "@tanstack/react-start";
import {
  addPartSchema,
  createProjectSchema,
  projectIdSchema,
  publishSchema,
  saveProjectSchema,
} from "./studio";
import {
  addPart,
  createProject,
  isPublished,
  listPublished,
  loadProject,
  saveProject,
  setPublished,
} from "./studio.server";

export const createGraphProject = createServerFn({ method: "POST" })
  .inputValidator((data) => createProjectSchema.parse(data))
  .handler(async ({ data }) => createProject(data));

export const loadGraphProject = createServerFn({ method: "GET" })
  .inputValidator((data) => projectIdSchema.parse(data))
  .handler(async ({ data }) => loadProject(data.id));

export const saveGraphProject = createServerFn({ method: "POST" })
  .inputValidator((data) => saveProjectSchema.parse(data))
  .handler(async ({ data }) => saveProject(data.id, data.key, data.project));

export const addGraphPart = createServerFn({ method: "POST" })
  .inputValidator((data) => addPartSchema.parse(data))
  .handler(async ({ data }) => addPart(data.project, data.request));

export const publishGraphProject = createServerFn({ method: "POST" })
  .inputValidator((data) => publishSchema.parse(data))
  .handler(async ({ data }) => setPublished(data.id, data.key, data.published));

export const graphProjectPublished = createServerFn({ method: "GET" })
  .inputValidator((data) => projectIdSchema.parse(data))
  .handler(async ({ data }) => isPublished(data.id));

export const listPublishedProjects = createServerFn({ method: "GET" }).handler(async () =>
  listPublished(),
);
