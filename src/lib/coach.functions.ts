import { createServerFn } from "@tanstack/react-start";
import { coachInput } from "./coach";
import { askCoach } from "./coach.server";

export const explainTransmission = createServerFn({ method: "POST" })
  .inputValidator((d) => coachInput.parse(d))
  .handler(async ({ data }) => askCoach(data));
