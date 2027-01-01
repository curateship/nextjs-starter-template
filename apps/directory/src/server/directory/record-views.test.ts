import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it } from "vitest"

import type { ViewedRecord } from "@/lib/posts/post-views"
import { uuid } from "@/server/auth/security"
import { createTrackerPlace, findTrackerPlace } from "@/server/city-tracker/places"
import { createListing } from "@/server/directory/listings"
import { readRecordViews } from "@/server/directory/record-views"
import { createPerson, findPerson } from "@/server/directory-people/people"
import { createEvent } from "@/server/events/events"
import { createJob, findJob } from "@/server/jobs/jobs"
import { createPost } from "@/server/posts/posts"
import { createRealEstate, findRealEstate } from "@/server/real-estate/real-estate"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"
import { recordVisit } from "@/server/traffic"

let client: PGlite
let database: TestDatabase
let alpha: string
let beta: string
let by: { userId: string; email: string }

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  alpha = (await insertWorkspace(database, { name: "Alpha" })).id
  beta = (await insertWorkspace(database, { name: "Beta" })).id
  const admin = await insertUser(database, { email: "admin@example.com" })
  by = { userId: admin.id, email: admin.email }
})

afterEach(async () => {
  await client.close()
})

const view = (path: string) =>
  recordVisit(
    { workspaceId: alpha, path, referrerDomain: "direct", device: "computer", audience: "visitor", visitorHash: uuid() },
    database,
    new Date()
  )

/** One of each in Alpha, with the address its page has. */
async function makeAll(): Promise<Record<ViewedRecord, { id: string; path: string }>> {
  const listing = await createListing(alpha, { title: "Joe's Diner", slug: "joes-diner" }, database)
  const event = await createEvent(alpha, { title: "Night market", when: { startDate: "2099-09-26", startTime: "18:00" } }, database)
  const post = await createPost(alpha, { title: "Best patios" }, database)
  const job = await findJob(alpha, (await createJob(alpha, { title: "Line cook", listingId: null }, by, database)).id, database)
  const property = await findRealEstate(alpha, (await createRealEstate(alpha, { title: "Brick loft", deal: "rent", listingId: null }, by, database)).id, database)
  const person = await findPerson(alpha, (await createPerson(alpha, { firstName: "Ana", lastName: "Silva" }, by, database)).id, database)
  const place = await findTrackerPlace(alpha, (await createTrackerPlace(alpha, { name: "Bar Nori" }, by, database)).id, database)
  return {
    listing: { id: listing.id, path: `/directory/${listing.slug}` },
    event: { id: event.id, path: `/events/${event.slug}` },
    post: { id: post.id, path: `/posts/${post.slug}` },
    job: { id: job!.id, path: `/jobs/${job!.slug}` },
    property: { id: property!.id, path: `/real-estate/${property!.slug}` },
    person: { id: person!.id, path: `/people/${person!.slug}` },
    place: { id: place!.id, path: `/city-tracker/${place!.slug}` },
  }
}

it("counts each kind's own page, and gives another site nothing", async () => {
  const made = await makeAll()
  const kinds = Object.keys(made) as ViewedRecord[]
  // A different number for each, so one kind can never pass on another's count.
  for (const [nth, kind] of kinds.entries()) for (let visit = 0; visit <= nth; visit++) await view(made[kind].path)
  for (const [nth, kind] of kinds.entries()) {
    expect((await readRecordViews(alpha, kind, made[kind].id, 7, database)).total, kind).toBe(nth + 1)
    expect((await readRecordViews(beta, kind, made[kind].id, 7, database)).total, `${kind} from another site`).toBe(0)
  }
})
