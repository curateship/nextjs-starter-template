import { and, asc, desc, eq, sql } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { customShellDeliveries } from "@/server/schema"

/**
 * Who a newsletter actually reached, newest first.
 *
 * One row over the asked-for page is fetched and then dropped, which is how
 * "there is more below" is answered without a second counting query.
 */
export async function listBroadcastDeliveries(
  workspaceId: string,
  broadcastId: string,
  options: { limit?: number; offset?: number } = {},
  database: CustomShellDb = db
) {
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100)
  const offset = Math.max(options.offset ?? 0, 0)

  const rows = await database
    .select()
    .from(customShellDeliveries)
    .where(
      and(
        eq(customShellDeliveries.workspaceId, workspaceId),
        eq(customShellDeliveries.broadcastId, broadcastId)
      )
    )
    .orderBy(desc(customShellDeliveries.createdAt))
    .limit(limit + 1)
    .offset(offset)

  return { deliveries: rows.slice(0, limit), hasMore: rows.length > limit }
}

/**
 * How a newsletter's emails did: how many went, and of those how many were
 * opened, clicked and bounced. Counted from the deliveries as they stand, never
 * stored a second time, so an open Resend reports an hour later shows the next
 * time the send summary reads it. Opened and clicked mean the same as a
 * sequence's (`sequenceStats`): the first open or click Resend reported.
 * `sentByDay` is keyed "2026-12-10", the day in `timeZone`.
 */
export async function broadcastDeliveryStats(
  workspaceId: string,
  broadcastId: string,
  timeZone: string,
  database: CustomShellDb = db
) {
  const sent = sql`${customShellDeliveries.status} = 'sent'`
  const thisBroadcast = and(
    eq(customShellDeliveries.workspaceId, workspaceId),
    eq(customShellDeliveries.broadcastId, broadcastId)
  )
  // How many went each day, the day read in the viewer's own timezone so it
  // matches the day headings over Recent sends. Grouped by position because
  // the timezone is a parameter, and Postgres would not see two copies of the
  // same expression with two parameters as the same thing.
  const days = await database
    .select({
      day: sql<string>`to_char(${customShellDeliveries.createdAt} at time zone ${timeZone}, 'YYYY-MM-DD')`,
      sent: sql<number>`(count(*))::int`,
    })
    .from(customShellDeliveries)
    .where(and(thisBroadcast, sent))
    .groupBy(sql`1`)
    .orderBy(sql`1 desc`)
    .limit(400)
  const sentByDay = Object.fromEntries(days.map((day) => [day.day, day.sent]))

  const [row] = await database
    .select({
      sent: sql<number>`(count(*) filter (where ${sent}))::int`,
      opened: sql<number>`(count(*) filter (where ${sent} and ${customShellDeliveries.openedAt} is not null))::int`,
      clicked: sql<number>`(count(*) filter (where ${sent} and ${customShellDeliveries.clickedAt} is not null))::int`,
      bounced: sql<number>`(count(*) filter (where ${sent} and ${customShellDeliveries.bouncedAt} is not null))::int`,
    })
    .from(customShellDeliveries)
    .where(thisBroadcast)
  return { ...(row ?? { sent: 0, opened: 0, clicked: 0, bounced: 0 }), sentByDay }
}

/**
 * Everything one person has been sent, newest first.
 *
 * The answer to "did you email me?", which the app has been recording all along
 * and never showed anybody. Same one-row-over trick as above for "there is more
 * below", and the same `set null` on `broadcast_id` means a send whose
 * newsletter was later deleted is still here — it happened, so it is reported,
 * just without anywhere to link to.
 *
 * The id breaks ties on the timestamp. Two automations can post to the same
 * person in the same instant, and without a tiebreak a page boundary landing
 * mid-tie shows one of them twice and hides the other.
 */
export async function listContactDeliveries(
  workspaceId: string,
  contactId: string,
  options: { limit?: number; offset?: number } = {},
  database: CustomShellDb = db
) {
  const limit = Math.min(Math.max(options.limit ?? 10, 1), 100)
  const offset = Math.max(options.offset ?? 0, 0)

  const rows = await database
    .select({
      id: customShellDeliveries.id,
      broadcastId: customShellDeliveries.broadcastId,
      subject: customShellDeliveries.subject,
      status: customShellDeliveries.status,
      bouncedAt: customShellDeliveries.bouncedAt,
      openedAt: customShellDeliveries.openedAt,
      clickedAt: customShellDeliveries.clickedAt,
      error: customShellDeliveries.error,
      createdAt: customShellDeliveries.createdAt,
    })
    .from(customShellDeliveries)
    .where(
      and(
        eq(customShellDeliveries.workspaceId, workspaceId),
        eq(customShellDeliveries.contactId, contactId)
      )
    )
    .orderBy(desc(customShellDeliveries.createdAt), asc(customShellDeliveries.id))
    .limit(limit + 1)
    .offset(offset)

  return { deliveries: rows.slice(0, limit), hasMore: rows.length > limit }
}
