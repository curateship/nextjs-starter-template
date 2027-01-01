import { and, asc, count, desc, eq, ilike, inArray, not, or, sql } from "drizzle-orm"

import { type InvitationSort, type InvitationSortColumn, invitationSortDirection, type InvitationStatus } from "@/lib/directory/invitation-sort"
import { personName, type PhotoFocus } from "@/lib/directory-people/person-fields"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { listedPeopleOnSite, peopleArePublic } from "@/server/directory-people/access"
import { BY_NAME, isClaimed, matchesPersonName } from "@/server/directory-people/people"
import { directoryPeople, directoryPersonInvitations } from "@/server/directory-people/schema"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { buildOutreachOptOutUrl, hasOptedOutOfOutreach } from "@/server/directory/outreach"
import { directorySettingsFor } from "@/server/directory/settings"
import { readerSiteUrl } from "@/server/posts/own-links"
import { customShellWorkspaces } from "@/server/schema"

/**
 * Inviting people to look after their own page (task people/01, Part 53),
 * copied from Outreach (`server/directory/outreach.ts`) and sharing its
 * opt-outs, for good. The list is everybody published and unclaimed with a
 * private email on them.
 *
 * Nothing here sends by itself: an admin picks who. Each address is written to
 * once for each page, which the database holds.
 */

export type PersonInvitation = {
  id: string
  name: string
  firstName: string
  lastName: string
  slug: string
  photo: string
  photoFocus: PhotoFocus
  email: string
  status: "ready" | "sent" | "opted_out"
  sentAt: Date | null
}

export type InvitationsPage = { people: PersonInvitation[]; total: number; page: number; pageSize: number; problem: string | null }

const invitable = (siteId: string) => and(listedPeopleOnSite(siteId), sql`${directoryPeople.privateEmail} <> ''`, not(isClaimed))

/** How many people the list holds, for its number in the ⋮. */
export async function countInvitations(siteId: string, database: CustomShellDb = db): Promise<number> {
  const [row] = await database.select({ total: count() }).from(directoryPeople).where(invitable(siteId))
  return row?.total ?? 0
}

/**
 * Why nobody can be invited now, or null. The email's two links open the
 * person's page signed out, and claiming has to be on.
 */
async function whyNot(siteId: string, database: CustomShellDb): Promise<string | null> {
  const [open, settings] = await Promise.all([peopleArePublic(siteId, database), directorySettingsFor(siteId, database)])
  if (!open) return "Invitations wait until the People page is open to everyone, because the email links to a page on it."
  if (!settings.claimsEnabled) return "Invitations wait until claims are on. They are in the left ⋮ of the Listings dashboard."
  return null
}

/** When the person's address was written to. Written out: in a single-table select a bare column loses its table's name. */
const SENT_AT = sql<string | null>`(
  select sent.sent_at from directory_person_invitations sent
  where sent.person_id = "directory_people"."id" and lower(sent.email) = "directory_people"."private_email"
)`

/** Where each one's invitation stands, for the row and for Filter. */
const STANDING = sql<PersonInvitation["status"]>`(case
  when exists (
    select 1 from directory_claim_outreach_opt_outs gone where lower(gone.email) = "directory_people"."private_email"
  ) then 'opted_out'
  when ${SENT_AT} is not null then 'sent'
  else 'ready'
end)`

/** Somebody never invited is last, whichever way the dates run. */
function invitationOrder(sort: InvitationSortColumn, direction: "asc" | "desc") {
  const turned = direction === "desc" ? desc : asc
  return sort === "invited" ? [sql`${turned(SENT_AT)} nulls last`, ...BY_NAME] : BY_NAME.map((part) => turned(part))
}

export async function listInvitations(
  siteId: string,
  options: { search?: string; status?: InvitationStatus; page?: number; limit?: number } & InvitationSort = {},
  database: CustomShellDb = db
): Promise<InvitationsPage> {
  const pageSize = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const page = Math.max(options.page ?? 1, 1)
  const search = options.search?.trim()
  const where = and(
    invitable(siteId),
    search ? or(matchesPersonName(search), ilike(directoryPeople.privateEmail, `%${search}%`)) : undefined,
    options.status ? sql`${STANDING} = ${options.status}` : undefined
  )
  const { sort = "name", direction = invitationSortDirection(sort) } = options
  const [rows, [counted], problem] = await Promise.all([
    database
      .select({
        id: directoryPeople.id,
        firstName: directoryPeople.firstName,
        lastName: directoryPeople.lastName,
        slug: directoryPeople.slug,
        photo: directoryPeople.photo,
        email: directoryPeople.privateEmail,
        photoFocusX: directoryPeople.photoFocusX,
        photoFocusY: directoryPeople.photoFocusY,
        sentAt: SENT_AT,
        status: STANDING,
      })
      .from(directoryPeople)
      .where(where)
      .orderBy(...invitationOrder(sort, direction), asc(directoryPeople.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    database.select({ total: count() }).from(directoryPeople).where(where),
    whyNot(siteId, database),
  ])
  return {
    people: rows.map((row) => ({
      id: row.id,
      name: personName(row),
      firstName: row.firstName,
      lastName: row.lastName,
      slug: row.slug,
      photo: row.photo,
      photoFocus: row.photoFocusX === null || row.photoFocusY === null ? null : { x: row.photoFocusX, y: row.photoFocusY },
      email: row.email,
      status: row.status,
      sentAt: row.sentAt ? new Date(row.sentAt) : null,
    })),
    total: counted?.total ?? 0,
    page,
    pageSize,
    problem,
  }
}

export const INVITATIONS_AT_ONCE = 50

export type InvitationsSent = { sent: string[]; skipped: string[]; failed: string[] }

/**
 * One email for each person picked. Its row is written before the email goes,
 * so two admins clicking Send never write to anybody twice, and is taken back
 * when the email fails, so it can be tried again.
 */
export async function sendInvitations(
  siteId: string,
  adminId: string,
  personIds: string[],
  database: CustomShellDb = db,
  send: typeof sendDirectoryEmail = sendDirectoryEmail
): Promise<InvitationsSent> {
  const problem = await whyNot(siteId, database)
  if (problem) throw new Error(problem)
  const ids = [...new Set(personIds)].slice(0, INVITATIONS_AT_ONCE)
  const [[site], origin, people] = await Promise.all([
    database.select({ name: customShellWorkspaces.name }).from(customShellWorkspaces).where(eq(customShellWorkspaces.id, siteId)).limit(1),
    readerSiteUrl(siteId, database),
    database.select().from(directoryPeople).where(and(invitable(siteId), inArray(directoryPeople.id, ids))),
  ])
  if (!site) throw new Error("That site no longer exists.")
  const byId = new Map(people.map((person) => [person.id, person]))
  const result: InvitationsSent = { sent: [], skipped: [], failed: [] }
  for (const personId of ids) {
    const person = byId.get(personId)
    if (!person || (await hasOptedOutOfOutreach(person.privateEmail, database))) {
      result.skipped.push(personId)
      continue
    }
    const email = person.privateEmail
    // Made before the row is written: a server with no key for it sends nothing.
    const unsubscribeUrl = buildOutreachOptOutUrl(origin, email)
    const id = uuid()
    const [written] = await database
      .insert(directoryPersonInvitations)
      .values({ id, workspaceId: siteId, personId, email, sentByUserId: adminId, sentAt: now() })
      .onConflictDoNothing()
      .returning({ id: directoryPersonInvitations.id })
    if (!written) {
      result.skipped.push(personId)
      continue
    }
    const page = `${origin}/people/${person.slug}`
    try {
      await send(
        {
          workspaceId: siteId,
          to: email,
          subject: `${personName(person)}, your page on ${site.name}`,
          lines: [
            `${site.name} has a page about you: ${page}`,
            "If you look after it yourself, you can change what it says. An admin checks each change before it goes live.",
            `If you want it taken down, ask here: ${page}?report=start`,
          ],
          action: { label: "Look after my page", url: `${page}?claim=start` },
          unsubscribeUrl,
        },
        database
      )
      result.sent.push(personId)
    } catch {
      await database.delete(directoryPersonInvitations).where(eq(directoryPersonInvitations.id, id))
      result.failed.push(personId)
    }
  }
  return result
}
