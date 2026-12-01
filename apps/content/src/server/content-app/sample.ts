import { eq } from "drizzle-orm"

import { storedProjectPage } from "@/lib/social/project-description"
import { flowStepOrder } from "@/lib/video/flow/advance"
import { starterFlowGraph } from "@/lib/video/flow/starter"
import { uuid } from "@/server/auth/security"
import { adoptLooseParts, syncProjectParts } from "@/server/content-app/projects"
import { contentIgSampleMade, contentSampleMade } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoFinds, promoKeywords, promoProjects } from "@/server/social/schema"
import { insertVideo } from "@/server/video/project-videos"
import { videoFlowRuns, videoFlowRunSteps } from "@/server/video/schema"
import { insertCarousel, requireOwnedCarouselProject } from "@/server/video/carousels"
import { createSampleResearch } from "@/server/content-app/ig-research/sample"

/**
 * The sample project (Tyler, 26 Nov 2026: "Start with dummy data so we can
 * have a better visual view how everything works";
 * `workspace/docs/content-app.md`, "The sample project"). A new account gets
 * one the first time its Projects list is read, so every row of a project's
 * page has something in it:
 *
 * - **Research:** IG Research's sample research project, "Sample: Desk
 *   workouts", filed under it, with made-up reels, a carousel, sounds and
 *   hashtags, and a Vault idea from its broken-down reel
 *   (`content-app/ig-research/sample.ts`). It refuses to read Instagram.
 * - **Videos:** two videos, a draft and one ready, with empty timelines.
 * - **Carousels:** one draft of three slides with words and no pictures
 *   (Tyler, 27 Nov 2026: "Sample carousel").
 * - **Flow:** one run of Transcript to video, every step done and saved into
 *   the sample, with the ready video as the one it made (Tyler, 28 Nov 2026:
 *   "Saved, all steps done"). Its words are made up and nothing was paid for.
 * - **Promote:** YouTube, Reddit and X, and on Reddit's Commenting three
 *   made-up posts under a keyword that is switched off.
 *
 * **Nothing in it can reach a network.** It has no account, no browser
 * profile, no phone and no job, which is what Promo's workers claim. A
 * keyword that is switched off is never searched (`reddit/timed-searches.ts`),
 * and a post can only be commented on from an account. Its name starts
 * "Sample:".
 */
export async function ensureSampleContentProject(userId: string, database: CustomShellDb = defaultDb): Promise<boolean> {
  const [claimed] = await database
    .insert(contentSampleMade)
    .values({ ownerId: userId, madeAt: new Date() })
    .onConflictDoNothing()
    .returning({ ownerId: contentSampleMade.ownerId })
  if (!claimed) return false
  // Somebody who already has a project doesn't need one.
  const [any] = await database.select({ id: promoProjects.id }).from(promoProjects).where(eq(promoProjects.userId, userId)).limit(1)
  if (any) return false
  // The project's own row first, made into a project by `adoptLooseParts`, then IG Research's sample filed under it.
  const { createSampleHome } = await import("@/server/viral/projects")
  const projectId = await createSampleHome(userId)
  await adoptLooseParts(userId, database)
  await database.insert(contentIgSampleMade).values({ userId }).onConflictDoNothing()
  await createSampleResearch(userId, projectId, database)
  const at = new Date()

  await database
    .update(promoProjects)
    .set({
      networks: ["youtube", "reddit", "x"],
      commentingNetworks: ["reddit", "x"],
      description: storedProjectPage(JSON.stringify(SAMPLE_PAGE)),
      updatedAt: at,
    })
    .where(eq(promoProjects.id, projectId))
  // Research's topic is the description (`projects.ts`).
  await syncProjectParts(projectId, database)

  await insertVideo(userId, projectId, { name: "The 30 second stretch, my version", aspect: "9:16", status: "draft" }, database)
  const made = await insertVideo(userId, projectId, { name: "3 moves for people who sit all day", aspect: "9:16", status: "ready" }, database)
  await insertSampleRun(userId, projectId, made.id, at, database)
  await insertCarousel(database, {
    userId,
    project: await requireOwnedCarouselProject(userId, projectId, database),
    name: "3 desk stretches you can do in a meeting",
    format: "4:5",
    slides: SAMPLE_SLIDES.map(sampleSlide),
    caption: "Save this for your next long meeting.",
    status: "draft",
  })

  const keywordId = uuid()
  await database.insert(promoKeywords).values({
    id: keywordId,
    userId,
    projectId,
    term: "back pain from sitting",
    subreddits: ["officeworkers", "posture"],
    // Switched off, so it is never searched.
    enabled: false,
    createdAt: at,
    updatedAt: at,
  })
  const HOUR = 60 * 60 * 1000
  await database.insert(promoFinds).values(
    SAMPLE_POSTS.map((post, index) => ({
      id: uuid(),
      userId,
      keywordId,
      redditId: `t3_sample${index + 1}`,
      permalink: `/r/${post.subreddit}/comments/sample${index + 1}/`,
      subreddit: post.subreddit,
      title: post.title,
      body: post.body,
      author: post.author,
      score: post.score,
      commentCount: post.comments,
      postedAt: new Date(at.getTime() - (index + 2) * HOUR),
      createdAt: at,
      updatedAt: at,
    }))
  )
  return true
}

/**
 * The sample's Flow run: Transcript to video's three steps, done, and saved
 * into the sample with the ready video as the one it made. It has no flow of
 * its own (a person's starters are made the first time Flows is read), so its
 * arrow on the Flow row leads nowhere, as a run of a deleted flow's does.
 */
async function insertSampleRun(userId: string, projectId: string, videoId: string, at: Date, database: CustomShellDb) {
  const graph = starterFlowGraph()
  const runId = uuid()
  await database.insert(videoFlowRuns).values({
    id: runId,
    userId,
    flowId: null,
    flowName: "Transcript to video",
    projectId,
    startedProjectId: projectId,
    videoId,
    graph,
    status: "done",
    savedAt: at,
    createdAt: at,
    updatedAt: at,
    finishedAt: at,
  })
  const made: Record<string, { input: Record<string, { text?: string }>; output: { text?: string; videoId?: string; summary?: string } }> = {
    script: { input: { transcript: { text: SAMPLE_TRANSCRIPT } }, output: { text: SAMPLE_SCRIPT } },
    "make-video": { input: {}, output: { videoId, summary: "Cut to the script's three moves, with captions." } },
    thumbnail: { input: {}, output: { summary: "The frame where she reaches up, with 3 MOVES in white on the left." } },
  }
  await database.insert(videoFlowRunSteps).values(
    flowStepOrder(graph).map((nodeId, position) => ({
      id: uuid(),
      runId,
      nodeId,
      kind: graph.nodes.find((node) => node.id === nodeId)!.kind,
      position,
      status: "done" as const,
      input: made[nodeId]?.input ?? {},
      output: made[nodeId]?.output ?? {},
      costCents: 0,
      startedAt: at,
      finishedAt: at,
      updatedAt: at,
    }))
  )
}

const SAMPLE_TRANSCRIPT = [
  "00:00 Maya: If you sit all day, your hips and your upper back pay for it.",
  "00:06 Maya: Here are three moves I do between meetings. None of them needs you to stand up.",
  "00:12 Maya: One, reach both arms up and lean left, then right. Two, cross one ankle over the other knee and lean forward.",
  "00:24 Maya: Three, pull your shoulder blades together and hold for five seconds. That's it. Do them every hour.",
].join("\n")

const SAMPLE_SCRIPT = [
  "Open: \"If you sit all day, your hips and your upper back pay for it.\"",
  "Move 1: Reach both arms up and lean left, then right.",
  "Move 2: Cross one ankle over the other knee and lean forward.",
  "Move 3: Pull your shoulder blades together and hold for five seconds.",
  "Close: \"Do them every hour.\"",
].join("\n")

/** The sample carousel's slides: a dark cover, one light slide, a dark last slide. */
const SAMPLE_SLIDES = [
  { title: "Cover", text: "3 desk stretches you can do in a meeting", dark: true },
  { title: "Neck", text: "Drop one ear to your shoulder. Hold for 20 seconds, then swap.", dark: false },
  { title: "Save", text: "Save this for your next long meeting.", dark: true },
]

function sampleSlide({ title, text, dark }: (typeof SAMPLE_SLIDES)[number]) {
  return {
    id: uuid(),
    title,
    backgroundColor: dark ? "#111827" : "#f8fafc",
    items: [
      {
        id: uuid(),
        type: "text" as const,
        text,
        x: 0.1,
        y: 0.35,
        width: 0.8,
        height: 0.3,
        zIndex: 10,
        fontId: "inter" as const,
        fontSize: 64,
        color: dark ? "#ffffff" : "#111827",
        align: "left" as const,
      },
    ],
  }
}

/** The sample's description, which Research also searches with. */
const SAMPLE_PAGE = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Desk stretches and short office workouts for people who sit all day." }],
    },
  ],
}

/** Made-up Reddit posts for Reddit's lists in the Commenting block. */
const SAMPLE_POSTS = [
  {
    subreddit: "officeworkers",
    title: "My lower back hurts by 3pm every day. What actually helps?",
    body: "I sit 9 hours a day. I've tried a cushion and a standing desk. Anyone found stretches that work?",
    author: "sample_sitter",
    score: 142,
    comments: 37,
  },
  {
    subreddit: "posture",
    title: "Is a 2 minute stretch every hour worth it?",
    body: "Saw a video saying short breaks beat one long workout. Has anyone tried it for a month?",
    author: "sample_deskjockey",
    score: 88,
    comments: 21,
  },
  {
    subreddit: "officeworkers",
    title: "Exercises you can do at your desk without looking weird",
    body: "Open plan office. I want something nobody will notice.",
    author: "sample_openplan",
    score: 63,
    comments: 15,
  },
]
