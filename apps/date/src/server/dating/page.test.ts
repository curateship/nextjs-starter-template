import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { DATING_SECTIONS_NODE, DEFAULT_DATING_WIDGET_LAYOUT } from "@/lib/dating/dating-page"
import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"

import type { DatingMember } from "./members"
import {
  DATING_PAGE_LOCKED,
  getDatingPage,
  getDatingSections,
  getDatingWidgets,
  saveDatingHiddenSections,
  saveDatingPageBody,
  saveDatingSectionOrder,
  saveDatingWidgets,
  setDatingPageCover,
  setDatingPageLock,
} from "./page"
import { datePages } from "./schema"

const T0 = new Date("2099-01-01T12:00:00Z")

function blockTypes(body: string): string[] {
  return ((JSON.parse(body) as { content?: { type: string }[] }).content ?? []).map((node) => node.type)
}

/** Task "features/07-three-panel-design": the left page and Overview's layout, one per member on a site, whatever apps they run (task "features/09-one-dashboard-for-all-apps"). */
describe("the Dating dashboard's page", () => {
  let client: PGlite
  let db: CustomShellDb
  let member: DatingMember

  beforeEach(async () => {
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    member = { userId: (await insertUser(db, { role: "admin" })).id, workspaceId: (await insertWorkspace(db)).id }
  })

  afterEach(async () => {
    await client.close()
  })

  it("starts a page nobody wrote on with Dashboards", async () => {
    expect(blockTypes((await getDatingPage(member, db)).body)).toEqual([DATING_SECTIONS_NODE, "paragraph"])
  })

  it("drops the blocks that went from a page saved with them, Leads too, and keeps every word around them, locked or not", async () => {
    const gone = ["noteDatingNeedsYou", "noteDatingPhone", "noteDatingApps", "noteDatingSecondLook", "noteDatingMyProfile"]
    const words = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
    const body = JSON.stringify({ type: "doc", content: [{ type: DATING_SECTIONS_NODE }, words("Above"), ...gone.map((type) => ({ type })), { type: "noteDatingLeads" }, words("Below")] })
    await db.insert(datePages).values({ userId: member.userId, workspaceId: member.workspaceId, body, updatedAt: T0 })
    for (const locked of [false, true]) {
      await setDatingPageLock(member, locked, db, T0)
      const page = (await getDatingPage(member, db)).body
      expect(blockTypes(page)).toEqual([DATING_SECTIONS_NODE, "paragraph", "paragraph"])
      expect(page).toContain("Above")
      expect(page).toContain("Below")
    }
  })

  it("keeps the page to one member on one site", async () => {
    const words = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Only here" }] }] })
    await saveDatingPageBody(member, words, db, T0)
    await setDatingPageCover(member, { coverUrl: "sky", coverImages: [] }, db, T0)

    expect((await getDatingPage(member, db)).body).toContain("Only here")
    expect((await getDatingPage(member, db)).coverUrl).toBe("sky")
    for (const other of [
      { ...member, workspaceId: (await insertWorkspace(db)).id },
      { ...member, userId: (await insertUser(db)).id },
    ]) {
      const page = await getDatingPage(other, db)
      expect(page.body).not.toContain("Only here")
      expect(page.coverUrl).toBeNull()
    }
  })

  it("puts the Dashboards block back on a page saved without it", async () => {
    await saveDatingPageBody(member, JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Kept" }] }] }), db, T0)
    const { body } = await getDatingPage(member, db)
    expect(blockTypes(body).filter((type) => type === DATING_SECTIONS_NODE)).toHaveLength(1)
    expect(body).toContain("Kept")
  })

  it("refuses to save a locked page, and saves again once it is unlocked", async () => {
    const words = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] })
    await setDatingPageLock(member, true, db, T0)
    await expect(saveDatingPageBody(member, words, db, T0)).rejects.toThrow(DATING_PAGE_LOCKED)
    await setDatingPageLock(member, false, db, T0)
    await saveDatingPageBody(member, words, db, T0)
    expect((await getDatingPage(member, db)).body).toContain("Hello")
  })

  it("keeps Overview's layout for the member, cleaned, and starts from the default", async () => {
    expect(await getDatingWidgets(member, db)).toEqual(DEFAULT_DATING_WIDGET_LAYOUT)
    const saved = await saveDatingWidgets(
      member,
      { top: { columns: 1, spots: ["compare"] }, bottom: { columns: 2, spots: ["compare", "not-a-widget"] } },
      db,
      T0
    )
    // A widget shows once, and one Date does not have is dropped.
    expect(saved.top.spots).toEqual(["compare"])
    expect(saved.bottom.spots).toEqual([null, null])
    expect(await getDatingWidgets(member, db)).toEqual(saved)
    expect(await getDatingWidgets({ ...member, workspaceId: (await insertWorkspace(db)).id }, db)).toEqual(DEFAULT_DATING_WIDGET_LAYOUT)
  })
})

describe("the Dashboards block's rows", () => {
  let client: PGlite
  let db: CustomShellDb
  let member: DatingMember

  beforeEach(async () => {
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    member = { userId: (await insertUser(db, { role: "admin" })).id, workspaceId: (await insertWorkspace(db)).id }
  })

  afterEach(async () => {
    await client.close()
  })

  it("keeps hidden rows and order, never Overview and never a row Date does not have", async () => {
    expect(await getDatingSections(member, db)).toEqual({ hidden: [], order: [] })
    await saveDatingHiddenSections(member, ["dates", "overview", "nope", "dates"], db, T0)
    await saveDatingSectionOrder(member, ["devices", "all"], db, T0)
    expect(await getDatingSections(member, db)).toEqual({ hidden: ["dates"], order: ["devices", "all"] })
    // Matches was a row until 31 Dec 2026, and a page saved then may still name it.
    await db.update(datePages).set({ hiddenSections: ["matches", "dates"], sectionOrder: ["dates", "matches", "all"] })
    expect(await getDatingSections(member, db)).toEqual({ hidden: ["dates"], order: ["dates", "all"] })
  })
})
