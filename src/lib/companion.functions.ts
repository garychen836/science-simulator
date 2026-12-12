import { createServerFn } from "@tanstack/react-start";
import { companionInput } from "./companion";
import { selectCompanionHint } from "./companion.server";
export const askWorkshopCompanion = createServerFn({ method: "POST" })
  .inputValidator((data) => companionInput.parse(data))
  .handler(async ({ data }) => selectCompanionHint(data));
