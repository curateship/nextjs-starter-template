import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { markRealEstateEnded } from "@/server/real-estate/real-estate"
import {
  activeProperty,
  AT,
  DAY_MS,
  flat,
  mailbox,
  propertyRow,
  realEstateWorld,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"
import { buildKeepUrl, endDueRealEstate, keepRealEstateUp, readKeepLink, sendEndingReminders } from "@/server/real-estate/upkeep"

/** The reminder a week before the end, and the link that keeps a property up (Part 7). */

let world: RealEstateWorld
beforeEach(async () => {
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-signing-key")
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await world.client.close()
})

const day = (count: number) => new Date(AT.getTime() + count * DAY_MS)
/** The `p` and `t` of the link in an email. */
const linkOf = (text: string) => {
  const url = new URL(text.match(/https?:\/\/[^\s"]+\/real-estate\/keep\?[^\s"]+/)![0])
  return { p: url.searchParams.get("p")!, t: url.searchParams.get("t")! }
}

describe("the reminder", () => {
  it("goes once for each end date, seven days before it", async () => {
    const { database } = world
    const id = await activeProperty(world, flat())
    const { sent, send } = mailbox()
    // The rental ends on day 30, so day 22 is too early and day 23 is in time.
    expect(await sendEndingReminders(database, day(22), send)).toBe(0)
    expect(await sendEndingReminders(database, day(23), send)).toBe(1)
    expect(await sendEndingReminders(database, day(24), send)).toBe(0)
    expect(sent).toHaveLength(1)
    // To whoever posted it.
    expect(sent[0]).toMatchObject({ to: "admin@alpha.test" })
    expect(sent[0]).toMatchObject({ action: { label: "Keep it up" } })
    expect(linkOf(JSON.stringify(sent[0])).p).toBe(id)
    expect((await propertyRow(database, id))!.remindedFor!.getTime()).toBe(day(30).getTime())
  })

  it("is not sent for a property that has ended", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat())
    await markRealEstateEnded(alpha.id, id, { how: "done", by: "admin" }, database, day(1))
    const { sent, send } = mailbox()
    expect(await sendEndingReminders(database, day(25), send)).toBe(0)
    expect(sent).toHaveLength(0)
  })
})

describe("the Keep it up link", () => {
  it("changes nothing when it is opened, and adds the days once when its button is clicked", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat())
    const { sent, send } = mailbox()
    await sendEndingReminders(database, day(25), send)
    const { p, t } = linkOf(JSON.stringify(sent[0]))
    expect(p).toBe(id)

    expect(await readKeepLink(alpha.id, p, t, database, day(26))).toMatchObject({ state: "ready", title: "Lake flat", days: 30 })
    expect((await propertyRow(database, id))!.endsAt!.getTime()).toBe(day(30).getTime())

    expect((await keepRealEstateUp(alpha.id, p, t, database, day(26))).state).toBe("kept")
    // From the old end date, not from the click.
    expect((await propertyRow(database, id))!.endsAt!.getTime()).toBe(day(60).getTime())
    // The same email cannot add them twice.
    expect(await keepRealEstateUp(alpha.id, p, t, database, day(26))).toEqual({ state: "used" })
    expect(await readKeepLink(alpha.id, p, t, database, day(26))).toEqual({ state: "used" })
    expect((await propertyRow(database, id))!.endsAt!.getTime()).toBe(day(60).getTime())

    // The new end date gets a reminder of its own.
    expect(await sendEndingReminders(database, day(54), send)).toBe(1)
    expect(sent).toHaveLength(2)
  })

  it("refuses a link nobody sent, and one opened on another site", async () => {
    const { database, alpha, beta } = world
    const id = await activeProperty(world, flat())
    const good = linkOf(buildKeepUrl(alpha.url, id, day(30)))
    expect(await keepRealEstateUp(alpha.id, id, "0".repeat(good.t.length), database, day(26))).toEqual({ state: "used" })
    expect(await keepRealEstateUp(alpha.id, id, "", database, day(26))).toEqual({ state: "used" })
    // Signed for another end date.
    const stale = linkOf(buildKeepUrl(alpha.url, id, day(31)))
    expect(await keepRealEstateUp(alpha.id, id, stale.t, database, day(26))).toEqual({ state: "used" })
    expect(await keepRealEstateUp(beta.id, id, good.t, database, day(26))).toEqual({ state: "used" })
    expect((await propertyRow(database, id))!.endsAt!.getTime()).toBe(day(30).getTime())
  })

  it("brings back a property whose days ran out, and never one that was sold, rented or taken down", async () => {
    const { database, alpha } = world
    const ranOut = await activeProperty(world, flat())
    const rented = await activeProperty(world, flat({ title: "Other flat" }))
    const links = { ranOut: linkOf(buildKeepUrl(alpha.url, ranOut, day(30))), rented: linkOf(buildKeepUrl(alpha.url, rented, day(30))) }
    await markRealEstateEnded(alpha.id, rented, { how: "done", by: "admin" }, database, day(10))
    await endDueRealEstate(database, day(32))
    expect((await propertyRow(database, ranOut))!.status).toBe("ended")

    expect((await keepRealEstateUp(alpha.id, ranOut, links.ranOut.t, database, day(33))).state).toBe("kept")
    expect(await propertyRow(database, ranOut)).toMatchObject({ status: "active", endReason: null, endedAt: null })
    expect((await propertyRow(database, ranOut))!.endsAt!.getTime()).toBe(day(60).getTime())
    expect(await keepRealEstateUp(alpha.id, rented, links.rented.t, database, day(12))).toEqual({ state: "used" })
    expect((await propertyRow(database, rented))!.status).toBe("ended")
  })

  it("is too late once even the new end date has passed", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat())
    const { t } = linkOf(buildKeepUrl(alpha.url, id, day(30)))
    await endDueRealEstate(database, day(31))
    expect(await keepRealEstateUp(alpha.id, id, t, database, day(61))).toEqual({ state: "used" })
  })
})
