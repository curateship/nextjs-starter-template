import { and, eq, inArray, min, sql } from "drizzle-orm"

import { readListingTypeColor } from "@/lib/directory/listing-types"
import { personName } from "@/lib/directory-people/person-fields"
import { byUrgency, type PersonNeed } from "@/lib/directory-people/person-needs"
import { PERSON_OWNER_FIELDS } from "@/lib/directory-people/person-owner"
import { db, type CustomShellDb } from "@/server/db"
import { readPeople } from "@/server/directory-people/people"
import {
  directoryPeople,
  directoryPeopleRoles,
  directoryPersonClaims,
  directoryPersonEdits,
  directoryPersonSuggestions,
} from "@/server/directory-people/schema"
import { photoUrlOf } from "@/server/directory-people/suggestions"
import { directoryListingReports, directoryListings } from "@/server/directory/schema"

/**
 * Everything that waits for an admin, on one list (task people/01, Part 1).
 * Somebody off the lists counts too: their page still shows Report a problem,
 * so a family's take-down request can't get lost.
 */
export async function peopleNeedingYou(workspaceId: string, database: CustomShellDb = db): Promise<PersonNeed[]> {
  const found = await Promise.all([
    takeDowns(workspaceId, database),
    claims(workspaceId, database),
    suggestions(workspaceId, database),
    changes(workspaceId, database),
  ])
  return found.flat().sort(byUrgency)
}

/** The faces of the people these rows are about, on their main role's colour, with the name beside them. */
async function withFaces<Row extends { personId: string }>(rows: Row[], database: CustomShellDb) {
  const people = rows.length ? await readPeople(inArray(directoryPeople.id, rows.map((row) => row.personId)), database) : []
  const byId = new Map(people.map((person) => [person.id, person]))
  return rows.flatMap((row) => {
    const person = byId.get(row.personId)
    if (!person) return []
    const { firstName, lastName, photo, photoFocus, roles } = person
    return [{ row, name: personName(person), face: { firstName, lastName, photo, photoFocus, color: roles[0]?.color ?? null } }]
  })
}

async function takeDowns(workspaceId: string, database: CustomShellDb): Promise<PersonNeed[]> {
  const rows = await database
    .select({
      personId: directoryPeople.id,
      since: min(directoryListingReports.createdAt),
      asked: sql<number>`count(*)::int`,
    })
    .from(directoryListingReports)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryListingReports.personId))
    .where(
      and(
        eq(directoryListingReports.workspaceId, workspaceId),
        eq(directoryListingReports.reason, "take_down"),
        eq(directoryListingReports.status, "open")
      )
    )
    .groupBy(directoryPeople.id)
  return (await withFaces(rows, database)).map(({ row, name, face }) => ({
    kind: "takeDown" as const,
    id: row.personId,
    name,
    face,
    why: row.asked > 1 ? `Asked ${row.asked} times for their page to come down` : "Asked for their page to come down",
    waitingSince: row.since ?? new Date(0),
  }))
}

async function claims(workspaceId: string, database: CustomShellDb): Promise<PersonNeed[]> {
  const rows = await database
    .select({
      id: directoryPersonClaims.id,
      personId: directoryPersonClaims.personId,
      email: directoryPersonClaims.contactEmail,
      provedBy: directoryListings.title,
      since: directoryPersonClaims.verifiedAt,
      createdAt: directoryPersonClaims.createdAt,
    })
    .from(directoryPersonClaims)
    .leftJoin(directoryListings, eq(directoryListings.id, directoryPersonClaims.provedByListingId))
    .where(and(eq(directoryPersonClaims.workspaceId, workspaceId), eq(directoryPersonClaims.status, "pending_review")))
  return (await withFaces(rows, database)).map(({ row, name, face }) => ({
    kind: "claim" as const,
    id: row.id,
    name,
    face,
    why: row.provedBy ? `The owner of ${row.provedBy} says this is them` : `${row.email} says this is them`,
    waitingSince: row.since ?? row.createdAt,
  }))
}

async function suggestions(workspaceId: string, database: CustomShellDb): Promise<PersonNeed[]> {
  const rows = await database
    .select({
      id: directoryPersonSuggestions.id,
      firstName: directoryPersonSuggestions.firstName,
      lastName: directoryPersonSuggestions.lastName,
      photo: directoryPersonSuggestions.photo,
      color: directoryPeopleRoles.color,
      thisIsMe: directoryPersonSuggestions.thisIsMe,
      email: directoryPersonSuggestions.contactEmail,
      since: directoryPersonSuggestions.verifiedAt,
      createdAt: directoryPersonSuggestions.createdAt,
    })
    .from(directoryPersonSuggestions)
    .leftJoin(directoryPeopleRoles, eq(directoryPeopleRoles.id, directoryPersonSuggestions.roleId))
    .where(and(eq(directoryPersonSuggestions.workspaceId, workspaceId), eq(directoryPersonSuggestions.status, "pending_review")))
  return Promise.all(
    rows.map(async (row) => ({
      kind: "suggestion" as const,
      id: row.id,
      name: personName(row),
      face: {
        firstName: row.firstName,
        lastName: row.lastName,
        photo: await photoUrlOf(row.photo),
        photoFocus: null,
        color: row.color ? readListingTypeColor(row.color) : null,
      },
      why: row.thisIsMe ? "Sent in their own details" : `Suggested by ${row.email}`,
      waitingSince: row.since ?? row.createdAt,
    }))
  )
}

async function changes(workspaceId: string, database: CustomShellDb): Promise<PersonNeed[]> {
  const rows = await database
    .select({ personId: directoryPersonEdits.personId, id: directoryPersonEdits.id, changes: directoryPersonEdits.changes, createdAt: directoryPersonEdits.createdAt })
    .from(directoryPersonEdits)
    .where(and(eq(directoryPersonEdits.workspaceId, workspaceId), eq(directoryPersonEdits.status, "pending")))
  return (await withFaces(rows, database)).map(({ row, name, face }) => {
    const asked = PERSON_OWNER_FIELDS.filter(({ key }) => key in (row.changes as object)).map(({ label }) => label.toLowerCase())
    return {
      kind: "change" as const,
      id: row.id,
      name,
      face,
      why: `Wants to change ${asked.length > 2 ? `${asked.length} things` : asked.join(" and ")}`,
      waitingSince: row.createdAt,
    }
  })
}
