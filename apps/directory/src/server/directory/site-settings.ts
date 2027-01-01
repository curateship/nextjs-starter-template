import { asc, eq } from "drizzle-orm"

import { DASHBOARD_PAGES, type DashboardPagePath, type PageWords, type WordedPage } from "@/lib/directory/page-words"
import type { NewsletterSettings } from "@/lib/newsletters/settings"
import { pageForPath } from "@/lib/pages/page-registry"
import { pageVisibility, type PageVisibility } from "@/lib/pages/page-visibility"
import type { PostSettings } from "@/lib/posts/post-settings"
import type { RealEstateSettings } from "@/lib/real-estate/real-estate-settings"
import type { PeopleSettings } from "@/lib/directory-people/people-settings"
import type { TrackerSettings } from "@/lib/city-tracker/tracker-settings"
import { readTrackerSettings } from "@/server/city-tracker/settings"
import { readWorkspacePageOverrides } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { readPeopleSettings } from "@/server/directory-people/settings"
import { listListingTypes } from "@/server/directory/listing-types"
import { categories } from "@/server/directory/schema"
import {
  directoryGeocodingKeySources,
  directoryGeocodingKeyStatus,
  directoryMapDisplayKeyStatus,
  directorySettingsFor,
  readTypedPageWords,
  type DirectorySettings,
} from "@/server/directory/settings"
import { newsletterCanSend } from "@/server/newsletter/sign-ups"
import { monthSpend } from "@/server/newsletters/ai-spend"
import { builtBoxLine } from "@/server/newsletters/boxes"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import { readPostSettings } from "@/server/posts/settings"
import { readRealEstateSettings } from "@/server/real-estate/settings"

/** Every setting the eight dashboards' ⋮ menus hold, in one read. */
export type SiteSettings = {
  directory: DirectorySettings
  /** The last letters of each Google key, and whose key search by town uses: the site's own, or one set on the server. */
  keys: { map: string | null; town: string | null; townOwn: boolean; townServer: boolean }
  posts: PostSettings
  realEstate: RealEstateSettings
  people: PeopleSettings
  tracker: TrackerSettings
  newsletters: NewsletterSettings
  words: Record<WordedPage, PageWords>
  /** Who sees each dashboard's public page. */
  pages: Record<DashboardPagePath, PageVisibility>
  /** What the rows need beside the answers. Nothing here is saved from a ⋮. */
  about: {
    siteName: string
    categories: { id: string; name: string; parentId: string | null }[]
    types: { id: string; name: string }[]
    paymentsReady: boolean
    /** The AI providers with a working key. */
    aiKeys: string[]
    spentCents: number
    builtLine: string
    /** False while the site has no email sending, when no sign-up box shows. */
    canSend: boolean
  }
}

export async function readSiteSettings(
  /** The site the admin has open, and the site whose public pages they build: one and the same, except without site addresses. */
  { site, pagesSite, ...install }: { site: { id: string; name: string }; pagesSite: string } & Pick<SiteSettings["about"], "paymentsReady" | "aiKeys">,
  database: CustomShellDb = db
): Promise<SiteSettings> {
  const id = site.id
  const [directory, map, town, sources, posts, realEstate, people, tracker, newsletters, words, overrides, tree, types, spentCents, builtLine, canSend] =
    await Promise.all([
      directorySettingsFor(id, database),
      directoryMapDisplayKeyStatus(id, database),
      directoryGeocodingKeyStatus(id, database),
      directoryGeocodingKeySources(id, database),
      readPostSettings(id, database),
      readRealEstateSettings(id, database),
      readPeopleSettings(id, database),
      readTrackerSettings(id, database),
      readNewsletterSettings(id, database),
      readTypedPageWords(id, database),
      readWorkspacePageOverrides(pagesSite, database),
      database
        .select({ id: categories.id, name: categories.name, parentId: categories.parentId })
        .from(categories)
        .where(eq(categories.workspaceId, id))
        .orderBy(asc(categories.displayOrder), asc(categories.name)),
      listListingTypes(id, database),
      monthSpend(id, database),
      builtBoxLine(id, database),
      newsletterCanSend(id, database),
    ])
  return {
    directory,
    keys: { map, town, townOwn: sources.own, townServer: sources.server },
    posts,
    realEstate,
    people,
    tracker,
    newsletters,
    words,
    pages: Object.fromEntries(DASHBOARD_PAGES.map((path) => [path, pageVisibility(overrides, pageForPath(path)!)])) as SiteSettings["pages"],
    about: {
      siteName: site.name,
      categories: tree,
      types: types.map((type) => ({ id: type.id, name: type.name })),
      ...install,
      spentCents,
      builtLine,
      canSend,
    },
  }
}
