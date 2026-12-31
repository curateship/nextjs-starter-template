import { and, eq } from "drizzle-orm"

import { readAutomationSchedule, type AutomationScheduleFrequency } from "@/lib/automations/schedule"
import { timeActivateNode } from "@/lib/automations/nodes/time-activate"
import { parseStoredBlocks } from "@/lib/broadcasts/blocks"
import type { NewsletterRowData } from "@/lib/directory/front-page-row-data"
import { NEWSLETTER_AREA, newsletterBlocksOf, type NewsletterBlock } from "@/lib/newsletters/block-types"
import { BOX_PLACES, type BoxPlace, type SignUpBox } from "@/lib/newsletters/settings"
import { WRITE_NEWSLETTER_KIND } from "@/lib/newsletters/write-newsletter-step"
import { getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { inspectAutomation } from "@/server/automations/flows"
import type { CustomShellDb } from "@/server/db"
import { db } from "@/server/db"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { listWorkspaceTemplates } from "@/server/email/broadcasts"
import { newsletterCanSend } from "@/server/newsletter/sign-ups"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import { customShellAutomations, customShellWorkspaces } from "@/server/schema"

/** The sign-up boxes on the public pages (task newsletters/01, Parts 54 to 56). */

/** What each block is called in the line under a box's heading. The ones that are not a subject to a reader have none. */
const SAID: Partial<Record<NewsletterBlock, string>> = {
  events: "events",
  listings: "new places",
  tracker: "openings and closings",
  deals: "deals",
  posts: "new posts",
  "real-estate": "places to live",
  jobs: "jobs",
  people: "people to know",
  festival: "festivals",
  voting: "awards",
}
/** A box has one short line, so it names the first few. */
const NAMED = 4

const OFTEN: Partial<Record<AutomationScheduleFrequency, string>> = { daily: "Every day", weekly: "Every week", monthly: "Every month" }

export function builtLine(kinds: NewsletterBlock[], frequency: AutomationScheduleFrequency | null): string {
  const said = [...new Set(kinds.flatMap((kind) => SAID[kind] ?? []))].slice(0, NAMED)
  const often = (frequency && OFTEN[frequency]) || ""
  if (!said.length) return often ? `${often}, by email.` : ""
  const list = said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}` : said[0]
  return often ? `${often}: ${list}.` : `${list[0].toUpperCase()}${list.slice(1)}.`
}

/** How often the flow that writes the newsletter runs, while one is on. */
async function howOften(workspaceId: string, database: CustomShellDb): Promise<AutomationScheduleFrequency | null> {
  const flows = await database
    .select()
    .from(customShellAutomations)
    .where(and(eq(customShellAutomations.workspaceId, workspaceId), eq(customShellAutomations.enabled, true)))
  for (const flow of flows) {
    const { nodes } = inspectAutomation(flow).graph
    if (!nodes.some((node) => node.kind === WRITE_NEWSLETTER_KIND)) continue
    const start = nodes.find((node) => node.kind === timeActivateNode.kind)
    const schedule = start && readAutomationSchedule(start.settings)
    if (schedule) return schedule.frequency
  }
  return null
}

/** The line built from the main template's blocks (Part 56). */
export async function builtBoxLine(workspaceId: string, database: CustomShellDb = db): Promise<string> {
  const [templates, frequency] = await Promise.all([listWorkspaceTemplates(workspaceId, database, NEWSLETTER_AREA), howOften(workspaceId, database)])
  const main = templates.find((template) => template.isDefault)
  return builtLine(main ? newsletterBlocksOf(parseStoredBlocks(main.blocks)).map((block) => block.kind) : [], frequency)
}

/** What a box needs wherever it stands. The human check's key is empty on a site without one. */
export type PublicSignUpBox = { heading: string; line: string; humanCheckSiteKey: string | null }

/** Every page asks for these, so a site's answer is kept for the two minutes its other public answers are. */
const readBoxes = (workspaceId: string, database: CustomShellDb) =>
  cachedPublicDirectoryRead(workspaceId, "sign-up-boxes", null, async () => {
    if (!(await newsletterCanSend(workspaceId, database))) return null
    const [{ boxes }, builtLine] = await Promise.all([readNewsletterSettings(workspaceId, database), builtBoxLine(workspaceId, database)])
    return { boxes, builtLine }
  })

const drawn = (box: Pick<SignUpBox, "heading" | "line">, builtLine: string): PublicSignUpBox => ({
  heading: box.heading,
  line: box.line || builtLine,
  humanCheckSiteKey: getHumanCheckSiteKey(),
})

/** Every box that is on. Empty while the site can't send the confirm email. */
export async function openSignUpBoxes(workspaceId: string, database: CustomShellDb = db): Promise<Partial<Record<BoxPlace, PublicSignUpBox>>> {
  const read = await readBoxes(workspaceId, database)
  if (!read) return {}
  return Object.fromEntries(BOX_PLACES.filter((place) => read.boxes[place].on).map((place) => [place, drawn(read.boxes[place], read.builtLine)]))
}

/** City tracker's box, drawn with its page. */
export async function trackerSignUpBox(workspaceId: string, database: CustomShellDb = db): Promise<PublicSignUpBox | null> {
  return (await openSignUpBoxes(workspaceId, database)).tracker ?? null
}

export type PostSignUpBox = PublicSignUpBox & {
  /** The switch. A Sign-up box block put in a post's words shows whatever it says. */
  atEnd: boolean
}

/** A post's box, or null while the site can't send the confirm email. */
export async function postSignUpBox(workspaceId: string, database: CustomShellDb = db): Promise<PostSignUpBox | null> {
  const read = await readBoxes(workspaceId, database)
  return read && { ...drawn(read.boxes.posts, read.builtLine), atEnd: read.boxes.posts.on }
}

/** The home page row's box. The row is its switch, and holds its heading and its own line. */
export async function readNewsletterRow(workspaceId: string, database: CustomShellDb = db): Promise<NewsletterRowData | null> {
  const read = await readBoxes(workspaceId, database)
  if (!read) return null
  const [site] = await database.select({ name: customShellWorkspaces.name }).from(customShellWorkspaces).where(eq(customShellWorkspaces.id, workspaceId))
  return { siteName: site?.name ?? "", line: read.builtLine, humanCheckSiteKey: getHumanCheckSiteKey() }
}
