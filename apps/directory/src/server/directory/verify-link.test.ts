import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { db, setDbForTests } from "@/server/db"
import { handleDirectoryVerifyRequest } from "@/server/directory/verify-link"
import { saveRealEstateSettings } from "@/server/real-estate/settings"
import { postRealEstate, realEstateByManageLink } from "@/server/real-estate/submissions"
import { house, propertyRow, realEstateWorld, type RealEstateWorld } from "@/server/real-estate/test-real-estate"

/** The page a "confirm your email" link opens, for a property sent through Post a property. */

const told = vi.hoisted(() => vi.fn())
vi.mock("@/server/real-estate/posting-site", () => ({ tellAdminsAboutPostedProperty: told }))
vi.mock("@/server/real-estate/settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/real-estate/settings")>()),
  // Whether Stripe keys are saved, which a test cannot have.
  paymentsReady: async () => true,
}))

const realDb = db
let world: RealEstateWorld
beforeEach(async () => {
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-signing-key")
  world = await realEstateWorld()
  setDbForTests(world.database)
  await saveRealEstateSettings(world.alpha.id, { saleFeeCents: 4000 }, world.database)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  setDbForTests(realDb)
  await world.client.close()
})

const open = (token: string) =>
  handleDirectoryVerifyRequest(new Request(`https://alpha.test/api/directory-verify?kind=property&token=${token}`))

it("confirms once, and that page alone links to the poster's private page", async () => {
  const { alpha, database } = world
  const sent = await postRealEstate(
    alpha.id,
    { details: house(), posterName: "Sam Owner", posterEmail: "sam@owner.test", owns: true, photos: [] },
    { ip: "203.0.113.9" },
    database
  )
  if (sent.outcome !== "sent") throw new Error(sent.outcome)

  const first = await open(sent.token)
  expect(first.status).toBe(200)
  const html = await first.text()
  expect(html).toContain("Open my property")
  const href = /<a href="([^"]+)"/.exec(html)![1]!.replaceAll("&amp;", "&")
  const link = new URL(href, "https://alpha.test")
  expect(link.origin + link.pathname).toBe("https://alpha.test/real-estate/manage")
  const opened = await realEstateByManageLink(alpha.id, link.searchParams.get("p")!, link.searchParams.get("t")!, database)
  expect(opened?.id).toBe(sent.id)
  expect(await propertyRow(database, sent.id)).toMatchObject({ status: "waiting" })
  expect(told).toHaveBeenCalledTimes(1)

  // The same email opened later never hands the private link over again.
  const again = await (await open(sent.token)).text()
  expect(again).not.toContain("/real-estate/manage")
  expect(told).toHaveBeenCalledTimes(1)
})
