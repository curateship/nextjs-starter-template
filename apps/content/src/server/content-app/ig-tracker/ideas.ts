import { and, eq, inArray } from "drizzle-orm"
import { z } from "zod"

import { TRACKER_WORDS, measureOf, MEASURE_WORD, postUrl, TOP_TO_VAULT, type IgFormat, type IgFormats, type IgPost } from "@/lib/content-app/ig-tracker/ig-tally"
import { SEGMENT_ROLES, type SegmentRole } from "@/lib/viral/viral-breakdown"
import { viralSays, type ViralVideo } from "@/lib/viral/viral"
import { roundedCents, writerDollars, type Writer } from "@/lib/viral/writers"
import { now } from "@/server/auth/security"
import { ownedIgPost, ownedIgPosts } from "@/server/content-app/ig-tracker/tallies"
import { contentIgTallies } from "@/server/content-app/schema"
import { db } from "@/server/db"
import { saveFormat } from "@/server/viral/formats"
import { requireViralProjectBudget, viralProjectSpendMetadata } from "@/server/viral/project-spend"
import { scoreVideos } from "@/server/viral/project-view"
import { requireOwnedViralProject } from "@/server/viral/projects"
import { viralVaultItems } from "@/server/viral/schema"
import { saveToVault } from "@/server/viral/vault"
import { askWriter } from "@/server/viral/writer"
import { writerForPrices } from "@/server/viral/writer-choice"

/**
 * What IG Account Tracker hands to the rest of Content
 * (`workspace/docs/ig-account-tracker.md`): a tracked post drawn as a find,
 * so IG Research's Analyse with AI, Make a draft, Make a carousel like it and
 * Save to vault work on it unchanged (Parts 27 and 28); Formats it repeats
 * (Part 30); and Save the top 5 to Vault (Part 31).
 */

/**
 * A tracked reel or carousel as a find of the tally's project, with its saved
 * copy, its Vault item and its analyses, so the Analyse section draws it as
 * it draws an IG Research find. A photo has no video to watch, and is not one.
 */
export async function igPostAsVideo(ownerId: string, tallyId: string, code: string): Promise<ViralVideo | null> {
  const { tally, post } = await ownedIgPost(ownerId, tallyId, code)
  if (post.kind === "photo") return null
  const [video] = await scoreVideos(
    ownerId,
    [
      {
        platform: "instagram",
        platformVideoId: post.code,
        url: postUrl(post),
        title: post.title,
        channelId: tally.handle,
        channelName: tally.name || `@${tally.handle}`,
        subscribers: tally.followers,
        views: post.plays,
        likes: post.likes,
        comments: post.comments,
        postedAt: post.postedAt,
        durationSeconds: post.durationSeconds || null,
        thumbnailUrl: post.thumbnailUrl,
        keywords: [],
        isNew: false,
        topicMatch: null,
        source: "link",
        sample: tally.isSample,
        kind: post.kind,
        slides: post.slides,
        caption: post.caption,
        sound: post.sound,
      },
    ],
    now(),
    tally.projectId
  )
  return video ?? null
}

// ---- Formats it repeats (Part 30) ---------------------------------------------------------------------------

/** The best posts the AI reads, by plays for reels and likes for the rest. */
const FORMAT_POSTS = 24
/** The writer is asked for at most this many formats, each seen in two posts or more. */
const FORMATS_MOST = 5
const FORMATS_FEATURE = "ig_tracker_formats"

/** About 2,400 words in and 1,400 out: a cent or two with the cheaper writers. */
function formatsPriceCents(writer: Writer): number {
  return roundedCents(writerDollars(writer, 2_400, 1_400))
}

export async function loadFormatsPrice(): Promise<{ cents: number; writer: string }> {
  const writer = await writerForPrices()
  return { cents: formatsPriceCents(writer), writer: writer.label }
}

const roleEnum = z.enum(SEGMENT_ROLES).catch("other")
const formatsSchema = z.object({
  formats: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        summary: z.string().max(400).catch(""),
        parts: z.array(z.object({ role: roleEnum, seconds: z.number().finite().min(0).max(600).catch(0), summary: z.string().max(300).catch("") })).min(1).max(12),
        codes: z.array(z.string()).max(FORMAT_POSTS),
      })
    )
    .max(FORMATS_MOST + 3),
})

function formatsPrompt(handle: string, posts: IgPost[]) {
  const lines = posts.map((post) => {
    const number = measureOf(post)
    const length = post.kind === "reel" && post.durationSeconds ? `, ${post.durationSeconds}s` : ""
    return `[${post.code}] ${post.kind}${length}, ${number === null ? "hidden" : number.toLocaleString("en-US")} ${MEASURE_WORD[post.kind]}: """${post.caption.slice(0, 500)}"""`
  })
  return `These are the best Instagram posts of @${handle}, each with its code, kind, length, numbers and caption.

${lines.join("\n")}

Group the posts into the formats this account keeps repeating: a structure it reuses, such as "before and after", "3 mistakes", "day in the life" or "myth then fact". Only a format seen in two posts or more counts. Name at most ${FORMATS_MOST}, the strongest first.

For each format give its name in a few words, one line on what the posts in it do, its parts in order as a video script would run (each part's role, about how many seconds it runs in a reel, and what it does), and the codes of the posts it was seen in.
The roles are: ${SEGMENT_ROLES.join(", ")}.

Answer with JSON only, in exactly this shape, and nothing else:
{ "formats": [{ "name": "3 mistakes", "summary": "what the posts do", "parts": [{ "role": "hook", "seconds": 3, "summary": "what it does" }], "codes": ["Cabc12345"] }] }`
}

/**
 * Formats it repeats (Part 30): the writer reads the captions, kinds, lengths
 * and numbers of the account's 24 best posts (it watches nothing) and groups
 * them into the formats the account reuses. Kept on the tally, so opening it
 * again costs nothing; pressed again, it is written afresh.
 */
export async function findIgFormats(ownerId: string, tallyId: string): Promise<IgFormats> {
  const { tally, posts } = await ownedIgPosts(ownerId, tallyId)
  if (tally.isSample) throw viralSays("This is a sample, so its posts are made up. Tally a real account to find its formats.")
  const best = posts
    .filter((post) => post.caption.trim())
    .sort((a, b) => (measureOf(b) ?? -1) - (measureOf(a) ?? -1))
    .slice(0, FORMAT_POSTS)
  if (best.length < 4) throw viralSays("It needs at least 4 posts with captions to find formats. Run again, or wait for more posts to be read.")
  const writer = await writerForPrices()
  let metadata: Record<string, unknown> = { igTallyId: tally.id }
  if (tally.projectId) {
    // The project's spend limit counts it, as every AI call made for a project does.
    const project = await requireOwnedViralProject(ownerId, tally.projectId)
    await requireViralProjectBudget(ownerId, project.id, project.spendLimitCents, formatsPriceCents(writer))
    metadata = { ...metadata, ...viralProjectSpendMetadata(project.id) }
  }
  const answer = await askWriter({
    userId: ownerId,
    feature: FORMATS_FEATURE,
    metadata,
    prompt: formatsPrompt(tally.handle, best),
    schema: formatsSchema,
    label: "The formats",
  })
  const codes = new Set(best.map((post) => post.code))
  const formats: IgFormat[] = answer.formats
    .map((format) => ({ ...format, codes: [...new Set(format.codes.filter((code) => codes.has(code)))] }))
    .filter((format) => format.codes.length >= 2)
    .slice(0, FORMATS_MOST)
    .map((format) => ({ ...format, parts: format.parts.map((part) => ({ ...part, seconds: Math.round(part.seconds) })) }))
  const found: IgFormats = { formats, madeAt: now().toISOString() }
  await db.update(contentIgTallies).set({ formats: found, formatsAt: now(), updatedAt: now() }).where(eq(contentIgTallies.id, tally.id))
  return found
}

/** Save to Formats: one found format becomes the person's own, on the Viral row's Formats. */
export async function saveIgFormat(ownerId: string, tallyId: string, index: number) {
  const { tally } = await ownedIgPosts(ownerId, tallyId)
  const format = tally.formats?.formats[index]
  if (!format) throw viralSays("That format is not on this tally any more. Click Find formats again.")
  return saveFormat(ownerId, {
    name: format.name,
    parts: format.parts.map((part) => ({ role: (SEGMENT_ROLES as readonly string[]).includes(part.role) ? (part.role as SegmentRole) : "other", seconds: part.seconds, summary: part.summary })),
    sourceTitle: `@${tally.handle} on ${TRACKER_WORDS[tally.network].app}`,
  })
}

// ---- Save the top 5 to Vault (Part 31) ----------------------------------------------------------------------

/**
 * Saves the posts named, the five best in the time picked, to the project's
 * Vault, skipping ones already there. Answers how many went in, how many were
 * there already, and each one refused with its reason.
 */
export async function saveIgTopToVault(
  ownerId: string,
  input: { tallyId: string; codes: string[]; projectId: string }
): Promise<{ saved: number; already: number; failed: { code: string; reason: string }[] }> {
  const { tally, posts } = await ownedIgPosts(ownerId, input.tallyId)
  if (tally.isSample) throw viralSays(`A sample's posts are made up, so there is nothing on ${TRACKER_WORDS[tally.network].app} to save. Tally a real account first.`)
  const project = await requireOwnedViralProject(ownerId, input.projectId)
  const picked = input.codes.slice(0, TOP_TO_VAULT).flatMap((code) => posts.filter((post) => post.code === code))
  if (!picked.length) throw viralSays("None of those posts is in this tally any more.")
  const there = new Set(
    (
      await db
        .select({ code: viralVaultItems.platformVideoId })
        .from(viralVaultItems)
        .where(
          and(
            eq(viralVaultItems.ownerId, ownerId),
            eq(viralVaultItems.projectId, project.id),
            eq(viralVaultItems.platform, "instagram"),
            inArray(
              viralVaultItems.platformVideoId,
              picked.map((post) => post.code)
            )
          )
        )
    ).map((row) => row.code)
  )
  let saved = 0
  const failed: { code: string; reason: string }[] = []
  for (const post of picked) {
    if (there.has(post.code)) continue
    try {
      await saveToVault(ownerId, { projectId: project.id, url: postUrl(post), analysisId: null, notes: "" })
      saved += 1
    } catch (error) {
      failed.push({ code: post.code, reason: error instanceof Error ? error.message : "It could not be saved." })
    }
  }
  return { saved, already: picked.filter((post) => there.has(post.code)).length, failed }
}
