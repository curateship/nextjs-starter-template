import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"

import { countBulkChange, noBulkChange, type BulkChange } from "@/lib/bulk-change"
import { type VisitorSort } from "@/lib/directory/visitor-sort"
import {
  cleanEnquiry,
  ENQUIRIES_CLOSED,
  ENQUIRY_KEEP_DAYS,
  ENQUIRY_PERSON_BUSY,
  ENQUIRY_PROPERTY_BUSY,
  enquiryProblems,
  readEnquiryStage,
  type EnquiryInput,
  type EnquiryProblems,
  type EnquiryStage,
  type MyEnquiry,
  type RealEstateEnquiry,
  ENQUIRY_STAGES,
} from "@/lib/real-estate/enquiry-fields"
import { endedWordsFor, type RealEstateSource } from "@/lib/real-estate/real-estate-fields"
import { appUrlFor } from "@/server/app-url"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { stageOrder, visitorOrder } from "@/server/directory/visitor-order"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { ringBell } from "@/server/my-dashboard/notices"
import type { SendRealEstateMail } from "@/server/real-estate/real-estate-mail"
import {
  realEstateEnquiries,
  realEstateUnits,
  realEstateViewingBookings,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { activePropertyForVisitor, countVisitorTry, PER_PERSON_PER_HOUR } from "@/server/real-estate/visitor-forms"
import { mailEnquiryReceived, mailEnquiryToPoster } from "@/server/real-estate/visitor-mail"

/**
 * People who asked about a property (task real-estate/01, Parts 32 and 33).
 *
 * **Who can open one:** an admin of the site, and the agent who posted the
 * property while their claim is approved. Nobody else.
 *
 * **How long it is kept:** 90 days after the property ends, then the row goes
 * and the property keeps only the number.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** Everybody together, to one property in an hour. The number "Message the owner" uses for a listing. */
const PER_PROPERTY_PER_HOUR = 20

export type EnquiryResult = { sent: true } | { sent: false; problem?: string; problems?: EnquiryProblems }

/**
 * Where whoever posted a property opens what a visitor sent: an agent on
 * their own business dashboard, and an admin's own property in the dashboard.
 * Somebody who posted through the form has no account, so their email has no
 * link and holds everything itself.
 */
export function posterLinkFor(
  site: { url: string },
  property: { id: string; ownerUserId: string | null; source: RealEstateSource },
  row: "enquiries" | "viewings" | "applications",
  label: string,
  recordId?: string
): { label: string; url: string } | null {
  if (property.ownerUserId) return { label, url: `${site.url}/my/business/properties?${row}=${property.id}` }
  if (property.source !== "admin") return null
  return { label, url: appUrlFor(`/admin/real-estate?section=${row}${recordId ? `&open=${recordId}` : ""}`) }
}

/**
 * Takes one enquiry, in this order: the boxes are checked, the hourly limits
 * are counted, then the property is looked up. A typo costs nothing, and the
 * limits come before the lookup so the form is never a free way to ask which
 * ids are properties here.
 *
 * It is saved first. The poster's email and the visitor's follow, and a
 * failed email does not lose the enquiry: it is in the dashboard either way.
 */
export async function sendRealEstateEnquiry(
  site: { id: string; name: string; url: string },
  propertyId: string,
  input: EnquiryInput,
  from: { ip: string; userId: string | null },
  options: { database?: CustomShellDb; send?: SendRealEstateMail; at?: Date } = {}
): Promise<EnquiryResult> {
  const database = options.database ?? db
  const send = options.send ?? sendDirectoryEmail
  const at = options.at ?? now()

  const problems = enquiryProblems(input)
  if (Object.keys(problems).length) return { sent: false, problems }
  const enquiry = cleanEnquiry(input)

  try {
    await countVisitorTry(`real-estate-enquiry-ip:${site.id}:${from.ip}`, PER_PERSON_PER_HOUR, ENQUIRY_PERSON_BUSY, database)
    await countVisitorTry(
      `real-estate-enquiry-email:${site.id}:${enquiry.email}`,
      PER_PERSON_PER_HOUR,
      ENQUIRY_PERSON_BUSY,
      database
    )
    await countVisitorTry(
      `real-estate-enquiry-property:${site.id}:${propertyId}`,
      PER_PROPERTY_PER_HOUR,
      ENQUIRY_PROPERTY_BUSY,
      database
    )
  } catch (error) {
    return { sent: false, problem: (error as Error).message }
  }

  const property = await activePropertyForVisitor(site.id, propertyId, at, database)
  if (!property) return { sent: false, problem: ENQUIRIES_CLOSED }

  // Only a unit the building has free now is kept: the name comes from the visitor.
  const [unit] = enquiry.unitName
    ? await database
        .select({ name: realEstateUnits.name })
        .from(realEstateUnits)
        .where(
          and(
            eq(realEstateUnits.propertyId, property.id),
            eq(realEstateUnits.name, enquiry.unitName),
            eq(realEstateUnits.rented, false)
          )
        )
        .limit(1)
    : []
  const unitName = unit?.name ?? ""

  const id = uuid()
  await database.insert(realEstateEnquiries).values({
    id,
    workspaceId: site.id,
    propertyId: property.id,
    userId: from.userId,
    ...enquiry,
    unitName,
    createdAt: at,
    updatedAt: at,
  })

  await ringBell(
    {
      siteId: site.id,
      to: { userId: property.ownerUserId },
      text: `New enquiry about ${property.title}`,
      href: `/my/business/properties?enquiries=${property.id}`,
    },
    database
  )
  const inMail = { workspaceId: site.id, title: property.title }
  const told = property.enquiryEmail
    ? await mailEnquiryToPoster(
        {
          site,
          property: inMail,
          to: property.enquiryEmail,
          from: { ...enquiry, unitName },
          open: posterLinkFor(site, property, "enquiries", "Open the enquiry", id),
        },
        send,
        database
      )
    : false
  if (!told) console.warn(`[directory real estate] enquiry ${id} was saved, but its poster was not emailed.`)
  await mailEnquiryReceived({ site, property: inMail, to: enquiry.email }, send, database)
  return { sent: true }
}

// ---------------------------------------------------------------------------
// Reading them
// ---------------------------------------------------------------------------

const enquiryColumns = {
  id: realEstateEnquiries.id,
  propertyId: realEstateEnquiries.propertyId,
  propertyTitle: siteRealEstate.title,
  propertySlug: siteRealEstate.slug,
  propertyStatus: siteRealEstate.status,
  propertyEndedAt: siteRealEstate.endedAt,
  name: realEstateEnquiries.name,
  email: realEstateEnquiries.email,
  message: realEstateEnquiries.message,
  unitName: realEstateEnquiries.unitName,
  wantsViewing: realEstateEnquiries.wantsViewing,
  stage: realEstateEnquiries.stage,
  createdAt: realEstateEnquiries.createdAt,
}

async function readEnquiries(
  where: SQL | undefined,
  database: CustomShellDb,
  options: { limit?: number; offset?: number } & VisitorSort = {}
): Promise<RealEstateEnquiry[]> {
  let query = database
    .select(enquiryColumns)
    .from(realEstateEnquiries)
    .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateEnquiries.propertyId))
    .where(where)
    .orderBy(
      ...visitorOrder(options, {
        person: realEstateEnquiries.name,
        about: siteRealEstate.title,
        stage: stageOrder(realEstateEnquiries.stage, ENQUIRY_STAGES),
        when: realEstateEnquiries.createdAt,
        id: realEstateEnquiries.id,
      })
    )
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  return (await query).map(({ propertyStatus, ...row }) => ({
    ...row,
    propertyEnded: propertyStatus === "ended",
    stage: readEnquiryStage(row.stage),
  }))
}

export async function listEnquiries(
  workspaceId: string,
  query: { stage?: EnquiryStage; propertyId?: string; search?: string; limit?: number; offset?: number } & VisitorSort,
  database: CustomShellDb = db
): Promise<{ enquiries: RealEstateEnquiry[]; total: number }> {
  const pattern = query.search?.trim() ? `%${query.search.trim()}%` : null
  const where = and(
    eq(realEstateEnquiries.workspaceId, workspaceId),
    query.stage ? eq(realEstateEnquiries.stage, query.stage) : undefined,
    query.propertyId ? eq(realEstateEnquiries.propertyId, query.propertyId) : undefined,
    pattern
      ? or(
          ilike(realEstateEnquiries.name, pattern),
          ilike(realEstateEnquiries.email, pattern),
          ilike(siteRealEstate.title, pattern)
        )
      : undefined
  )
  const [enquiries, [found]] = await Promise.all([
    readEnquiries(where, database, { ...query, limit: query.limit ?? 50 }),
    database
      .select({ total: count() })
      .from(realEstateEnquiries)
      .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateEnquiries.propertyId))
      .where(where),
  ])
  return { enquiries, total: found?.total ?? 0 }
}

/** Everybody who asked about one property, newest first, for its agent's window. The caller proves whose it is. */
export function enquiriesForProperty(workspaceId: string, propertyId: string, database: CustomShellDb = db) {
  return readEnquiries(
    and(eq(realEstateEnquiries.workspaceId, workspaceId), eq(realEstateEnquiries.propertyId, propertyId)),
    database,
    { limit: 500 }
  )
}

/** The properties this account asked about while signed in, on this site, newest first (Part 33). */
export async function myEnquiries(
  workspaceId: string,
  userId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<MyEnquiry[]> {
  const rows = await database
    .select({
      id: realEstateEnquiries.id,
      propertyTitle: siteRealEstate.title,
      propertySlug: siteRealEstate.slug,
      status: siteRealEstate.status,
      endsAt: siteRealEstate.endsAt,
      endReason: siteRealEstate.endReason,
      showAsEnded: siteRealEstate.showAsEnded,
      askedAt: realEstateEnquiries.createdAt,
    })
    .from(realEstateEnquiries)
    .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateEnquiries.propertyId))
    .where(and(eq(realEstateEnquiries.workspaceId, workspaceId), eq(realEstateEnquiries.userId, userId)))
    .orderBy(desc(realEstateEnquiries.createdAt), asc(realEstateEnquiries.id))
    .limit(200)
  return rows.map(({ status, endsAt, endReason, showAsEnded, ...row }) => {
    const up = status === "active" && endsAt !== null && endsAt > at
    return { ...row, up, endedWords: up ? "" : endedWordsFor({ endReason, showAsEnded }) }
  })
}

// ---------------------------------------------------------------------------
// Changing them
// ---------------------------------------------------------------------------

/**
 * Moves enquiries to a stage. Nobody is emailed by this. `propertyId` narrows
 * it to one property, for an agent who may only touch their own.
 */
export async function setEnquiriesStage(
  workspaceId: string,
  ids: string[],
  stage: EnquiryStage,
  database: CustomShellDb = db,
  propertyId?: string
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const asked = and(
    eq(realEstateEnquiries.workspaceId, workspaceId),
    inArray(realEstateEnquiries.id, ids),
    propertyId ? eq(realEstateEnquiries.propertyId, propertyId) : undefined
  )
  const found = await database
    .select({ id: realEstateEnquiries.id, stage: realEstateEnquiries.stage })
    .from(realEstateEnquiries)
    .where(asked)
  const same = found.filter((row) => row.stage === stage).map((row) => row.id)
  const changed =
    found.length > same.length
      ? await database
          .update(realEstateEnquiries)
          .set({ stage, updatedAt: now() })
          .where(and(asked, sql`${realEstateEnquiries.stage} <> ${stage}`))
          .returning({ id: realEstateEnquiries.id })
      : []
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

export async function deleteEnquiries(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  const rows = await database
    .delete(realEstateEnquiries)
    .where(and(eq(realEstateEnquiries.workspaceId, workspaceId), inArray(realEstateEnquiries.id, ids)))
    .returning({ id: realEstateEnquiries.id })
  const done = new Set(rows.map((row) => row.id))
  return { done: [...done], kept: ids.filter((id) => !done.has(id)) }
}

/**
 * Deletes every enquiry and every viewing booking whose property ended 90
 * days ago or more, and leaves the numbers on the property. Each is one
 * statement, so a number and its rows never disagree. Returns how many people
 * went.
 */
export async function forgetOldEnquiries(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const cutoff = new Date(at.getTime() - ENQUIRY_KEEP_DAYS * DAY_MS).toISOString()
  const enquiries = await database.execute(sql`
    WITH gone AS (
      DELETE FROM ${realEstateEnquiries} AS enquiry
      USING ${siteRealEstate} AS property
      WHERE enquiry.property_id = property.id AND property.status = 'ended' AND property.ended_at <= ${cutoff}::timestamptz
      RETURNING enquiry.property_id
    ), counted AS (
      SELECT property_id, count(*)::int AS people FROM gone GROUP BY property_id
    )
    UPDATE ${siteRealEstate} AS property
    SET enquiries_forgotten = property.enquiries_forgotten + counted.people
    FROM counted
    WHERE property.id = counted.property_id
    RETURNING counted.people
  `)
  const bookings = await database.execute(sql`
    WITH gone AS (
      DELETE FROM ${realEstateViewingBookings} AS booking
      USING ${siteRealEstate} AS property
      WHERE booking.property_id = property.id AND property.status = 'ended' AND property.ended_at <= ${cutoff}::timestamptz
      RETURNING booking.property_id
    ), counted AS (
      SELECT property_id, count(*)::int AS people FROM gone GROUP BY property_id
    )
    UPDATE ${siteRealEstate} AS property
    SET viewings_forgotten = property.viewings_forgotten + counted.people
    FROM counted
    WHERE property.id = counted.property_id
    RETURNING counted.people
  `)
  return [...enquiries.rows, ...bookings.rows].reduce((sum, row) => sum + Number((row as { people: number }).people), 0)
}
