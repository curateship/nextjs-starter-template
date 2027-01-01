import { eq } from "drizzle-orm"
import type Stripe from "stripe"

import { emptyRealEstateDetails, type RealEstateDetails } from "@/lib/real-estate/real-estate-fields"
import type { RealEstateUnitInput } from "@/lib/real-estate/real-estate-input"
import { uuid } from "@/server/auth/security"
import { setPageVisibility } from "@/server/content/pages"
import type { sendDirectoryEmail } from "@/server/directory/mail"
import { createListingType } from "@/server/directory/listing-types"
import { createListing, updateListing } from "@/server/directory/listings"
import { approvedClaim } from "@/server/jobs/test-jobs"
import type { PostingStripe } from "@/server/real-estate/posting-fee"
import { createRealEstate, publishRealEstate, updateRealEstate, type RealEstatePatch } from "@/server/real-estate/real-estate"
import { siteRealEstate } from "@/server/real-estate/schema"
import { saveRealEstateSettings } from "@/server/real-estate/settings"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * Two sites with a listing each and an admin, for the real estate tests. Dates
 * sit in 2099 so none has passed.
 *
 * Both sites have the Real estate page and the Post a property page switched
 * on, as an admin does in Admin → Pages before using either. They start off
 * on a site nobody has set, which `page-starts-off.test.ts` covers.
 */

export const AT = new Date("2099-01-05T17:00:00Z")
export const DAY_MS = 24 * 60 * 60 * 1000

export type RealEstateWorld = Awaited<ReturnType<typeof realEstateWorld>>

export async function realEstateWorld() {
  const { client, db: database } = await createTestDatabase()
  const a = await insertWorkspace(database, { name: "Alpha" })
  const b = await insertWorkspace(database, { name: "Beta" })
  const admin = await insertUser(database, { email: "admin@alpha.test" })
  const site = (workspace: { id: string; name: string }) => ({
    id: workspace.id,
    name: workspace.name,
    url: `https://${workspace.name.toLowerCase()}.test`,
  })
  const listing = async (workspaceId: string, title: string) => {
    const { id } = await createListing(workspaceId, { title }, database)
    return updateListing(workspaceId, id, { status: "published" }, database)
  }
  const realty = await listing(a.id, "Harbour Realty")
  const elsewhere = await listing(b.id, "Beta Homes")
  for (const workspace of [a, b]) {
    for (const path of ["/real-estate", "/post-a-property"]) {
      await setPageVisibility(workspace.id, { path, visibility: "everyone" }, database)
    }
  }
  return { client, database, alpha: site(a), beta: site(b), admin, realty, elsewhere }
}

export type AgentWorld = Awaited<ReturnType<typeof agentWorld>>

/**
 * The same world with an agent who looks after Harbour Realty, a listing
 * whose Type is ticked under "Who can add properties", and a stranger.
 */
export async function agentWorld() {
  const world = await realEstateWorld()
  const { database, alpha, realty } = world
  const agent = await insertUser(database, { email: "agent@harbour.test" })
  const stranger = await insertUser(database, { email: "stranger@other.test" })
  const type = await createListingType(alpha.id, { name: "Real estate agent", color: "blue" }, database)
  await updateListing(alpha.id, realty.id, { typeId: type.id }, database)
  await saveRealEstateSettings(alpha.id, { posterTypeIds: [type.id] }, database)
  const claimId = await approvedClaim(database, alpha.id, realty.id, agent.id)
  return { ...world, agent, stranger, typeId: type.id, claimId }
}

/** What an agent sends: a house, with the two lines and the tick Ontario asks for. */
export function agentSend(overrides: Partial<RealEstateDetails> = {}, units: RealEstateUnitInput[] = []) {
  return {
    details: house({ brokerageName: "Harbour Realty Inc., Brokerage", agentTitle: "broker", ...overrides }),
    units,
    consent: true,
  }
}

/** Stripe's checkout, kept in memory: what was asked for, and a way to say one was paid. */
export function fakeStripe() {
  const sessions = new Map<string, Stripe.Checkout.Session>()
  const keys = new Map<string, string>()
  const client: PostingStripe = {
    create: async (params, key) => {
      // The same key twice is the same checkout, as it is at Stripe.
      const made = keys.get(key)
      if (made) return sessions.get(made)!
      const line = params.line_items?.[0]?.price_data
      const session = {
        id: `cs_test_${sessions.size + 1}`,
        created: AT.getTime() / 1000,
        url: `https://pay.test/${sessions.size + 1}`,
        status: "open",
        payment_status: "unpaid",
        metadata: params.metadata ?? null,
        amount_total: line?.unit_amount ?? null,
        currency: line?.currency ?? null,
        success_url: params.success_url,
        cancel_url: params.cancel_url,
      } as unknown as Stripe.Checkout.Session
      sessions.set(session.id, session)
      keys.set(key, session.id)
      return session
    },
    retrieve: async (id) => {
      const session = sessions.get(id)
      if (!session) throw new Error("No such checkout session")
      return session
    },
    expire: async (id) => {
      Object.assign(sessions.get(id)!, { status: "expired" })
    },
  }
  return {
    client,
    sessions,
    /** The checkout whose page this is. */
    at: (url: string) => [...sessions.values()].find((session) => session.url === url)!,
    pay: (session: Stripe.Checkout.Session) => Object.assign(session, { status: "complete", payment_status: "paid" }),
  }
}

/** Stripe's own message that a checkout finished. */
export const paidEvent = (session: Stripe.Checkout.Session) =>
  ({ type: "checkout.session.completed", data: { object: session } }) as unknown as Stripe.Event

/** What an admin fills in for a house for sale. */
export function house(overrides: Partial<RealEstateDetails> = {}): RealEstateDetails {
  return {
    ...emptyRealEstateDetails(),
    title: "Brick house",
    description: "Three floors on a quiet street.",
    priceCents: 89_900_000,
    beds: 3,
    baths: 2.5,
    sizeSqft: 1450,
    address: "48 Sample Ave, Toronto, ON M6J 1G3",
    enquiryEmail: "agent@harbour.test",
    ...overrides,
  }
}

/** The same for a flat to rent. */
export function flat(overrides: Partial<RealEstateDetails> = {}): RealEstateDetails {
  return house({ deal: "rent", title: "Lake flat", priceCents: 240_000, beds: 1, baths: 1, sizeSqft: 620, ...overrides })
}

/** An active property posted by an admin. */
export async function activeProperty(
  world: RealEstateWorld,
  details: RealEstateDetails = house(),
  at: Date = AT,
  siteId = world.alpha.id,
  extra: Pick<RealEstatePatch, "listingId" | "listerName"> = {}
) {
  const { database, admin } = world
  const { id } = await createRealEstate(
    siteId,
    { title: details.title, deal: details.deal, listingId: null, listerName: "Corner Agency" },
    { userId: admin.id, email: "admin@alpha.test" },
    database
  )
  await updateRealEstate(siteId, id, { ...details, ...extra }, database)
  await publishRealEstate(siteId, id, admin.id, database, at)
  return id
}

export async function propertyRow(database: TestDatabase, id: string) {
  const [row] = await database.select().from(siteRealEstate).where(eq(siteRealEstate.id, id))
  return row
}

/**
 * A property somebody sent, or a change to a live one, waiting for an answer.
 * Written straight into the table, because the forms that send them come with
 * the parts about who posts.
 */
export async function waitingRow(
  world: RealEstateWorld,
  details: RealEstateDetails,
  options: { changes?: string; sentAt?: Date; siteId?: string } = {}
) {
  const id = uuid()
  const sentAt = options.sentAt ?? AT
  await world.database.insert(siteRealEstate).values({
    ...details,
    id,
    workspaceId: options.siteId ?? world.alpha.id,
    // A change keeps no address of its own: it is never a page.
    slug: options.changes ? `change-${id}` : `sent-${id.slice(0, 8)}`,
    status: "waiting",
    listerName: "Sent By Somebody",
    changesPropertyId: options.changes ?? null,
    submittedAt: sentAt,
    createdAt: sentAt,
    updatedAt: sentAt,
  })
  return id
}

type Email = Parameters<typeof sendDirectoryEmail>[0]

/** Keeps every email instead of sending it. */
export function mailbox() {
  const sent: Email[] = []
  const send = (async (email: Email) => {
    sent.push(email)
    return { delivered: true }
  }) as unknown as typeof sendDirectoryEmail
  return { sent, send }
}
