import { and, desc, eq, ne } from "drizzle-orm"

import { MAX_SUBTITLE_CHARS, MAX_SUBTITLE_TRACKS, ORIGINAL_LANGUAGE, studioLanguageName, type SubtitleTrack } from "@/lib/social/youtube/subtitles"
import { promoArchiveItems } from "@/server/archive/schema"
import type { CommandTarget } from "@/server/browser/command"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { youtubeSubtitles } from "./calls"
import { promoYoutubePosts } from "./schema"

/**
 * Subtitles to YouTube (`workspace/docs/youtube/subtitles.md`; Features task
 * Part 13). After an upload is marked posted, the same job adds a caption
 * track for the video's own subtitles and for each language copy's, in
 * YouTube Studio's Subtitles page of the new video. Nothing here can turn the
 * finished upload into a failed one: every track's outcome, sent or not and
 * why, is kept on the post.
 */

/** `own` is the uploaded video's own language, which Studio has a row for already. */
export type TrackToSend = { language: string; srt: string; own: boolean }

/**
 * The tracks for an upload made from this Archive item: its own subtitles,
 * then each language copy's (items with the same group key) in the order
 * they were made. The original among them, with no language of its own, is
 * English. A language made twice sends its newest copy; a copy with no
 * subtitles adds nothing. `videoLanguage` is the uploaded video's own.
 */
export async function subtitleTracksFor(
  userId: string,
  archiveItemId: string | null,
  db: CustomShellDb = defaultDb
): Promise<{ videoLanguage: string; tracks: TrackToSend[] }> {
  const none = { videoLanguage: ORIGINAL_LANGUAGE, tracks: [] }
  if (!archiveItemId) return none
  const [item] = await db
    .select({ subtitles: promoArchiveItems.subtitles, language: promoArchiveItems.language, groupKey: promoArchiveItems.groupKey })
    .from(promoArchiveItems)
    .where(and(eq(promoArchiveItems.id, archiveItemId), eq(promoArchiveItems.userId, userId)))
    .limit(1)
  if (!item) return none
  const tracks: TrackToSend[] = []
  const own = item.language || ORIGINAL_LANGUAGE
  if (item.subtitles.trim()) tracks.push({ language: own, srt: item.subtitles, own: true })
  if (item.groupKey) {
    const copies = await db
      .select({ subtitles: promoArchiveItems.subtitles, language: promoArchiveItems.language })
      .from(promoArchiveItems)
      .where(and(eq(promoArchiveItems.userId, userId), eq(promoArchiveItems.groupKey, item.groupKey), ne(promoArchiveItems.id, archiveItemId)))
      .orderBy(desc(promoArchiveItems.createdAt))
    const seen = new Set([own])
    const newest: TrackToSend[] = []
    for (const copy of copies) {
      const language = copy.language || ORIGINAL_LANGUAGE
      if (seen.has(language) || !copy.subtitles.trim()) continue
      seen.add(language)
      newest.push({ language, srt: copy.subtitles, own: false })
    }
    tracks.push(...newest.reverse())
  }
  return { videoLanguage: own, tracks: tracks.slice(0, MAX_SUBTITLE_TRACKS) }
}

/** Every track marked not sent, with the one reason. */
function noneSent(tracks: TrackToSend[], note: string): SubtitleTrack[] {
  return tracks.map((track) => ({ language: track.language, sent: false, note }))
}

/**
 * Adds the tracks to the uploaded video and keeps how each went on the post.
 * A channel on a phone cannot: the YouTube app has no way to add subtitles.
 */
export async function sendSubtitles(
  input: { userId: string; postId: string; archiveItemId: string | null; postUrl: string; target: CommandTarget },
  db: CustomShellDb = defaultDb
): Promise<SubtitleTrack[]> {
  const { videoLanguage, tracks } = await subtitleTracksFor(input.userId, input.archiveItemId, db)
  if (!tracks.length) return []
  let outcome: SubtitleTrack[]
  if ("phone" in input.target) {
    outcome = noneSent(tracks, "subtitles go up from a channel in a browser; the YouTube app cannot add them.")
  } else if (!input.postUrl) {
    outcome = noneSent(tracks, "YouTube gave no link for the new video, so its Subtitles page could not be found.")
  } else {
    const tooLong = tracks.filter((track) => track.srt.length > MAX_SUBTITLE_CHARS)
    const sendable = tracks.filter((track) => track.srt.length <= MAX_SUBTITLE_CHARS)
    outcome = []
    // Studio is opened only when a track can go.
    if (sendable.length) {
      try {
        const answer = await youtubeSubtitles(input.target, {
          videoUrl: input.postUrl,
          videoLanguage: studioLanguageName(videoLanguage),
          tracks: sendable.map((track) => ({ language: studioLanguageName(track.language), srt: track.srt, own: track.own })),
        })
        outcome = sendable.map((track, index) => {
          const said = answer.tracks[index]
          return { language: track.language, sent: Boolean(said?.sent), note: said?.sent ? "" : (said?.note || "Studio did not say it took the file.").slice(0, 300) }
        })
      } catch (error) {
        outcome = noneSent(sendable, (error instanceof Error ? error.message : String(error)).slice(0, 300))
      }
    }
    outcome.push(...noneSent(tooLong, "its subtitles are longer than YouTube takes in one file."))
  }
  await db.update(promoYoutubePosts).set({ subtitleTracks: outcome }).where(eq(promoYoutubePosts.id, input.postId))
  return outcome
}
