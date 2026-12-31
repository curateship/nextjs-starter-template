import { eq } from "drizzle-orm"

import { AUTOMATION_TIMEZONES, type AutomationTimezone } from "@/lib/automations/schedule"
import type { AutomationGraph } from "@/lib/automations/graph"
import { timeActivateNode } from "@/lib/automations/nodes/time-activate"
import { createStarterBlocks, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { emptiedContent } from "@/lib/newsletters/block-types"
import { WRITE_NEWSLETTER_KIND } from "@/lib/newsletters/write-newsletter-step"
import { now, uuid } from "@/server/auth/security"
import { createWorkspaceAutomation } from "@/server/automations/flows"
import { db, type CustomShellDb } from "@/server/db"
import { siteTimeZone } from "@/server/directory/settings"
import { newsletterSettings } from "@/server/newsletters/schema"
import { createNewsletterTemplate, listNewsletterTemplates } from "@/server/newsletters/templates"

/**
 * What a site's Newsletters starts with (task newsletters/01, Parts 13 and 29):
 * one template with one Intro block between a Header and a Footer, and a flow
 * that writes a draft every Friday at 9:00, switched off. Made once, the first
 * time an admin opens the dashboard, so a site that deletes them never gets them
 * again. That admin is the flow's author, whose AI allowance pays for its drafts.
 */

const STARTING_TEMPLATE_NAME = "Weekly newsletter"
const STARTING_FLOW_NAME = "Friday newsletter"

export const startingBlocks = (): BroadcastBlock[] =>
  createStarterBlocks().map((block) => (block.kind === "richText" ? { id: block.id, kind: "app", appKind: "intro", content: emptiedContent("intro", {}) } : block))

function fridayFlow(timeZone: string): AutomationGraph {
  const [start, step] = [uuid(), uuid()]
  const timezone: AutomationTimezone = AUTOMATION_TIMEZONES.find((each) => each === timeZone) ?? "UTC"
  return {
    nodes: [
      { id: start, kind: timeActivateNode.kind, x: 0, y: 0, settings: { schedule: { frequency: "weekly", time: "09:00", timezone, dayOfWeek: 5 } } },
      { id: step, kind: WRITE_NEWSLETTER_KIND, x: 0, y: 160, settings: { templateId: "" } },
    ],
    edges: [{ id: uuid(), from: start, sourcePort: "then", to: step }],
    viewport: { x: 0, y: 0, zoom: 1 },
  }
}

export async function newslettersStarted(workspaceId: string, database: CustomShellDb = db): Promise<boolean> {
  const [row] = await database.select({ at: newsletterSettings.startedAt }).from(newsletterSettings).where(eq(newsletterSettings.workspaceId, workspaceId)).limit(1)
  return Boolean(row?.at)
}

export async function startNewsletters(workspaceId: string, userId: string, database: CustomShellDb = db): Promise<void> {
  const timeZone = await siteTimeZone(workspaceId, database)
  await database.transaction(async (tx) => {
    const at = now()
    await tx.insert(newsletterSettings).values({ workspaceId, settings: {}, updatedAt: at }).onConflictDoNothing()
    const [row] = await tx.select({ at: newsletterSettings.startedAt }).from(newsletterSettings).where(eq(newsletterSettings.workspaceId, workspaceId)).for("update")
    if (row?.at) return
    // A site copied with its templates has some already.
    if (!(await listNewsletterTemplates(workspaceId, tx)).length) {
      await createNewsletterTemplate(workspaceId, { name: STARTING_TEMPLATE_NAME, blocks: startingBlocks() }, tx)
    }
    await createWorkspaceAutomation(workspaceId, userId, STARTING_FLOW_NAME, tx, fridayFlow(timeZone))
    await tx.update(newsletterSettings).set({ startedAt: at }).where(eq(newsletterSettings.workspaceId, workspaceId))
  })
}
