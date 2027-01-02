import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { saveListingAsAdmin } from "@/server/directory/listings"
import {
  decideRealEstate,
  deleteRealEstateForAdmin,
  handleRealEstateStripeEvent,
  returnUnpaidAndTell,
} from "@/server/real-estate/decisions"
import { sendOwnerRealEstate } from "@/server/real-estate/owner-real-estate"
import {
  activatePostingSession,
  closeOpenCheckouts,
  confirmPostingPayment,
  settleOpenCheckout,
  startPostingCheckout,
} from "@/server/real-estate/posting-fee"
import { endRealEstate, markRealEstateEnded, updateRealEstate } from "@/server/real-estate/real-estate"
import { saveRealEstateSettings } from "@/server/real-estate/settings"
import {
  agentSend,
  agentWorld,
  AT,
  DAY_MS,
  fakeStripe,
  mailbox,
  paidEvent,
  propertyRow,
  type AgentWorld,
} from "@/server/real-estate/test-real-estate"
import { keepRealEstateUp, readKeepLink, sendEndingReminders } from "@/server/real-estate/upkeep"

/** Two free properties, then pay, and paying to keep a paid one up (Parts 7 and 12). */

vi.mock("@/server/real-estate/settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/real-estate/settings")>()),
  // Stripe keys are saved, which a test cannot have.
  paymentsReady: async () => true,
}))

let world: AgentWorld
beforeEach(async () => {
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-signing-key")
  resetPublicDirectoryCacheForTests()
  world = await agentWorld()
  // Every property costs from the first, so each test starts at the payment.
  await saveRealEstateSettings(world.alpha.id, { freeProperties: 0, saleFeeCents: 4000 }, world.database)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await world.client.close()
})

const day = (count: number) => new Date(AT.getTime() + count * DAY_MS)

/** A property the agent sent and an admin approved on day 0: it waits for $40. */
async function approvedUnpaid(overrides = {}) {
  const { database, alpha, agent, claimId, admin } = world
  const sent = await sendOwnerRealEstate(agent.id, claimId, agentSend(overrides), database)
  if (sent.outcome !== "sent") throw new Error(sent.problem)
  await decideRealEstate(alpha, sent.id, { approve: true, adminId: admin.id }, { database, send: mailbox().send, at: AT })
  return sent.id
}
const checkout = (id: string, stripe: ReturnType<typeof fakeStripe>, at = day(1)) =>
  startPostingCheckout(
    world.alpha,
    id,
    "post",
    { email: "agent@harbour.test", cancelUrl: "https://alpha.test/my/business/properties" },
    { database: world.database, client: stripe.client, at }
  )
const payUrl = (answer: Awaited<ReturnType<typeof checkout>>) => {
  if (answer.outcome !== "pay") throw new Error(`Expected a payment page, got ${answer.outcome}`)
  return answer.url
}

describe("paying for an approved property", () => {
  it("puts it up once, however many times Stripe and the poster's return both say it was paid", async () => {
    const { database } = world
    const id = await approvedUnpaid()
    const stripe = fakeStripe()
    const url = payUrl(await checkout(id, stripe))
    // A second click gets the same page, not a second charge.
    expect(payUrl(await checkout(id, stripe))).toBe(url)
    expect(stripe.sessions.size).toBe(1)
    const session = stripe.at(url)
    expect(session).toMatchObject({ amount_total: 4000, currency: "cad" })
    expect(session.success_url).toBe("https://alpha.test/real-estate/paid?s={CHECKOUT_SESSION_ID}")

    // Not paid yet: nothing moves.
    expect(await activatePostingSession(session, { database, at: day(1) })).toEqual({ outcome: "waiting" })
    expect((await propertyRow(database, id))!.status).toBe("unpaid")

    stripe.pay(session)
    const mail = mailbox()
    // Stripe says so twice, and the poster comes back as well.
    expect(await handleRealEstateStripeEvent(paidEvent(session), { database, send: mail.send, at: day(1) })).toBe(true)
    const up = (await propertyRow(database, id))!
    expect(up).toMatchObject({ status: "active", paidSessionId: session.id })
    expect(up.endsAt!.getTime()).toBe(day(91).getTime())

    expect(await handleRealEstateStripeEvent(paidEvent(session), { database, send: mail.send, at: day(3) })).toBe(true)
    expect(await confirmPostingPayment(world.alpha.id, session.id, { database, client: stripe.client, at: day(4) })).toMatchObject({
      outcome: "up",
      fresh: false,
    })
    const still = (await propertyRow(database, id))!
    expect(still.endsAt!.getTime()).toBe(day(91).getTime())
    expect(still.listedAt!.getTime()).toBe(day(1).getTime())
    // One payment, one email.
    expect(mail.sent).toHaveLength(1)
    expect(mail.sent[0]).toMatchObject({ to: "agent@harbour.test", subject: "Brick house is on Alpha" })
    // Asked to pay again, it is simply up.
    expect(await checkout(id, stripe)).toEqual({ outcome: "up" })
  })

  it("refuses another amount, another site's return, and a message about anything else", async () => {
    const { database, beta } = world
    const id = await approvedUnpaid()
    const stripe = fakeStripe()
    const session = stripe.pay(stripe.at(payUrl(await checkout(id, stripe))))

    expect(await activatePostingSession({ ...session, amount_total: 100 }, { database })).toEqual({ outcome: "refused" })
    expect(await confirmPostingPayment(beta.id, session.id, { database, client: stripe.client })).toEqual({ outcome: "refused" })
    expect(await confirmPostingPayment(world.alpha.id, "cs_test_nobody", { database, client: stripe.client })).toEqual({
      outcome: "refused",
    })
    const other = { ...session, metadata: { kind: "cms_featured" } }
    expect(await handleRealEstateStripeEvent(paidEvent(other), { database, send: mailbox().send })).toBe(false)
    expect((await propertyRow(database, id))!.status).toBe("unpaid")
  })

  it("has no payment page for a property that is not waiting for one", async () => {
    const { database, agent, claimId } = world
    const sent = await sendOwnerRealEstate(agent.id, claimId, agentSend(), database)
    if (sent.outcome !== "sent") throw new Error(sent.problem)
    expect(await checkout(sent.id, fakeStripe())).toMatchObject({ outcome: "refused" })
  })
})

describe("an approved property nobody pays for", () => {
  it("goes back after 14 days, its poster is told, and a payment that arrives late still puts it up", async () => {
    const { database } = world
    const id = await approvedUnpaid()
    const stripe = fakeStripe()
    const session = stripe.at(payUrl(await checkout(id, stripe, day(13))))

    const mail = mailbox()
    expect(await returnUnpaidAndTell(database, day(14), mail.send)).toBe(0)
    expect(await returnUnpaidAndTell(database, day(15), mail.send)).toBe(1)
    expect((await propertyRow(database, id))!.status).toBe("draft")
    expect(mail.sent[0]).toMatchObject({ to: "agent@harbour.test", subject: "Brick house was not paid for" })

    // The payment page was still open, and they paid on it a moment later.
    stripe.pay(session)
    expect(await activatePostingSession(session, { database, at: day(15) })).toMatchObject({ outcome: "up", fresh: true })
    expect((await propertyRow(database, id))!.status).toBe("active")
  })

  it("has its old payment page closed before it is sent again", async () => {
    const { database, alpha } = world
    const id = await approvedUnpaid()
    const stripe = fakeStripe()
    const session = stripe.at(payUrl(await checkout(id, stripe)))
    await returnUnpaidAndTell(database, day(15), mailbox().send)

    expect(await settleOpenCheckout(alpha.id, id, { database, client: stripe.client })).toBe(false)
    expect(session.status).toBe("expired")

    // Had it been paid a moment before, it goes up instead of back in the queue.
    const other = await approvedUnpaid({ title: "Second house", address: "9 Sample Ave, Toronto" })
    const paid = stripe.pay(stripe.at(payUrl(await checkout(other, stripe))))
    expect(await settleOpenCheckout(alpha.id, other, { database, client: stripe.client, at: day(2) })).toBe(true)
    expect(await propertyRow(database, other)).toMatchObject({ status: "active", paidSessionId: paid.id })
  })
})

describe("an approved property that is deleted or turned down while its payment page is open", () => {
  it("has the page closed first, and one paid for a moment ago is kept and goes up", async () => {
    const { database, alpha, realty, admin } = world
    const stripe = fakeStripe()
    const open = await approvedUnpaid()
    const paid = await approvedUnpaid({ title: "Second house", address: "9 Sample Ave, Toronto" })
    const untouched = await approvedUnpaid({ title: "Third house", address: "11 Sample Ave, Toronto" })
    const openPage = stripe.at(payUrl(await checkout(open, stripe)))
    stripe.pay(stripe.at(payUrl(await checkout(paid, stripe))))

    const answer = await deleteRealEstateForAdmin(alpha.id, [open, paid, untouched], { database, client: stripe.client, at: day(2) })
    expect(answer.done.sort()).toEqual([open, untouched].sort())
    expect(answer.kept).toEqual([paid])
    expect(openPage.status).toBe("expired")
    expect(await propertyRow(database, paid)).toMatchObject({ status: "active" })
    expect(await propertyRow(database, open)).toBeUndefined()

    // A listing closed for good turns its waiting properties down, and closes their pages too.
    const fourth = await approvedUnpaid({ title: "Fourth house", address: "13 Sample Ave, Toronto" })
    const fourthPage = stripe.at(payUrl(await checkout(fourth, stripe)))
    expect(await closeOpenCheckouts(alpha.id, { listingIds: [realty.id] }, { database, client: stripe.client })).toEqual([])
    expect(fourthPage.status).toBe("expired")
    await saveListingAsAdmin(alpha.id, realty.id, { status: "closed" }, admin.id, database)
    expect(await propertyRow(database, fourth)).toMatchObject({ status: "refused" })
    // Another site's page is never touched.
    expect(await closeOpenCheckouts(world.beta.id, { ids: [paid] }, { database, client: stripe.client })).toEqual([])
  })
})

describe("keeping a paid property up", () => {
  it("costs its price again, and the days are added once, when the payment arrives", async () => {
    const { database, alpha } = world
    const id = await approvedUnpaid()
    const stripe = fakeStripe()
    stripe.pay(stripe.at(payUrl(await checkout(id, stripe))))
    await confirmPostingPayment(alpha.id, "cs_test_1", { database, client: stripe.client, at: day(1) })

    // Day 91 is its end, so the reminder goes on day 84.
    const mail = mailbox()
    expect(await sendEndingReminders(database, day(85), mail.send)).toBe(1)
    const link = new URL(JSON.stringify(mail.sent[0]).match(/https?:\/\/[^\s"]+\/real-estate\/keep\?[^\s"]+/)![0])
    const p = link.searchParams.get("p")!
    const t = link.searchParams.get("t")!

    expect(await readKeepLink(alpha.id, p, t, database, day(86))).toMatchObject({ state: "ready", price: "$40" })
    const answer = await keepRealEstateUp(alpha.id, p, t, database, day(86), stripe.client)
    if (answer.state !== "pay") throw new Error(`Expected a payment page, got ${answer.state}`)
    // Nothing is added until it is paid.
    expect((await propertyRow(database, id))!.endsAt!.getTime()).toBe(day(91).getTime())

    const session = stripe.pay(stripe.at(answer.url))
    const told = mailbox()
    await handleRealEstateStripeEvent(paidEvent(session), { database, send: told.send, at: day(86) })
    await handleRealEstateStripeEvent(paidEvent(session), { database, send: told.send, at: day(87) })
    expect((await propertyRow(database, id))!.endsAt!.getTime()).toBe(day(181).getTime())
    expect(told.sent).toHaveLength(1)
    expect(told.sent[0]!.subject).toContain("stays up until")
    // The link was for the old end date, so it is used up.
    expect(await readKeepLink(alpha.id, p, t, database, day(88))).toEqual({ state: "used" })
  })

  it("gives the days even when an admin moved the end while the poster was paying, and gives them once", async () => {
    const { database, alpha } = world
    const id = await approvedUnpaid()
    const stripe = fakeStripe()
    stripe.pay(stripe.at(payUrl(await checkout(id, stripe))))
    await confirmPostingPayment(alpha.id, "cs_test_1", { database, client: stripe.client, at: day(1) })
    const keepPage = async (at: Date) => {
      const answer = await startPostingCheckout(alpha, id, "keep", { email: "", cancelUrl: "" }, { database, client: stripe.client, at })
      const session = stripe.at(payUrl(answer))
      return Object.assign(session, { created: at.getTime() / 1000 })
    }
    const ends = async () => (await propertyRow(database, id))!.endsAt!
    const paying = await keepPage(day(86))
    // A bank payment: the page is finished with and the money is still on its way, so it can't be closed.
    Object.assign(paying, { status: "complete" })

    vi.useFakeTimers({ now: day(86), toFake: ["Date"] })
    const moved = new Date(day(100))
    await updateRealEstate(alpha.id, id, { endsOn: moved.toISOString().slice(0, 10) }, database, { client: stripe.client })
    vi.useRealTimers()
    const before = await ends()
    expect(before.getTime()).toBeGreaterThan(day(91).getTime())

    stripe.pay(paying)
    await activatePostingSession(paying, { database, at: day(87) })
    expect((await ends()).getTime()).toBe(before.getTime() + 90 * DAY_MS)
    await activatePostingSession(paying, { database, at: day(88) })
    expect((await ends()).getTime()).toBe(before.getTime() + 90 * DAY_MS)

    // Another stretch is paid for, and then Stripe says the first one again.
    const next = stripe.pay(await keepPage(day(150)))
    await activatePostingSession(next, { database, at: day(150) })
    expect(await activatePostingSession(paying, { database, at: day(151) })).toEqual({ outcome: "refused" })
    expect((await ends()).getTime()).toBe(before.getTime() + 180 * DAY_MS)
  })

  it("closes the open payment page when an admin moves the end, and never takes paid days away", async () => {
    const { database, alpha } = world
    const id = await approvedUnpaid()
    const stripe = fakeStripe()
    stripe.pay(stripe.at(payUrl(await checkout(id, stripe))))
    await confirmPostingPayment(alpha.id, "cs_test_1", { database, client: stripe.client, at: day(1) })
    const answer = await startPostingCheckout(alpha, id, "keep", { email: "", cancelUrl: "" }, { database, client: stripe.client, at: day(86) })
    const move = (to: Date) =>
      updateRealEstate(alpha.id, id, { endsOn: to.toISOString().slice(0, 10) }, database, { client: stripe.client })
    vi.useFakeTimers({ now: day(86), toFake: ["Date"] })
    await expect(move(day(88))).rejects.toThrow("paid for")
    await move(day(100))
    vi.useRealTimers()
    expect(stripe.at(payUrl(answer)).status).toBe("expired")
  })

  it("has its payment page closed when the property is sold, taken down or deleted before it is paid", async () => {
    const { database, alpha } = world
    const stripe = fakeStripe()
    /** A paid property that is up, with a Keep it up payment page opened on day 86. */
    const withKeepPage = async (overrides = {}) => {
      const id = await approvedUnpaid(overrides)
      const paid = stripe.pay(stripe.at(payUrl(await checkout(id, stripe))))
      await confirmPostingPayment(alpha.id, paid.id, { database, client: stripe.client, at: day(1) })
      const keep = await startPostingCheckout(
        alpha,
        id,
        "keep",
        { email: "agent@harbour.test", cancelUrl: "https://alpha.test/real-estate/keep" },
        { database, client: stripe.client, at: day(86) }
      )
      return { id, page: stripe.at(payUrl(keep)) }
    }
    const sold = await withKeepPage()
    const down = await withKeepPage({ title: "Second house", address: "9 Sample Ave, Toronto" })
    const deleted = await withKeepPage({ title: "Third house", address: "11 Sample Ave, Toronto" })
    expect([sold.page.status, down.page.status, deleted.page.status]).toEqual(["open", "open", "open"])

    await markRealEstateEnded(alpha.id, sold.id, { how: "done", by: "poster" }, database, day(86), { client: stripe.client })
    expect(sold.page.status).toBe("expired")
    expect((await endRealEstate(alpha.id, [down.id], database, { client: stripe.client })).done).toEqual([down.id])
    expect(down.page.status).toBe("expired")
    const answer = await deleteRealEstateForAdmin(alpha.id, [deleted.id], { database, client: stripe.client, at: day(86) })
    expect(answer).toEqual({ done: [deleted.id], kept: [] })
    expect(deleted.page.status).toBe("expired")
    // The page each was first paid for on is left as it was.
    expect([...stripe.sessions.values()].filter((session) => session.payment_status === "paid")).toHaveLength(3)
  })
})
