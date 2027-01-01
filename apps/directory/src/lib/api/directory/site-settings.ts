import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { PAGE_INTRO_MAX, PAGE_TITLE_MAX, WORDED_PAGES, type PageWords, type WordedPage } from "@/lib/directory/page-words"
import { getAiKeyStatuses } from "@/server/ai/keys"
import { testGeocodingKey, type GoogleKeyTest } from "@/server/directory/geocode"
import {
  directoryGeocodingKey,
  directoryMapDisplayKey,
  removeDirectoryGeocodingKey,
  removeDirectoryMapDisplayKey,
  savePageWords,
} from "@/server/directory/settings"
import { readSiteSettings, type SiteSettings } from "@/server/directory/site-settings"
import { adminGet, adminPost } from "@/server/guards"
import { paymentsReady } from "@/server/real-estate/settings"
import { publicPagesWorkspaceId, workspaceIdForRequest, workspaceRowForRequest } from "@/server/workspaces/for-request"

/** What the ⋮ of the eight dashboards reads and saves that had no door of its own. Admin only, and for the site the admin has open. */

export type { GoogleKeyTest, SiteSettings }

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<SiteSettings> => {
    const [site, pagesSite, ready, keys] = await Promise.all([
      workspaceRowForRequest(context.user.id),
      publicPagesWorkspaceId(context.user.id),
      paymentsReady(),
      getAiKeyStatuses(),
    ])
    if (!site) throw new Error("There is no site yet.")
    return readSiteSettings({
      site: { id: site.id, name: site.name },
      pagesSite,
      paymentsReady: ready,
      aiKeys: keys.filter((key) => key.configured && !key.unreadable).map((key) => key.provider),
    })
  })

/** Every setting of every dashboard, in one call. */
export function loadSiteSettings() {
  return loadFn()
}

const wordsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      page: z.enum(WORDED_PAGES),
      title: z.string().max(PAGE_TITLE_MAX),
      intro: z.string().max(PAGE_INTRO_MAX),
    })
  )
  .handler(async ({ data: { page, ...words }, context }): Promise<PageWords> =>
    savePageWords(await workspaceIdForRequest(context.user.id), page, words)
  )

/** One public page's title and the line under it. An empty one brings the starting words back. */
export function savePublicPageWords(page: WordedPage, words: PageWords) {
  return wordsFn({ data: { page, ...words } })
}

const which = z.object({ which: z.enum(["map", "town"]) })

const removeKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(which)
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    await (data.which === "map" ? removeDirectoryMapDisplayKey(site) : removeDirectoryGeocodingKey(site))
  })

/** Takes one of this site's Google keys out. */
export function removeGoogleKey(key: "map" | "town") {
  return removeKeyFn({ data: { which: key } })
}

const testTownKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }): Promise<GoogleKeyTest> => {
    const key = await directoryGeocodingKey(await workspaceIdForRequest(context.user.id)).catch(() => null)
    return key ? testGeocodingKey(key) : { works: false, reason: "No key is saved yet." }
  })

/** Asks Google for one place with the saved key for search by town. */
export function testTownKey() {
  return testTownKeyFn()
}

const mapKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }) => directoryMapDisplayKey(await workspaceIdForRequest(context.user.id)))

/** The map's key itself, which every visitor's browser is given, so this one can be tested in the browser too. */
export function loadMapKey() {
  return mapKeyFn()
}
