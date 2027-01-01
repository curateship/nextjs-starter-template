import { and, eq } from "drizzle-orm"

import {
  cleanPickedCategoryIds,
  isDirectoryCategorySource,
  type DirectoryCategorySource,
} from "@/lib/directory/category-cards"
import {
  DEFAULT_SITE_TIME_ZONE,
  isKnownTimeZone,
} from "@/lib/events/event-time"
import {
  isDirectoryDefaultSort,
  type DirectoryDefaultSort,
} from "@/lib/directory/public-search"
import { cleanPageWords, shownPageWords, type PageWords, type WordedPage } from "@/lib/directory/page-words"
import { STARTING_BROWSE_TITLE, STARTING_CLAIM_WORDS } from "@/lib/directory/setting-words"
import { now } from "@/server/auth/security"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { db, type CustomShellDb } from "@/server/db"
import { checkedPickedCategoryIds } from "@/server/directory/category-cards"
import { cachedPublicDirectoryRead, clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { categories, directorySettings } from "@/server/directory/schema"

/**
 * What a site says to the public about claiming a listing.
 *
 * A site with no row gets the built-in wording, which is every site until an
 * admin saves something — so this shipping changes nothing that is already on a
 * page.
 *
 * **The defaults are written once, here.** The public page, the admin form and
 * the tests all read through `directorySettingsFor`, so there is no second place
 * for them to drift out of step with.
 */

export type DirectorySettings = {
  claimsEnabled: boolean
  badgesEnabled: boolean
  claimButtonLabel: string
  claimPendingMessage: string
  claimApprovedMessage: string
  pageSize: number
  defaultSort: DirectoryDefaultSort
  browseTitle: string
  browseIntro: string
  featuredFirst: boolean
  /** Whether the browse page offers the map view at all. */
  mapEnabled: boolean
  /** Whether a row of category cards sits at the top of the browse page. */
  browseCategoriesEnabled: boolean
  /** Which categories that row shows. */
  browseCategorySource: DirectoryCategorySource
  /** The chosen categories for that row, in the admin's order. */
  browsePickedCategoryIds: string[]
  /**
   * The parent category whose children name a listing's neighbourhood on a
   * card. Empty means this site shows no neighbourhood labels, which is every
   * site until an admin picks one.
   */
  neighbourhoodCategoryId: string
  /**
   * A map key is saved for this site. Read off the same row rather than asked
   * for separately, because the browse page needs it on every load and a
   * second query for one boolean is a second query for one boolean.
   *
   * Never the key itself. This travels to a public page; the key is fetched on
   * its own, by the one read that has a use for it.
   */
  hasMapKey: boolean
  /** The zone every event's clock time is read in, like 'America/Toronto'. */
  timeZone: string
  /**
   * Whether a post's own page draws its cover image. The cards that lead to
   * the post draw it whatever this says.
   */
  postCoverImage: boolean
  /**
   * Whether a listing that somebody looks after shows "Message the owner".
   * Off until an admin switches it on.
   */
  ownerMessagesEnabled: boolean
  /**
   * Whether a job must show its pay before it can be sent or published. On to
   * start with: Ontario asks employers with 25 or more people to show it.
   */
  jobPayRequired: boolean
}

/** The wording a site gets before anybody changes it. */
export const DIRECTORY_SETTING_DEFAULTS: DirectorySettings = {
  claimsEnabled: true,
  badgesEnabled: false,
  ...STARTING_CLAIM_WORDS,
  pageSize: 12,
  defaultSort: "order",
  browseTitle: STARTING_BROWSE_TITLE,
  browseIntro: "",
  featuredFirst: true,
  // Off, so a site that already exists gains no map button by this shipping.
  mapEnabled: false,
  // Off for the same reason: no existing browse page grows a row of cards.
  browseCategoriesEnabled: false,
  browseCategorySource: "top-level",
  browsePickedCategoryIds: [],
  neighbourhoodCategoryId: "",
  hasMapKey: false,
  timeZone: DEFAULT_SITE_TIME_ZONE,
  // On, because that is what every post page did before this setting existed.
  postCoverImage: true,
  // Off: a site starts passing strangers' messages on only when an admin says so.
  ownerMessagesEnabled: false,
  jobPayRequired: true,
}

/**
 * An empty box means "use the built-in wording" rather than an empty page.
 *
 * An admin who clears a field is saying "I have nothing better than the
 * default", and showing them a blank claim button instead would be the setting
 * working exactly as written and completely wrong.
 */
function orDefault(saved: string, fallback: string): string {
  const trimmed = saved.trim()
  return trimmed || fallback
}

function resolvedBrowseSettings(row: {
  pageSize: number | null
  defaultSort: string | null
  browseTitle: string | null
  browseIntro: string | null
  featuredFirst: boolean | null
}) {
  return {
    pageSize:
      Number.isInteger(row.pageSize) &&
      row.pageSize! >= 6 &&
      row.pageSize! <= 48
        ? row.pageSize!
        : DIRECTORY_SETTING_DEFAULTS.pageSize,
    defaultSort: isDirectoryDefaultSort(row.defaultSort)
      ? row.defaultSort
      : DIRECTORY_SETTING_DEFAULTS.defaultSort,
    browseTitle: orDefault(
      row.browseTitle ?? "",
      DIRECTORY_SETTING_DEFAULTS.browseTitle
    ),
    browseIntro: (row.browseIntro ?? "").trim(),
    featuredFirst:
      typeof row.featuredFirst === "boolean"
        ? row.featuredFirst
        : DIRECTORY_SETTING_DEFAULTS.featuredFirst,
  }
}

function resolvedBrowseCategories(row: {
  browseCategoriesEnabled: boolean
  browseCategorySource: string | null
  browsePickedCategoryIds: unknown
}) {
  return {
    browseCategoriesEnabled: row.browseCategoriesEnabled,
    browseCategorySource: isDirectoryCategorySource(row.browseCategorySource)
      ? row.browseCategorySource
      : DIRECTORY_SETTING_DEFAULTS.browseCategorySource,
    browsePickedCategoryIds: cleanPickedCategoryIds(
      row.browsePickedCategoryIds
    ),
  }
}

export async function directorySettingsFor(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<DirectorySettings> {
  const [row] = await database
    .select()
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)

  if (!row) return { ...DIRECTORY_SETTING_DEFAULTS }

  return {
    claimsEnabled: row.claimsEnabled,
    badgesEnabled: row.badgesEnabled,
    claimButtonLabel: orDefault(
      row.claimButtonLabel,
      DIRECTORY_SETTING_DEFAULTS.claimButtonLabel
    ),
    claimPendingMessage: orDefault(
      row.claimPendingMessage,
      DIRECTORY_SETTING_DEFAULTS.claimPendingMessage
    ),
    claimApprovedMessage: orDefault(
      row.claimApprovedMessage,
      DIRECTORY_SETTING_DEFAULTS.claimApprovedMessage
    ),
    ...resolvedBrowseSettings(row),
    ...resolvedBrowseCategories(row),
    neighbourhoodCategoryId: row.neighbourhoodCategoryId ?? "",
    mapEnabled: row.mapEnabled,
    hasMapKey: Boolean(row.mapDisplayKeyEncrypted),
    timeZone: row.timeZone,
    postCoverImage: row.postCoverImage,
    ownerMessagesEnabled: row.ownerMessagesEnabled,
    jobPayRequired: row.jobPayRequired,
  }
}

export async function directoryGeocodingKey(
  workspaceId: string,
  database: CustomShellDb = db
) {
  const [row] = await database
    .select({ key: directorySettings.geocodingApiKeyEncrypted })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  return row?.key
    ? decryptSecret(row.key)
    : process.env.GOOGLE_MAPS_GEOCODING_API_KEY || null
}

export async function directoryGeocodingKeyStatus(
  workspaceId: string,
  database: CustomShellDb = db
) {
  try {
    const key = await directoryGeocodingKey(workspaceId, database)
    return key ? `••••${key.slice(-4)}` : null
  } catch {
    // A changed encryption secret must not block the settings page. Pasting a
    // new key replaces the unreadable value.
    return null
  }
}

/** Whose key search by town has: this site's own, and one set on the server that stands in when there is none. */
export async function directoryGeocodingKeySources(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<{ own: boolean; server: boolean }> {
  const [row] = await database
    .select({ key: directorySettings.geocodingApiKeyEncrypted })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  return { own: Boolean(row?.key), server: Boolean(process.env.GOOGLE_MAPS_GEOCODING_API_KEY) }
}

/** Takes this site's own key out. One set on the server keeps the search working. */
export async function removeDirectoryGeocodingKey(
  workspaceId: string,
  database: CustomShellDb = db
) {
  await database
    .update(directorySettings)
    .set({ geocodingApiKeyEncrypted: null, updatedAt: now() })
    .where(eq(directorySettings.workspaceId, workspaceId))
  clearPublicDirectoryCache(workspaceId)
}

/** Takes the map's key out, and with it every public map. */
export async function removeDirectoryMapDisplayKey(
  workspaceId: string,
  database: CustomShellDb = db
) {
  await database
    .update(directorySettings)
    .set({ mapDisplayKeyEncrypted: null, updatedAt: now() })
    .where(eq(directorySettings.workspaceId, workspaceId))
  clearPublicDirectoryCache(workspaceId)
}

export async function saveDirectoryGeocodingKey(
  workspaceId: string,
  key: string,
  database: CustomShellDb = db
) {
  const value = key.trim()
  if (!value) throw new Error("Paste a Google Maps key.")
  const at = now()
  const encrypted = encryptSecret(value)
  await database
    .insert(directorySettings)
    .values({
      workspaceId,
      geocodingApiKeyEncrypted: encrypted,
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { geocodingApiKeyEncrypted: encrypted, updatedAt: at },
    })
  return directoryGeocodingKeyStatus(workspaceId, database)
}

/**
 * The Google key the visitor's browser uses to draw the map.
 *
 * **A different key from the geocoding one above, and it has to be.** A key a
 * browser may use is restricted to a website address; a key restricted that way
 * is refused by the server-side Geocoding API. One key for both jobs would have
 * to be left unrestricted, and an unrestricted key sitting in a public page is
 * anybody's free geocoding on this site's bill.
 *
 * There is deliberately no environment-variable fallback, unlike the geocoding
 * key. This one is handed to the open internet, so it is only ever a value a
 * site's own admin chose to publish.
 */
export async function directoryMapDisplayKey(
  workspaceId: string,
  database: CustomShellDb = db
) {
  const [row] = await database
    .select({ key: directorySettings.mapDisplayKeyEncrypted })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  if (!row?.key) return null
  try {
    return decryptSecret(row.key)
  } catch {
    // A changed encryption secret must not throw a public page. No key means
    // no map, which is already a state the browse page draws.
    return null
  }
}

export async function directoryMapDisplayKeyStatus(
  workspaceId: string,
  database: CustomShellDb = db
) {
  const key = await directoryMapDisplayKey(workspaceId, database)
  return key ? `••••${key.slice(-4)}` : null
}

export async function saveDirectoryMapDisplayKey(
  workspaceId: string,
  key: string,
  database: CustomShellDb = db
) {
  const value = key.trim()
  if (!value) throw new Error("Paste a Google Maps key.")
  const at = now()
  const encrypted = encryptSecret(value)
  await database
    .insert(directorySettings)
    .values({
      workspaceId,
      mapDisplayKeyEncrypted: encrypted,
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { mapDisplayKeyEncrypted: encrypted, updatedAt: at },
    })

  // The browse page remembers whether a map is on offer, so a key arriving has
  // to forget that answer or the switch stays missing for two minutes.
  clearPublicDirectoryCache(workspaceId)
  return directoryMapDisplayKeyStatus(workspaceId, database)
}

/** Changes only the map switch, leaving every other directory choice alone. */
export async function saveDirectoryMapEnabled(
  workspaceId: string,
  mapEnabled: boolean,
  database: CustomShellDb = db
) {
  const at = now()
  await database
    .insert(directorySettings)
    .values({ workspaceId, mapEnabled, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { mapEnabled, updatedAt: at },
    })

  clearPublicDirectoryCache(workspaceId)
  return { mapEnabled }
}

/**
 * What the admin form last typed, defaults and all, so a cleared box comes back
 * empty rather than pre-filled with the wording it falls back to.
 */
export async function savedDirectorySettings(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<DirectorySettings> {
  const [row] = await database
    .select()
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)

  return row
    ? {
        claimsEnabled: row.claimsEnabled,
        badgesEnabled: row.badgesEnabled,
        claimButtonLabel: row.claimButtonLabel,
        claimPendingMessage: row.claimPendingMessage,
        claimApprovedMessage: row.claimApprovedMessage,
        ...resolvedBrowseSettings(row),
        ...resolvedBrowseCategories(row),
        neighbourhoodCategoryId: row.neighbourhoodCategoryId ?? "",
        mapEnabled: row.mapEnabled,
        hasMapKey: Boolean(row.mapDisplayKeyEncrypted),
        timeZone: row.timeZone,
        postCoverImage: row.postCoverImage,
        ownerMessagesEnabled: row.ownerMessagesEnabled,
        jobPayRequired: row.jobPayRequired,
      }
    : {
        claimsEnabled: DIRECTORY_SETTING_DEFAULTS.claimsEnabled,
        badgesEnabled: DIRECTORY_SETTING_DEFAULTS.badgesEnabled,
        claimButtonLabel: "",
        claimPendingMessage: "",
        claimApprovedMessage: "",
        pageSize: DIRECTORY_SETTING_DEFAULTS.pageSize,
        defaultSort: DIRECTORY_SETTING_DEFAULTS.defaultSort,
        browseTitle: DIRECTORY_SETTING_DEFAULTS.browseTitle,
        browseIntro: DIRECTORY_SETTING_DEFAULTS.browseIntro,
        featuredFirst: DIRECTORY_SETTING_DEFAULTS.featuredFirst,
        mapEnabled: DIRECTORY_SETTING_DEFAULTS.mapEnabled,
        browseCategoriesEnabled:
          DIRECTORY_SETTING_DEFAULTS.browseCategoriesEnabled,
        browseCategorySource: DIRECTORY_SETTING_DEFAULTS.browseCategorySource,
        neighbourhoodCategoryId:
          DIRECTORY_SETTING_DEFAULTS.neighbourhoodCategoryId,
        browsePickedCategoryIds:
          DIRECTORY_SETTING_DEFAULTS.browsePickedCategoryIds,
        hasMapKey: DIRECTORY_SETTING_DEFAULTS.hasMapKey,
        timeZone: DIRECTORY_SETTING_DEFAULTS.timeZone,
        postCoverImage: DIRECTORY_SETTING_DEFAULTS.postCoverImage,
        ownerMessagesEnabled: DIRECTORY_SETTING_DEFAULTS.ownerMessagesEnabled,
        jobPayRequired: DIRECTORY_SETTING_DEFAULTS.jobPayRequired,
      }
}

export async function saveDirectorySettings(
  workspaceId: string,
  input: Partial<
    Pick<
      DirectorySettings,
      | "claimsEnabled"
      | "claimButtonLabel"
      | "claimPendingMessage"
      | "claimApprovedMessage"
    >
  >,
  database: CustomShellDb = db
): Promise<DirectorySettings> {
  const at = now()
  const values = {
    claimsEnabled:
      input.claimsEnabled ?? DIRECTORY_SETTING_DEFAULTS.claimsEnabled,
    claimButtonLabel: (input.claimButtonLabel ?? "").trim().slice(0, 80),
    claimPendingMessage: (input.claimPendingMessage ?? "").trim().slice(0, 300),
    claimApprovedMessage: (input.claimApprovedMessage ?? "")
      .trim()
      .slice(0, 300),
  }

  await database
    .insert(directorySettings)
    .values({ workspaceId, ...values, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { ...values, updatedAt: at },
    })

  clearPublicDirectoryCache(workspaceId)
  return directorySettingsFor(workspaceId, database)
}

export type DirectoryBrowseSettingsInput = Pick<
  DirectorySettings,
  "pageSize" | "defaultSort" | "browseTitle" | "browseIntro" | "featuredFirst"
>

/** Changes the public directory choices without touching claims or badges. */
export async function saveDirectoryBrowseSettings(
  workspaceId: string,
  input: DirectoryBrowseSettingsInput,
  database: CustomShellDb = db
): Promise<DirectorySettings> {
  if (
    !Number.isInteger(input.pageSize) ||
    input.pageSize < 6 ||
    input.pageSize > 48
  ) {
    throw new Error("Listings per page must be between 6 and 48.")
  }
  if (!isDirectoryDefaultSort(input.defaultSort)) {
    throw new Error("Choose a listing order from the available options.")
  }

  const browseTitle = input.browseTitle.trim()
  if (!browseTitle) throw new Error("Give the directory browse page a title.")

  const at = now()
  const values = {
    pageSize: input.pageSize,
    defaultSort: input.defaultSort,
    browseTitle: browseTitle.slice(0, 120),
    browseIntro: input.browseIntro.trim().slice(0, 500),
    featuredFirst: input.featuredFirst,
  }

  await database
    .insert(directorySettings)
    .values({ workspaceId, ...values, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { ...values, updatedAt: at },
    })

  clearPublicDirectoryCache(workspaceId)
  return directorySettingsFor(workspaceId, database)
}

export type DirectoryBrowseCategoriesInput = Pick<
  DirectorySettings,
  "browseCategoriesEnabled" | "browseCategorySource" | "browsePickedCategoryIds"
>

/**
 * Changes the row of category cards at the top of the browse page, and nothing
 * else about the directory.
 *
 * The chosen categories are checked against this site's own tree, the same way a
 * home page row's are: a row pointing at somebody else's categories cannot be
 * drawn. A row that is not hand-picked stores an empty list rather than keeping a
 * stale one behind a switch that stopped using it.
 */
export async function saveDirectoryBrowseCategories(
  workspaceId: string,
  input: DirectoryBrowseCategoriesInput,
  database: CustomShellDb = db
): Promise<DirectorySettings> {
  if (!isDirectoryCategorySource(input.browseCategorySource)) {
    throw new Error("Choose which categories the row should show.")
  }

  // Checked by the same rule a home page row of cards goes through, so the two
  // cannot start refusing different things. A row that is switched off, or is
  // not hand-picked, stores an empty list rather than keeping a stale one.
  const picked =
    input.browseCategoriesEnabled && input.browseCategorySource === "picked"
      ? await checkedPickedCategoryIds(
          workspaceId,
          input.browsePickedCategoryIds,
          database
        )
      : []

  const at = now()
  const values = {
    browseCategoriesEnabled: input.browseCategoriesEnabled,
    browseCategorySource: input.browseCategorySource,
    browsePickedCategoryIds: picked,
  }
  await database
    .insert(directorySettings)
    .values({ workspaceId, ...values, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { ...values, updatedAt: at },
    })

  clearPublicDirectoryCache(workspaceId)
  return directorySettingsFor(workspaceId, database)
}

/**
 * Changes which parent category names a neighbourhood, and nothing else.
 *
 * An empty choice means no labels. Anything else is checked against this site's
 * own categories first, so one site cannot point at another's tree.
 */
export async function saveDirectoryNeighbourhoodCategory(
  workspaceId: string,
  neighbourhoodCategoryId: string,
  database: CustomShellDb = db
): Promise<DirectorySettings> {
  const chosen = neighbourhoodCategoryId.trim()
  if (chosen) {
    const [found] = await database
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(eq(categories.workspaceId, workspaceId), eq(categories.id, chosen))
      )
      .limit(1)
    if (!found) throw new Error("That category is not on this site.")
  }

  const at = now()
  const values = { neighbourhoodCategoryId: chosen || null }
  await database
    .insert(directorySettings)
    .values({ workspaceId, ...values, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { ...values, updatedAt: at },
    })

  clearPublicDirectoryCache(workspaceId)
  return directorySettingsFor(workspaceId, database)
}

/** Changes only the badge switch, leaving every claim setting untouched. */
export async function saveDirectoryBadgesEnabled(
  workspaceId: string,
  badgesEnabled: boolean,
  database: CustomShellDb = db
) {
  const at = now()
  await database
    .insert(directorySettings)
    .values({
      workspaceId,
      badgesEnabled,
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { badgesEnabled, updatedAt: at },
    })

  return { badgesEnabled }
}

/**
 * Whether this site draws a post's cover image on the post's own page.
 *
 * Read on its own rather than through `directorySettingsFor`, the same way the
 * time zone is: a public post page wants one boolean, not every claim message
 * and browse-page choice on the row.
 */
export async function sitePostCoverImage(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<boolean> {
  const [row] = await database
    .select({ postCoverImage: directorySettings.postCoverImage })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  return row?.postCoverImage ?? DIRECTORY_SETTING_DEFAULTS.postCoverImage
}

/** Changes only whether a post page draws its cover image. */
export async function saveDirectoryPostCoverImage(
  workspaceId: string,
  postCoverImage: boolean,
  database: CustomShellDb = db
) {
  const at = now()
  await database
    .insert(directorySettings)
    .values({ workspaceId, postCoverImage, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { postCoverImage, updatedAt: at },
    })

  // A post page is remembered for two minutes, so the picture would otherwise
  // stay up after the switch went off.
  clearPublicDirectoryCache(workspaceId)
  return { postCoverImage }
}

/**
 * Changes only whether listings that somebody looks after show "Message the
 * owner".
 */
export async function saveDirectoryOwnerMessagesEnabled(
  workspaceId: string,
  ownerMessagesEnabled: boolean,
  database: CustomShellDb = db
) {
  const at = now()
  await database
    .insert(directorySettings)
    .values({ workspaceId, ownerMessagesEnabled, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { ownerMessagesEnabled, updatedAt: at },
    })

  // A listing page is remembered for two minutes, so the line would otherwise
  // stay up, or stay missing, after the switch moved.
  clearPublicDirectoryCache(workspaceId)
  return { ownerMessagesEnabled }
}

/**
 * What the open listing on the dashboard reads of the site's settings: the
 * zone that says which day today is for its Hours line, the category whose
 * children name a neighbourhood, for its header, and whether the site has the
 * Google key that fills a map pin from a street address.
 */
export async function listingPanelSettings(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<{ timeZone: string; neighbourhoodCategoryId: string | null; pinsFromAddress: boolean }> {
  const [row] = await database
    .select({
      timeZone: directorySettings.timeZone,
      neighbourhoodCategoryId: directorySettings.neighbourhoodCategoryId,
    })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  return {
    timeZone: row?.timeZone ?? DEFAULT_SITE_TIME_ZONE,
    neighbourhoodCategoryId: row?.neighbourhoodCategoryId || null,
    pinsFromAddress: Boolean(await directoryGeocodingKeyStatus(workspaceId, database)),
  }
}

/** The zone this site's event times are read in. */
export async function siteTimeZone(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<string> {
  const [row] = await database
    .select({ timeZone: directorySettings.timeZone })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  return row?.timeZone ?? DEFAULT_SITE_TIME_ZONE
}

/**
 * Changes only the site's time zone. Events keep their stored day and clock
 * time, so "Saturday 6pm" stays Saturday 6pm and now means 6pm in the new zone.
 */
export async function saveDirectoryTimeZone(
  workspaceId: string,
  timeZone: string,
  database: CustomShellDb = db
): Promise<DirectorySettings> {
  const chosen = timeZone.trim()
  if (!isKnownTimeZone(chosen)) {
    throw new Error("Choose a time zone from the list.")
  }

  const at = now()
  await database
    .insert(directorySettings)
    .values({ workspaceId, timeZone: chosen, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { timeZone: chosen, updatedAt: at },
    })

  // An event page says whether the event is over and names the zone, and both
  // are cached.
  clearPublicDirectoryCache(workspaceId)
  return directorySettingsFor(workspaceId, database)
}

/**
 * Whether a job must show its pay. Read on its own, because every save of an
 * open job asks and none of them wants the rest of the row.
 */
export async function siteJobPayRequired(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<boolean> {
  const [row] = await database
    .select({ jobPayRequired: directorySettings.jobPayRequired })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  return row?.jobPayRequired ?? DIRECTORY_SETTING_DEFAULTS.jobPayRequired
}

/** Changes only whether a job must show its pay. Jobs already open stay open. */
export async function saveDirectoryJobPayRequired(
  workspaceId: string,
  jobPayRequired: boolean,
  database: CustomShellDb = db
) {
  const at = now()
  await database
    .insert(directorySettings)
    .values({ workspaceId, jobPayRequired, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: directorySettings.workspaceId,
      set: { jobPayRequired, updatedAt: at },
    })
  return { jobPayRequired }
}

/** Every title and intro as typed, an empty one where the starting words stand. */
export async function readTypedPageWords(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<Record<WordedPage, PageWords>> {
  const [row] = await database
    .select({ pageWords: directorySettings.pageWords })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  return cleanPageWords(row?.pageWords)
}

/** One page's title and intro, as a visitor reads them. */
export async function pageWordsFor(
  site: { id: string; name: string },
  page: WordedPage,
  database: CustomShellDb = db
): Promise<PageWords> {
  return cachedPublicDirectoryRead(site.id, "page-words", { page, name: site.name }, async () =>
    shownPageWords(page, (await readTypedPageWords(site.id, database))[page], site.name)
  )
}

/** Saves one page's words and leaves the other pages' alone. */
export async function savePageWords(
  workspaceId: string,
  page: WordedPage,
  words: PageWords,
  database: CustomShellDb = db
): Promise<PageWords> {
  const saved = await database.transaction(async (tx) => {
    const at = now()
    await tx.insert(directorySettings).values({ workspaceId, createdAt: at, updatedAt: at }).onConflictDoNothing()
    const [row] = await tx
      .select({ pageWords: directorySettings.pageWords })
      .from(directorySettings)
      .where(eq(directorySettings.workspaceId, workspaceId))
      .for("update")
    const next = cleanPageWords({ ...cleanPageWords(row?.pageWords), [page]: words })
    // Only the pages with words of their own are kept.
    const typed = Object.fromEntries(Object.entries(next).filter(([, each]) => each.title || each.intro))
    await tx.update(directorySettings).set({ pageWords: typed, updatedAt: at }).where(eq(directorySettings.workspaceId, workspaceId))
    return next[page]
  })
  clearPublicDirectoryCache(workspaceId)
  return saved
}
