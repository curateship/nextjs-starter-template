import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import { type CustomShellDb } from "@/server/db"
import { countBroadcastGroups, listWorkspaceBroadcasts, updateWorkspaceBroadcast } from "@/server/email/broadcasts"
import { customShellBroadcasts, customShellWorkspaces } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

/**
 * The CRM Broadcasts tab's pills: Drafts, Scheduled and Sent, where Sent
 * holds a send still going or paused too.
 */
describe("the Broadcasts pills", () => {
  let db: CustomShellDb
  const workspaceId = "ws-groups"

  beforeEach(async () => {
    db = (await createTestDatabase()).db as unknown as CustomShellDb
    const owner = await insertUser(db, { email: "owner@example.com" })
    for (const id of [workspaceId, "ws-groups-other"]) {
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
    const base = {
      subject: "Hello",
      blocks: [],
      renderedHtml: "<p>Hello</p>",
      audienceFilter: { kind: "all" },
      totalRecipients: 0,
      createdAt: new Date(),
    }
    const statuses = ["draft", "draft", "scheduled", "sending", "paused", "sent"]
    await db.insert(customShellBroadcasts).values([
      ...statuses.map((status, index) => ({
        ...base,
        id: `bc-${index}`,
        workspaceId,
        name: `Newsletter ${index}`,
        status,
        updatedAt: new Date(Date.UTC(2026, 9, index + 1)),
      })),
      { ...base, id: "bc-other", workspaceId: "ws-groups-other", name: "Not ours", status: "draft", updatedAt: new Date() },
    ])
  })

  it("counts each pill, Sent taking sending and paused too", async () => {
    expect(await countBroadcastGroups(workspaceId, db)).toEqual({ drafts: 2, scheduled: 1, sent: 3 })
  })

  it("lists only the pill's newsletters, newest change first", async () => {
    const sent = await listWorkspaceBroadcasts(workspaceId, { group: "sent" }, db)
    expect(sent.broadcasts.map((row) => row.id)).toEqual(["bc-5", "bc-4", "bc-3"])
    expect(sent.total).toBe(3)
    const drafts = await listWorkspaceBroadcasts(workspaceId, { group: "drafts" }, db)
    expect(drafts.broadcasts.map((row) => row.id)).toEqual(["bc-1", "bc-0"])
  })

  it("lists every status with no pill named", async () => {
    expect((await listWorkspaceBroadcasts(workspaceId, {}, db)).total).toBe(6)
  })

  it("orders Sent by when each went, not by the last change", async () => {
    // bc-3 was changed last but went first, so it goes to the bottom.
    await db.update(customShellBroadcasts).set({ sentAt: new Date(Date.UTC(2026, 8, 1)) }).where(eq(customShellBroadcasts.id, "bc-3"))
    await db.update(customShellBroadcasts).set({ sentAt: new Date(Date.UTC(2026, 9, 20)) }).where(eq(customShellBroadcasts.id, "bc-4"))
    await db.update(customShellBroadcasts).set({ sentAt: new Date(Date.UTC(2026, 9, 10)) }).where(eq(customShellBroadcasts.id, "bc-5"))
    const sent = await listWorkspaceBroadcasts(workspaceId, { group: "sent" }, db)
    expect(sent.broadcasts.map((row) => row.id)).toEqual(["bc-4", "bc-5", "bc-3"])
  })

  it("orders Scheduled soonest first", async () => {
    await db.update(customShellBroadcasts).set({ status: "scheduled", scheduledAt: new Date(Date.UTC(2026, 11, 20)) }).where(eq(customShellBroadcasts.id, "bc-2"))
    await db.update(customShellBroadcasts).set({ status: "scheduled", scheduledAt: new Date(Date.UTC(2026, 11, 10)) }).where(eq(customShellBroadcasts.id, "bc-0"))
    const scheduled = await listWorkspaceBroadcasts(workspaceId, { group: "scheduled" }, db)
    expect(scheduled.broadcasts.map((row) => row.id)).toEqual(["bc-0", "bc-2"])
  })
})

describe("changing a newsletter that has gone out", () => {
  let db: CustomShellDb
  const workspaceId = "ws-sent-edit"

  beforeEach(async () => {
    db = (await createTestDatabase()).db as unknown as CustomShellDb
    const owner = await insertUser(db, { email: "owner@example.com" })
    await db.insert(customShellWorkspaces).values({
      id: workspaceId,
      userId: owner.id,
      name: workspaceId,
      settings: {},
      subdomain: "w-sent-edit",
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    await db.insert(customShellBroadcasts).values({
      id: "gone",
      workspaceId,
      name: "December news",
      subject: "Hello",
      status: "sent",
      blocks: [],
      renderedHtml: "<p>Hello</p>",
      audienceFilter: { kind: "all" },
      totalRecipients: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
  })

  it("takes a new name, the label only you see", async () => {
    const row = await updateWorkspaceBroadcast(workspaceId, { id: "gone", name: "December news, final" }, db)
    expect(row?.name).toBe("December news, final")
  })

  it("refuses anything that would change the email itself", async () => {
    await expect(updateWorkspaceBroadcast(workspaceId, { id: "gone", subject: "Changed" }, db)).rejects.toThrow("ALREADY_SENT")
    await expect(
      updateWorkspaceBroadcast(workspaceId, { id: "gone", name: "New", subject: "Changed" }, db)
    ).rejects.toThrow("ALREADY_SENT")
  })
})
