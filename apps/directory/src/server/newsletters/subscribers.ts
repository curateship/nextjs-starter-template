import { and, arrayContains, asc, desc, eq, gte, ilike, inArray, isNotNull, or, sql } from "drizzle-orm"

import { CSV_IMPORT_SOURCE } from "@/lib/contacts/contact-csv"
import type { ContactSegmentStatus } from "@/lib/contacts/contact-segments"
import type { SubscriberSortColumn } from "@/lib/newsletters/dashboard-search"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { NEWSLETTER_TAG } from "@/lib/newsletters/settings"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { newsletterSignUps } from "@/server/newsletter/schema"
import { upsertWorkspaceContact } from "@/server/people/contacts"
import { customShellContacts } from "@/server/schema"

/**
 * The Subscribers row (task newsletters/01, Parts 7 and 8): the site's CRM
 * contacts with the tag "Newsletter". It is the CRM's own list seen through one
 * tag, never a second list, so one person is one person.
 */

const C = customShellContacts
const S = newsletterSignUps

const onTheList = (workspaceId: string) => and(eq(C.workspaceId, workspaceId), arrayContains(C.tags, [NEWSLETTER_TAG]))

/** Their newest confirmed sign-up. The contact's own source is where they first came from, which may be long before. */
const signUp = (column: "source" | "confirmed_at") =>
  sql`(select ${sql.raw(`up."${column}"`)} from ${S} up where up.workspace_id = ${C.workspaceId} and up.email = lower(${C.email}) and up.confirmed_at is not null order by up.confirmed_at desc limit 1)`

const joinedAt = sql<Date>`coalesce(${signUp("confirmed_at")}, ${C.createdAt})`.mapWith(C.createdAt)

/** "CSV import" is said the way the Import button says it. */
function whereTheyJoined(source: string | null): string {
  if (!source) return "Added by hand"
  return source === CSV_IMPORT_SOURCE ? "Import" : source
}

export async function listSubscribers(
  workspaceId: string,
  options: { words?: string; sort: SubscriberSortColumn; direction: "asc" | "desc"; limit: number; offset: number },
  database: CustomShellDb = db
) {
  const pattern = options.words ? siteSearchPattern(options.words) : ""
  const where = and(onTheList(workspaceId), pattern ? or(ilike(C.email, pattern), ilike(sql`concat_ws(' ', ${C.firstName}, ${C.lastName})`, pattern)) : undefined)
  const order = options.direction === "asc" ? asc : desc
  const name = sql`nullif(lower(concat_ws(' ', nullif(${C.firstName}, ''), nullif(${C.lastName}, ''))), '')`
  const source = sql<string | null>`coalesce(nullif(${signUp("source")}, ''), nullif(${C.source}, ''))`
  const by = {
    email: [sql`lower(${C.email})`],
    // Somebody with no name is last, whichever way the names go.
    name: [sql`${name} is null`, order(name)],
    status: [C.status],
    from: [sql`lower(coalesce(${source}, 'Added by hand'))`],
    joined: [joinedAt],
  }[options.sort]
  const [rows, [counted]] = await Promise.all([
    database
      .select({
        id: C.id,
        email: C.email,
        firstName: C.firstName,
        lastName: C.lastName,
        status: C.status,
        tags: C.tags,
        source,
        joinedAt,
      })
      .from(C)
      .where(where)
      .orderBy(...(options.sort === "name" ? by : by.map((column) => order(column))), asc(C.id))
      .limit(options.limit)
      .offset(options.offset),
    database.select({ total: sql<number>`count(*)::int` }).from(C).where(where),
  ])
  return {
    rows: rows.map(({ firstName, lastName, status, source, ...row }) => ({
      ...row,
      firstName: firstName ?? "",
      lastName: lastName ?? "",
      name: [firstName, lastName].filter(Boolean).join(" "),
      status: status as ContactSegmentStatus,
      joinedFrom: whereTheyJoined(source),
    })),
    total: counted?.total ?? 0,
  }
}

export type SubscriberRow = Awaited<ReturnType<typeof listSubscribers>>["rows"][number]

export const countSubscribers = (workspaceId: string, database: CustomShellDb = db): Promise<number> => database.$count(C, onTheList(workspaceId))

/** Added by hand here. Somebody the CRM knows already keeps the tags they have. */
export async function addSubscriber(
  workspaceId: string,
  input: { email: string; firstName?: string | null; lastName?: string | null; tags?: string[]; status?: ContactSegmentStatus },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  return database.transaction(async (tx) => {
    const [known] = await tx
      .select({ tags: C.tags })
      .from(C)
      .where(and(eq(C.workspaceId, workspaceId), sql`lower(${C.email}) = ${input.email.trim().toLowerCase()}`))
      .for("update")
    const tags = [...new Set([...(known?.tags ?? []), ...(input.tags ?? [])])]
    const { id } = await upsertWorkspaceContact(workspaceId, { ...input, tags, source: "Added by hand" }, tx)
    return { id }
  })
}

/** Takes the tag off. They stay in the CRM, with the status they have. */
export async function takeOffNewsletter(workspaceId: string, contactIds: string[], database: CustomShellDb = db): Promise<void> {
  if (!contactIds.length) return
  await database
    .update(C)
    .set({ tags: sql`array_remove(${C.tags}, ${NEWSLETTER_TAG})`, updatedAt: now() })
    .where(and(eq(C.workspaceId, workspaceId), inArray(C.id, contactIds)))
}

const MONTH_MS = 30 * 24 * 60 * 60 * 1000

/** Confirmed sign-ups for each box, the busiest first. One person who signed up twice in a box is counted once. */
export async function signUpsByBox(workspaceId: string, database: CustomShellDb = db, at: Date = now()) {
  const from = new Date(at.getTime() - MONTH_MS)
  const people = sql<number>`count(distinct ${S.email})::int`
  return database
    .select({
      box: S.source,
      month: sql<number>`(count(distinct ${S.email}) filter (where ${gte(S.confirmedAt, from)}))::int`,
      all: people,
    })
    .from(S)
    .where(and(eq(S.workspaceId, workspaceId), isNotNull(S.confirmedAt)))
    .groupBy(S.source)
    .orderBy(desc(people), asc(S.source))
    .limit(12)
}
