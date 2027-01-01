import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { TRACKER_CARD_STYLES, TRACKER_STATUSES } from "@/lib/city-tracker/tracker-fields"
import { TRACKER_CITY_MAX, TRACKER_INTRO_MAX, type TrackerSettings, type TrackerSettingsPatch } from "@/lib/city-tracker/tracker-settings"
import { saveTrackerSettings } from "@/server/city-tracker/settings"
import { adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** The City tracker dashboard's own settings, in its left ⋮ (task city-tracker/01). Admin-only, and for the site the admin has open. */

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z
      .object({
        cardStyle: z.enum(TRACKER_CARD_STYLES),
        cityName: z.string().max(TRACKER_CITY_MAX),
        intros: z.partialRecord(z.enum(TRACKER_STATUSES), z.string().max(TRACKER_INTRO_MAX)),
      })
      .partial()
  )
  .handler(async ({ data, context }): Promise<TrackerSettings> =>
    saveTrackerSettings(await workspaceIdForRequest(context.user.id), data)
  )

/** Saves the parts that changed. */
export function saveTrackerSettingsPart(patch: TrackerSettingsPatch) {
  return saveFn({ data: patch })
}
