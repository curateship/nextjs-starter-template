import { and, eq, like } from "drizzle-orm"

import { instagramPostUrl, type FindKind } from "@/lib/viral/instagram"
import type { AnalysisPieces } from "@/lib/viral/analysis"
import { uuid } from "@/server/auth/security"
import { contentIgSampleMade } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoProjects } from "@/server/social/schema"
import { viralAnalyses, viralProjectKeywords, viralProjectResults, viralProjects, viralVaultItems, viralVideos } from "@/server/viral/schema"

/**
 * IG Research's sample (`workspace/docs/ig-research.md`): one research
 * project, "Sample: Desk workouts", given once per person the first time the
 * list is read, with made-up reels, a carousel, sounds and hashtags, so every
 * tab has something in it. It refuses to read Instagram, has no reading
 * account and no job, and once deleted stays deleted. It is filed under the
 * sample Content project when the person has one, whose Vault holds its ideas.
 */

const SAMPLE_NAME = "Sample: Desk workouts"
const SAMPLE_TOPIC = "short workouts and stretches for people who sit at a desk all day"
const DAY = 24 * 60 * 60 * 1000

type SampleFind = {
  code: string
  kind: FindKind
  caption: string
  handle: string
  followers: number
  plays: number | null
  likes: number
  comments: number
  days: number
  seconds: number
  sound: { id: string; name: string; artist: string } | "original" | null
  keyword: 0 | 1 | 2
  isNew?: boolean
  slides?: number
}

const CALM = { id: "sample-sound-calm", name: "Calm Loop", artist: "Lo Fi Co" }
const UPBEAT = { id: "sample-sound-upbeat", name: "Monday Energy", artist: "Studio Pop" }

/** The made-up finds. Plays are made up too; a carousel has none, as on Instagram. */
const FINDS: SampleFind[] = [
  { code: "Csample001", kind: "reel", caption: "The 30 second stretch that fixed my back\n#deskstretch #officeworkout #posture", handle: "deskfit.daily", followers: 48_000, plays: 2_400_000, likes: 131_000, comments: 2_100, days: 2, seconds: 28, sound: CALM, keyword: 0, isNew: true },
  { code: "Csample002", kind: "reel", caption: "Do this every hour at your desk\n#deskstretch #wfh", handle: "posture.lab", followers: 310_000, plays: 980_000, likes: 40_000, comments: 610, days: 4, seconds: 21, sound: CALM, keyword: 0 },
  { code: "Csample003", kind: "reel", caption: "Why your neck hurts after work\n#posture #neckpain", handle: "five.minute.moves", followers: 9_200, plays: 640_000, likes: 22_000, comments: 300, days: 5, seconds: 34, sound: "original", keyword: 1 },
  { code: "Csample004", kind: "carousel", caption: "5 posture fixes you can do in a meeting\n#posture #officeworkout #deskstretch", handle: "office.yoga.club", followers: 1_250_000, plays: null, likes: 18_400, comments: 240, days: 3, seconds: 0, sound: null, keyword: 1, slides: 5 },
  { code: "Csample005", kind: "reel", caption: "3 moves for people who sit all day\n#deskstretch #officeworkout", handle: "deskfit.daily", followers: 48_000, plays: 510_000, likes: 19_800, comments: 180, days: 9, seconds: 19, sound: UPBEAT, keyword: 2 },
  { code: "Csample006", kind: "reel", caption: "Stop slouching with this one trick\n#posture", handle: "posture.lab", followers: 310_000, plays: 420_000, likes: 12_000, comments: 95, days: 11, seconds: 15, sound: UPBEAT, keyword: 0 },
  { code: "Csample007", kind: "reel", caption: "The office workout nobody notices\n#officeworkout #deskstretch", handle: "five.minute.moves", followers: 9_200, plays: 300_000, likes: 9_100, comments: 77, days: 6, seconds: 26, sound: CALM, keyword: 1, isNew: true },
  { code: "Csample008", kind: "reel", caption: "My posture before and after 30 days\n#posturecheck", handle: "office.yoga.club", followers: 1_250_000, plays: 220_000, likes: 6_200, comments: 60, days: 14, seconds: 40, sound: "original", keyword: 1 },
  { code: "Csample009", kind: "reel", caption: "Tight hips? Try this at your desk\n#hips #wfh", handle: "deskfit.daily", followers: 48_000, plays: 160_000, likes: 4_900, comments: 41, days: 18, seconds: 23, sound: UPBEAT, keyword: 2 },
  { code: "Csample010", kind: "reel", caption: "Wrist pain from typing, fixed\n#wristpain #wfh", handle: "posture.lab", followers: 310_000, plays: 120_000, likes: 3_300, comments: 30, days: 20, seconds: 18, sound: CALM, keyword: 0 },
  { code: "Csample011", kind: "reel", caption: "A 2 minute reset between meetings\n#wfh", handle: "five.minute.moves", followers: 9_200, plays: 90_000, likes: 2_100, comments: 22, days: 22, seconds: 31, sound: UPBEAT, keyword: 2 },
  { code: "Csample012", kind: "carousel", caption: "Standing desk mistakes everyone makes\n#standingdesk #wfh", handle: "office.yoga.club", followers: 1_250_000, plays: null, likes: 7_700, comments: 88, days: 8, seconds: 0, sound: null, keyword: 0, slides: 4 },
]

const KEYWORDS = ["desk stretches", "#officeworkout", "@deskfit.daily"]

/** A picture for each slide of a made-up carousel, from Unsplash, so the sample's slides show something. */
const SLIDE_PICTURE = "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&q=70"

/**
 * Makes the sample research project, filed under `contentProjectId` when
 * given, with its keywords, finds, one broken-down reel and its analysis.
 * Nothing here asks an AI or reads Instagram.
 */
export async function createSampleResearch(userId: string, contentProjectId: string | null, db: CustomShellDb = defaultDb): Promise<string> {
  const at = new Date()
  const projectId = uuid()
  const keywordIds = KEYWORDS.map(() => uuid())
  await db.transaction(async (tx) => {
    await tx.insert(viralProjects).values({
      id: projectId,
      ownerId: userId,
      kind: "research",
      contentProjectId,
      name: SAMPLE_NAME,
      topic: SAMPLE_TOPIC,
      socials: ["instagram"],
      coverUrl: SLIDE_PICTURE,
      coverChosen: true,
      isSample: true,
      createdAt: at,
      updatedAt: at,
    })
    await tx.insert(viralProjectKeywords).values(
      KEYWORDS.map((keyword, position) => ({ id: keywordIds[position], projectId, keyword, position, status: "done", ranAt: at, createdAt: at }))
    )
    await tx.insert(viralProjectResults).values(
      FINDS.map((find, index) => ({
        id: uuid(),
        keywordId: keywordIds[find.keyword],
        projectId,
        platform: "instagram",
        platformVideoId: find.code,
        url: instagramPostUrl(find.code, find.kind),
        title: find.caption.split("\n")[0],
        channelId: `@${find.handle}`,
        channelName: `@${find.handle}`,
        subscribers: find.followers,
        views: find.plays,
        likes: find.likes,
        comments: find.comments,
        postedAt: new Date(at.getTime() - find.days * DAY),
        durationSeconds: find.seconds,
        thumbnailUrl: null,
        isNew: find.isNew ?? false,
        topicMatch: Math.max(30, 95 - index * 5),
        kind: find.kind,
        slides: find.kind === "carousel" ? Array.from({ length: find.slides ?? 3 }, () => SLIDE_PICTURE) : [],
        caption: find.caption,
        soundId: find.sound && find.sound !== "original" ? find.sound.id : null,
        soundName: find.sound && find.sound !== "original" ? find.sound.name : find.sound === "original" ? "Original audio" : null,
        soundArtist: find.sound && find.sound !== "original" ? find.sound.artist : find.sound === "original" ? find.handle : null,
        soundOriginal: find.sound === "original",
        foundAt: at,
      }))
    )
    // One broken-down reel with its analysis, so Hooks and the analysis cards have something.
    const first = FINDS[0]
    const [saved] = await tx
      .insert(viralVideos)
      .values({
        id: uuid(),
        ownerId: userId,
        platform: "instagram",
        platformVideoId: first.code,
        sourceUrl: instagramPostUrl(first.code, first.kind),
        status: "ready",
        wantsAnalysis: true,
        title: first.caption.split("\n")[0],
        channelName: `@${first.handle}`,
        channelId: `@${first.handle}`,
        subscribers: first.followers,
        durationSeconds: first.seconds,
        views: first.plays,
        likes: first.likes,
        comments: first.comments,
        postedAt: new Date(at.getTime() - first.days * DAY),
        breakdown: SAMPLE_BREAKDOWN,
        hookType: "mistake",
        viralProjectId: projectId,
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoUpdate({
        target: [viralVideos.ownerId, viralVideos.platform, viralVideos.platformVideoId],
        set: { viralProjectId: projectId, breakdown: SAMPLE_BREAKDOWN, status: "ready", updatedAt: at },
      })
      .returning({ id: viralVideos.id })
    await tx.insert(viralAnalyses).values({
      id: uuid(),
      ownerId: userId,
      savedVideoId: saved.id,
      projectId,
      topic: SAMPLE_TOPIC,
      pieces: SAMPLE_PIECES,
      notes: sampleNotes("A sample analysis. Press Analyse with AI on your own research project's reels to write real ones."),
      createdAt: at,
      updatedAt: at,
    })
    // Its ideas go in the filed project's Vault, as a real research project's do.
    if (contentProjectId) {
      await tx.insert(viralVaultItems).values({
        id: uuid(),
        ownerId: userId,
        projectId: contentProjectId,
        savedVideoId: saved.id,
        platform: "instagram",
        platformVideoId: first.code,
        sourceUrl: instagramPostUrl(first.code, first.kind),
        title: first.caption.split("\n")[0],
        channelName: `@${first.handle}`,
        stats: {
          views: first.plays,
          likes: first.likes,
          comments: first.comments,
          subscribers: first.followers,
          durationSeconds: first.seconds,
          postedAt: new Date(at.getTime() - first.days * DAY).toISOString(),
          score: null,
          outlier: null,
        },
        analysisTopic: SAMPLE_TOPIC,
        analysis: SAMPLE_PIECES,
        notes: sampleNotes("Film this one first: the hook fits anyone at a desk."),
        status: "scripted",
        createdAt: at,
        updatedAt: at,
      })
    }
  })
  return projectId
}

/**
 * Gives a person the sample research project once, the first time IG
 * Research's list is read. Somebody who already has a research project
 * doesn't get one. It is filed under their sample Content project when they
 * have one.
 */
export async function ensureSampleResearch(userId: string, db: CustomShellDb = defaultDb): Promise<boolean> {
  const [claimed] = await db.insert(contentIgSampleMade).values({ userId }).onConflictDoNothing().returning({ userId: contentIgSampleMade.userId })
  if (!claimed) return false
  const [any] = await db
    .select({ id: viralProjects.id })
    .from(viralProjects)
    .where(and(eq(viralProjects.ownerId, userId), eq(viralProjects.kind, "research")))
    .limit(1)
  if (any) return false
  const [home] = await db
    .select({ id: promoProjects.id })
    .from(promoProjects)
    .innerJoin(viralProjects, eq(viralProjects.id, promoProjects.id))
    .where(and(eq(promoProjects.userId, userId), eq(viralProjects.isSample, true), like(promoProjects.name, "Sample:%")))
    .limit(1)
  await createSampleResearch(userId, home?.id ?? null, db)
  return true
}

const SAMPLE_BREAKDOWN = {
  transcript: [
    { startMs: 0, endMs: 2_500, text: "Your back hurts because of this one habit" },
    { startMs: 2_500, endMs: 9_000, text: "Sitting still for hours locks your hips" },
    { startMs: 9_000, endMs: 24_000, text: "Stand, reach up, and twist slowly, ten each side" },
    { startMs: 24_000, endMs: 28_000, text: "Follow for a stretch every day" },
  ],
  segments: [
    { role: "hook" as const, startMs: 0, endMs: 2_500, summary: "Names a pain the viewer has right now." },
    { role: "problem" as const, startMs: 2_500, endMs: 9_000, summary: "Says why it happens, in one line." },
    { role: "solution" as const, startMs: 9_000, endMs: 24_000, summary: "Shows the stretch, start to finish." },
    { role: "cta" as const, startMs: 24_000, endMs: 28_000, summary: "Asks for a follow with a promise." },
  ],
  scenes: [
    { startMs: 0, endMs: 9_000 },
    { startMs: 9_000, endMs: 28_000 },
  ],
}

const SAMPLE_PIECES: AnalysisPieces = {
  whyItWorks: {
    hook: "It names a pain the viewer feels while watching, so they stop to hear the fix.",
    parts: SAMPLE_BREAKDOWN.segments.map((segment) => ({ role: segment.role, summary: segment.summary })),
    whySpread: "The fix is short enough to try on the spot, and people send it to a coworker.",
  },
  script: [
    { role: "hook", seconds: 3, words: "Your back hurts because of this one habit." },
    { role: "problem", seconds: 6, words: "Sitting still for hours locks your hips and rounds your shoulders." },
    { role: "solution", seconds: 15, words: "Every hour: stand, reach up, twist slowly, ten each side. Done in 30 seconds." },
    { role: "cta", seconds: 4, words: "Follow for a new desk stretch every week." },
  ],
  ideas: [
    { idea: "Three stretches you can do without standing up.", hook: "Nobody in the meeting will notice." },
    { idea: "The chair height that stops neck pain.", hook: "Your screen is too low. Here's the fix." },
    { idea: "A two-minute reset between calls.", hook: "Do this before your next meeting." },
  ],
  title: {
    title: "The 30 second habit that fixed my back",
    caption: "Thirty seconds an hour, a looser back by Friday.",
    hashtags: ["#deskstretch", "#officeworkout", "#sample"],
  },
}

/** A sample's notes as the editor's document, one paragraph, as every analysis's and vault idea's notes are kept. */
function sampleNotes(text: string): string {
  return JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
}
