import { createServerFn } from "@tanstack/react-start";
import { addEntrySchema, boardIdSchema, createBoardSchema, removeEntrySchema } from "./launchpad";
import { addEntry, createBoard, loadBoard, removeEntry } from "./launchpad.server";

export const createLaunchBoard = createServerFn({ method: "POST" })
  .inputValidator((data) => createBoardSchema.parse(data))
  .handler(async ({ data }) => createBoard(data.title));

export const loadLaunchBoard = createServerFn({ method: "GET" })
  .inputValidator((data) => boardIdSchema.parse(data))
  .handler(async ({ data }) => loadBoard(data.id));

export const addLaunchEntry = createServerFn({ method: "POST" })
  .inputValidator((data) => addEntrySchema.parse(data))
  .handler(async ({ data }) => addEntry(data.id, data.nickname, data.code));

export const removeLaunchEntry = createServerFn({ method: "POST" })
  .inputValidator((data) => removeEntrySchema.parse(data))
  .handler(async ({ data }) => removeEntry(data.id, data.key, data.entry));
