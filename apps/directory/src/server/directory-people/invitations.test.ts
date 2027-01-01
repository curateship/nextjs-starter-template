import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { createPersonClaim, listPersonClaims, reviewPersonClaim, verifyPersonClaim } from "@/server/directory-people/claims"
import { listInvitations, sendInvitations } from "@/server/directory-people/invitations"
import { updatePerson } from "@/server/directory-people/people"
import { addPerson, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import type { DirectoryEmail, sendDirectoryEmail } from "@/server/directory/mail"
import { recordOutreachOptOut } from "@/server/directory/outreach"
import { saveDirectorySettings } from "@/server/directory/settings"
import { insertUser } from "@/server/test-support"

/** Inviting people to look after their own page (task people/01, Part 53). */

let world: PeopleWorld
let sent: DirectoryEmail[]
const send = (async (message: DirectoryEmail) => {
  sent.push(message)
  return { delivered: false }
}) as unknown as typeof sendDirectoryEmail

beforeEach(async () => {
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "invitations-test-key")
  world = await peopleWorld()
  sent = []
  await setPageVisibility(world.alpha, { path: "/people", visibility: "everyone" }, world.database)
})
afterEach(() => vi.unstubAllEnvs())
afterAll(closePeopleWorld)

const invite = (ids: string[], how = send) => sendInvitations(world.alpha, world.admin.id, ids, world.database, how)
const list = async () => (await listInvitations(world.alpha, {}, world.database)).people.map((each) => [each.name, each.status])

describe("invitations", () => {
  it("lists published, unclaimed people with an address, on their own site", async () => {
    const { database, alpha, beta, admin } = world
    await addPerson(world, "Ria Ready", { privateEmail: "ria@x.test" })
    await addPerson(world, "Nat Noemail")
    await addPerson(world, "Dee Draft", { privateEmail: "dee@x.test", status: "draft" })
    await addPerson(world, "Bea Beta", { site: beta, privateEmail: "bea@x.test" })
    const taken = await addPerson(world, "Tia Taken", { privateEmail: "tia@x.test" })
    const user = await insertUser(database)
    await verifyPersonClaim((await createPersonClaim(alpha, taken.id, user.id, { contactEmail: user.email }, database)).token, database)
    const [claim] = (await listPersonClaims(alpha, {}, database)).claims
    await reviewPersonClaim(alpha, claim!.id, { decision: "approve", reviewerId: admin.id }, database)
    expect(await list()).toEqual([["Ria Ready", "ready"]])
  })

  it("sorts by last name or the day invited, and one never invited is last", async () => {
    const [ann, bob] = [await addPerson(world, "Ann Zed", { privateEmail: "ann@x.test" }), await addPerson(world, "Bob Young", { privateEmail: "bob@x.test" })]
    await addPerson(world, "Cy Xu", { privateEmail: "cy@x.test" })
    await invite([bob.id])
    await new Promise((later) => setTimeout(later, 5))
    await invite([ann.id])
    const order = async (options: Parameters<typeof listInvitations>[1]) => (await listInvitations(world.alpha, options, world.database)).people.map((each) => each.firstName)
    expect(await order({})).toEqual(["Cy", "Bob", "Ann"])
    expect(await order({ sort: "name", direction: "desc" })).toEqual(["Ann", "Bob", "Cy"])
    expect(await order({ sort: "invited" })).toEqual(["Ann", "Bob", "Cy"])
    expect(await order({ sort: "invited", direction: "asc" })).toEqual(["Bob", "Ann", "Cy"])
  })

  it("narrows to where an invitation stands", async () => {
    const ann = await addPerson(world, "Ann Zed", { privateEmail: "ann@x.test" })
    await addPerson(world, "Bob Young", { privateEmail: "bob@x.test" })
    await addPerson(world, "Cy Xu", { privateEmail: "cy@x.test" })
    await invite([ann.id])
    await recordOutreachOptOut("cy@x.test", world.database)
    for (const [status, name] of [["ready", "Bob Young"], ["sent", "Ann Zed"], ["opted_out", "Cy Xu"]] as const) {
      const { people, total } = await listInvitations(world.alpha, { status }, world.database)
      expect([status, people.map((each) => each.name), total]).toEqual([status, [name], 1])
    }
  })

  it("links to claim and to take down, and writes to one address once", async () => {
    const { database, alpha } = world
    const ria = await addPerson(world, "Ria Ready", { privateEmail: "ria@x.test" })
    expect(await invite([ria.id, ria.id])).toEqual({ sent: [ria.id], skipped: [], failed: [] })
    expect(sent[0]!.action?.url).toContain(`/people/${ria.slug}?claim=start`)
    expect(sent[0]!.lines.join(" ")).toContain(`/people/${ria.slug}?report=start`)
    expect(sent[0]!.unsubscribeUrl).toBeTruthy()
    expect(await invite([ria.id])).toMatchObject({ sent: [], skipped: [ria.id] })
    // A corrected address is a new one to write to.
    await updatePerson(alpha, ria.id, { privateEmail: "ria.new@x.test" }, database)
    expect(await invite([ria.id])).toMatchObject({ sent: [ria.id] })
    expect(sent).toHaveLength(2)
    expect(await list()).toEqual([["Ria Ready", "sent"]])
  })

  it("never writes to somebody who opted out, on any site", async () => {
    const ria = await addPerson(world, "Ria Ready", { privateEmail: "out@x.test" })
    await recordOutreachOptOut("OUT@x.test", world.database)
    expect(await list()).toEqual([["Ria Ready", "opted_out"]])
    expect(await invite([ria.id])).toMatchObject({ sent: [], skipped: [ria.id] })
    expect(sent).toEqual([])
  })

  it("can be tried again after the email failed", async () => {
    const ria = await addPerson(world, "Ria Ready", { privateEmail: "ria@x.test" })
    const broken = (async () => {
      throw new Error("No mail server")
    }) as unknown as typeof sendDirectoryEmail
    expect(await invite([ria.id], broken)).toMatchObject({ failed: [ria.id] })
    expect(await invite([ria.id])).toMatchObject({ sent: [ria.id] })
  })

  it("waits for the People page to be open to everyone and for claims to be on", async () => {
    const { database, alpha } = world
    const ria = await addPerson(world, "Ria Ready", { privateEmail: "ria@x.test" })
    await setPageVisibility(alpha, { path: "/people", visibility: "members" }, database)
    await expect(invite([ria.id])).rejects.toThrow("People page")
    await setPageVisibility(alpha, { path: "/people", visibility: "everyone" }, database)
    await saveDirectorySettings(alpha, { claimsEnabled: false }, database)
    await expect(invite([ria.id])).rejects.toThrow("claims")
    expect((await listInvitations(alpha, {}, database)).problem).toContain("claims")
    expect(sent).toEqual([])
  })
})
