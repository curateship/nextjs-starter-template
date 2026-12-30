import type { PersonDetails } from "@/lib/directory-people/person-fields"
import { uuid } from "@/server/auth/security"
import { emptyPersonDetails, insertPerson, publishPerson, updatePerson, type PersonPlaceInput } from "@/server/directory-people/people"
import { createPeopleRole } from "@/server/directory-people/roles"
import { createListing, updateListing } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** Two sites, each with a role and a listing, for the people tests. Nothing may cross from one to the other. */

export const AT = new Date("2026-12-29T17:00:00Z")
export const DAY_MS = 24 * 60 * 60 * 1000

export type PeopleWorld = Awaited<ReturnType<typeof peopleWorld>>

export async function publishedListing(database: TestDatabase, workspaceId: string, title: string) {
  const { id } = await createListing(workspaceId, { title }, database)
  const contactLinks = { address: `${title}, Toronto`, menuLinks: [], socialLinks: [] }
  return updateListing(workspaceId, id, { status: "published", contactLinks }, database)
}

/** One database per test file. Every test gets two new sites in it, which is all the keeping apart these tests need. */
let shared: ReturnType<typeof createTestDatabase> | null = null

export async function closePeopleWorld() {
  const open = shared
  shared = null
  if (open) await (await open).client.close()
}

export async function peopleWorld() {
  resetPublicDirectoryCacheForTests()
  shared ??= createTestDatabase()
  const { db: database } = await shared
  const a = await insertWorkspace(database, { name: "Alpha" })
  const b = await insertWorkspace(database, { name: "Beta" })
  const admin = await insertUser(database, { email: `admin-${uuid()}@alpha.test` })
  const role = (site: string, name: string) => createPeopleRole(site, { name, color: "blue" }, database)
  const dentist = await role(a.id, "Dentist")
  const chef = await role(a.id, "Chef")
  const elsewhere = await role(b.id, "Dentist")
  return {
    database,
    alpha: a.id,
    beta: b.id,
    admin,
    dentist: dentist.id,
    chef: chef.id,
    betaDentist: elsewhere.id,
    smile: await publishedListing(database, a.id, "Bright Smile Dental"),
    bistro: await publishedListing(database, a.id, "Harbour Bistro"),
    betaPlace: await publishedListing(database, b.id, "Beta Clinic"),
  }
}

/** A person written straight in, published unless told otherwise. */
export async function addPerson(
  world: PeopleWorld,
  name: string,
  options: Partial<PersonDetails> & {
    site?: string
    roleIds?: string[]
    places?: PersonPlaceInput[]
    areaIds?: string[]
    privateEmail?: string
    status?: "draft" | "published"
    at?: Date
  } = {}
) {
  const { site = world.alpha, roleIds, places = [], areaIds = [], privateEmail, status = "published", at, ...details } = options
  const [firstName = "", ...rest] = name.split(" ")
  const made = await insertPerson(
    site,
    { ...emptyPersonDetails(), firstName, lastName: rest.join(" "), ...details },
    { roleIds: roleIds ?? [site === world.beta ? world.betaDentist : world.dentist], places, areaIds, userId: null },
    world.database
  )
  if (privateEmail) await updatePerson(site, made.id, { privateEmail }, world.database)
  if (status === "published") await publishPerson(site, made.id, {}, world.database, at)
  return made
}
