import { and, asc, count, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm"

import { countBulkChange, noBulkChange, type BulkChange } from "@/lib/bulk-change"
import { type VisitorSort } from "@/lib/directory/visitor-sort"
import {
  cleanRentalApplication,
  readRentalStage,
  RENTAL_APPLICATION_KEEP_DAYS,
  RENTAL_APPLY_CLOSED,
  RENTAL_FILES_MOST,
  rentalApplicationProblems,
  rentalFileProblem,
  rentalFileTypeOf,
  type RentalApplication,
  type RentalApplicationInput,
  type RentalApplyResult,
  type RentalStage,
  RENTAL_STAGES,
} from "@/lib/real-estate/rental-application-fields"
import { now, uuid } from "@/server/auth/security"
import { safeFileName } from "@/server/crm/attachments"
import { db, type CustomShellDb } from "@/server/db"
import { stageOrder, visitorOrder } from "@/server/directory/visitor-order"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { queueResumeDelete, resumesTaken, storeResume } from "@/server/jobs/resumes"
import { ringBell } from "@/server/my-dashboard/notices"
import { posterLinkFor } from "@/server/real-estate/enquiries"
import type { SendRealEstateMail } from "@/server/real-estate/real-estate-mail"
import { realEstateApplicationFiles, realEstateApplications, siteRealEstate } from "@/server/real-estate/schema"
import { activePropertyForVisitor, countVisitorTry, PER_PERSON_PER_HOUR } from "@/server/real-estate/visitor-forms"
import {
  mailNotGoingAhead,
  mailRentalApplicationReceived,
  mailRentalApplicationToPoster,
} from "@/server/real-estate/visitor-mail"

/**
 * People who applied to rent (task real-estate/01, Part 37).
 *
 * **Who can open one:** an admin of the site, and the agent who posted the
 * rental while their claim is approved. Nobody else.
 *
 * **The files** are locked before they leave this server, the way résumés
 * are (`server/jobs/resumes.ts`), and only the guarded route in
 * `src/routes/api/v1/real-estate/application-files/` opens one.
 *
 * **How long it is kept:** 30 days after the property ends, then the row and
 * its files go and the property keeps only the number.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** Everybody together, to one rental in an hour. The number a job's applications use. */
const PER_PROPERTY_PER_HOUR = 60

const PERSON_BUSY = "You have sent a lot of applications in the last hour. Please try again in an hour."
const PROPERTY_BUSY = "A lot of people are applying for this rental right now. Please try again in an hour."

export type RentalFileUpload = { name: string; size: number; bytes: () => Promise<Uint8Array> }

/**
 * Whether an application to this property can carry files: the site can keep
 * one locked, and somebody with an account posted the property, so there is
 * somewhere signed-in to open them. A property posted through the form has
 * nobody like that.
 */
export async function rentalFilesTaken(property: { source: string }, database: CustomShellDb = db): Promise<boolean> {
  return property.source !== "form" && (await resumesTaken(database))
}

/**
 * Takes one application: saved first, then the poster's email and the
 * applicant's. The same person applying twice for one rental is told the same
 * thing both times, and nothing is saved or sent the second time.
 */
export async function applyToRent(
  site: { id: string; name: string; url: string },
  propertyId: string,
  input: RentalApplicationInput,
  from: { ip: string; userId: string | null },
  uploads: RentalFileUpload[] = [],
  options: {
    database?: CustomShellDb
    send?: SendRealEstateMail
    at?: Date
    store?: typeof storeResume
    takesFiles?: boolean
  } = {}
): Promise<RentalApplyResult> {
  const database = options.database ?? db
  const send = options.send ?? sendDirectoryEmail
  const at = options.at ?? now()

  const property = await activePropertyForVisitor(site.id, propertyId, at, database)
  if (!property || property.deal !== "rent" || !property.applicationsOn) {
    return { sent: false, problem: RENTAL_APPLY_CLOSED }
  }

  // Before anything is counted, so an empty box does not cost one of the nine.
  const problems = rentalApplicationProblems(input)
  if (Object.keys(problems).length) return { sent: false, problems }
  if (uploads.length > RENTAL_FILES_MOST) {
    return { sent: false, problem: `Send ${RENTAL_FILES_MOST} files at most.` }
  }
  const fileProblem = uploads.map(rentalFileProblem).find(Boolean)
  if (fileProblem) return { sent: false, problem: fileProblem }
  const applicant = cleanRentalApplication(input)

  try {
    await countVisitorTry(`real-estate-apply-ip:${site.id}:${from.ip}`, PER_PERSON_PER_HOUR, PERSON_BUSY, database)
    await countVisitorTry(`real-estate-apply-email:${site.id}:${applicant.email}`, PER_PERSON_PER_HOUR, PERSON_BUSY, database)
    await countVisitorTry(`real-estate-apply-property:${property.id}`, PER_PROPERTY_PER_HOUR, PROPERTY_BUSY, database)
  } catch (error) {
    return { sent: false, problem: (error as Error).message }
  }

  const [already] = await database
    .select({ id: realEstateApplications.id })
    .from(realEstateApplications)
    .where(and(eq(realEstateApplications.propertyId, property.id), eq(realEstateApplications.email, applicant.email)))
    .limit(1)
  if (already) return { sent: true, mailed: true }

  const files: { id: string; path: string; name: string; type: string; size: number }[] = []
  const dropFiles = async () => {
    for (const file of files) await queueResumeDelete(file.path, database)
  }
  if (uploads.length) {
    if (!(options.takesFiles ?? (await rentalFilesTaken(property, database)))) {
      return { sent: false, problem: "This rental can't take files right now. Send your application without them." }
    }
    for (const upload of uploads) {
      const bytes = await upload.bytes()
      const type = rentalFileTypeOf(upload.name, bytes)
      if (!type) {
        await dropFiles()
        return { sent: false, problem: `${safeFileName(upload.name)} is not a PDF or a picture. Pick another file.` }
      }
      try {
        const path = await (options.store ?? storeResume)(site.id, bytes)
        files.push({ id: uuid(), path, name: safeFileName(upload.name), type, size: bytes.byteLength })
      } catch (error) {
        console.warn(`[directory real estate] an application's file could not be stored: ${String(error)}`)
        await dropFiles()
        return { sent: false, problem: "A file could not be saved. Try again, or send your application without it." }
      }
    }
  }

  const id = uuid()
  let saved = false
  try {
    saved = await database.transaction(async (tx) => {
      const [row] = await tx
        .insert(realEstateApplications)
        .values({
          id,
          workspaceId: site.id,
          propertyId: property.id,
          userId: from.userId,
          name: applicant.name,
          email: applicant.email,
          phone: applicant.phone,
          moveIn: applicant.moveIn,
          people: applicant.people,
          rentedBefore: applicant.rentedBefore,
          referencesText: applicant.references,
          creditCheckOk: applicant.creditCheckOk,
          income: applicant.income,
          createdAt: at,
          updatedAt: at,
        })
        .onConflictDoNothing()
        .returning({ id: realEstateApplications.id })
      if (!row) return false
      if (files.length) {
        await tx
          .insert(realEstateApplicationFiles)
          .values(files.map((file) => ({ ...file, workspaceId: site.id, applicationId: id })))
      }
      return true
    })
  } finally {
    // Sent twice at once, or not saved at all: these files belong to nobody.
    if (!saved) await dropFiles()
  }
  if (!saved) return { sent: true, mailed: true }

  await ringBell(
    {
      siteId: site.id,
      to: { userId: property.ownerUserId },
      text: `New application for ${property.title}`,
      href: `/my/business/properties?applications=${property.id}`,
    },
    database
  )
  const inMail = { workspaceId: site.id, title: property.title }
  const told = property.enquiryEmail
    ? await mailRentalApplicationToPoster(
        {
          site,
          property: inMail,
          to: property.enquiryEmail,
          applicant,
          files: files.length,
          open: posterLinkFor(site, property, "applications", "Open the application", id),
        },
        send,
        database
      )
    : false
  if (!told) console.warn(`[directory real estate] rental application ${id} was saved, but its poster was not emailed.`)
  return { sent: true, mailed: await mailRentalApplicationReceived({ site, property: inMail, to: applicant.email }, send, database) }
}

// ---------------------------------------------------------------------------
// Reading them
// ---------------------------------------------------------------------------

const applicationColumns = {
  id: realEstateApplications.id,
  propertyId: realEstateApplications.propertyId,
  propertyTitle: siteRealEstate.title,
  propertySlug: siteRealEstate.slug,
  propertyStatus: siteRealEstate.status,
  propertyEndedAt: siteRealEstate.endedAt,
  name: realEstateApplications.name,
  email: realEstateApplications.email,
  phone: realEstateApplications.phone,
  moveIn: realEstateApplications.moveIn,
  people: realEstateApplications.people,
  rentedBefore: realEstateApplications.rentedBefore,
  references: realEstateApplications.referencesText,
  creditCheckOk: realEstateApplications.creditCheckOk,
  income: realEstateApplications.income,
  stage: realEstateApplications.stage,
  refusalSentAt: realEstateApplications.refusalSentAt,
  createdAt: realEstateApplications.createdAt,
}

async function readRentalApplications(
  where: SQL | undefined,
  database: CustomShellDb,
  options: { limit?: number; offset?: number } & VisitorSort = {}
): Promise<RentalApplication[]> {
  let query = database
    .select(applicationColumns)
    .from(realEstateApplications)
    .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateApplications.propertyId))
    .where(where)
    .orderBy(
      ...visitorOrder(options, {
        person: realEstateApplications.name,
        about: siteRealEstate.title,
        stage: stageOrder(realEstateApplications.stage, RENTAL_STAGES),
        when: realEstateApplications.createdAt,
        id: realEstateApplications.id,
      })
    )
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  const rows = await query
  const files = rows.length
    ? await database
        .select({
          id: realEstateApplicationFiles.id,
          applicationId: realEstateApplicationFiles.applicationId,
          name: realEstateApplicationFiles.name,
          size: realEstateApplicationFiles.size,
        })
        .from(realEstateApplicationFiles)
        .where(
          inArray(
            realEstateApplicationFiles.applicationId,
            rows.map((row) => row.id)
          )
        )
        .orderBy(asc(realEstateApplicationFiles.name), asc(realEstateApplicationFiles.id))
    : []
  return rows.map(({ propertyStatus, ...row }) => ({
    ...row,
    propertyEnded: propertyStatus === "ended",
    stage: readRentalStage(row.stage),
    files: files.filter((file) => file.applicationId === row.id).map(({ id, name, size }) => ({ id, name, size })),
  }))
}

export async function listRentalApplications(
  workspaceId: string,
  query: { stage?: RentalStage; propertyId?: string; search?: string; limit?: number; offset?: number } & VisitorSort,
  database: CustomShellDb = db
): Promise<{ applications: RentalApplication[]; total: number }> {
  const pattern = query.search?.trim() ? `%${query.search.trim()}%` : null
  const where = and(
    eq(realEstateApplications.workspaceId, workspaceId),
    query.stage ? eq(realEstateApplications.stage, query.stage) : undefined,
    query.propertyId ? eq(realEstateApplications.propertyId, query.propertyId) : undefined,
    pattern
      ? or(
          ilike(realEstateApplications.name, pattern),
          ilike(realEstateApplications.email, pattern),
          ilike(siteRealEstate.title, pattern)
        )
      : undefined
  )
  const [applications, [found]] = await Promise.all([
    readRentalApplications(where, database, { ...query, limit: query.limit ?? 50 }),
    database
      .select({ total: count() })
      .from(realEstateApplications)
      .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateApplications.propertyId))
      .where(where),
  ])
  return { applications, total: found?.total ?? 0 }
}

/** Everybody who applied to rent one property, newest first, for its agent's window. The caller proves whose it is. */
export function rentalApplicationsForProperty(workspaceId: string, propertyId: string, database: CustomShellDb = db) {
  return readRentalApplications(
    and(eq(realEstateApplications.workspaceId, workspaceId), eq(realEstateApplications.propertyId, propertyId)),
    database,
    { limit: 500 }
  )
}

/** A file's place in storage, for the guarded route. The caller proves who is asking. */
export async function rentalFileOf(
  where: { id: string; workspaceId?: string },
  database: CustomShellDb = db
): Promise<{ propertyId: string; path: string; name: string } | null> {
  const [row] = await database
    .select({
      propertyId: realEstateApplications.propertyId,
      path: realEstateApplicationFiles.path,
      name: realEstateApplicationFiles.name,
    })
    .from(realEstateApplicationFiles)
    .innerJoin(realEstateApplications, eq(realEstateApplications.id, realEstateApplicationFiles.applicationId))
    .where(
      and(
        eq(realEstateApplicationFiles.id, where.id),
        where.workspaceId ? eq(realEstateApplicationFiles.workspaceId, where.workspaceId) : undefined
      )
    )
    .limit(1)
  return row ?? null
}

// ---------------------------------------------------------------------------
// Changing them
// ---------------------------------------------------------------------------

const narrowedTo = (workspaceId: string, ids: string[], propertyId?: string) =>
  and(
    eq(realEstateApplications.workspaceId, workspaceId),
    inArray(realEstateApplications.id, ids),
    propertyId ? eq(realEstateApplications.propertyId, propertyId) : undefined
  )

/**
 * Moves applicants to a stage. Nobody is emailed by this. `propertyId`
 * narrows it to one property, for an agent who may only touch their own.
 */
export async function setRentalApplicationsStage(
  workspaceId: string,
  ids: string[],
  stage: RentalStage,
  database: CustomShellDb = db,
  propertyId?: string
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const asked = narrowedTo(workspaceId, ids, propertyId)
  const found = await database
    .select({ id: realEstateApplications.id, stage: realEstateApplications.stage })
    .from(realEstateApplications)
    .where(asked)
  const same = found.filter((row) => row.stage === stage).map((row) => row.id)
  const changed =
    found.length > same.length
      ? await database
          .update(realEstateApplications)
          .set({ stage, updatedAt: now() })
          .where(and(asked, sql`${realEstateApplications.stage} <> ${stage}`))
          .returning({ id: realEstateApplications.id })
      : []
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

/**
 * Marks one applicant Not going ahead and, when "Email them too" was ticked,
 * sends the short fixed email. The email goes once however many times it is
 * clicked. `emailed` is whether this click sent it.
 */
export async function markNotGoingAhead(
  site: { id: string; name: string },
  id: string,
  emailThem: boolean,
  options: { database?: CustomShellDb; send?: SendRealEstateMail; propertyId?: string } = {}
): Promise<{ emailed: boolean }> {
  const database = options.database ?? db
  const thisOne = narrowedTo(site.id, [id], options.propertyId)
  const [application] = await readRentalApplications(thisOne, database, { limit: 1 })
  if (!application) throw new Error("That application no longer exists.")
  await setRentalApplicationsStage(site.id, [id], "not_going_ahead", database, options.propertyId)
  if (!emailThem) return { emailed: false }

  // Claimed before it is sent, so two clicks at once send one email.
  const [mine] = await database
    .update(realEstateApplications)
    .set({ refusalSentAt: now() })
    .where(and(thisOne, isNull(realEstateApplications.refusalSentAt)))
    .returning({ id: realEstateApplications.id })
  // They were told the first time, and are not told twice.
  if (!mine) return { emailed: true }
  const emailed = await mailNotGoingAhead(
    { site, property: { workspaceId: site.id, title: application.propertyTitle }, to: application.email },
    options.send,
    database
  )
  if (!emailed) await database.update(realEstateApplications).set({ refusalSentAt: null }).where(thisOne)
  return { emailed }
}

/** Deletes applications. A trigger queues their files, and the next pass deletes those from storage. */
export async function deleteRentalApplications(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  const rows = await database
    .delete(realEstateApplications)
    .where(narrowedTo(workspaceId, ids))
    .returning({ id: realEstateApplications.id })
  const done = new Set(rows.map((row) => row.id))
  return { done: [...done], kept: ids.filter((id) => !done.has(id)) }
}

/**
 * Deletes every application whose property ended 30 days ago or more, and
 * leaves the number on the property, in one statement so the two never
 * disagree. The trigger queues each one's files.
 */
export async function forgetOldRentalApplications(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const cutoff = new Date(at.getTime() - RENTAL_APPLICATION_KEEP_DAYS * DAY_MS).toISOString()
  const result = await database.execute(sql`
    WITH gone AS (
      DELETE FROM ${realEstateApplications} AS application
      USING ${siteRealEstate} AS property
      WHERE application.property_id = property.id AND property.status = 'ended' AND property.ended_at <= ${cutoff}::timestamptz
      RETURNING application.property_id
    ), counted AS (
      SELECT property_id, count(*)::int AS people FROM gone GROUP BY property_id
    )
    UPDATE ${siteRealEstate} AS property
    SET applications_forgotten = property.applications_forgotten + counted.people
    FROM counted
    WHERE property.id = counted.property_id
    RETURNING counted.people
  `)
  return (result.rows as { people: number }[]).reduce((sum, row) => sum + Number(row.people), 0)
}
