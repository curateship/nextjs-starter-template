import { and, eq, exists, notInArray, or, sql, type SQL } from "drizzle-orm"
import type { PgColumn } from "drizzle-orm/pg-core"

import type { Narrowing, NewsletterPlace, PlaceBlock } from "@/lib/newsletters/block-types"
import type { BlockWindow } from "@/lib/newsletters/windows"
import { writtenPageText, type WrittenPageNode } from "@/lib/pages/written-page-body"
import type { CustomShellDb } from "@/server/db"
import { categories, categoryRelationships } from "@/server/directory/schema"

/**
 * What every content type's filler shares (task newsletters/01, Part 12).
 *
 * A filler builds on the same filters its public pages use, so a draft, a
 * private event, a members-only deal and a hidden address never get into an
 * email. What is left out is left out in the query: taking places away
 * afterwards would hand back fewer than were asked for.
 */

export type SourceContext = {
  /** `url` is where readers find the site, never the address an admin works at. */
  site: { id: string; name: string; url: string }
  database: CustomShellDb
  at: Date
  timeZone: string
  /** The site's own day and clock at `at`: "2026-12-30" and "09:00". */
  today: string
  clock: string
  neighbourhoodCategoryId: string
}

export type Ask = {
  narrow: Narrowing
  /** Null asks for no days: a place picked by hand, a search, a look at an open draft. */
  window: BlockWindow | null
  limit: number
  /** Keys kept out by a right-click, or already in this newsletter. */
  leaveOut?: ReadonlySet<string>
  /** Keys in one of the last sent newsletters (Part 31). */
  used?: ReadonlySet<string>
  /** Only these records, by id. */
  only?: readonly string[]
  /** Only records with these words in their name. */
  words?: string
}

/** What only the AI reads about a place. None of it is kept in an email. */
export type AiNotes = { about: string; featured: boolean }

/** A place as the site says it now. */
export type Found = Omit<NewsletterPlace, "words" | "names" | "typed"> & AiNotes

export type PlaceSource = {
  /** The pages that have to be open to everyone. An email is read by anybody. */
  pages: readonly string[]
  find: (ask: Ask, context: SourceContext) => Promise<Found[]>
  /** Why these can't be shown any more, to finish "First Day Swim …". Asked only about ones `find` no longer gives. */
  gone: (ids: string[], context: SourceContext) => Promise<Map<string, string>>
  /** Where "See all" goes, carrying what the page can show of the narrowing (Part 18). */
  seeAll: (narrow: Narrowing, context: SourceContext) => Promise<string>
}

/** An address of this site made whole, because an email has no site of its own. */
export function wholeAddress(value: string, siteUrl: string): string {
  if (!value) return ""
  try {
    const url = new URL(value, siteUrl)
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : ""
  } catch {
    return ""
  }
}

export const keyOf = (block: PlaceBlock, id: string) => `${block}:${id}`

type FoundInput = { block: PlaceBlock; id: string; name: string; path: string; photo: string } & Partial<Omit<Found, "key" | "id" | "name" | "href" | "photo">>

/** A place with every address whole and everything it wasn't given left empty. */
export function found({ block, path, photo, facts = [], same = [], ...rest }: FoundInput, { site }: SourceContext): Found {
  const key = keyOf(block, rest.id)
  return {
    when: "",
    underDay: "",
    own: "",
    about: "",
    featured: false,
    why: "",
    day: "",
    more: [],
    stamp: "",
    ...rest,
    key,
    href: wholeAddress(path, site.url),
    photo: wholeAddress(photo, site.url),
    facts: facts.filter(Boolean),
    same: [key, ...same],
    calendar: wholeAddress(rest.calendar ?? "", site.url),
  }
}

/** The ids in a set of keys that belong to one block: "events:1" is "1" for events. */
export function idsIn(kind: string, ...sets: (ReadonlySet<string> | undefined)[]): string[] {
  const prefix = `${kind}:`
  return sets.flatMap((set) => [...(set ?? [])].filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)))
}

export const notThese = (column: PgColumn, ids: string[]): SQL | undefined => (ids.length ? notInArray(column, ids) : undefined)

/** Inside a stretch that looks back. A stretch that looks ahead is each filler's own to read. */
export function duringWindow(moment: SQL | PgColumn, window: BlockWindow | null): SQL | undefined {
  if (!window || window.ahead) return undefined
  return and(sql`${moment} >= ${window.from.toISOString()}::timestamptz`, sql`${moment} <= ${window.to.toISOString()}::timestamptz`)
}

export const newSince = (window: BlockWindow | null) => (window && !window.ahead ? `New since ${window.since}` : "")

/** Filed under a category or one of the categories inside it. */
export function filedUnderCategory(contentType: string, contentId: PgColumn, categoryId: string, { site, database }: SourceContext): SQL {
  return exists(
    database
      .select({ one: sql`1` })
      .from(categoryRelationships)
      .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
      .where(
        and(
          eq(categoryRelationships.workspaceId, site.id),
          eq(categoryRelationships.contentType, contentType),
          eq(categoryRelationships.contentId, contentId),
          or(eq(categories.id, categoryId), eq(categories.parentId, categoryId))
        )
      )
  )
}

/** A category's address part, or "" for one that was deleted. */
export async function categorySlug(id: string | undefined, { site, database }: SourceContext): Promise<string> {
  if (!id) return ""
  const [row] = await database
    .select({ slug: categories.slug })
    .from(categories)
    .where(and(eq(categories.workspaceId, site.id), eq(categories.id, id)))
    .limit(1)
  return row?.slug ?? ""
}

/** The answers of `gone`, each id with the first reason that is true of it. */
export function reasons<Row extends { id: string }>(ids: string[], rows: Row[], why: (row: Row) => string): Map<string, string> {
  const byId = new Map(rows.map((row) => [row.id, row]))
  return new Map(ids.map((id) => [id, byId.has(id) ? why(byId.get(id)!) : "was deleted"]))
}

/** The first of a long text, for the AI. A whole page would cost more than it helps. */
const ABOUT_MAX = 1_200
export const aboutText = (...parts: string[]) =>
  parts
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, ABOUT_MAX)

/** The words of a stored page, post or event. All three are the editor's tree, and only its text is read. */
export const bodyText = (body: unknown) => (body && typeof body === "object" ? writtenPageText(body as WrittenPageNode) : "")
