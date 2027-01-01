import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/server-options", () => ({
  appServerOptions: {
    email: {
      blocks: {
        weather: {
          clean: (content: Record<string, unknown>) => {
            if (typeof content.words !== "string") throw new Error("BAD_BLOCK")
            return { words: content.words.replace(/<[^>]*>/g, "") }
          },
          html: (content: Record<string, unknown>) =>
            content.words ? `<table><tr><td>${String(content.words)}</td></tr></table>` : "",
        },
      },
    },
  },
}))

import {
  createBroadcastBlock,
  createStarterBlocks,
  parseStoredBlocks,
  type AppEmailBlockContent,
  type BroadcastBlock,
} from "@/lib/broadcasts/blocks"
import { getCrmBlockFigures } from "@/server/crm/page"
import type { CustomShellDb } from "@/server/db"
import { processDueBroadcasts, sendTestTemplate, startBroadcastSendNow } from "@/server/email/broadcast-send"
import {
  countBroadcastGroups,
  createWorkspaceBroadcast,
  createWorkspaceTemplate,
  duplicateWorkspaceBroadcast,
  listWorkspaceBroadcasts,
  listWorkspaceTemplates,
  setDefaultWorkspaceTemplate,
  updateWorkspaceBroadcast,
  updateWorkspaceTemplate,
} from "@/server/email/broadcasts"
import { setEmailProviderFactoryForTests } from "@/server/email/provider"
import {
  customShellBroadcasts,
  customShellContacts,
  customShellEmailSettings,
  customShellWorkspaces,
} from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

/**
 * An app's own emails: blocks the shell doesn't know, and broadcasts the CRM
 * leaves out of its lists (Directory's Newsletters, 30 Dec 2026).
 */
const workspaceId = "ws-app"
const AREA = "letters"

let client: PGlite
let db: CustomShellDb
let sent: { to: string; html: string }[]

const app = (appKind: string, content: AppEmailBlockContent): BroadcastBlock => ({
  id: `${appKind}-1`,
  kind: "app",
  appKind,
  content,
})

async function stored(id: string) {
  const [row] = await db.select().from(customShellBroadcasts).where(eq(customShellBroadcasts.id, id))
  return row
}

beforeEach(async () => {
  process.env.CUSTOM_SHELL_SECRET_ENCRYPTION_KEY = "test-encryption-key"
  sent = []
  const test = await createTestDatabase()
  client = test.client
  db = test.db as unknown as CustomShellDb
  const owner = await insertUser(db, { email: "owner@example.com" })
  const timestamp = new Date()
  await db.insert(customShellWorkspaces).values({
    id: workspaceId,
    userId: owner.id,
    name: "Harbour News",
    settings: {},
    subdomain: "w-app",
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  await db.insert(customShellEmailSettings).values({
    workspaceId,
    fromEmail: "news@example.test",
    fromName: "Test",
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  await db.insert(customShellContacts).values({
    id: "contact-1",
    workspaceId,
    email: "reader@example.test",
    status: "subscribed",
    tags: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  setEmailProviderFactoryForTests(() => ({
    async send({ to, html }) {
      sent.push({ to, html })
      return { success: true, messageId: `msg-${sent.length}` }
    },
  }))
})

afterEach(async () => {
  setEmailProviderFactoryForTests(null)
  await client.close()
})

describe("an app's own email blocks", () => {
  it("are cleaned by the app on the way in, and refused when it can't read them", async () => {
    const made = await createWorkspaceBroadcast(
      workspaceId,
      { subject: "Hi", appArea: AREA, blocks: [app("weather", { words: "<b>Snow</b>", extra: 1 })] },
      db
    )
    expect(parseStoredBlocks(made.blocks)[0].content).toEqual({ words: "Snow" })
    await expect(
      updateWorkspaceBroadcast(workspaceId, { id: made.id, blocks: [app("weather", { words: 4 })] }, db)
    ).rejects.toThrow("BAD_BLOCK")
    expect(parseStoredBlocks((await stored(made.id)).blocks)[0].content).toEqual({ words: "Snow" })
  })

  it("reach the reader drawn by the app, and one the app no longer has is kept but left out", async () => {
    const gone = app("tides", { height: "2 m" })
    const made = await createWorkspaceBroadcast(
      workspaceId,
      {
        subject: "Hi",
        appArea: AREA,
        blocks: [createBroadcastBlock("header"), app("weather", { words: "Snow today" }), gone],
      },
      db
    )
    await updateWorkspaceBroadcast(workspaceId, { id: made.id, preheader: "A cold one", blocks: parseStoredBlocks(made.blocks) }, db)
    expect(parseStoredBlocks((await stored(made.id)).blocks)[2]).toEqual(gone)

    await startBroadcastSendNow(workspaceId, made.id, db)
    await processDueBroadcasts(db)
    expect(sent.map((mail) => mail.to)).toEqual(["reader@example.test"])
    expect(sent[0].html).toContain("Snow today")
    expect(sent[0].html).toContain("Harbour News")
    expect(sent[0].html).not.toContain("2 m")
    expect(sent[0].html).not.toContain("<tr><td></td></tr>")
    expect((await stored(made.id)).status).toBe("sent")
  })

  it("are in a template's test copy", async () => {
    const template = await createWorkspaceTemplate(
      workspaceId,
      { name: "Weekly", appArea: AREA, blocks: [app("weather", { words: "Mild" })] },
      db
    )
    expect(await sendTestTemplate(workspaceId, template.id, "me@example.test", db)).toEqual({ ok: true })
    expect(sent[0].html).toContain("Mild")
  })

  it("keep the site's name on an email edited after it was scheduled", async () => {
    const made = await createWorkspaceBroadcast(workspaceId, { subject: "Hi", templateId: null }, db)
    const saved = await updateWorkspaceBroadcast(workspaceId, { id: made.id, preheader: "New line" }, db)
    expect(saved?.renderedHtml).toContain("Harbour News")
  })
})

describe("the CRM's lists", () => {
  it("leave an app's broadcasts out, sent or not, and list its own as before", async () => {
    const own = await createWorkspaceBroadcast(workspaceId, { subject: "CRM one", templateId: null }, db)
    const draft = await createWorkspaceBroadcast(workspaceId, { subject: "App draft", appArea: AREA, templateId: null }, db)
    const copy = await duplicateWorkspaceBroadcast(workspaceId, draft.id, db)
    expect(copy?.appArea).toBe(AREA)
    await db.update(customShellBroadcasts).set({ status: "sent" }).where(eq(customShellBroadcasts.id, draft.id))

    const listed = await listWorkspaceBroadcasts(workspaceId, {}, db)
    expect(listed.broadcasts.map((row) => row.id)).toEqual([own.id])
    expect(listed.total).toBe(1)
    expect((await listWorkspaceBroadcasts(workspaceId, { search: "App" }, db)).total).toBe(0)
    expect(await countBroadcastGroups(workspaceId, db)).toEqual({ drafts: 1, scheduled: 0, sent: 0 })
    expect((await getCrmBlockFigures(workspaceId, db)).broadcastCount).toBe(1)
  })

  it("keep an app's templates, their names and their default apart", async () => {
    const own = await createWorkspaceTemplate(workspaceId, { name: "Weekly" }, db)
    const theirs = await createWorkspaceTemplate(
      workspaceId,
      { name: "Weekly", appArea: AREA, blocks: [createBroadcastBlock("divider")] },
      db
    )
    await setDefaultWorkspaceTemplate(workspaceId, own.id, true, db)
    await setDefaultWorkspaceTemplate(workspaceId, theirs.id, true, db)

    expect((await listWorkspaceTemplates(workspaceId, db)).map((row) => [row.id, row.isDefault])).toEqual([[own.id, true]])
    expect((await listWorkspaceTemplates(workspaceId, db, AREA)).map((row) => [row.id, row.isDefault])).toEqual([[theirs.id, true]])

    // Each new email starts from its own area's default, and never from the other's.
    const kinds = async (input: { appArea?: string; templateId?: string }) =>
      parseStoredBlocks((await createWorkspaceBroadcast(workspaceId, { subject: "Hi", ...input }, db)).blocks).map((block) => block.kind)
    expect(await kinds({})).toEqual(createStarterBlocks().map((block) => block.kind))
    expect(await kinds({ appArea: AREA })).toEqual(["divider"])
    await expect(kinds({ templateId: theirs.id })).rejects.toThrow("TEMPLATE_NOT_FOUND")

    // A name is taken inside its own area only.
    const second = await createWorkspaceTemplate(workspaceId, { name: "Monthly", appArea: AREA }, db)
    await expect(updateWorkspaceTemplate(workspaceId, { id: second.id, name: "weekly" }, db)).rejects.toThrow("TEMPLATE_NAME_TAKEN")
    const third = await createWorkspaceTemplate(workspaceId, { name: "Monthly" }, db)
    expect(third.name).toBe("Monthly")
  })
})
