import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { PeopleSettings } from "@/lib/directory-people/people-settings"
import { PERSON_CARD_STYLES } from "@/lib/directory-people/person-fields"
import { savePeopleSettings } from "@/server/directory-people/settings"
import { adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** The People dashboard's own settings, in its left ⋮ (task people/01). Admin-only, and for the site the admin has open. */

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
