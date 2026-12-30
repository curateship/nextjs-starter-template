import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { TRACKER_CARD_STYLES, TRACKER_STATUSES } from "@/lib/city-tracker/tracker-fields"
import { TRACKER_CITY_MAX, TRACKER_INTRO_MAX, type TrackerSettings, type TrackerSettingsPatch } from "@/lib/city-tracker/tracker-settings"
import { readTrackerSettings, saveTrackerSettings } from "@/server/city-tracker/settings"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** Settings, Directory, City tracker (task city-tracker/01). Admin-only, and for the site the admin has open. */

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<TrackerSettings> => readTrackerSettings(await workspaceIdForRequest(context.user.id)))

export function loadTrackerSettings() {
  return loadFn()
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z
      .object({
        cardStyle: z.enum(TRACKER_CARD_STYLES),
        newsletterBox: z.boolean(),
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
