import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { ANY_APPS, DATING_APPS, type AnyApp, type DatingApp } from "@/lib/dating/options"
import { accountCounts, addApp, deleteApp, ownApp, setAppPaused, setEverythingPaused } from "@/server/dating/accounts"
import { requestMember } from "@/server/dating/members"
import { inWords } from "@/server/dating/words"
import { userGet, userPost } from "@/server/guards"
import { createPairingCode } from "@/server/phone/link"

/**
 * The server functions for the apps in the left panel's ⋮: Add an app, Pause
 * and Resume, Pause everything, and Delete. Every one is behind sign-in, and an app named from
 * the browser is the member's own account for it on this site.
 */

const appInput = z.object({ app: z.enum(DATING_APPS) })

const addFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }): Promise<{ code: string; expiresAt: Date }> =>
    inWords(async () => createPairingCode(await addApp(await requestMember(context.user.id), data.app)))
  )

/** Add an app: set up with a copy of the oldest app's Rules, and given a pair code for its phone. */
export function addDatingApp(app: DatingApp) {
  return addFn({ data: { app } })
}

const pauseFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ app: z.enum(ANY_APPS).nullable(), paused: z.boolean(), until: z.union([z.literal(""), z.iso.date()]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      if (data.app) await setAppPaused(await ownApp(member, data.app), data.paused, undefined, undefined, data.until)
      else await setEverythingPaused(member, data.paused, undefined, undefined, data.until)
    })
  )

/** Pause or Resume on one app's row. `until` is the day a pause ends by itself, such as "2099-01-05", or "" for until Resume. */
export function pauseDatingApp(app: AnyApp, paused: boolean, until = "") {
  return pauseFn({ data: { app, paused, until } })
}

/** Pause everything or Resume everything. An app paused by itself stays paused. */
export function pauseEverything(paused: boolean, until = "") {
  return pauseFn({ data: { app: null, paused, until } })
}

const countsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(appInput)
  .handler(async ({ data, context }) => inWords(async () => accountCounts((await ownApp(await requestMember(context.user.id), data.app)).id)))

/** How many leads and chats Delete takes with it, for the confirm. */
export function loadAppCounts(app: DatingApp) {
  return countsFn({ data: { app } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }) => inWords(async () => deleteApp(await ownApp(await requestMember(context.user.id), data.app))))

/** Deletes an app with its leads and chats, after the confirm, and frees its phone. */
export function deleteDatingApp(app: DatingApp) {
  return deleteFn({ data: { app } })
}
