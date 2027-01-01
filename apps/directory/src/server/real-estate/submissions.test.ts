import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { currentAddressFor } from "@/server/directory/old-addresses"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { decideRealEstate, returnUnpaidAndTell } from "@/server/real-estate/decisions"
import { readPublicRealEstate } from "@/server/real-estate/public"
import { findRealEstate, getRealEstateRecord, realEstateTabCounts, updateRealEstate } from "@/server/real-estate/real-estate"
import { saveRealEstateSettings } from "@/server/real-estate/settings"
import {
  confirmPostedRealEstate,
  endPostedRealEstate,
  forgetPostedRealEstate,
  postRealEstate,
  realEstateByManageLink,
  renewManageLink,
  resendConfirmLink,
  resendPostedRealEstate,
  sweepUnconfirmedRealEstate,
  withdrawPostedRealEstate,
  manageUrlFor,
  type PostedRealEstate,
} from "@/server/real-estate/submissions"
import {
  activeProperty,
  AT,
  DAY_MS,
  flat,
  house,
  mailbox,
  propertyRow,
  realEstateWorld,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"
import type { UploadedPhoto } from "@/server/real-estate/uploads"

/** Post a property, for somebody with no listing and no account, and their private link (Part 13). */

const keys = vi.hoisted(() => ({ on: true }))
vi.mock("@/server/real-estate/settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/real-estate/settings")>()),
  // Whether Stripe keys are saved, which a test cannot have.
  paymentsReady: async () => keys.on,
}))

let world: RealEstateWorld
beforeEach(async () => {
  keys.on = true
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-signing-key")
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
  await saveRealEstateSettings(world.alpha.id, { saleFeeCents: 4000, rentFeeCents: 1500 }, world.database)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await world.client.close()
})

const day = (count: number) => new Date(AT.getTime() + count * DAY_MS)
/** A JPG by its first bytes, which is all the check reads. */
const jpg = (name: string): UploadedPhoto => ({ name, type: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]) })
/** Keeps the photos' names instead of storing them. */
const stored: string[] = []
const store = async (photos: UploadedPhoto[]) => {
  stored.push(...photos.map((photo) => photo.name))
  return photos.map((photo) => ({
    path: `real-estate-submissions/${photo.name}`,
    url: `https://files.test/${photo.name}`,
    name: photo.name,
    type: photo.type,
    size: photo.bytes.byteLength,
  }))
}
const post = (overrides: Partial<Parameters<typeof postRealEstate>[1]> = {}, ip = "203.0.113.9", siteId = world.alpha.id) =>
  postRealEstate(
    siteId,
    { details: house(), posterName: "Sam Owner", posterEmail: "Sam@Owner.test", owns: true, photos: [], ...overrides },
    { ip, at: AT },
    world.database,
    store
  )
const sentOf = (result: PostedRealEstate) => {
  if (result.outcome !== "sent") throw new Error(result.outcome === "refused" ? result.problem : result.outcome)
  return result
}
const problemOf = (result: PostedRealEstate) => (result.outcome === "refused" ? result.problem : "")
const linkOf = (url: string) => {
  const link = new URL(url)
  return { p: link.searchParams.get("p")!, t: link.searchParams.get("t")! }
}

describe("a property sent through the form", () => {
  it("reaches the admin only once its sender's email is confirmed, and the link works once", async () => {
    const { database, alpha } = world
    const sent = sentOf(await post({ photos: [jpg("front.jpg"), jpg("kitchen.jpg")] }))
    expect(sent.email).toBe("sam@owner.test")
    expect(await findRealEstate(alpha.id, sent.id, database)).toMatchObject({
      status: "unconfirmed",
      source: "form",
      posterName: "Sam Owner",
      // Enquiries go to the address that is being proved, whatever was typed.
      enquiryEmail: "sam@owner.test",
      pays: true,
      featuredImage: "https://files.test/front.jpg",
      gallery: ["https://files.test/kitchen.jpg"],
      lister: { name: "Sam Owner" },
    })
    // In no list an admin sees, and on no page.
    expect(await realEstateTabCounts(alpha.id, {}, database)).toMatchObject({ waiting: 0, draft: 0, active: 0 })
    expect(await readPublicRealEstate(alpha, "brick-house", database)).toBeNull()

    expect(await confirmPostedRealEstate("not-the-token", database)).toEqual({ outcome: "unknown" })
    expect(await confirmPostedRealEstate(sent.token, database, day(1))).toMatchObject({
      outcome: "confirmed",
      id: sent.id,
      workspaceId: alpha.id,
      posterName: "Sam Owner",
    })
    expect((await realEstateTabCounts(alpha.id, {}, database)).waiting).toBe(1)
    expect(await confirmPostedRealEstate(sent.token, database, day(1))).toEqual({ outcome: "already" })
    expect((await getRealEstateRecord(alpha.id, sent.id, database))!.postedBy).toEqual({
      name: "Sam Owner",
      email: "sam@owner.test",
    })
  })

  it("asks for a name, an email, the owner's tick and real pictures, and stores nothing for one it refuses", async () => {
    expect(problemOf(await post({ posterName: " " }))).toContain("name")
    expect(problemOf(await post({ posterEmail: "sam" }))).toContain("email")
    expect(problemOf(await post({ owns: false }))).toContain("own this property")
    expect(problemOf(await post({ details: house({ priceCents: null }) }))).toContain("price")
    const text: UploadedPhoto = { name: "notes.jpg", type: "image/jpeg", bytes: new TextEncoder().encode("not a picture") }
    expect(problemOf(await post({ photos: [text] }))).not.toBe("")
    expect(problemOf(await post({ photos: Array.from({ length: 11 }, (_, index) => jpg(`${index}.jpg`)) }))).toContain("10 photos")
    expect(stored.filter((name) => name === "notes.jpg" || name === "0.jpg")).toEqual([])
    // An agent's lines never come in through this form.
    const sent = sentOf(await post({ details: house({ brokerageName: "Some Brokerage", agentTitle: "broker" }) }))
    expect(await propertyRow(world.database, sent.id)).toMatchObject({ brokerageName: "", agentTitle: null })
  })

  it("is off while there is no price for that kind of property, or no Stripe keys", async () => {
    const { database, beta } = world
    // Beta has no price at all.
    expect(problemOf(await post({}, "203.0.113.9", beta.id))).toContain("not taking properties")
    await saveRealEstateSettings(world.alpha.id, { rentFeeCents: null }, database)
    expect(problemOf(await post({ details: flat() }))).toContain("not taking properties")
    expect(sentOf(await post()).id).toBeTruthy()
    keys.on = false
    expect(problemOf(await post({ details: house({ title: "Another house" }) }))).toContain("not taking properties")
  })

  it("takes a double click as one, and five an hour from one visitor", async () => {
    const first = sentOf(await post())
    expect(await post()).toEqual({ outcome: "merged" })
    for (const title of ["Two", "Three", "Four"]) sentOf(await post({ details: house({ title }) }))
    // The double click counted too, so the next one is the sixth.
    expect(problemOf(await post({ details: house({ title: "Six" }) }))).toContain("in the last hour")
    // Another visitor is not held back by this one.
    expect(
      sentOf(await post({ details: house({ title: "Six" }), posterEmail: "pat@owner.test" }, "203.0.113.77")).id
    ).not.toBe(first.id)
  })

  it("takes five an hour for one email address, and thirty for the whole site, wherever they come from", async () => {
    // Somebody who changes their own address between sends is still writing to the one inbox.
    for (const [index, title] of ["One", "Two", "Three", "Four", "Five"].entries()) {
      sentOf(await post({ details: house({ title }) }, `203.0.113.${index + 1}`))
    }
    expect(problemOf(await post({ details: house({ title: "Six" }) }, "203.0.113.6"))).toContain("that email address")
    // Everybody together: 25 more, each from its own address to its own inbox, and the site has had its thirty.
    for (let count = 0; count < 25; count += 1) {
      sentOf(
        await post(
          { details: house({ title: `House ${count}` }), posterEmail: `owner${count}@owner.test` },
          `198.51.100.${count}`
        )
      )
    }
    expect(
      problemOf(await post({ details: house({ title: "One more" }), posterEmail: "last@owner.test" }, "198.51.100.200"))
    ).toContain("as many properties as it can")
  })

  it("is taken back when its confirming email could not be sent, so the form can be sent again", async () => {
    const { database, alpha } = world
    const sent = sentOf(await post({ photos: [jpg("front.jpg")] }))
    await forgetPostedRealEstate(alpha.id, sent.id, database)
    expect(await findRealEstate(alpha.id, sent.id, database)).toBeNull()
    // Not taken as a double click: there is nothing left to be the same as.
    expect(sentOf(await post()).id).not.toBe(sent.id)
    // Only one nobody has confirmed. A property that reached the admin stays.
    const kept = sentOf(await post({ details: house({ title: "Kept house" }) }))
    await confirmPostedRealEstate(kept.token, database, AT)
    await forgetPostedRealEstate(alpha.id, kept.id, database)
    expect(await findRealEstate(alpha.id, kept.id, database)).toMatchObject({ status: "waiting" })
  })

  it("sends the confirming email again with a new link, and the old one stops working", async () => {
    const { database, alpha, beta } = world
    const sent = sentOf(await post())
    // The same form again within the day is taken as a double click and emails nobody.
    expect(await post()).toEqual({ outcome: "merged" })
    const mail = mailbox()
    const again = (email: string, title: string, site = alpha) =>
      resendConfirmLink(site, { email, title }, { database, send: mail.send, at: day(2) })

    // Another address, another title and another site send nothing, and say nothing.
    await again("pat@owner.test", "Brick house")
    await again("sam@owner.test", "Another house")
    await again("sam@owner.test", "Brick house", beta)
    expect(mail.sent).toHaveLength(0)

    await again(" Sam@Owner.test", " brick   HOUSE ")
    expect(mail.sent).toHaveLength(1)
    expect(mail.sent[0]).toMatchObject({ to: "sam@owner.test", subject: "Confirm your email to send Brick house" })
    const token = new URL(mail.sent[0]!.action!.url).searchParams.get("token")!
    expect(await confirmPostedRealEstate(sent.token, database, day(4))).toEqual({ outcome: "unknown" })
    // Three days from the second email, not from the first.
    expect(await confirmPostedRealEstate(token, database, day(4))).toMatchObject({ outcome: "confirmed", id: sent.id })
    await again("sam@owner.test", "Brick house")
    expect(mail.sent).toHaveLength(1)
  })

  it("keeps the first link working when the second email can't be sent", async () => {
    const { database, alpha } = world
    const sent = sentOf(await post())
    const send = async () => {
      throw new Error("no mail today")
    }
    await expect(
      resendConfirmLink(alpha, { email: "sam@owner.test", title: "Brick house" }, { database, send, at: AT })
    ).rejects.toThrow("no mail today")
    expect(await confirmPostedRealEstate(sent.token, database, AT)).toMatchObject({ outcome: "confirmed", id: sent.id })
  })

  it("leaves an old address's forward alone until an admin approves it", async () => {
    const { database, alpha, admin } = world
    // A property that moved from /real-estate/brick-house, so that address forwards to it.
    const moved = await activeProperty(world)
    await updateRealEstate(alpha.id, moved, { slug: "red-brick-house" }, database)
    const sent = sentOf(await post({ details: house({ address: "77 Other St, Toronto" }) }))
    expect((await propertyRow(database, sent.id))!.slug).toBe("brick-house")
    // Nobody has read it, so what a stranger typed has taken nothing away.
    expect(await currentAddressFor(alpha.id, "property", "brick-house", database)).toBe("red-brick-house")
    await confirmPostedRealEstate(sent.token, database, AT)
    expect(await currentAddressFor(alpha.id, "property", "brick-house", database)).toBe("red-brick-house")
    await decideRealEstate(alpha, sent.id, { approve: true, adminId: admin.id }, { database, send: mailbox().send, at: AT })
    expect(await currentAddressFor(alpha.id, "property", "brick-house", database)).toBeNull()
  })

  it("is deleted, photos and all, when nobody confirms it", async () => {
    const { database, alpha } = world
    const sent = sentOf(await post({ photos: [jpg("front.jpg")] }))
    expect(await confirmPostedRealEstate(sent.token, database, day(4))).toEqual({ outcome: "expired" })
    expect(await sweepUnconfirmedRealEstate(database, day(6))).toBe(0)
    expect(await sweepUnconfirmedRealEstate(database, day(8))).toBe(1)
    expect(await findRealEstate(alpha.id, sent.id, database)).toBeNull()
  })
})

describe("the poster's private link", () => {
  /** Sent, confirmed and approved: it waits for its $40, and the email holds the link. */
  async function approved() {
    const { database, alpha, admin } = world
    const sent = sentOf(await post())
    await confirmPostedRealEstate(sent.token, database, AT)
    const mail = mailbox()
    const answer = await decideRealEstate(alpha, sent.id, { approve: true, adminId: admin.id }, { database, send: mail.send, at: AT })
    return { id: sent.id, answer, mail: mail.sent }
  }

  it("comes with the approval, which says what to pay, and opens the property on its own site only", async () => {
    const { database, alpha, beta } = world
    const { id, answer, mail } = await approved()
    expect(answer).toMatchObject({ approved: true, unpaid: true, emailed: true })
    expect(mail[0]).toMatchObject({ to: "sam@owner.test", action: { label: "Pay and put it up" } })
    expect(mail[0]!.lines.join(" ")).toContain("It costs $40")
    const { p, t } = linkOf(mail[0]!.action!.url)
    expect(p).toBe(id)
    expect(await realEstateByManageLink(alpha.id, p, t, database)).toMatchObject({ id, status: "unpaid", feeCents: 4000 })
    expect(await realEstateByManageLink(beta.id, p, t, database)).toBeNull()
    expect(await realEstateByManageLink(alpha.id, p, `${t.slice(0, -1)}${t.endsWith("0") ? 1 : 0}`, database)).toBeNull()
    expect(await realEstateByManageLink(alpha.id, p, "", database)).toBeNull()
  })

  it("withdraws a property that still waits, and a wrong link changes nothing", async () => {
    const { database, alpha, beta } = world
    const sent = sentOf(await post({ photos: [jpg("front.jpg")] }))
    // Before the email is confirmed there is nothing in the queue to take back.
    const { p, t } = linkOf(await manageUrlFor(alpha.url, alpha.id, sent.id, database))
    expect(await withdrawPostedRealEstate(alpha.id, p, t, database)).toMatchObject({ withdrawn: false })
    await confirmPostedRealEstate(sent.token, database, AT)

    expect(await withdrawPostedRealEstate(alpha.id, p, "wrong", database)).toMatchObject({ withdrawn: false })
    expect(await withdrawPostedRealEstate(beta.id, p, t, database)).toMatchObject({ withdrawn: false })
    expect(await propertyRow(database, sent.id)).toMatchObject({ status: "waiting" })

    expect(await withdrawPostedRealEstate(alpha.id, p, t, database)).toEqual({ withdrawn: true })
    expect(await propertyRow(database, sent.id)).toBeUndefined()
    // The link opens nothing now, and the same property can be sent again.
    expect(await realEstateByManageLink(alpha.id, p, t, database)).toBeNull()
    expect(sentOf(await post()).id).not.toBe(sent.id)
  })

  it("withdraws nothing once the admin has answered", async () => {
    const { database, alpha } = world
    const { id, mail } = await approved()
    const { p, t } = linkOf(mail[0]!.action!.url)
    expect(await withdrawPostedRealEstate(alpha.id, p, t, database)).toMatchObject({ withdrawn: false })
    expect(await propertyRow(database, id)).toMatchObject({ status: "unpaid" })
  })

  it("stops working when an admin sends a new one", async () => {
    const { database, alpha } = world
    const { id, mail } = await approved()
    const old = linkOf(mail[0]!.action!.url)
    const renewed = await renewManageLink(alpha, id, database)
    expect(renewed).toMatchObject({ to: "sam@owner.test", title: "Brick house" })
    expect(await realEstateByManageLink(alpha.id, old.p, old.t, database)).toBeNull()
    const next = linkOf(renewed!.url)
    expect(await realEstateByManageLink(alpha.id, next.p, next.t, database)).toMatchObject({ id })
    // An admin's own property has no private link to renew.
    expect(await renewManageLink(alpha, "no-such-property", database)).toBeNull()
  })

  it("sends an unpaid property again after its 14 days, and ends one that is up", async () => {
    const { database, alpha } = world
    const { id, mail } = await approved()
    const { p, t } = linkOf(mail[0]!.action!.url)
    // Nothing to send again while it still waits for its payment.
    expect(await resendPostedRealEstate(alpha.id, p, t, database, day(1))).toMatchObject({ sent: false })

    const told = mailbox()
    await returnUnpaidAndTell(database, day(15), told.send)
    expect(told.sent[0]).toMatchObject({ to: "sam@owner.test", action: { label: "Open my property" } })
    // With no Stripe keys nobody can pay, so it says so and stays where it is.
    keys.on = false
    expect(await resendPostedRealEstate(alpha.id, p, t, database, day(15))).toEqual({
      sent: false,
      problem: "This site is not taking properties through this form yet.",
    })
    keys.on = true
    expect(await resendPostedRealEstate(alpha.id, p, t, database, day(15))).toMatchObject({ sent: true })
    expect(await propertyRow(database, id)).toMatchObject({ status: "waiting", feeCents: null })

    // Up, it can be marked as sold from the same link, and by nobody without it.
    await database.execute(`update real_estate_properties set status = 'active', listed_at = now(), ends_at = now() + interval '90 days' where id = '${id}'`)
    expect(await endPostedRealEstate(alpha.id, p, "wrong", { how: "done", showAsEnded: false }, database)).toMatchObject({
      ended: false,
    })
    expect(await endPostedRealEstate(alpha.id, p, t, { how: "done", showAsEnded: true }, database)).toEqual({
      ended: true,
      reason: "sold",
    })
    expect(await propertyRow(database, id)).toMatchObject({ status: "ended", endReason: "sold", showAsEnded: true })
  })
})
