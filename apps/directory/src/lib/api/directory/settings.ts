import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  DIRECTORY_CATEGORY_SOURCES,
  MAX_DIRECTORY_CATEGORY_CARDS,
} from "@/lib/directory/category-cards"
import { DIRECTORY_DEFAULT_SORTS } from "@/lib/directory/public-search"
import { adminGet, adminPost } from "@/server/guards"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import {
  directorySettingsFor,
  saveDirectoryBadgesEnabled,
  saveDirectoryBrowseCategories,
  saveDirectoryBrowseSettings,
  saveDirectoryNeighbourhoodCategory,
  saveDirectoryPostCoverImage,
  directoryGeocodingKeyStatus,
  directoryMapDisplayKeyStatus,
  saveDirectoryJobPayRequired,
  saveDirectoryMapEnabled,
  saveDirectoryOwnerMessagesEnabled,
  saveDirectoryTimeZone,
  type DirectorySettings,
} from "@/server/directory/settings"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

export const getDirectorySettingsErrorMessage = createErrorMessage(
  {
    "Listings per page must be between 6 and 48.":
      "Listings per page must be between 6 and 48.",
    "Choose a listing order from the available options.":
      "Choose a listing order from the available options.",
    "Give the directory browse page a title.":
      "Give the directory browse page a title.",
    "Choose which categories the row should show.":
      "Choose which categories the row should show.",
    "Choose at least one category, or show the top-level ones instead.":
      "Choose at least one category, or show the top-level ones instead.",
    "That category is not on this site.": "That category is not on this site.",
    "Choose a time zone from the list.": "Choose a time zone from the list.",
  },
  "The directory settings could not be saved."
)

export const getClearPublicPagesErrorMessage = createErrorMessage(
  {},
  "Cached public pages could not be cleared. Please try again."
)

const loadDirectorySettingsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => {
    const workspaceId = await workspaceIdForRequest(context.user.id)
    const [settings, geocodingKeyStatus, mapKeyStatus] = await Promise.all([
      directorySettingsFor(workspaceId),
      directoryGeocodingKeyStatus(workspaceId),
      directoryMapDisplayKeyStatus(workspaceId),
    ])
    return { ...settings, geocodingKeyStatus, mapKeyStatus }
  })

export function loadDirectorySettings() {
  return loadDirectorySettingsFn()
}

const clearPublicPagesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }): Promise<{ cleared: number }> => {
    const site = await workspaceIdForRequest(context.user.id)
    return { cleared: clearPublicDirectoryCache(site) }
  })

/** Forget this site's short-lived public directory pages immediately. */
export function clearPublicPages() {
  return clearPublicPagesFn()
}

const saveBadgeSettingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ badgesEnabled: z.boolean() }))
  .handler(async ({ data, context }) =>
    saveDirectoryBadgesEnabled(
      await workspaceIdForRequest(context.user.id),
      data.badgesEnabled
    )
  )

export function saveBadgeSettings(badgesEnabled: boolean) {
  return saveBadgeSettingsFn({ data: { badgesEnabled } })
}

const saveMapEnabledFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ mapEnabled: z.boolean() }))
  .handler(async ({ data, context }) =>
    saveDirectoryMapEnabled(
      await workspaceIdForRequest(context.user.id),
      data.mapEnabled
    )
  )

/** Turns this site's browse-page map view on or off, and nothing else. */
export function saveMapEnabled(mapEnabled: boolean) {
  return saveMapEnabledFn({ data: { mapEnabled } })
}

const browseSettingsInput = z.object({
  pageSize: z.number(),
  defaultSort: z.enum(DIRECTORY_DEFAULT_SORTS),
  browseTitle: z.string().max(120),
  browseIntro: z.string().max(500),
  featuredFirst: z.boolean(),
})

export type DirectoryBrowseSettingsInput = z.infer<typeof browseSettingsInput>

const saveBrowseSettingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(browseSettingsInput)
  .handler(async ({ data, context }) =>
    saveDirectoryBrowseSettings(
      await workspaceIdForRequest(context.user.id),
      data
    )
  )

export function saveBrowseSettings(input: DirectoryBrowseSettingsInput) {
  return saveBrowseSettingsFn({ data: input })
}

const browseCategoriesInput = z.object({
  browseCategoriesEnabled: z.boolean(),
  browseCategorySource: z.enum(DIRECTORY_CATEGORY_SOURCES),
  browsePickedCategoryIds: z
    .array(z.string().min(1).max(36))
    .max(MAX_DIRECTORY_CATEGORY_CARDS),
})

export type DirectoryBrowseCategoriesInput = z.infer<
  typeof browseCategoriesInput
>

const saveBrowseCategoriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(browseCategoriesInput)
  .handler(async ({ data, context }) =>
    saveDirectoryBrowseCategories(
      await workspaceIdForRequest(context.user.id),
      data
    )
  )

/** Changes the row of category cards at the top of the browse page. */
export function saveBrowseCategories(input: DirectoryBrowseCategoriesInput) {
  return saveBrowseCategoriesFn({ data: input })
}

const saveNeighbourhoodCategoryFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ neighbourhoodCategoryId: z.string().max(36) }))
  .handler(async ({ data, context }) =>
    saveDirectoryNeighbourhoodCategory(
      await workspaceIdForRequest(context.user.id),
      data.neighbourhoodCategoryId
    )
  )

/** Changes which parent category names a listing's neighbourhood. */
export function saveNeighbourhoodCategory(neighbourhoodCategoryId: string) {
  return saveNeighbourhoodCategoryFn({ data: { neighbourhoodCategoryId } })
}

const saveTimeZoneFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ timeZone: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) =>
    saveDirectoryTimeZone(
      await workspaceIdForRequest(context.user.id),
      data.timeZone
    )
  )

/** Changes the zone this site's event times are read in. */
export function saveTimeZone(timeZone: string) {
  return saveTimeZoneFn({ data: { timeZone } })
}

const savePostCoverImageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ postCoverImage: z.boolean() }))
  .handler(async ({ data, context }) =>
    saveDirectoryPostCoverImage(
      await workspaceIdForRequest(context.user.id),
      data.postCoverImage
    )
  )

/** Turns the cover image at the top of a post's page on or off. */
export function savePostCoverImage(postCoverImage: boolean) {
  return savePostCoverImageFn({ data: { postCoverImage } })
}

const saveOwnerMessagesEnabledFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ownerMessagesEnabled: z.boolean() }))
  .handler(async ({ data, context }) =>
    saveDirectoryOwnerMessagesEnabled(
      await workspaceIdForRequest(context.user.id),
      data.ownerMessagesEnabled
    )
  )

/** Turns "Message the owner" on or off for this site's owned listings. */
export function saveOwnerMessagesEnabled(ownerMessagesEnabled: boolean) {
  return saveOwnerMessagesEnabledFn({ data: { ownerMessagesEnabled } })
}

const saveJobPayRequiredFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ jobPayRequired: z.boolean() }))
  .handler(async ({ data, context }) =>
    saveDirectoryJobPayRequired(
      await workspaceIdForRequest(context.user.id),
      data.jobPayRequired
    )
  )

/** Whether a job on this site has to show its pay. */
export function saveJobPayRequired(jobPayRequired: boolean) {
  return saveJobPayRequiredFn({ data: { jobPayRequired } })
}

export type { DirectorySettings }
