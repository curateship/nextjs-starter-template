import { and, eq, inArray } from "drizzle-orm"

import { LISTING_PAGE_STATUSES } from "@/lib/directory/listing-status"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  categories,
  directoryListings,
  oldAddresses,
} from "@/server/directory/schema"
import { sitePosts } from "@/server/posts/schema"

/**
 * Old addresses keep working.
 *
 * When a listing, event, post, deal, job, property, category,
 * festival, post series, kind of post, person, role, City tracker place or kind
 * of place changes its address, the address it
 * left is kept with the one it has now. A public page asked for an address
 * nobody has looks here, and only then, and forwards with a permanent redirect.
 *
 * The admin never types a rule. The save that changes an address writes the
 * row, in the same transaction as the save, so a rename can never land without
 * its forward or the other way round.
 *
 * Three rules hold the table straight:
 *
 * - **One hop.** A row holds the address the record has today, not the one it
 *   moved to next. Renaming `joes-kitchen` to `joes-pub` moves the row that
 *   said `joes-diner → joes-kitchen` along with it.
 * - **Reuse wins.** A record that takes an address, new or renamed back, ends
 *   any forward from that address. Otherwise a new listing at `joes-diner`
 *   would send its own visitors away.
 * - **Deleting forgets.** A deleted record's old addresses go with it. Tyler's
 *   call on 17 Oct 2026: the old link shows the page-not-found page.
 */

export const OLD_ADDRESS_KINDS = [
  "listing",
  "event",
  "post",
  "promotion",
  "job",
  "property",
  "category",
  "festival",
  "series",
  "post-kind",
  "person",
  "person-role",
  "tracker-place",
  "tracker-kind",
] as const

export type OldAddressKind = (typeof OLD_ADDRESS_KINDS)[number]

/**
 * Wraps a save that may change a record's address, and records the change.
 *
 * `readSlug` reads the address before the save and `write` does the save, both
 * inside one transaction. A save that leaves the address alone runs as it did
 * before, with no transaction and no extra read.
 */
export async function saveKeepingOldAddress<Row extends { slug: string }>(
  database: CustomShellDb,
  target: { siteId: string; kind: OldAddressKind; changesAddress: boolean },
  readSlug: (tx: CustomShellDb) => Promise<string | null>,
  write: (tx: CustomShellDb) => Promise<Row | undefined>
): Promise<Row | undefined> {
  if (!target.changesAddress) return write(database)
  return database.transaction(async (tx) => {
    const before = await readSlug(tx)
    const row = await write(tx)
    if (row && before !== null && before !== row.slug) {
      await recordAddressChange(tx, target.siteId, target.kind, before, row.slug)
    }
    return row
  })
}

/**
 * A record moved from one address to another. Run inside the save, or inside
 * a merge, where the merged listing's address now leads to the one kept.
 */
export async function recordAddressChange(
  database: CustomShellDb,
  siteId: string,
  kind: OldAddressKind,
  from: string,
  to: string
): Promise<void> {
  if (from === to) return
  const at = now()
  const onSite = and(
    eq(oldAddresses.workspaceId, siteId),
    eq(oldAddresses.kind, kind)
  )

  // First, because the record now holds `to`: a forward away from it would
  // send its own visitors elsewhere, and a row pointing at it would point at
  // itself once the next statement moves it.
  await database
    .delete(oldAddresses)
    .where(and(onSite, eq(oldAddresses.oldSlug, to)))
  // Every older address that led to `from` now leads straight to `to`.
  await database
    .update(oldAddresses)
    .set({ currentSlug: to, changedAt: at })
    .where(and(onSite, eq(oldAddresses.currentSlug, from)))
  await database
    .insert(oldAddresses)
    .values({
      id: uuid(),
      workspaceId: siteId,
      kind,
      oldSlug: from,
      currentSlug: to,
      changedAt: at,
    })
    .onConflictDoUpdate({
      target: [
        oldAddresses.workspaceId,
        oldAddresses.kind,
        oldAddresses.oldSlug,
      ],
      set: { currentSlug: to, changedAt: at },
    })
}

/** A new record sits at this address, so nothing forwards away from it. */
export async function releaseAddress(
  database: CustomShellDb,
  siteId: string,
  kind: OldAddressKind,
  slugs: string[]
): Promise<void> {
  if (slugs.length === 0) return
  await database
    .delete(oldAddresses)
    .where(
      and(
        eq(oldAddresses.workspaceId, siteId),
        eq(oldAddresses.kind, kind),
        inArray(oldAddresses.oldSlug, slugs)
      )
    )
}

/** These records were deleted, and so were the old addresses leading to them. */
export async function forgetAddressesOf(
  database: CustomShellDb,
  siteId: string,
  kind: OldAddressKind,
  slugs: string[]
): Promise<void> {
  if (slugs.length === 0) return
  await database
    .delete(oldAddresses)
    .where(
      and(
        eq(oldAddresses.workspaceId, siteId),
        eq(oldAddresses.kind, kind),
        inArray(oldAddresses.currentSlug, slugs)
      )
    )
}

/**
 * Where an old address leads now, or null.
 *
 * Only asked after the page's own read found nothing, so a page that exists
 * never pays for it. The record at the far end must have a public page, asked
 * through each kind's own rule: a forward to a draft would only land on the
 * page-not-found page one hop later.
 */
export async function currentAddressFor(
  siteId: string,
  kind: OldAddressKind,
  slug: string,
  database: CustomShellDb = db
): Promise<string | null> {
  const [row] = await database
    .select({ slug: oldAddresses.currentSlug })
    .from(oldAddresses)
    .where(
      and(
        eq(oldAddresses.workspaceId, siteId),
        eq(oldAddresses.kind, kind),
        eq(oldAddresses.oldSlug, slug)
      )
    )
    .limit(1)
  if (!row) return null
  return (await pagesThatExist(siteId, kind, [row.slug], database)).length ? row.slug : null
}

/**
 * Which of these addresses have a public page of this kind.
 *
 * Asked through each kind's own public file, the one allowed to decide what a
 * visitor may see of it. Loaded when needed, so this file and those modules
 * never load each other.
 */
async function pagesThatExist(
  siteId: string,
  kind: OldAddressKind,
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  if (!slugs.length) return []
  switch (kind) {
    case "event":
      return (await import("@/server/events/public")).eventPagesThatExist(siteId, slugs, database)
    case "festival":
      return (await import("@/server/events/public-festivals")).festivalPagesThatExist(siteId, slugs, database)
    case "promotion":
      return (await import("@/server/promotions/public")).dealPagesThatExist(siteId, slugs, database)
    case "job":
      return (await import("@/server/jobs/public")).jobPagesThatExist(siteId, slugs, database)
    case "property":
      return (await import("@/server/real-estate/public")).realEstatePagesThatExist(siteId, slugs, database)
    case "person":
      return (await import("@/server/directory-people/access")).personPagesThatExist(siteId, slugs, database)
    case "person-role":
      return (await import("@/server/directory-people/roles")).rolePagesThatExist(siteId, slugs, database)
    case "tracker-place":
      return (await import("@/server/city-tracker/access")).placePagesThatExist(siteId, slugs, database)
    case "tracker-kind":
      return (await import("@/server/city-tracker/kinds")).kindPagesThatExist(siteId, slugs, database)
    case "series":
    case "post-kind":
      return (await import("@/server/posts/public-lists")).postListPagesThatExist(siteId, kind, slugs, database)
  }
  const table = { listing: directoryListings, post: sitePosts, category: categories }[kind]
  const rows = await database
    .select({ slug: table.slug })
    .from(table)
    .where(
      and(
        eq(table.workspaceId, siteId),
        inArray(table.slug, slugs),
        kind === "listing" ? inArray(directoryListings.status, [...LISTING_PAGE_STATUSES]) : undefined,
        kind === "post" ? eq(sitePosts.status, "published") : undefined
        // Every category has a page.
      )
    )
  return rows.map((row) => row.slug)
}

/** Which of these addresses open: a page there now, or a forward that leads to one. */
export async function addressesThatOpen(
  siteId: string,
  kind: OldAddressKind,
  slugs: string[],
  database: CustomShellDb = db
): Promise<Set<string>> {
  const open = new Set(await pagesThatExist(siteId, kind, slugs, database))
  const missing = slugs.filter((slug) => !open.has(slug))
  if (!missing.length) return open
  const forwards = await database
    .select({ from: oldAddresses.oldSlug, to: oldAddresses.currentSlug })
    .from(oldAddresses)
    .where(
      and(eq(oldAddresses.workspaceId, siteId), eq(oldAddresses.kind, kind), inArray(oldAddresses.oldSlug, missing))
    )
  const reached = new Set(
    await pagesThatExist(siteId, kind, [...new Set(forwards.map((row) => row.to))], database)
  )
  for (const forward of forwards) if (reached.has(forward.to)) open.add(forward.from)
  return open
}
