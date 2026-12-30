import { and, asc, desc, eq, gt, ilike, inArray, lt, ne, notInArray, or, sql } from "drizzle-orm"

import {
  cleanCustomValues,
  customSectionsForDisplay,
  type CustomSectionView,
} from "@/lib/directory/custom-fields"
import { listingShareImageVersion } from "@/lib/directory/listing-share-image"
import { searchSnippet, siteSearchPattern, type SiteSearchResult } from "@/lib/pages/site-search"
import { postSummaryOr } from "@/lib/posts/first-sentence"
import { cleanPostDocument, postDocumentListingIds, postDocumentText, type PostDocument } from "@/lib/posts/post-blocks"
import { readCoverShape, type PostContent, type PostCoverShape } from "@/lib/posts/post-content"
import { postsPageName, type PostExtras } from "@/lib/posts/post-settings"
import { MORE_TO_READ_COUNT, MOST_READ_MAX, MOST_READ_MIN, POST_SUGGESTION_LIMIT } from "@/lib/posts/post-sort"
import { readMinutes } from "@/lib/posts/read-time"
import type { SitemapChunkFile, SitemapEntry } from "@/server/app-options"
import { now } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { trackerIsPublic, withJustOpened } from "@/server/city-tracker/public-lists"
import { listCustomSections } from "@/server/directory/custom-sections"
import {
  publicListingCardsByIds,
  type PublicCategoryLink,
  type PublicListingCard,
  type PublicMapPin,
  type PublicSite,
  type VisitorSite,
} from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { sitePostCoverImage, siteTimeZone } from "@/server/directory/settings"
import { categories, categoryRelationships } from "@/server/directory/schema"
import {
  numberedSitemapChunk,
  numberedSitemapFiles,
  type NumberedSitemapSource,
} from "@/server/directory/sitemap"
import { postViewTotals } from "@/server/posts/addresses"
import { readerSiteUrl } from "@/server/posts/own-links"
import {
  newestPostsFirst,
  postCardColumns,
  postCards,
  postsArePublic,
  publishedPostsOnSite,
  siteDayText,
  type PublicPostCard,
} from "@/server/posts/cards"
import { partsInOrder, postMatches, publishedParts } from "@/server/posts/public-lists"
import { postPins, withPostMap, type PostMap } from "@/server/posts/map"
import { postSeries, sitePosts, POST_CONTENT_TYPE } from "@/server/posts/schema"
import { readPostSettings } from "@/server/posts/settings"

/**
 * What a visitor may read of one of a site's posts, and posts in the site's
 * search, sitemap and feed. The lists are in `public-lists.ts`. Every read
 * takes the site from the visited address and selects published posts only,
 * so a draft is missing rather than hidden.
 *
 * **A change waiting for Update never leaves here.** It sits in the same row
 * as the post, so every read below names the columns it wants.
 *
 * The Posts page's own on/off switch is checked by the endpoint before these
 * run, because whether a members-only Posts page is readable depends on who is
 * asking, and these answers are cached for everyone.
 */

/** A link to another post, at the foot of one. */
export type PostLink = { title: string; slug: string }

export type PublicPost = {
  id: string
  title: string
  slug: string
  /** Empty when nobody wrote one. The page never prints the sentence that stands in for it. */
  summary: string
  /** For Google and a shared link: its own, or the summary, or the first sentence. */
  seoTitle: string
  seoDescription: string
  coverImage: string
  coverCredit: string
  coverCreditUrl: string
  coverFocus: { x: number; y: number }
  coverShape: PostCoverShape
  coverVideo: string
  body: PostDocument
  readMinutes: number
  kind: PublicPostCard["kind"]
  /** Every category the post is in, for the links under its title. */
  categories: PublicCategoryLink[]
  customSections: CustomSectionView[]
  publishedAt: Date
  publishedOn: string
  /** "Dec 29, 2026" after an Update that was not a small fix. */
  updatedOn: string | null
  /** The same after "Still right", when that is the newer of the two. */
  checkedOn: string | null
  /** What Google is told: the last Update, or the day it went out. */
  modifiedAt: Date
}

export type PublicPostPage = {
  site: PublicSite
  /** What this site calls its Posts page, for the trail. */
  pageName: string
  /** The post's address for readers, whole, for the share buttons. */
  shareUrl: string
  /** Names the drawn share picture of a post with no photo, so a changed one is fetched again. */
  shareImageVersion: string
  post: PublicPost
  /**
   * The cards the body points at, published listings only. A card whose
   * listing is a draft, deleted, or on another site has no entry here, and the
   * page draws nothing in its place.
   */
  listingCards: PublicListingCard[]
  /** Those places as pins, or null: the extra or the site's map is off, there is no map key, or fewer than two are on the map. */
  map: PostMap | null
  /**
   * Whether this page draws the post's cover, from Settings → Directory →
   * Post pages. The cards that lead here draw it whatever this says.
   */
  showCoverImage: boolean
  /** Which extras the site has on. Each still draws nothing when it has nothing to show. */
  extras: PostExtras
  /** The series it is a published part of. */
  series: { title: string; slug: string; part: number; of: number } | null
  /** The parts before and after in a series, or else the older and the newer post. */
  previous: PostLink | null
  next: PostLink | null
  mostRead: PublicPostCard[]
  /**
   * "More to read" at the foot of the page: exactly `MORE_TO_READ_COUNT`
   * other published posts, or none, so the block is never half empty.
   */
  moreToRead: PublicPostCard[]
}

/** A drawn page before its map key is read, which is what the cache holds. */
export type DrawnPostPage = Omit<PublicPostPage, "map"> & { pins: PublicMapPin[] }

/** The columns a post's page is drawn from, named one by one so the waiting change can't be among them. */
const postPageColumns = {
  id: sitePosts.id,
  title: sitePosts.title,
  slug: sitePosts.slug,
  summary: sitePosts.summary,
  body: sitePosts.body,
  coverImage: sitePosts.coverImage,
  coverCredit: sitePosts.coverCredit,
  coverCreditUrl: sitePosts.coverCreditUrl,
  coverFocusX: sitePosts.coverFocusX,
  coverFocusY: sitePosts.coverFocusY,
  coverShape: sitePosts.coverShape,
  coverVideo: sitePosts.coverVideo,
  cardTitle: sitePosts.cardTitle,
  seoTitle: sitePosts.seoTitle,
  seoDescription: sitePosts.seoDescription,
  kindId: sitePosts.kindId,
  customValues: sitePosts.customValues,
  seriesId: sitePosts.seriesId,
  publishedAt: sitePosts.publishedAt,
  revisedAt: sitePosts.revisedAt,
  checkedAt: sitePosts.checkedAt,
}

/** What a page is drawn from: a published post's own columns, or, for an admin's look, what is typed over them. */
export type PostPageSource = Omit<PostContent, "body"> & {
  id: string
  body: PostDocument
  firstSentence: string
  seriesId: string | null
  publishedAt: Date | null
  revisedAt: Date | null
  checkedAt: Date | null
}

async function readPublicPostUncached(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb
): Promise<DrawnPostPage | null> {
  const [row] = await database
    .select({ ...postPageColumns, firstSentence: sitePosts.firstSentence })
    .from(sitePosts)
    .where(and(publishedPostsOnSite(site.id), eq(sitePosts.slug, slug)))
    .limit(1)
  if (!row) return null
  const filed = await database
    .select({ id: categoryRelationships.categoryId })
    .from(categoryRelationships)
    .where(
      and(
        eq(categoryRelationships.workspaceId, site.id),
        eq(categoryRelationships.contentType, POST_CONTENT_TYPE),
        eq(categoryRelationships.contentId, row.id)
      )
    )
  return drawPostPage(
    site,
    {
      ...row,
      body: cleanPostDocument(row.body),
      coverShape: readCoverShape(row.coverShape),
      customValues: cleanCustomValues(await listCustomSections(site.id, database, "post"), row.customValues),
      categoryIds: filed.map((each) => each.id),
    },
    database
  )
}

/**
 * A post's page from what it says. The public page and the admin's look at a
 * draft are both drawn here, so what he sees before publishing is what readers
 * get after it.
 */
export async function drawPostPage(
  site: VisitorSite,
  source: PostPageSource,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<DrawnPostPage> {
  const publishedAt = source.publishedAt ?? at
  const [categoryRows, directoryVisibility, showCover, settings, timeZone, sections, readerUrl, [card]] = await Promise.all([
    source.categoryIds.length
      ? database
          .select({ name: categories.name, slug: categories.slug })
          .from(categories)
          .where(and(eq(categories.workspaceId, site.id), inArray(categories.id, source.categoryIds)))
          .orderBy(asc(categories.name))
      : [],
    readPageVisibility(site.id, "/directory", database),
    sitePostCoverImage(site.id, database),
    readPostSettings(site.id, database),
    siteTimeZone(site.id, database),
    listCustomSections(site.id, database, "post"),
    readerSiteUrl(site.id, database),
    postCards(site.id, [{ ...source, readMinutes: readMinutes(source.body) }], database, at),
  ])

  // A card links to the listing's page, so while the directory is not open to
  // everyone the cards are left out rather than pointing at a closed door.
  const [listingCards, around, mostRead, moreToRead] = await Promise.all([
    directoryVisibility === "everyone"
      ? publicListingCardsByIds(site.id, postDocumentListingIds(source.body), database).then(async (cards) =>
          withJustOpened(site.id, cards, await trackerIsPublic(site.id, database), database)
        )
      : [],
    postsAround(site.id, { ...source, publishedAt }, database),
    settings.extras.mostRead ? mostReadPosts(site.id, source.id, database, at) : [],
    morePostsToRead(site.id, source.id, source.categoryIds, database),
  ])

  const pins = settings.extras.map ? await postPins(site.id, listingCards, database) : []

  const updated = source.revisedAt && source.revisedAt > publishedAt ? source.revisedAt : null
  const checked = source.checkedAt && source.checkedAt > (updated ?? publishedAt) ? source.checkedAt : null
  return {
    site: { name: site.name, url: site.url },
    pageName: postsPageName(settings),
    shareUrl: `${readerUrl}/posts/${source.slug}`,
    shareImageVersion: listingShareImageVersion(postShareInput(site, { ...source, updatedAt: updated ?? publishedAt })),
    post: {
      id: source.id,
      title: source.title,
      slug: source.slug,
      summary: source.summary,
      seoTitle: source.seoTitle || source.title,
      seoDescription: source.seoDescription || postSummaryOr(source.summary, source.firstSentence),
      coverImage: source.coverImage,
      coverCredit: source.coverCredit,
      coverCreditUrl: source.coverCreditUrl,
      coverFocus: { x: source.coverFocusX, y: source.coverFocusY },
      coverShape: source.coverShape,
      coverVideo: source.coverVideo,
      body: source.body,
      readMinutes: readMinutes(source.body),
      kind: card?.kind ?? null,
      categories: categoryRows,
      customSections: customSectionsForDisplay(sections, source.customValues),
      publishedAt,
      publishedOn: siteDayText(timeZone, publishedAt),
      updatedOn: updated ? siteDayText(timeZone, updated) : null,
      checkedOn: checked ? siteDayText(timeZone, checked) : null,
      modifiedAt: updated ?? publishedAt,
    },
    listingCards,
    pins,
    showCoverImage: showCover,
    extras: settings.extras,
    ...around,
    mostRead,
    moreToRead,
  }
}

/**
 * What is before and after a post: the parts of its series, or else the older
 * and the newer post by published date. A series counts its published parts,
 * and the post itself, so a draft being looked at has its place too.
 */
async function postsAround(
  siteId: string,
  post: { id: string; seriesId: string | null; publishedAt: Date },
  database: CustomShellDb
): Promise<Pick<PublicPostPage, "series" | "previous" | "next">> {
  const link = { title: sitePosts.title, slug: sitePosts.slug }
  if (post.seriesId) {
    const [[series], parts] = await Promise.all([
      database
        .select({ title: postSeries.title, slug: postSeries.slug })
        .from(postSeries)
        .where(and(eq(postSeries.id, post.seriesId), eq(postSeries.workspaceId, siteId)))
        .limit(1),
      database
        .select({ id: sitePosts.id, ...link })
        .from(sitePosts)
        .where(
          or(
            publishedParts(siteId, post.seriesId),
            and(eq(sitePosts.workspaceId, siteId), eq(sitePosts.seriesId, post.seriesId), eq(sitePosts.id, post.id))
          )
        )
        .orderBy(...partsInOrder),
    ])
    const place = parts.findIndex((part) => part.id === post.id)
    if (series && place >= 0) {
      const at = (index: number): PostLink | null => {
        const part = parts[index]
        return part ? { title: part.title, slug: part.slug } : null
      }
      return {
        series: { ...series, part: place + 1, of: parts.length },
        previous: at(place - 1),
        next: at(place + 1),
      }
    }
  }
  const others = and(publishedPostsOnSite(siteId), ne(sitePosts.id, post.id))
  const [[older], [newer]] = await Promise.all([
    database
      .select(link)
      .from(sitePosts)
      .where(
        and(
          others,
          or(
            lt(sitePosts.publishedAt, post.publishedAt),
            and(eq(sitePosts.publishedAt, post.publishedAt), gt(sitePosts.id, post.id))
          )
        )
      )
      .orderBy(...newestPostsFirst)
      .limit(1),
    database
      .select(link)
      .from(sitePosts)
      .where(
        and(
          others,
          or(
            gt(sitePosts.publishedAt, post.publishedAt),
            and(eq(sitePosts.publishedAt, post.publishedAt), lt(sitePosts.id, post.id))
          )
        )
      )
      .orderBy(asc(sitePosts.publishedAt), desc(sitePosts.id))
      .limit(1),
  ])
  return { series: null, previous: older ?? null, next: newer ?? null }
}

/** The posts opened most in the last 7 days, without the one being read. Fewer than three is none. */
async function mostReadPosts(
  siteId: string,
  postId: string,
  database: CustomShellDb,
  at: Date
): Promise<PublicPostCard[]> {
  const week = postViewTotals(siteId, 7, database, at)
  const rows = await database
    .select(postCardColumns)
    .from(sitePosts)
    .innerJoin(week, eq(week.postId, sitePosts.id))
    .where(and(publishedPostsOnSite(siteId), ne(sitePosts.id, postId), gt(week.views, 0)))
    .orderBy(desc(week.views), ...newestPostsFirst)
    .limit(MOST_READ_MAX)
  return rows.length < MOST_READ_MIN ? [] : postCards(siteId, rows, database, at)
}

/**
 * The posts under a post: other published posts that share a category with
 * it, newest first, topped up with the site's newest posts when its categories
 * hold too few. A post in no category is all top-up.
 *
 * Exactly `MORE_TO_READ_COUNT` or nothing. A site with only a post or two
 * more would otherwise put one lonely card under every article.
 *
 * Read inside the post page's cached answer, so it costs nothing extra on a
 * repeat visit. Saving any post clears that cache for the site, so a newly
 * published post can appear here on the next read.
 */
async function morePostsToRead(
  siteId: string,
  postId: string,
  categoryIds: string[],
  database: CustomShellDb
): Promise<PublicPostCard[]> {
  const sharingACategory = database
    .select({ id: categoryRelationships.contentId })
    .from(categoryRelationships)
    .where(
      and(
        eq(categoryRelationships.workspaceId, siteId),
        eq(categoryRelationships.contentType, POST_CONTENT_TYPE),
        categoryIds.length ? inArray(categoryRelationships.categoryId, categoryIds) : sql`false`
      )
    )
  const otherPosts = and(publishedPostsOnSite(siteId), ne(sitePosts.id, postId))

  const matched = await database
    .select(postCardColumns)
    .from(sitePosts)
    .where(and(otherPosts, inArray(sitePosts.id, sharingACategory)))
    .orderBy(...newestPostsFirst)
    .limit(MORE_TO_READ_COUNT)
  const topUp =
    matched.length < MORE_TO_READ_COUNT
      ? await database
          .select(postCardColumns)
          .from(sitePosts)
          .where(
            and(
              otherPosts,
              matched.length
                ? notInArray(
                    sitePosts.id,
                    matched.map((each) => each.id)
                  )
                : undefined
            )
          )
          .orderBy(...newestPostsFirst)
          .limit(MORE_TO_READ_COUNT - matched.length)
      : []

  const rows = [...matched, ...topUp]
  if (rows.length < MORE_TO_READ_COUNT) return []
  return postCards(siteId, rows, database)
}

/** What the drawn share picture says: the post's title, under the site's name for a post. */
function postShareInput(site: VisitorSite, post: { title: string; updatedAt: Date }) {
  return {
    title: post.title,
    kicker: "Post",
    siteName: site.name,
    accentColor: site.accentColor ?? "",
    updatedAt: post.updatedAt,
  }
}

/**
 * The drawn share picture of a published post, or null. Read by the picture's
 * own address, which a link preview fetches without signing in, so there is
 * none while the Posts page is not open to everyone.
 */
export async function postShareInputFor(site: VisitorSite, slug: string, database: CustomShellDb) {
  if (!(await postsArePublic(site.id, database))) return null
  const [row] = await database
    .select({ title: sitePosts.title, publishedAt: sitePosts.publishedAt, revisedAt: sitePosts.revisedAt })
    .from(sitePosts)
    .where(and(publishedPostsOnSite(site.id), eq(sitePosts.slug, slug)))
    .limit(1)
  if (!row?.publishedAt) return null
  const updated = row.revisedAt && row.revisedAt > row.publishedAt ? row.revisedAt : row.publishedAt
  return postShareInput(site, { title: row.title, updatedAt: updated })
}

/** One published post by its address, or null. */
export async function readPublicPost(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb = db
): Promise<PublicPostPage | null> {
  const page = await cachedPublicDirectoryRead(
    site.id,
    "post",
    { site: { name: site.name, url: site.url, accentColor: site.accentColor }, slug },
    () => readPublicPostUncached(site, slug, database)
  )
  return page && withPostMap(site.id, page, database)
}

/** Published posts for the shell's whole-site search. */
export async function postSearchResults(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db
): Promise<SiteSearchResult[]> {
  const query = rawQuery.trim()
  if (!query || limit < 1) return []
  if (!(await postsArePublic(siteId, database))) return []

  const pattern = siteSearchPattern(query)
  const [rows, series] = await Promise.all([
    database
      .select({
        title: sitePosts.title,
        slug: sitePosts.slug,
        summary: sitePosts.summary,
        body: sitePosts.body,
      })
      .from(sitePosts)
      .where(and(publishedPostsOnSite(siteId), postMatches(query)))
      .orderBy(desc(ilike(sitePosts.title, pattern)), asc(sitePosts.title), asc(sitePosts.id))
      .limit(limit),
    database
      .selectDistinct({ title: postSeries.title, slug: postSeries.slug, intro: postSeries.intro })
      .from(postSeries)
      .innerJoin(sitePosts, and(eq(sitePosts.seriesId, postSeries.id), publishedPostsOnSite(siteId)))
      .where(
        and(
          eq(postSeries.workspaceId, siteId),
          or(ilike(postSeries.title, pattern), ilike(postSeries.intro, pattern))
        )
      )
      .orderBy(asc(postSeries.title), asc(postSeries.slug))
      .limit(limit),
  ])

  return [
    ...series.map((row) => ({
      type: "Series",
      title: row.title,
      snippet: searchSnippet(row.intro, query),
      path: `/posts/series/${row.slug}`,
    })),
    ...rows.map((row) => ({
      type: "Post",
      title: row.title,
      snippet: searchSnippet(row.summary.trim() || postDocumentText(cleanPostDocument(row.body)), query),
      path: `/posts/${row.slug}`,
    })),
  ].slice(0, limit)
}

/** One post the directory's search box offers as somebody types. */
export type PostSuggestion = { title: string; slug: string }

/** Up to three published posts by title or summary, and none while the Posts page is not open to everyone. */
export async function postSuggestions(
  siteId: string,
  rawQuery: string,
  database: CustomShellDb = db
): Promise<PostSuggestion[]> {
  const query = rawQuery.trim()
  if (!query || !(await postsArePublic(siteId, database))) return []
  const pattern = siteSearchPattern(query)
  return database
    .select({ title: sitePosts.title, slug: sitePosts.slug })
    .from(sitePosts)
    .where(and(publishedPostsOnSite(siteId), or(ilike(sitePosts.title, pattern), ilike(sitePosts.summary, pattern))))
    .orderBy(desc(ilike(sitePosts.title, pattern)), ...newestPostsFirst)
    .limit(POST_SUGGESTION_LIMIT)
}

/**
 * The posts in the sitemap: every published post, and none while the Posts
 * page is not open to everyone. Numbered oldest first, so a new post lands in
 * the last file and moves nothing.
 */
async function postSitemapSource(
  siteId: string,
  database: CustomShellDb
): Promise<{ source: NumberedSitemapSource; open: boolean }> {
  const open = await postsArePublic(siteId, database)
  const source: NumberedSitemapSource = {
    table: sitePosts,
    where: open ? publishedPostsOnSite(siteId) : sql`false`,
    order: [sitePosts.createdAt, sitePosts.id],
    slug: sitePosts.slug,
    // The date readers are told, not the last save: a switch flipped or a
    // change still waiting is nothing new for a search engine to read.
    updatedAt: sql<Date>`coalesce(${sitePosts.revisedAt}, ${sitePosts.publishedAt})`.mapWith(sitePosts.publishedAt),
    folder: "/post-sitemaps",
    pagePath: (slug) => `/posts/${slug}`,
  }
  return { source, open }
}

/**
 * The numbered files this site's posts come in, for the sitemap index. None
 * when there are no posts to list. Held by the public-page cache, which saving
 * a post clears.
 */
export async function postSitemapFiles(
  siteId: string,
  database: CustomShellDb = db
): Promise<readonly SitemapChunkFile[]> {
  const { source, open } = await postSitemapSource(siteId, database)
  return cachedPublicDirectoryRead(siteId, "post-sitemap-files", { open }, () =>
    numberedSitemapFiles(source, database)
  )
}

/**
 * One numbered file's post addresses, or `null` when that file does not exist.
 * File zero always exists, and is empty on a site with none to list.
 */
export async function postSitemapFile(
  siteId: string,
  chunk: number,
  database: CustomShellDb = db
): Promise<readonly SitemapEntry[] | null> {
  const { source, open } = await postSitemapSource(siteId, database)
  return cachedPublicDirectoryRead(
    siteId,
    "post-sitemap-file",
    { chunk, open },
    () => numberedSitemapChunk(source, chunk, database)
  )
}

/** The newest published posts with their first category, for the feed. */
export async function newestPostsForFeed(
  siteId: string,
  limit: number,
  database: CustomShellDb = db
): Promise<PublicPostCard[]> {
  if (!(await postsArePublic(siteId, database))) return []
  const rows = await database
    // The feed is read outside the site, where a post goes by its full title.
    .select({ ...postCardColumns, cardTitle: sql<string>`''` })
    .from(sitePosts)
    .where(publishedPostsOnSite(siteId))
    .orderBy(...newestPostsFirst)
    .limit(limit)
  return postCards(siteId, rows, database)
}
