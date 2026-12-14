import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import { createBroadcastBlock, createStarterBlocks, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { type CustomShellDb } from "@/server/db"
import {
  createWorkspaceBroadcast,
  createWorkspaceTemplate,
  duplicateWorkspaceBroadcast,
  updateWorkspaceTemplate,
} from "@/server/email/broadcasts"
import { customShellBroadcasts, customShellBroadcastTemplates, customShellWorkspaces } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

/**
 * New broadcast picks its template and takes its subject as its name, and a
 * template can be edited (Tyler, 13 Dec 2026, task "New broadcast templates").
 */
describe("New broadcast and templates", () => {
  let db: CustomShellDb
  let client: PGlite
  const workspaceId = "ws-templates"

  const divider = (id: string): BroadcastBlock => ({ ...createBroadcastBlock("divider", {}), id })

  beforeEach(async () => {
    const test = await createTestDatabase()
    client = test.client
    db = test.db as unknown as CustomShellDb
    const owner = await insertUser(db, { email: "owner@example.com" })
    for (const id of [workspaceId, "ws-templates-other"]) {
      await db.insert(customShellWorkspaces).values({
        id,
        userId: owner.id,
        name: id,
        settings: {},
        subdomain: `w-${id}`,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    }
  })

  async function template(name: string, blocks: BroadcastBlock[], options: { isDefault?: boolean; workspace?: string } = {}) {
    const made = await createWorkspaceTemplate(options.workspace ?? workspaceId, { name, blocks }, db)
    if (options.isDefault) {
      await db.update(customShellBroadcastTemplates).set({ isDefault: true }).where(eq(customShellBroadcastTemplates.id, made.id))
    }
    return made
  }

  it("makes the typed text its subject", async () => {
    const made = await createWorkspaceBroadcast(workspaceId, { subject: "  March update  " }, db)
    expect(made.subject).toBe("March update")
  })

  it("starts from the template picked, not the default", async () => {
    await template("Default one", [divider("d1")], { isDefault: true })
    const picked = await template("Picked one", [divider("p1"), divider("p2")])
    const made = await createWorkspaceBroadcast(workspaceId, { subject: "Hi", templateId: picked.id }, db)
    expect((made.blocks as BroadcastBlock[]).map((block) => block.id)).toEqual(["p1", "p2"])
  })

  it("starts from the default with no template named, and from the starter blocks with null", async () => {
    await template("Default one", [divider("d1")], { isDefault: true })
    const fromDefault = await createWorkspaceBroadcast(workspaceId, { subject: "Hi" }, db)
    expect((fromDefault.blocks as BroadcastBlock[]).map((block) => block.id)).toEqual(["d1"])
    const fromStarter = await createWorkspaceBroadcast(workspaceId, { subject: "Hi", templateId: null }, db)
    expect((fromStarter.blocks as BroadcastBlock[]).map((block) => block.kind)).toEqual(
      createStarterBlocks().map((block) => block.kind)
    )
  })

  it("refuses another workspace's template", async () => {
    const theirs = await template("Theirs", [divider("t1")], { workspace: "ws-templates-other" })
    await expect(
      createWorkspaceBroadcast(workspaceId, { subject: "Hi", templateId: theirs.id }, db)
    ).rejects.toThrow("TEMPLATE_NOT_FOUND")
  })

  it("gives a draft made by name alone its name as its subject, once (migration 0123)", async () => {
    const base = { workspaceId, blocks: [], renderedHtml: "", audienceFilter: { kind: "all" }, totalRecipients: 0, createdAt: new Date(), updatedAt: new Date() }
    await db.insert(customShellBroadcasts).values([
      { ...base, id: "by-name", name: "test 5", subject: "" },
      { ...base, id: "has-subject", name: "Old label", subject: "Hello", status: "sent" },
    ])
    // Found by name, because each app numbers the shell's migrations its own way.
    const folder = path.join(process.cwd(), "drizzle")
    const file = (await readdir(folder)).find((name) => name.endsWith("_custom_shell_broadcast_subject_only.sql"))
    const migration = await readFile(path.join(folder, file ?? "missing.sql"), "utf8")
    await client.exec(migration)
    const rows = await db.select().from(customShellBroadcasts).where(eq(customShellBroadcasts.workspaceId, workspaceId))
    const subjectOf = (id: string) => rows.find((row) => row.id === id)?.subject
    expect(subjectOf("by-name")).toBe("test 5")
    expect(subjectOf("has-subject")).toBe("Hello")
  })

  it("copies with the same subject, no (copy) on it", async () => {
    const made = await createWorkspaceBroadcast(workspaceId, { subject: "Weekly" }, db)
    const copy = await duplicateWorkspaceBroadcast(workspaceId, made.id, db)
    expect(copy?.subject).toBe("Weekly")
  })

  it("makes a template on the starter blocks when none are given", async () => {
    const made = await createWorkspaceTemplate(workspaceId, { name: "Blank" }, db)
    expect((made.blocks as BroadcastBlock[]).length).toBe(createStarterBlocks().length)
  })

  it("saves a template's blocks and name", async () => {
    const made = await template("Weekly", [divider("w1")])
    const saved = await updateWorkspaceTemplate(workspaceId, { id: made.id, name: "Weekly news", blocks: [divider("w2")] }, db)
    expect(saved?.name).toBe("Weekly news")
    expect((saved?.blocks as BroadcastBlock[]).map((block) => block.id)).toEqual(["w2"])
  })

  it("leaves another workspace's template alone", async () => {
    const theirs = await template("Theirs", [divider("t1")], { workspace: "ws-templates-other" })
    expect(await updateWorkspaceTemplate(workspaceId, { id: theirs.id, name: "Mine now" }, db)).toBeNull()
  })

  it("refuses a name another template has, case ignored, but not its own", async () => {
    const weekly = await template("Weekly", [divider("w1")])
    await expect(template("weekly", [divider("w2")])).rejects.toThrow("TEMPLATE_NAME_TAKEN")
    const monthly = await template("Monthly", [divider("m1")])
    await expect(updateWorkspaceTemplate(workspaceId, { id: monthly.id, name: "WEEKLY" }, db)).rejects.toThrow("TEMPLATE_NAME_TAKEN")
    expect((await updateWorkspaceTemplate(workspaceId, { id: weekly.id, name: "Weekly" }, db))?.name).toBe("Weekly")
    // Another workspace may use the same name.
    await expect(template("Weekly", [divider("o1")], { workspace: "ws-templates-other" })).resolves.toBeDefined()
  })
})
