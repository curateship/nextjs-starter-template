import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// A report is rate-limited by the caller's address, which only a real request has.
vi.mock("@/server/auth/origin", () => ({ requestIp: () => "203.0.113.7" }))

import { FLOWFLY_PAGE_ERRORS, FLOWFLY_SECTIONS_NODE } from "@/lib/pomodoro/flowfly-page"
import { type CustomShellDb } from "@/server/db"
import { readAdminRoomRecord, readFlowflyCounts, readFlowflyOverview, listFlowflyNeeds } from "@/server/pomodoro/flowfly-overview"
import { listAdminRooms, listAdminTasks } from "@/server/pomodoro/admin"
import { listAdminProfiles } from "@/server/pomodoro/admin-profiles"
import { getFlowflyPageAndSections, saveFlowflyPageBody, saveFlowflySections, setFlowflyPageLock } from "@/server/pomodoro/flowfly-page"
import { createRoomWithHost, joinRoomBySlug, postRoomMessage, reportRoomMessage } from "@/server/pomodoro/rooms"
import { dailyFocusStats, pomodoroAdminPages, pomodoroCatalogItems, pomodoroProfiles, pomodoroProjects, roomMessages, rooms, tasks } from "@/server/pomodoro/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

/**
 * What the Flowfly admin dashboard reads beyond its lists (Tyler, 13 Nov
 * 2026), against a real database: the Dashboards block's counts, Needs
 * you, the Overview's live rooms, a room's record, each admin's own page, and
 * Profiles' Focus time column.
 */

let client: PGlite
let db: CustomShellDb

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
})

afterEach(async () => {
  await client.close()
})

async function person(name: string, role = "member") {
  const user = await insertUser(db, { name, role })
  await db.insert(pomodoroProfiles).values({ userId: user.id, publicDisplayName: name, handle: name.toLowerCase(), profilePublic: true })
  return user.id
}

async function room(host: string, slug: string, name: string) {
  const { room } = await createRoomWithHost(
    host,
    slug,
    {
      name,
      visibility: "public",
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      autoStart: false,
      sound: "curated:rain",
      background: "scene:plain",
    },
    db
  )
  return room
}

describe("the Flowfly dashboard's reads", () => {
  it("opens Rooms on what is open, and Overview's number on what is live now", async () => {
    const [ana, ben, cy] = [await person("Ana"), await person("Ben"), await person("Cyd")]
    await room(ana, "live", "Live")
    const booked = await room(ben, "booked", "Booked")
    const closed = await room(cy, "closed", "Closed")
    await db.update(rooms).set({ phase: "scheduled", startsAt: new Date(Date.now() + 86_400_000) }).where(eq(rooms.id, booked.id))
    await db.update(rooms).set({ phase: "closed", closedAt: new Date() }).where(eq(rooms.id, closed.id))
    const names = async (phase: "open" | "live" | "all") => {
      const list = await listAdminRooms({ search: "", phase, visibility: "all", sort: "created", direction: "asc", page: 1, pageSize: 25 })
      return list.rows.map((row) => row.name).sort()
    }
    expect(await names("open")).toEqual(["Booked", "Live"])
    expect(await names("live")).toEqual(["Live"])
    expect(await names("all")).toEqual(["Booked", "Closed", "Live"])
    expect((await readFlowflyOverview()).roomsLive.open).toBe(1)
  })

  it("narrows Tasks to one project", async () => {
    const ana = await person("Ana")
    const [thesis] = await db.insert(pomodoroProjects).values({ userId: ana, name: "Thesis" }).returning()
    const day = "2027-01-01"
    await db.insert(tasks).values([
      { userId: ana, title: "Write the intro", plannedDate: day, projectId: thesis.id },
      { userId: ana, title: "Water the plants", plannedDate: day },
    ])
    const list = await listAdminTasks({ search: "", status: "all", userId: null, projectId: thesis.id, sort: "created", direction: "asc", page: 1, pageSize: 25 })
    expect(list.rows.map((row) => row.title)).toEqual(["Write the intro"])
  })

  it("counts the people in each live room, busiest first", async () => {
    const [ana, ben, cy] = [await person("Ana"), await person("Ben"), await person("Cyd")]
    const busy = await room(ana, "busy", "Busy room")
    await room(ben, "quiet", "Quiet room")
    await joinRoomBySlug(busy.slug, cy, db)

    const { roomsLive } = await readFlowflyOverview()
    // A hand-written count in a one-table select once counted nobody in every room.
    expect(roomsLive.busiest.map((row) => [row.name, row.people])).toEqual([
      ["Busy room", 2],
      ["Quiet room", 1],
    ])
    expect(roomsLive).toMatchObject({ open: 2, people: 3, held: 0 })
  })

  it("lists a waiting report, counts it for Safety, and shows it on the room's record", async () => {
    await person("Ada", "admin")
    const [host, sam] = [await person("Host"), await person("Sam")]
    const deep = await room(host, "deep-work", "Deep Work")
    await joinRoomBySlug(deep.slug, sam, db)
    await postRoomMessage(deep.slug, sam, "something rude", db)
    const [line] = await db.select({ id: roomMessages.id }).from(roomMessages)
    await reportRoomMessage(deep.slug, host, line.id, "rude", db)

    const needs = await listFlowflyNeeds({ page: 1, pageSize: 25 })
    expect(needs.total).toBe(1)
    expect(needs.rows).toEqual([expect.objectContaining({ kind: "report", roomName: "Deep Work", words: "rude", personName: "Host" })])

    // Library counts every background and sound; the shipped ones are already in.
    const catalog = await db.select({ id: pomodoroCatalogItems.id }).from(pomodoroCatalogItems)
    expect(await readFlowflyCounts()).toMatchObject({ rooms: 1, safety: 1, library: catalog.length, shares: 0 })

    const record = await readAdminRoomRecord(deep.id)
    expect(record?.reports.map((report) => [report.reason, report.status])).toEqual([["rude", "pending"]])
    expect(record).toMatchObject({ invites: [], bans: [], weekly: null })
    expect(await readAdminRoomRecord(crypto.randomUUID())).toBeNull()
  })

  it("pages Needs you from the longest wait, in every order, and reads one row by its id", async () => {
    const [host, sam] = [await person("Host"), await person("Sam")]
    const deep = await room(host, "deep-work", "Deep Work")
    // All at the same moment, so only the id can keep the order steady from page to page.
    const at = new Date("2027-01-01T10:00:00Z")
    const lines = await db
      .insert(roomMessages)
      .values(Array.from({ length: 5 }, (_, index) => ({ roomId: deep.id, userId: sam, body: `held ${index}`, heldAt: at, createdAt: at })))
      .returning({ id: roomMessages.id })

    for (const sort of ["what", "who", "since"] as const)
      for (const direction of ["asc", "desc"] as const) {
        const pages = await Promise.all([1, 2, 3].map((page) => listFlowflyNeeds({ sort, direction, page, pageSize: 2 })))
        expect(pages.map((page) => page.rows.length)).toEqual([2, 2, 1])
        expect(new Set(pages.flatMap((page) => page.rows.map((row) => row.id))).size).toBe(5)
        expect(pages[0].total).toBe(5)
      }
    const one = await listFlowflyNeeds({ id: lines[3].id, page: 1, pageSize: 1 })
    expect(one.rows).toEqual([expect.objectContaining({ id: lines[3].id, kind: "held", words: "held 3" })])
  })

  it("drops the old Waiting on you block from a saved page and keeps the words around it", async () => {
    const admin = await person("Ada", "admin")
    const words = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
    await db
      .insert(pomodoroAdminPages)
      .values({
        userId: admin,
        updatedAt: new Date(),
        coverImages: [],
        locked: false,
        sections: {},
        body: JSON.stringify({
          type: "doc",
          content: [{ type: FLOWFLY_SECTIONS_NODE }, words("Above"), { type: "notePomodoroFlowflyWaiting" }, words("Below")],
        }),
      })
    const { page } = await getFlowflyPageAndSections(admin, db)
    const body = JSON.parse(page.body) as { content: { type: string }[] }
    expect(page.body).not.toContain("Waiting")
    expect(body.content.map((node) => node.type)).toEqual([FLOWFLY_SECTIONS_NODE, "paragraph", "paragraph"])
    expect(page.body).toMatch(/Above.*Below/)
  })

  it("keeps a section's tabs in the order they were dragged into", async () => {
    const admin = await person("Ada", "admin")
    await saveFlowflySections(admin, { hidden: [], order: [], tabs: ["needs", "reports", "gone" as never] }, db)
    expect((await getFlowflyPageAndSections(admin, db)).sections.tabs).toEqual(["needs", "reports"])
  })

  it("gives Profiles each person's all-time focus, sortable", async () => {
    const [ana, ben] = [await person("Ana"), await person("Ben")]
    await db.insert(dailyFocusStats).values([
      { userId: ana, localDate: "2026-11-01", focusSeconds: 1_800 },
      { userId: ana, localDate: "2026-11-02", focusSeconds: 1_800 },
      { userId: ben, localDate: "2026-11-02", focusSeconds: 7_200 },
    ])
    await person("Cyd")
    const list = await listAdminProfiles({ search: "", visibility: "all", sort: "focus", direction: "desc", page: 1, pageSize: 25 })
    expect(list.rows.map((row) => [row.name, row.focusSeconds])).toEqual([
      ["Ben", 7_200],
      ["Ana", 3_600],
      ["Cyd", 0],
    ])
  })

  it("keeps the Dashboards block on an admin's page and refuses a save while locked", async () => {
    const admin = await person("Ada", "admin")
    // A page saved without the fixed block gets it back at the top.
    await saveFlowflyPageBody(admin, JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Mine" }] }] }), db)
    const { page } = await getFlowflyPageAndSections(admin, db)
    const body = JSON.parse(page.body) as { content: { type: string }[] }
    expect(body.content[0].type).toBe(FLOWFLY_SECTIONS_NODE)
    expect(page.body).toContain("Mine")

    await setFlowflyPageLock(admin, true, db)
    await expect(saveFlowflyPageBody(admin, page.body, db)).rejects.toThrow(FLOWFLY_PAGE_ERRORS.locked)
  })
})
