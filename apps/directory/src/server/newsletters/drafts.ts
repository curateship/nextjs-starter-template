import { and, eq, inArray, isNull, ne } from "drizzle-orm"

import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { asContent, isPlaceBlock, NEWSLETTER_AREA, newsletterBlocksOf, placesIn, readIntroContent, readPlacesContent } from "@/lib/newsletters/block-types"
import { withWhoIsWriting } from "@/lib/newsletters/check"
import { NEWSLETTER_TAG, whoIsWriting, type NewsletterSettings } from "@/lib/newsletters/settings"
import { coveredFrom, coveredTo, issueDates, type IssueDates } from "@/lib/newsletters/windows"
import { now } from "@/server/auth/security"
import { readTrackerSettings } from "@/server/city-tracker/settings"
import type { CustomShellDb } from "@/server/db"
import { createWorkspaceBroadcast } from "@/server/email/broadcasts"
import { NewsletterAiError, newsletterAi, type AiPayer, type AiProblem, type NewsletterAi } from "@/server/newsletters/ai-ask"
import { aiChoice, placesUnder, ruleSubject, withIntro, writeIntro, writeLines, writeSubject, type SubjectLine, type WordsBlock, type WriterBrief } from "@/server/newsletters/ai-write"
import { siteContext } from "@/server/newsletters/context"
import { fillBlocks, withoutEmptyBlocks, type Filled } from "@/server/newsletters/fill"
import { lastSentIssues } from "@/server/newsletters/issues"
import { nameMatcher } from "@/server/newsletters/names"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import type { SourceContext } from "@/server/newsletters/sources/shared"
import { readWeather } from "@/server/newsletters/weather"
import { customShellBroadcasts } from "@/server/schema"

/**
 * **The one function that writes a newsletter's draft** (task newsletters/01,
 * Part 27): the blocks are filled, then the AI writes, then it is saved as a
 * draft. Write a draft, a template's footer and the automation step all end here.
 *
 * **Nothing here sends or schedules anything** (Tyler, 30 Dec 2026: "A newlsetter
 * should never send by itself. Its always a draft and review"). A draft is saved
 * with no send time, and only an admin's click in Review and send gives it one.
 */

/** How many sent newsletters the AI reads for the voice (Part 40). */
const ISSUES_FOR_VOICE = 3

export type WriterDependencies = {
  ai: (payer: AiPayer, settings: NewsletterSettings, database: CustomShellDb) => NewsletterAi
  weather: (city: string, timeZone: string) => Promise<string[]>
}
export const REAL_WRITER: WriterDependencies = { ai: newsletterAi, weather: readWeather }

export async function writerBrief(context: SourceContext): Promise<WriterBrief> {
  const { site, database } = context
  const [settings, { cityName }, issues] = await Promise.all([
    readNewsletterSettings(site.id, database),
    readTrackerSettings(site.id, database),
    lastSentIssues(site.id, ISSUES_FOR_VOICE, database),
  ])
  return { settings, city: cityName || site.name, issues, context }
}

type WrittenDraft = SubjectLine & { blocks: BroadcastBlock[]; leftOut: string[]; withoutAi: AiProblem | null }

/** The AI's half: a line for each place, then the Intro, then the subject. All of it, or an error and none of it. */
export async function writeWithAi(
  { blocks, notes }: Pick<Filled, "blocks" | "notes">,
  brief: WriterBrief,
  ai: NewsletterAi,
  weather: WriterDependencies["weather"]
): Promise<SubjectLine & { blocks: BroadcastBlock[] }> {
  const { context, city } = brief
  const match = await nameMatcher(placesIn(blocks).map(({ place }) => place), [city], context)
  const wordsBlocks = placeBlocksOf(blocks)
  const written = await writeLines(wordsBlocks, notes, brief, ai, match)
  let out = blocks.map((block): BroadcastBlock => {
    const content = written.get(block.id)
    return content && block.kind === "app" ? { ...block, content: asContent(content) } : block
  })
  for (const { id, content } of newsletterBlocksOf(out).filter((block) => block.kind === "intro")) {
    const intro = readIntroContent(content)
    const lines = intro.weather ? await weather(city, context.timeZone) : []
    const words = await writeIntro(intro, placesUnder(out, id), notes, lines, brief, ai, match)
    out = out.map((block) => (block.id === id ? withIntro(block, words) : block))
  }
  return { blocks: out, ...(await writeSubject(placesIn(out).map(({ place }) => place), brief, ai, match)) }
}

async function composeDraft(
  template: BroadcastBlock[],
  dates: IssueDates,
  brief: WriterBrief,
  ai: NewsletterAi,
  { weather }: Pick<WriterDependencies, "weather">
): Promise<WrittenDraft> {
  const { settings, city, context } = brief
  const fill = (choose?: ReturnType<typeof aiChoice>) => fillBlocks(template, dates, settings.neverRepeat, context, choose)
  try {
    const filled = await fill(aiChoice(brief, ai))
    const written = await writeWithAi(filled, brief, ai, weather)
    return { ...written, blocks: withoutEmptyBlocks(written.blocks), leftOut: filled.leftOut, withoutAi: null }
  } catch (error) {
    if (!(error instanceof NewsletterAiError)) throw error
    const filled = await fill()
    const places = placesIn(filled.blocks).map(({ place }) => place)
    return { ...ruleSubject(city, places), blocks: withoutEmptyBlocks(filled.blocks), leftOut: filled.leftOut, withoutAi: error.problem }
  }
}

export type DraftInput = {
  workspaceId: string
  template: { id: string; name: string; blocks: BroadcastBlock[] }
  chosen: IssueDates["chosen"]
  userId: string | null
  writtenBy: "admin" | "automation"
  testRun: boolean
  /** What the AI's cost is filed under while the draft has no id yet. */
  costId: string
}

/** Writes a draft and saves it, with any older draft nobody sent moved to Skipped. */
export async function writeDraft(
  input: DraftInput,
  database: CustomShellDb,
  at: Date = now(),
  { ai, weather }: WriterDependencies = REAL_WRITER,
  /** Runs in the same step as the save, for the job that asked. A throw undoes the save. */
  saved: (broadcastId: string, tx: CustomShellDb) => Promise<void> = async () => {}
): Promise<string> {
  const { workspaceId, template } = input
  const context = await siteContext(workspaceId, database, at)
  const brief = await writerBrief(context)
  const dates = issueDates(at, context.timeZone, brief.issues[0]?.writtenAt ?? null, input.chosen)
  const answer = ai({ workspaceId, userId: input.userId, draft: input.costId }, brief.settings, database)
  const written = await composeDraft(template.blocks, dates, brief, answer, { weather })
  return database.transaction(async (tx) => {
    const broadcastId = await saveDraft(tx, {
      workspaceId,
      subject: written.subject,
      firstLine: written.firstLine,
      blocks: whoIsWriting(brief.settings) ? withWhoIsWriting(written.blocks, brief.settings) : written.blocks,
      row: {
        templateId: template.id,
        templateName: template.name,
        coversFrom: coveredFrom(dates),
        coversTo: coveredTo(dates),
        writtenBy: input.writtenBy,
        testRun: input.testRun,
        leftOut: written.leftOut,
        withoutAi: written.withoutAi,
        writtenAt: at,
      },
    })
    await skipOlderDrafts(tx, workspaceId, broadcastId, at)
    await saved(broadcastId, tx)
    return broadcastId
  })
}

type DraftRow = Omit<typeof newsletterDrafts.$inferInsert, "broadcastId" | "workspaceId">

/** A draft, who it is for, and Directory's own row, together or not at all. */
async function saveDraft(
  tx: CustomShellDb,
  { workspaceId, subject, firstLine, blocks, row }: { workspaceId: string; subject: string; firstLine: string; blocks: BroadcastBlock[]; row: DraftRow }
): Promise<string> {
  const { id } = await createWorkspaceBroadcast(workspaceId, { subject, blocks, appArea: NEWSLETTER_AREA }, tx)
  await tx
    .update(customShellBroadcasts)
    .set({ preheader: firstLine, audienceFilter: { kind: "tags", tags: [NEWSLETTER_TAG] } })
    .where(eq(customShellBroadcasts.id, id))
  await tx.insert(newsletterDrafts).values({ ...row, broadcastId: id, workspaceId })
  return id
}

/** An older draft that was never sent steps aside (Part 30). A scheduled one is not a draft, so it stays. */
async function skipOlderDrafts(tx: CustomShellDb, workspaceId: string, newest: string, at: Date): Promise<void> {
  const waiting = tx
    .select({ id: customShellBroadcasts.id })
    .from(customShellBroadcasts)
    .where(and(eq(customShellBroadcasts.workspaceId, workspaceId), eq(customShellBroadcasts.appArea, NEWSLETTER_AREA), eq(customShellBroadcasts.status, "draft")))
  await tx
    .update(newsletterDrafts)
    .set({ skippedAt: at })
    .where(and(eq(newsletterDrafts.workspaceId, workspaceId), ne(newsletterDrafts.broadcastId, newest), isNull(newsletterDrafts.skippedAt), inArray(newsletterDrafts.broadcastId, waiting)))
}

function placeBlocksOf(blocks: BroadcastBlock[]): WordsBlock[] {
  return newsletterBlocksOf(blocks).flatMap(({ id, kind, content }) => (isPlaceBlock(kind) ? [{ id, content: readPlacesContent(kind, content) }] : []))
}
