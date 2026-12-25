import { z } from "zod"

/** A time each day, as a project's page sends it to its tracker's doors. */
export const DAILY_TIME = z.object({ minuteOfDay: z.number().int().min(0).max(1439), timeZone: z.string().min(1).max(64) })
