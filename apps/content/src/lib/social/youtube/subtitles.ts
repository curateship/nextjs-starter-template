/**
 * Subtitles to YouTube (`workspace/docs/youtube/subtitles.md`; Features task
 * Part 13): the video's own subtitles and one track for each language copy
 * made with Another language go up with the upload, as YouTube caption
 * tracks, and the post says which went up.
 */

/** Studio's name for a language, where it is not the app's own (`TRANSLATE_LANGUAGES`). */
const STUDIO_NAMES: Record<string, string> = {
  Chinese: "Chinese (Simplified)",
}

/** What the original's track is called when the video was never given a language. */
export const ORIGINAL_LANGUAGE = "English"

/** The most a track's .srt may be, about ten hours of talking. */
export const MAX_SUBTITLE_CHARS = 200_000
/** Its own and up to ten copies (`TRANSLATE_LANGUAGES_AT_ONCE`). */
export const MAX_SUBTITLE_TRACKS = 11

export function studioLanguageName(language: string): string {
  return STUDIO_NAMES[language] ?? language
}

/** One track and how it went. A track not sent says why. */
export type SubtitleTrack = { language: string; sent: boolean; note: string }

/** The words on the post's row: how many went up, or null when the video had none. */
export function subtitlesWords(tracks: SubtitleTrack[]): { text: string; detail: string; trouble: boolean } | null {
  if (!tracks.length) return null
  const sent = tracks.filter((track) => track.sent)
  const missed = tracks.filter((track) => !track.sent)
  const detail = [
    sent.length ? `Sent: ${sent.map((track) => track.language).join(", ")}.` : "",
    ...missed.map((track) => `${track.language} not sent: ${track.note}`),
  ]
    .filter(Boolean)
    .join(" ")
  if (!missed.length) return { text: `${sent.length} ${sent.length === 1 ? "subtitle track" : "subtitle tracks"}`, detail, trouble: false }
  return { text: `Subtitles: ${sent.length} of ${tracks.length} sent`, detail, trouble: true }
}
