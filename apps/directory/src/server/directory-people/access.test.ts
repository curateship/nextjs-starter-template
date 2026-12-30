import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { reportProblems } from "@/lib/directory/report-reasons"
import { cleanReportInput, createReport } from "@/server/directory/reports"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { peopleAccessFor, peopleArePublic, personPagesThatExist } from "@/server/directory-people/access"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { peopleOverview } from "@/server/directory-people/people-dashboard"
import { answerTakeDown, findPerson, publishPerson, takeDownRequestsFor, takePersonOffLists, updatePerson } from "@/server/directory-people/people"
import { addPerson, AT, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import { customShellTrafficDailyFacts } from "@/server/schema"

let world: PeopleWorld
beforeEach(async () => {
  world = await peopleWorld()
})
afterAll(closePeopleWorld)

const askToComeDown = (personId: string, site = world.alpha) =>
  createReport(site, { kind: "person", subjectId: personId, reason: "take_down", reporterEmail: "anna@home.test" }, world.database)

describe("who may see people", () => {
  it("is nobody until the People page is switched on", async () => {
    const signedIn = async () => true
    expect(await peopleAccessFor(world.alpha, signedIn, world.database)).toBeNull()
    expect(await peopleArePublic(world.alpha, world.database)).toBe(false)
  })

  it("opens pages for people listed or off the lists, never for a draft", async () => {
    await addPerson(world, "Up Now")
    const left = await addPerson(world, "Off Lists")
    await takePersonOffLists(world.alpha, left.id, "retired", world.admin.id, world.database)
    await addPerson(world, "Still Draft", { status: "draft" })
    const slugs = ["up-now", "off-lists", "still-draft"]
    expect((await personPagesThatExist(world.alpha, slugs, world.database)).sort()).toEqual(["off-lists", "up-now"])
    expect(await personPagesThatExist(world.beta, slugs, world.database)).toEqual([])
  })

  it("never forwards an old address to a draft", async () => {
    const { id } = await addPerson(world, "Anna Lee", { status: "draft" })
    await updatePerson(world.alpha, id, { slug: "dr-anna-lee" }, world.database)
    expect(await currentAddressFor(world.alpha, "person", "anna-lee", world.database)).toBeNull()
  })
})

describe("this is me, take it down", () => {
  it("needs an email in the window and on the server", () => {
    expect(reportProblems({ reason: "take_down", note: "", email: "" }).email).toMatch("Add your email")
    expect(() => cleanReportInput({ kind: "person", subjectId: "x", reason: "take_down" })).toThrow("Add your email")
  })

  it("leaves the page up, goes first on Needs you, and is answered once", async () => {
    const { id } = await addPerson(world, "Anna Lee")
    await askToComeDown(id)
    await askToComeDown(id)
    expect((await findPerson(world.alpha, id, world.database))?.status).toBe("published")
    expect(await peopleNeedingYou(world.alpha, world.database)).toMatchObject([
      { kind: "takeDown", id, name: "Anna Lee", why: "Asked 2 times for their page to come down" },
    ])
    expect(await peopleNeedingYou(world.beta, world.database)).toEqual([])
    await answerTakeDown(world.alpha, id, { takeDown: false, adminId: world.admin.id }, world.database)
    expect(await peopleNeedingYou(world.alpha, world.database)).toEqual([])
    expect((await findPerson(world.alpha, id, world.database))?.status).toBe("published")
    await expect(answerTakeDown(world.alpha, id, { takeDown: true, adminId: world.admin.id }, world.database)).rejects.toThrow(
      "already dealt with"
    )
  })

  it("makes the page a draft, and asks before publishing it again", async () => {
    const { id } = await addPerson(world, "Anna Lee")
    await askToComeDown(id)
    await answerTakeDown(world.alpha, id, { takeDown: true, adminId: world.admin.id }, world.database)
    const down = await findPerson(world.alpha, id, world.database)
    expect(down?.status).toBe("draft")
    expect(down?.takeDownGrantedAt).toBeInstanceOf(Date)
    expect(await takeDownRequestsFor(world.alpha, id, world.database)).toEqual([])
    await expect(publishPerson(world.alpha, id, {}, world.database)).rejects.toThrow("asked for this page to come down")
    await publishPerson(world.alpha, id, { evenSo: true }, world.database)
    expect(await findPerson(world.alpha, id, world.database)).toMatchObject({ status: "published", takeDownGrantedAt: null })
  })

  it("reaches somebody off the lists, and never a draft or another site", async () => {
    const left = await addPerson(world, "Off Lists")
    await takePersonOffLists(world.alpha, left.id, "passed", world.admin.id, world.database)
    await askToComeDown(left.id)
    expect(await peopleNeedingYou(world.alpha, world.database)).toHaveLength(1)
    const draft = await addPerson(world, "Still Draft", { status: "draft" })
    await expect(askToComeDown(draft.id)).rejects.toThrow("no longer on this site")
    await expect(askToComeDown(left.id, world.beta)).rejects.toThrow("no longer on this site")
  })
})

describe("overview", () => {
  it("counts this week and the one before, without the role pages or another site", async () => {
    const { id, slug } = await addPerson(world, "Anna Lee")
    const fact = (workspaceId: string, day: string, key: string, views: number) => ({ workspaceId, day, dimension: "path", key, views })
    await world.database
      .insert(customShellTrafficDailyFacts)
      .values([
        fact(world.alpha, "2026-12-28", `/people/${slug}`, 5),
        fact(world.alpha, "2026-12-20", `/people/${slug}`, 2),
        fact(world.alpha, "2026-12-28", "/people/role/dentists", 40),
        fact(world.beta, "2026-12-28", `/people/${slug}`, 70),
      ])
    expect(await peopleOverview(world.alpha, world.database, AT)).toMatchObject({
      waiting: 0,
      oldestWaiting: null,
      published: 1,
      viewsThisWeek: 5,
      viewsWeekBefore: 2,
      mostViewed: [{ id, name: "Anna Lee", role: "Dentist", views: 7 }],
      needsWork: { total: 1, people: [{ id, gaps: ["photo", "writeUp"] }] },
    })
  })
})
