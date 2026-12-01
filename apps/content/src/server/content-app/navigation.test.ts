import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CONTENT_HOME_PATH, CONTENT_NAV_SECTION_ID } from "@/lib/content-app/menu"
import { addContentNavigation, withContentSection } from "@/server/content-app/navigation"
import { customShellSettings, customShellWorkspaces } from "@/server/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

describe("Content's left menu", () => {
  let client: PGlite
  let db: TestDatabase

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
  })

  afterEach(async () => {
    await client.close()
  })

  const antiDetect = { type: "item", id: "item-content-anti-detect", label: "Anti Detect", href: "/admin/anti-detect", icon: "shieldCheck", visible: true }

  it("puts Content's section first, once, starting with Projects", async () => {
    const workspace = await insertWorkspace(db, { settings: { sections: [{ id: "section-other", title: "Other", entries: [] }] } })
    await addContentNavigation(db)
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    const sections = (row.settings as { sections: Array<{ id: string; entries: Array<{ label: string; href: string }> }> }).sections
    expect(sections.map((section) => section.id)).toEqual([CONTENT_NAV_SECTION_ID, "section-other"])
    expect(sections[0].entries[0]).toMatchObject({ label: "Projects", href: "/admin/projects" })
    expect(sections[0].entries.map((entry) => entry.label)).toEqual(["Projects", "Anti Detect"])
  })

  it("takes the Carousels link out of a menu that already had Content's section", async () => {
    const carousels = { type: "item", id: "item-content-carousels", label: "Carousels", href: "/admin/video-carousels", icon: "image", visible: true }
    const workspace = await insertWorkspace(db, { settings: { sections: [{ id: CONTENT_NAV_SECTION_ID, title: "Content", entries: [carousels, antiDetect] }] } })
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    const sections = (row.settings as { sections: Array<{ entries: Array<{ label: string }> }> }).sections
    expect(sections[0].entries.map((entry) => entry.label)).toEqual(["Anti Detect"])
  })

  // Tyler, 28 Nov 2026: "Merge actor to project. Change "Actor" to "Assets"".
  it("takes the Actors link out of a menu that already had Content's section", async () => {
    const actors = { type: "item", id: "item-content-actors", label: "Actors", href: "/admin/video-editor/actors", icon: "users", visible: true }
    const workspace = await insertWorkspace(db, { settings: { sections: [{ id: CONTENT_NAV_SECTION_ID, title: "Content", entries: [actors, antiDetect] }] } })
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    const sections = (row.settings as { sections: Array<{ entries: Array<{ label: string }> }> }).sections
    expect(sections[0].entries.map((entry) => entry.label)).toEqual(["Anti Detect"])
  })

  // Tyler, 28 Nov 2026: "I want to merge flow to projects".
  it("takes the Flow link out of a menu that already had Content's section", async () => {
    const flow = { type: "item", id: "item-content-flow", label: "Flow", href: "/admin/video-flow", icon: "workflow", visible: true }
    const workspace = await insertWorkspace(db, { settings: { sections: [{ id: CONTENT_NAV_SECTION_ID, title: "Content", entries: [antiDetect, flow] }] } })
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    const sections = (row.settings as { sections: Array<{ entries: Array<{ label: string }> }> }).sections
    expect(sections[0].entries.map((entry) => entry.label)).toEqual(["Anti Detect"])
  })

  it("keeps a section the admin removed afterwards removed", async () => {
    const workspace = await insertWorkspace(db, { settings: { sections: [] } })
    await addContentNavigation(db)
    await db.update(customShellWorkspaces).set({ settings: { sections: [] } }).where(eq(customShellWorkspaces.id, workspace.id))
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    expect((row.settings as { sections: unknown[] }).sections).toEqual([])
  })

  it("makes the Projects dashboard home only while nobody chose one", async () => {
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellSettings).where(eq(customShellSettings.key, "default"))
    expect((row.settings as { adminRoute?: string }).adminRoute).toBe(CONTENT_HOME_PATH)
  })

  it("gives a workspace with no stored menu Content's section", async () => {
    // What the shell's own setup makes for a fresh database: settings with no sections.
    const workspace = await insertWorkspace(db, { settings: {} })
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    const sections = (row.settings as { sections: Array<{ id: string }> }).sections
    expect(sections.map((section) => section.id)).toEqual([CONTENT_NAV_SECTION_ID])
  })

  it("leaves a stored menu that isn't a list alone, and tries again later", async () => {
    expect(withContentSection({ broken: true })).toBeNull()
    const workspace = await insertWorkspace(db, { settings: { sections: { broken: true } } })
    await addContentNavigation(db)
    await db.update(customShellWorkspaces).set({ settings: { sections: [] } }).where(eq(customShellWorkspaces.id, workspace.id))
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    expect((row.settings as { sections: Array<{ id: string }> }).sections.map((section) => section.id)).toEqual([CONTENT_NAV_SECTION_ID])
  })

  // Tyler, 1 Dec 2026: "Anti Detect everywhere".
  it("spells a saved Anti-detect link Anti Detect, under Projects too, and keeps a name the admin typed", async () => {
    const child = { id: "item-anti-detect-child", label: "Anti-detect", href: "/admin/anti-detect", visible: true }
    const projects = { type: "item", id: "item-content-projects", label: "Projects", href: "/admin/projects", icon: "folderOpen", visible: true, children: [child] }
    const old = { ...antiDetect, label: "Anti-detect" }
    const mine = { ...antiDetect, id: "item-mine", label: "Shields" }
    const workspace = await insertWorkspace(db, { settings: { sections: [{ id: CONTENT_NAV_SECTION_ID, title: "Content", entries: [projects, old, mine] }] } })
    await addContentNavigation(db)
    const [row] = await db.select().from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspace.id))
    const entries = (row.settings as { sections: Array<{ entries: Array<{ label: string; children?: Array<{ label: string }> }> }> }).sections[0].entries
    expect(entries.map((entry) => entry.label)).toEqual(["Projects", "Anti Detect", "Shields"])
    expect(entries[0].children?.map((each) => each.label)).toEqual(["Anti Detect"])
  })
})
