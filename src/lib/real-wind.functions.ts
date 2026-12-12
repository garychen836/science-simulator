import { createServerFn } from "@tanstack/react-start";
import { latestBuoyWind } from "./real-wind.server";

/** NOAA does not allow browser requests, so the server fetches the reading. No input. */
export const getRealWind = createServerFn({ method: "GET" }).handler(async () => latestBuoyWind());
