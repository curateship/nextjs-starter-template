import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { DATING_BLOCK_NODES, DATING_SECTIONS_NODE, DEFAULT_DATING_WIDGET_LAYOUT } from "@/lib/dating/dating-page"
import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { insertAccount } from "@/server/tinder/fixtures/accounts"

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

  it("starts a page nobody wrote on with the blocks of the apps set up, and leaves out one whose app is not", async () => {
    await insertAccount(db, member)
    const onTinder = blockTypes((await getDatingPage(member, db)).body)
    expect(onTinder[0]).toBe(DATING_SECTIONS_NODE)
    for (const block of [DATING_BLOCK_NODES.needsYou, DATING_BLOCK_NODES.phone, DATING_BLOCK_NODES.apps, DATING_BLOCK_NODES.leads, DATING_BLOCK_NODES.myProfile]) expect(onTinder).toContain(block)
    expect(onTinder).not.toContain(DATING_BLOCK_NODES.secondLook)

    await insertAccount(db, { ...member, app: "facebook" })
    const onBoth = blockTypes((await getDatingPage(member, db)).body)
    expect(onBoth).toContain(DATING_BLOCK_NODES.secondLook)
    expect(onBoth).toContain(DATING_BLOCK_NODES.myProfile)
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
    await saveDatingPageBody(member, JSON.stringify({ type: "doc", content: [{ type: DATING_BLOCK_NODES.phone }] }), db, T0)
    const types = blockTypes((await getDatingPage(member, db)).body)
    expect(types.filter((type) => type === DATING_SECTIONS_NODE)).toHaveLength(1)
    expect(types).toContain(DATING_BLOCK_NODES.phone)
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
    await saveDatingSectionOrder(member, ["matches", "all"], db, T0)
    expect(await getDatingSections(member, db)).toEqual({ hidden: ["dates"], order: ["matches", "all"] })
  })
})
