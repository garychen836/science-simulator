import { createServerFn } from "@tanstack/react-start";
import { buildRequestSchema } from "./builder";
import { generateBuild as generateBuildOnServer } from "./builder.server";

export const generateBuild = createServerFn({ method: "POST" })
  .inputValidator((data) => buildRequestSchema.parse(data))
  .handler(async ({ data }) => generateBuildOnServer(data));
