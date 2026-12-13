import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import type { ContactSegmentStatus } from "@/lib/contacts/contact-segments"
import type { ContactSortColumn } from "@/lib/contacts/contact-sort"
import { CSV_IMPORT_SOURCE } from "@/lib/contacts/contact-csv"
import { importedDate } from "@/lib/contacts/csv-date"
import {
  contactFilterConditions,
  type ContactListFilter,
} from "@/server/people/contact-segments"
import { db, type CustomShellDb } from "@/server/db"
import {
  customShellContacts,
  customShellDeliveries,
  type CustomShellContact,
} from "@/server/schema"
import { now, uuid } from "@/server/auth/security"

/** Tidies a tag list: trimmed, no blanks, no repeats, and capped. */
function cleanTags(tags: string[]): string[] {
  const seen = new Set<string>()
  for (const tag of tags) {
    const trimmed = tag.trim().slice(0, 100)
    if (trimmed) seen.add(trimmed)
    if (seen.size >= 25) break
  }
  return [...seen]
}

export async function listWorkspaceContacts(
  workspaceId: string,
  /**
   * The search box and the filter rules, plus how to order and page them. The
   * filters are written in exactly the same rules a segment is, so the list you
   * filtered down to and a segment you save from it cannot mean two different
   * things — see `contactFilterConditions`.
   */
  options: ContactListFilter & {
    sort?: ContactSortColumn
    direction?: "asc" | "desc"
    limit?: number
    offset?: number
    /**
     * Only these contacts: the CRM People tab's All pill works out its own
     * order across contacts and leads, then fills its contact rows in here
     * (`src/server/crm/people.ts`).
     */
    onlyIds?: string[]
  } = {},
  database: CustomShellDb = db
) {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const filtered = await contactFilterConditions(workspaceId, options, database)
  const where = options.onlyIds
    ? and(filtered, inArray(customShellContacts.id, options.onlyIds))
    : filtered

  // When each person was last sent anything, worked out once for the whole
  // workspace and joined on. One grouped pass over `deliveries`, not a little
  // subquery per row — a row-at-a-time version costs one lookup per contact on
  // screen, on a database that is not on this machine.
  //
  // The count beside it deliberately does not join: how many people match the
  // filters has nothing to do with what was sent to them.
  //
  // The same pass counts the row's "Opened 2 of 3": see `deliveryCounts`.
  const lastEmailed = database
    .select({
      contactId: customShellDeliveries.contactId,
      // `mapWith` is what turns the driver's raw timestamp back into a Date.
      // A hand-written expression gets none of the column's own conversion, so
      // without it this arrives as a string and every caller that treats it as
      // a date throws — which is exactly what happens next, in the API layer.
      at: sql<Date | null>`max(${customShellDeliveries.createdAt})`
        .mapWith(customShellDeliveries.createdAt)
        .as("last_emailed_at"),
      ...deliveryCounts(),
    })
    .from(customShellDeliveries)
    .where(eq(customShellDeliveries.workspaceId, workspaceId))
    .groupBy(customShellDeliveries.contactId)
    .as("last_emailed")

  /**
   * Ordered here rather than in the browser, because the page only ever holds
   * one page of contacts — sorting what has already arrived would only shuffle
   * those rows and leave the rest of the list where it was.
   *
   * "Last emailed" is the one column that is not a column, so it is its own
   * branch rather than an entry in the map below.
   *
   * Never emailed sorts with the oldest, both ways round: somebody who has
   * never been sent anything is the most stale person on the list, so they
   * belong at the same end as the longest-ago date — first when the oldest are
   * first, last when the newest are. Postgres does the opposite by default
   * (nulls last ascending, first descending), so both directions say where the
   * nulls go rather than leaving it to a default that reads as a bug.
   */
  const ascending = options.direction === "asc"
  const orderBy =
    options.sort === "emailed"
      ? ascending
        ? sql`${lastEmailed.at} asc nulls first`
        : sql`${lastEmailed.at} desc nulls last`
      : (ascending ? asc : desc)(
          {
            email: customShellContacts.email,
            name: customShellContacts.firstName,
            status: customShellContacts.status,
            created: customShellContacts.createdAt,
          }[options.sort ?? "created"]
        )

  const [rows, [countRow]] = await Promise.all([
    database
      .select({
        contact: customShellContacts,
        lastEmailedAt: lastEmailed.at,
        emailsSent: lastEmailed.sent,
        emailsOpened: lastEmailed.opened,
      })
      .from(customShellContacts)
      // Left, not inner: somebody who has never been emailed is still on the
      // list, with nothing in this column.
      .leftJoin(lastEmailed, eq(lastEmailed.contactId, customShellContacts.id))
      .where(where)
      // The id breaks ties, so a page boundary cannot land mid-tie and show
      // the same person twice or skip one entirely.
      .orderBy(orderBy, asc(customShellContacts.id))
      .limit(limit)
      .offset(offset),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(customShellContacts)
      .where(where),
  ])

  return {
    contacts: rows.map((row) => ({
      ...row.contact,
      lastEmailedAt: row.lastEmailedAt,
      // Null for somebody with no sends at all, whom the left join found nothing for.
      emailsSent: row.emailsSent ?? 0,
      emailsOpened: row.emailsOpened ?? 0,
    })),
    total: countRow?.total ?? 0,
  }
}

/**
 * How many emails somebody was sent and how many of those they opened, as
 * columns of a query grouped by contact over `deliveries`.
 *
 * A send that failed before it was handed over never reached them, so it is
 * not counted. A click counts as an open: an open is a hidden picture, which a
 * mail client that blocks pictures never loads, and nobody clicks a link in
 * an email they did not open. Newsletter sends only, the same table "Last
 * emailed" reads.
 */
function deliveryCounts() {
  return {
    sent: sql<number>`(count(*) filter (where ${customShellDeliveries.status} <> 'failed'))::int`.as(
      "emails_sent"
    ),
    opened: sql<number>`(count(*) filter (where ${customShellDeliveries.status} <> 'failed' and (${customShellDeliveries.openedAt} is not null or ${customShellDeliveries.clickedAt} is not null)))::int`.as(
      "emails_opened"
    ),
  }
}

/** One person's "Opened 2 of 3", for the open contact's panel. */
export async function countContactEmails(
  workspaceId: string,
  contactId: string,
  database: CustomShellDb = db
): Promise<{ sent: number; opened: number }> {
  const [row] = await database
    .select(deliveryCounts())
    .from(customShellDeliveries)
    .where(
      and(
        eq(customShellDeliveries.workspaceId, workspaceId),
        eq(customShellDeliveries.contactId, contactId)
      )
    )
  return { sent: row?.sent ?? 0, opened: row?.opened ?? 0 }
}

/** One contact, or null when it is not this workspace's to look at. */
export async function getWorkspaceContact(
  workspaceId: string,
  contactId: string,
  database: CustomShellDb = db
): Promise<CustomShellContact | null> {
  const [row] = await database
    .select()
    .from(customShellContacts)
    .where(
      and(
        eq(customShellContacts.workspaceId, workspaceId),
        eq(customShellContacts.id, contactId)
      )
    )
    .limit(1)
  return row ?? null
}

/** Every tag in use in this workspace, so the picker can offer real ones. */
export async function listWorkspaceTags(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ tag: sql<string>`distinct unnest(${customShellContacts.tags})` })
    .from(customShellContacts)
    .where(eq(customShellContacts.workspaceId, workspaceId))
  return rows.map((row) => row.tag).sort((a, b) => a.localeCompare(b))
}

/**
 * Adds somebody, or updates them if that address is already on the list.
 *
 * Matching is case-insensitive and handled by the unique index, so two people
 * signing up as Ada@x.dev and ada@x.dev end up as one contact rather than two
 * who each get their own copy of every newsletter.
 */
export async function upsertWorkspaceContact(
  workspaceId: string,
  input: {
    email: string
    firstName?: string | null
    lastName?: string | null
    tags?: string[]
    source?: string | null
    /**
     * Only ever sent by New contact, where somebody picked it.
     * Left out means "do not touch it" on an existing contact and "on the
     * list" on a new one, so every other caller keeps behaving as before.
     */
    status?: ContactSegmentStatus
  },
  database: CustomShellDb = db
): Promise<CustomShellContact> {
  const email = input.email.trim().toLowerCase()
  if (!email) throw new Error("EMAIL_REQUIRED")

  const [existing] = await database
    .select()
    .from(customShellContacts)
    .where(
      and(
        eq(customShellContacts.workspaceId, workspaceId),
        sql`lower(${customShellContacts.email}) = ${email}`
      )
    )
    .limit(1)

  const timestamp = now()
  if (existing) {
    const [updated] = await database
      .update(customShellContacts)
      .set({
        firstName: input.firstName ?? existing.firstName,
        lastName: input.lastName ?? existing.lastName,
        tags: input.tags ? cleanTags(input.tags) : existing.tags,
        status: input.status ?? existing.status,
        // The date is the opt-out's own, so it is set when the new status is
        // "opted out" and cleared when it is anything else. Leaving a stale
        // date on somebody who was put back would say they opted out on a day
        // they did not.
        unsubscribedAt: input.status
          ? input.status === "unsubscribed"
            ? (existing.unsubscribedAt ?? timestamp)
            : null
          : existing.unsubscribedAt,
        updatedAt: timestamp,
      })
      .where(eq(customShellContacts.id, existing.id))
      .returning()
    if (!updated) throw new Error("SAVE_FAILED")
    return updated
  }

  const [created] = await database
    .insert(customShellContacts)
    .values({
      id: uuid(),
      workspaceId,
      email,
      firstName: input.firstName ?? null,
      lastName: input.lastName ?? null,
      tags: cleanTags(input.tags ?? []),
      source: input.source ?? null,
      status: input.status ?? "subscribed",
      unsubscribedAt: input.status === "unsubscribed" ? timestamp : null,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()

  if (!created) throw new Error("SAVE_FAILED")
  return created
}

/**
 * Sets the status of one or more contacts by hand.
 *
 * All five are allowed, including the two Resend reports. Hiding a bounce
 * behind a read-only field does not make the address work, and an admin who
 * knows a bounce was a full mailbox on one bad afternoon needs a way to say so.
 * What it does not do is pretend: the next bounce writes the status straight
 * back.
 */
export async function setContactStatus(
  workspaceId: string,
  contactIds: string[],
  status: ContactSegmentStatus,
  database: CustomShellDb = db
) {
  if (contactIds.length === 0) return 0
  const timestamp = now()
  const updated = await database
    .update(customShellContacts)
    .set({
      status,
      unsubscribedAt: status === "unsubscribed" ? timestamp : null,
      updatedAt: timestamp,
    })
    .where(
      and(
        eq(customShellContacts.workspaceId, workspaceId),
        inArray(customShellContacts.id, contactIds)
      )
    )
    .returning({ id: customShellContacts.id })
  return updated.length
}

/**
 * Replaces one contact's tags, found by id rather than by address, so a
 * contact deleted in another tab is refused instead of being added again.
 */
export async function setWorkspaceContactTags(
  workspaceId: string,
  contactId: string,
  tags: string[],
  database: CustomShellDb = db
): Promise<void> {
  const updated = await database
    .update(customShellContacts)
    .set({ tags: cleanTags(tags), updatedAt: now() })
    .where(
      and(
        eq(customShellContacts.workspaceId, workspaceId),
        eq(customShellContacts.id, contactId)
      )
    )
    .returning({ id: customShellContacts.id })
  if (updated.length === 0) throw new Error("CONTACT_NOT_FOUND")
}

export type ContactImportRow = {
  email: string
  firstName?: string | null
  lastName?: string | null
  tags?: string[]
  /**
   * The day the file says they were added (13 Dec 2026). It becomes the
   * list's Added date in place of the day of the import.
   */
  addedAt?: Date | null
}

/**
 * Adds a batch of rows from a CSV file, and updates the people already on
 * the list (Tyler, 20 Oct 2026: "Build CSV import now").
 *
 * - **New addresses** are added on the list, with "CSV import" as where they
 *   came from. Each is dated the file's date when it gives one, and now when
 *   it does not.
 * - **Addresses already here** keep their status. Somebody who opted out
 *   stays opted out: putting them back because their address was in a file is
 *   exactly what an unsubscribe link promises will not happen. Their tags gain
 *   the file's, and a name or a date added in the file replaces theirs.
 * - **The same address twice in one batch** is one person, the later row's
 *   name and date winning and both rows' tags kept.
 *
 * Matching is case-insensitive, like the unique index. The browser sends the
 * file in batches, so one batch is one request and each is complete on its own.
 */
export async function importWorkspaceContacts(
  workspaceId: string,
  rows: ContactImportRow[],
  database: CustomShellDb = db
): Promise<{ added: number; updated: number; unchanged: number }> {
  const byEmail = new Map<string, ContactImportRow & { email: string }>()
  for (const row of rows) {
    const email = row.email.trim().toLowerCase()
    if (!email) continue
    const earlier = byEmail.get(email)
    byEmail.set(email, {
      email,
      firstName: row.firstName?.trim() || earlier?.firstName || null,
      lastName: row.lastName?.trim() || earlier?.lastName || null,
      tags: [...(earlier?.tags ?? []), ...(row.tags ?? [])],
      addedAt: row.addedAt ?? earlier?.addedAt ?? null,
    })
  }
  if (byEmail.size === 0) return { added: 0, updated: 0, unchanged: 0 }

  const existing = await database
    .select()
    .from(customShellContacts)
    .where(
      and(
        eq(customShellContacts.workspaceId, workspaceId),
        inArray(sql`lower(${customShellContacts.email})`, [...byEmail.keys()])
      )
    )
  const found = new Map(existing.map((row) => [row.email.trim().toLowerCase(), row]))

  const timestamp = now()
  const missing: (typeof customShellContacts.$inferInsert)[] = []
  let updated = 0
  let unchanged = 0

  for (const row of byEmail.values()) {
    const current = found.get(row.email)
    const addedAt = importedDate(row.addedAt, timestamp)
    if (!current) {
      missing.push({
        id: uuid(),
        workspaceId,
        email: row.email,
        firstName: row.firstName ?? null,
        lastName: row.lastName ?? null,
        tags: cleanTags(row.tags ?? []),
        source: CSV_IMPORT_SOURCE,
        status: "subscribed",
        createdAt: addedAt ?? timestamp,
        updatedAt: timestamp,
      })
      continue
    }
    const firstName = row.firstName ? row.firstName : current.firstName
    const lastName = row.lastName ? row.lastName : current.lastName
    const tags = cleanTags([...current.tags, ...(row.tags ?? [])])
    const createdAt = addedAt ?? current.createdAt
    const same =
      firstName === current.firstName &&
      lastName === current.lastName &&
      tags.length === current.tags.length &&
      createdAt.getTime() === current.createdAt.getTime()
    if (same) {
      unchanged += 1
      continue
    }
    await database
      .update(customShellContacts)
      .set({ firstName, lastName, tags, createdAt, updatedAt: timestamp })
      .where(eq(customShellContacts.id, current.id))
    updated += 1
  }

  let added = 0
  if (missing.length) {
    const inserted = await database
      .insert(customShellContacts)
      .values(missing)
      // Somebody added in another tab a moment ago: they are on the list
      // either way, so the row is left alone rather than failing the batch.
      .onConflictDoNothing()
      .returning({ id: customShellContacts.id })
    added = inserted.length
    unchanged += missing.length - inserted.length
  }

  return { added, updated, unchanged }
}

/**
 * Sets the status of everybody the list's filters match, the way
 * `deleteWorkspaceContactsMatching` deletes them: by the condition the list is
 * drawn from, never a list of ids gathered earlier.
 */
export async function setContactStatusMatching(
  workspaceId: string,
  filter: ContactListFilter,
  status: ContactSegmentStatus,
  database: CustomShellDb = db
) {
  const timestamp = now()
  const updated = await database
    .update(customShellContacts)
    .set({
      status,
      unsubscribedAt: status === "unsubscribed" ? timestamp : null,
      updatedAt: timestamp,
    })
    .where(await contactFilterConditions(workspaceId, filter, database))
    .returning({ id: customShellContacts.id })
  return updated.length
}

export async function deleteWorkspaceContacts(
  workspaceId: string,
  contactIds: string[],
  database: CustomShellDb = db
) {
  if (contactIds.length === 0) return 0
  const deleted = await database
    .delete(customShellContacts)
    .where(
      and(
        eq(customShellContacts.workspaceId, workspaceId),
        inArray(customShellContacts.id, contactIds)
      )
    )
    .returning({ id: customShellContacts.id })
  return deleted.length
}

/**
 * Deletes everybody the list's filters match, without naming them one by one.
 *
 * The same condition the list itself is drawn from, so the people deleted are
 * the people the admin was shown — see `contactFilterConditions`. Sending the
 * filters rather than a frozen list of ids is also the honest thing at this
 * scale: an import can land between the list being shown and the press.
 *
 * It gives back how many rows really went, which is what the toast says. That
 * can differ from the number on the confirm button if somebody signed up in
 * between, and saying the number that happened beats repeating the number that
 * was promised.
 */
export async function deleteWorkspaceContactsMatching(
  workspaceId: string,
  filter: ContactListFilter,
  database: CustomShellDb = db
) {
  const deleted = await database
    .delete(customShellContacts)
    .where(await contactFilterConditions(workspaceId, filter, database))
    .returning({ id: customShellContacts.id })
  return deleted.length
}
