import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { PeopleSettings } from "@/lib/directory-people/people-settings"
import { PERSON_CARD_STYLES } from "@/lib/directory-people/person-fields"
import { readPeopleSettings, savePeopleSettings } from "@/server/directory-people/settings"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** Settings, Directory, People (task people/01). Admin-only, and for the site the admin has open. */

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PeopleSettings> => readPeopleSettings(await workspaceIdForRequest(context.user.id)))

export function loadPeopleSettings() {
  return loadFn()
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z
      .object({
        cardStyle: z.enum(PERSON_CARD_STYLES),
        suggestions: z.boolean(),
        messages: z.boolean(),
        badges: z.boolean(),
      })
      .partial()
  )
  .handler(async ({ data, context }): Promise<PeopleSettings> =>
    savePeopleSettings(await workspaceIdForRequest(context.user.id), data)
  )

/** Saves the parts that changed. */
export function savePeopleSettingsPart(patch: Partial<PeopleSettings>) {
  return saveFn({ data: patch })
}
