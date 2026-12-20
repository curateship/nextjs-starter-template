import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { requireCanonicalTimeline } from "@/lib/video/timeline-schema"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import { DESCRIPTION_SAID_CHARS as SAID_CHARS, NOTHING_SAID_MESSAGE, VIDEO_DESCRIPTION_STORE_MAX } from "@/lib/video/video-description"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { projectDescription } from "@/server/social/projects"
import { refuseArchivedVideo } from "@/server/video/archived-guard"
import { getOwnedVideo } from "@/server/video/project-videos"
import { videoProjectVideos } from "@/server/video/schema"
import { requireVideoBudget, videoSpendMetadata } from "@/server/video/project-spend"
import { readSavedTranscript } from "@/server/video/transcripts"
import { askWriter } from "@/server/video/writer"

/**
 * A video's YouTube description (`workspace/docs/youtube-description.md`,
 * Parts 15 and 18): its words, saved as typed, and Write with AI, which
 * fills a template's "AI writes it" sections from what is said in the video.
 */

/** The words as last saved, "" until written. */
export async function readVideoDescription(userId: string, videoId: string, database: CustomShellDb = defaultDb): Promise<string> {
  const video = await getOwnedVideo(userId, videoId, database)
  return video.description ?? ""
}

/** Saves the words. Not part of the timeline, so the video's `version` stays and an open editor carries on saving. */
export async function saveVideoDescription(
  userId: string,
  videoId: string,
  description: string,
  database: CustomShellDb = defaultDb
): Promise<void> {
  refuseArchivedVideo(await getOwnedVideo(userId, videoId, database))
  const words = description.replace(/\r\n/g, "\n").slice(0, VIDEO_DESCRIPTION_STORE_MAX)
  const saved = await database
    .update(videoProjectVideos)
    .set({ description: words.trim() ? words : null })
    .where(and(eq(videoProjectVideos.id, videoId), eq(videoProjectVideos.userId, userId)))
    .returning({ id: videoProjectVideos.id })
  if (!saved.length) throw new Error(VIDEO_NOT_FOUND_MESSAGE)
}

/**
 * What is said in the video: its subtitles when it has them, otherwise the
 * kept words of the recordings on its timeline, in the order they first
 * play (`workspace/docs/saved-transcripts.md`). Never writes anything down,
 * so it costs nothing. Empty when there is nothing to read.
 */
async function wordsSaidIn(userId: string, videoId: string, database: CustomShellDb = defaultDb): Promise<string> {
  const video = await getOwnedVideo(userId, videoId, database)
  const timeline = requireCanonicalTimeline(video.timeline)
  const subtitles = (timeline.subtitles ?? []).map((line) => line.text.trim()).filter(Boolean)
  if (subtitles.length) return subtitles.join(" ").replace(/\s+/g, " ").slice(0, SAID_CHARS)

  const files = timeline.tracks
    .flatMap((track) => track.clips)
    .filter((clip) => (clip.kind === "video" || clip.kind === "audio") && clip.mediaId)
    .sort((a, b) => a.startMs - b.startMs)
    .map((clip) => clip.mediaId!)
  const said: string[] = []
  let length = 0
  for (const mediaId of [...new Set(files)]) {
    if (length >= SAID_CHARS) break
    // "gemini" reads Gemini's kept words first, then Whisper's (transcribersServing).
    const kept = await readSavedTranscript(userId, mediaId, "gemini")
    if (!kept) continue
    const text = kept.words.map((word) => word.text).join(" ").trim()
    if (!text) continue
    said.push(text)
    length += text.length + 1
  }
  return said.join(" ").replace(/\s+/g, " ").slice(0, SAID_CHARS)
}

function descriptionPrompt(input: {
  product: string
  said: string
  sections: Array<{ name: string; note: string }>
}) {
  return [
    "You are writing parts of a YouTube video's description, from what is said in the video.",
    input.product ? `What the channel makes, for context. Name it only where it helps the viewer:\n${input.product}` : "",
    `What is said in the video:\n${input.said}`,
    [
      "Write only these parts, in this order. Other parts of the description are added by hand, so do not write links, timestamps, sign-offs or anything not asked for. Plain text, no markdown.",
      ...input.sections.map((section, index) => `${index + 1}. ${section.name}${section.note ? `: ${section.note}` : ""}`),
    ].join("\n"),
    'Answer with JSON only: { "parts": ["the first part", "the second part"] }, one entry per part, in the same order.',
  ]
    .filter(Boolean)
    .join("\n\n")
}

/** The writer's answer for each section asked for, in order. */
export async function writeDescriptionSections(
  userId: string,
  input: { videoId: string; sections: Array<{ name: string; note: string }> },
  database: CustomShellDb = defaultDb
): Promise<Array<{ name: string; text: string }>> {
  if (!input.sections.length) return []
  refuseArchivedVideo(await getOwnedVideo(userId, input.videoId, database))
  const said = await wordsSaidIn(userId, input.videoId, database)
  if (!said) throw new Error(NOTHING_SAID_MESSAGE)
  // The video's AI limit is checked first, and the call counts on its spend line.
  const spend = videoSpendMetadata(await requireVideoBudget(userId, input.videoId, 0))
  const video = await getOwnedVideo(userId, input.videoId, database)
  const answer = await askWriter({
    userId,
    feature: "video_description",
    metadata: { ...spend, sections: input.sections.length },
    prompt: descriptionPrompt({ product: await projectDescription(userId, video.projectId, database), said, sections: input.sections }),
    schema: z.object({ parts: z.array(z.string()) }),
    label: "Description writer",
    timeoutMs: 90_000,
  })
  return input.sections.map((section, index) => ({ name: section.name, text: (answer.parts[index] ?? "").trim() }))
}
