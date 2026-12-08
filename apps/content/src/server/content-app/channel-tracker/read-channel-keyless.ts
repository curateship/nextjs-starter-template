import type { ChannelLookup } from "@/lib/content-app/channel-tracker/channel-input"
import { countTimestamps } from "@/lib/content-app/channel-tracker/effort"
import type { VideoKind } from "@/lib/content-app/channel-tracker/tally"
import { viralSays } from "@/lib/viral/viral"
import { TALLY_VIDEO_CAP, type ChannelFound } from "@/server/content-app/channel-tracker/read-channel"
import { runYtDlp, YT_DLP_MISSING_MESSAGE } from "@/server/viral/download"

/**
 * Reading one YouTube channel without a key, through yt-dlp (Tools/01, Parts
 * 39 and 40; Tyler, 29 Nov 2026: "i dont think we need youtube key to scrape
 * data, that should be an option"). yt-dlp is installed on the worker only
 * (`WORKER_PACKAGES`), so only the worker calls this.
 *
 * - **The quick read** asks for the channel's Videos, Shorts and Live tabs
 *   with `--flat-playlist`, a few seconds for hundreds of videos. Each tab is
 *   its own side, so the split is YouTube's own. It gives every video's
 *   title, views and side, and long videos' and streams' lengths. Its views
 *   are YouTube's rounded words ("8.2M views"), its dates are "5 years ago"
 *   turned into a day, and it has no likes or comments.
 * - **One video read in full** gives the exact date, views, likes, comments
 *   and length, in about 2 seconds.
 * - **The Shorts tab gives no date at all.** Since it lists the newest first,
 *   a few Shorts spread along it are read in full, and every other Short is
 *   dated by its place between the two nearest of them (`dateUndated`).
 * - **Get new videos** (Run again's first choice, Misc 4) lists each tab only
 *   until it meets a video the tally already has, and dates only the new
 *   Shorts. Refresh everything, the weekly run and a first read list every
 *   video.
 */

/** What runs yt-dlp: the real program, or saved output in the tests. */
export type YtDlp = (args: string[]) => Promise<string>

/** One video of the quick read, before the tally decides which ones are read in full. */
export type QuickVideo = {
  id: string
  title: string
  kind: VideoKind
  /** 0 when the tab does not say (Shorts never do). */
  durationSeconds: number
  /** Rounded as YouTube shows it; null when the tab shows none. */
  views: number | null
  /** From YouTube's "2 days ago", so only roughly right; for a Short, worked out from its place on the tab. */
  postedAt: string | null
  /** Read in full during the quick read, to date the Shorts around it. */
  full: FullVideo | null
}

export type QuickRead = {
  channel: ChannelFound
  videos: QuickVideo[]
  capped: boolean
  /** The sides whose tab was listed to its end (or has no tab), so a video of theirs not listed has left YouTube. */
  whole: VideoKind[]
}

/** One video read in full. */
export type FullVideo = {
  id: string
  channelId: string | null
  postedAt: string | null
  views: number | null
  likes: number | null
  comments: number | null
  durationSeconds: number | null
  /** Description lines holding a time (`countTimestamps`); null when yt-dlp gave no description field. */
  timestamps: number | null
  /** Languages the channel uploaded subtitles in, YouTube's automatic ones and live chat left out; null when not said. */
  subtitleLanguages: number | null
  /** One uploaded subtitle file to count the lines of (`countSubtitleLines`): its address and its kind. */
  subtitleFile: SubtitleFile | null
}

/** A subtitle file yt-dlp lists: YouTube's address for it and its format. */
export type SubtitleFile = { url: string; ext: "vtt" | "json3" }

/** Why a keyless read failed, each said plainly on the tally. */
export type KeylessFailure = "blocked" | "no-channel" | "missing" | "other"

export class KeylessReadError extends Error {
  readonly failure: KeylessFailure
  constructor(failure: KeylessFailure, message: string) {
    super(message)
    this.failure = failure
  }
}

export const KEYLESS_BLOCKED_MESSAGE =
  "YouTube refused to show this channel to the server (it asked the server to sign in to prove it is not a bot). Paste a YouTube key in Settings → YouTube, then press Run again: with a key the tally reads through YouTube's own door."
const NO_CHANNEL_MESSAGE = "YouTube has no channel at that link. Check the address and try again."
const OTHER_MESSAGE = "YouTube's page for this channel could not be read. Press Run again in a few minutes."

/** The tabs read, each with the side its videos are on. */
const TABS: { tab: string; kind: VideoKind }[] = [
  { tab: "videos", kind: "long" },
  { tab: "shorts", kind: "short" },
  { tab: "streams", kind: "stream" },
]

/** Which failure yt-dlp's last ERROR line names. A tab the channel lacks is not a failure: it is an empty side. */
export function failureOf(error: unknown): KeylessFailure | "no-tab" {
  const said = error instanceof Error ? error.message : ""
  if (said === YT_DLP_MISSING_MESSAGE) return "missing"
  if (/does not have a \w+ tab/i.test(said)) return "no-tab"
  if (/sign in to confirm|not a bot|HTTP Error 429/i.test(said)) return "blocked"
  if (/HTTP Error 404|does not exist|This channel is not available/i.test(said)) return "no-channel"
  return "other"
}

function failed(failure: KeylessFailure): KeylessReadError {
  if (failure === "blocked") return new KeylessReadError("blocked", KEYLESS_BLOCKED_MESSAGE)
  if (failure === "no-channel") return new KeylessReadError("no-channel", NO_CHANNEL_MESSAGE)
  if (failure === "missing") return new KeylessReadError("missing", YT_DLP_MISSING_MESSAGE)
  return new KeylessReadError("other", OTHER_MESSAGE)
}

/** The channel's page a lookup names. A video link is read in full first, for its channel. */
function channelUrl(lookup: Exclude<ChannelLookup, { videoId: string }>): string {
  if ("channelId" in lookup) return `https://www.youtube.com/channel/${lookup.channelId}`
  if ("username" in lookup) return `https://www.youtube.com/user/${lookup.username}`
  return `https://www.youtube.com/@${lookup.handle}`
}

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null)
const text = (value: unknown) => (typeof value === "string" && value ? value : null)
const dayOf = (seconds: unknown) => {
  const at = count(seconds)
  return at === null ? null : new Date(at * 1000).toISOString()
}

/** The picture yt-dlp names the channel's avatar, https only. */
function avatarOf(thumbnails: unknown): string | null {
  if (!Array.isArray(thumbnails)) return null
  const avatar = thumbnails.find((each) => (each as { id?: unknown })?.id === "avatar_uncropped") as { url?: unknown } | undefined
  const url = text(avatar?.url)
  return url?.startsWith("https://") ? url : null
}

/**
 * One tab's JSON from `--flat-playlist -J`, read into the channel and its
 * videos. `listed` is how many entries the tab gave, kept or not, which says
 * whether it ran out before the end asked for.
 */
export function readTab(json: string, kind: VideoKind): { channel: ChannelFound | null; videos: QuickVideo[]; listed: number } {
  const page = JSON.parse(json) as Record<string, unknown>
  const channelId = text(page.channel_id)
  const channel: ChannelFound | null =
    channelId && channelId.startsWith("UC")
      ? {
          channelId,
          title: (text(page.channel) ?? text(page.uploader) ?? "Untitled channel").slice(0, 200),
          handle: text(page.uploader_id)?.replace(/^@/, "").slice(0, 100) ?? null,
          avatarUrl: avatarOf(page.thumbnails),
          subscribers: count(page.channel_follower_count),
          videoCount: null,
        }
      : null
  const entries = Array.isArray(page.entries) ? (page.entries as Record<string, unknown>[]) : []
  const videos: QuickVideo[] = []
  for (const entry of entries) {
    const id = text(entry.id)
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) continue
    // A stream that has not started has nothing to count yet.
    if (entry.live_status === "is_upcoming") continue
    videos.push({
      id,
      title: (text(entry.title) ?? "Untitled").slice(0, 300),
      kind,
      durationSeconds: count(entry.duration) ?? 0,
      views: count(entry.view_count),
      postedAt: dayOf(entry.timestamp),
      full: null,
    })
  }
  return { channel, videos, listed: entries.length }
}

/** One video's JSON from a full `-J` read. */
export function readFullVideo(json: string): FullVideo {
  const video = JSON.parse(json) as Record<string, unknown>
  const upload = text(video.upload_date)
  const fromDay = upload && /^\d{8}$/.test(upload) ? `${upload.slice(0, 4)}-${upload.slice(4, 6)}-${upload.slice(6, 8)}T00:00:00.000Z` : null
  return {
    id: text(video.id) ?? "",
    channelId: text(video.channel_id),
    // The exact second when YouTube gives one, else the day.
    postedAt: dayOf(video.timestamp) ?? fromDay,
    views: count(video.view_count),
    likes: count(video.like_count),
    comments: count(video.comment_count),
    durationSeconds: count(video.duration),
    timestamps: typeof video.description === "string" ? countTimestamps(video.description) : null,
    ...subtitlesOf(video),
  }
}

/**
 * The languages the channel uploaded subtitles in, from yt-dlp's `subtitles`
 * (its `automatic_captions` are YouTube's own and never count), and the file
 * to count lines in: the video's own language when it has one, else the
 * first, as WebVTT or YouTube's json3.
 */
function subtitlesOf(video: Record<string, unknown>): Pick<FullVideo, "subtitleLanguages" | "subtitleFile"> {
  const all = video.subtitles
  if (!all || typeof all !== "object" || Array.isArray(all)) return { subtitleLanguages: all === undefined ? null : 0, subtitleFile: null }
  const tracks = Object.entries(all as Record<string, unknown>).filter(
    (entry): entry is [string, unknown[]] => entry[0] !== "live_chat" && Array.isArray(entry[1]) && entry[1].length > 0
  )
  const own = text(video.language)
  const track = tracks.find(([code]) => own !== null && (code === own || code.startsWith(`${own}-`))) ?? tracks[0]
  let subtitleFile: SubtitleFile | null = null
  for (const ext of ["vtt", "json3"] as const) {
    const format = track?.[1].find((each) => (each as { ext?: unknown })?.ext === ext) as { url?: unknown } | undefined
    const url = youtubeAddress(format?.url)
    if (url) {
      subtitleFile = { url, ext }
      break
    }
  }
  return { subtitleLanguages: tracks.length, subtitleFile }
}

/** An https address on YouTube's own hosts, or null: the file is fetched by the server, so nothing else is. */
function youtubeAddress(value: unknown): string | null {
  const url = text(value)
  if (!url) return null
  try {
    const parsed = new URL(url)
    const host = parsed.hostname
    return parsed.protocol === "https:" && (host === "youtube.com" || host.endsWith(".youtube.com")) ? parsed.toString() : null
  } catch {
    return null
  }
}

/** The most of a subtitle file read: a 3-hour stream's file is well under this. */
const SUBTITLE_FILE_MAX_BYTES = 5_000_000

/**
 * How many lines a subtitle file has: WebVTT's cues (each holds "-->"), or
 * json3's events that carry words. "refused" when YouTube would not hand it
 * over (403, 429, a server error, a redirect, no answer), so the video is
 * asked again after the tally's next run; null when the file was there but
 * not one that can be read, so its subtitles stay not known rather than
 * counted as none.
 */
export async function countSubtitleLines(file: SubtitleFile, fetchFn: typeof fetch = fetch): Promise<number | null | "refused"> {
  let answer: Response
  try {
    answer = await fetchFn(file.url, { redirect: "error", signal: AbortSignal.timeout(20_000) })
  } catch {
    return "refused"
  }
  if (answer.status === 403 || answer.status === 429 || answer.status >= 500) return "refused"
  if (!answer.ok) return null
  try {
    const body = await boundedText(answer, SUBTITLE_FILE_MAX_BYTES)
    return body === null ? null : subtitleLinesIn(body, file.ext)
  } catch {
    return null
  }
}

/** The answer's words, or null past `maxBytes`: reading stops there, so an oversized file is never held whole. */
async function boundedText(answer: Response, maxBytes: number): Promise<string | null> {
  const declared = Number(answer.headers.get("Content-Length"))
  if (Number.isFinite(declared) && declared > maxBytes) {
    await answer.body?.cancel()
    return null
  }
  if (!answer.body) return ""
  const reader = answer.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

/** The lines in a subtitle file's words, or null when they are not the format named. */
export function subtitleLinesIn(body: string, ext: SubtitleFile["ext"]): number | null {
  if (ext === "vtt") return body.replace(/^\uFEFF/, "").startsWith("WEBVTT") ? body.split(/\r?\n/).filter((line) => line.includes("-->")).length : null
  try {
    const events = (JSON.parse(body) as { events?: unknown }).events
    if (!Array.isArray(events)) return null
    return events.filter((event) => {
      const segs = (event as { segs?: unknown })?.segs
      return Array.isArray(segs) && segs.some((seg) => typeof (seg as { utf8?: unknown })?.utf8 === "string" && (seg as { utf8: string }).utf8.trim() !== "")
    }).length
  } catch {
    return null
  }
}

/** One video read in full. Throws a `KeylessReadError` saying why it could not be. */
export async function readVideoKeyless(videoId: string, run: YtDlp = runYtDlp): Promise<FullVideo> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw viralSays("That is not a YouTube video id.")
  try {
    // Formats are not wanted, so a video whose formats are locked still answers its numbers.
    return readFullVideo(await run(["-J", "--skip-download", "--no-playlist", "--ignore-no-formats-error", "--no-warnings", `https://www.youtube.com/watch?v=${videoId}`]))
  } catch (error) {
    const failure = failureOf(error)
    throw failed(failure === "no-tab" ? "other" : failure)
  }
}

/**
 * How far a read has got, out of 100, said after each of its steps: the
 * video looked up first for a video link, each tab, then each video read in
 * full to date the rest (Tyler, 29 Nov 2026: "add a bar that fills up so we
 * can know the progression"). It stops at 95; writing the run is the rest.
 * The steps still to come are counted as `DATE_SAMPLES` reads until the tabs
 * have said how many there are, so the figure only ever goes up.
 */
export type ReadProgress = (outOf100: number) => Promise<void> | void

const READ_DONE_AT = 95

/**
 * The quick read: the channel and every video on its three tabs, newest first
 * on each, up to `TALLY_VIDEO_CAP` a tab. A tab the channel lacks is an empty
 * side; a video on two tabs counts once, on the later tab's side (a past
 * stream is a stream).
 *
 * With `known` (Get new videos), each tab is listed only until it shows one
 * of those videos, and Shorts among them are not dated again: the tally
 * keeps what it had for them.
 */
export async function readChannelKeyless(
  lookup: ChannelLookup,
  run: YtDlp = runYtDlp,
  onProgress: ReadProgress = () => {},
  known: ReadonlySet<string> = new Set()
): Promise<QuickRead> {
  let done = 0
  let total = ("videoId" in lookup ? 1 : 0) + TABS.length + DATE_SAMPLES
  let said = 0
  const step = async () => {
    done += 1
    const share = Math.min(READ_DONE_AT, Math.floor((READ_DONE_AT * done) / Math.max(total, done)))
    if (share <= said) return
    said = share
    await onProgress(share)
  }
  let page: Exclude<ChannelLookup, { videoId: string }>
  if ("videoId" in lookup) {
    const video = await readVideoKeyless(lookup.videoId, run).catch((error: unknown) => {
      throw error instanceof KeylessReadError && error.failure === "other" ? failed("no-channel") : error
    })
    if (!video.channelId?.startsWith("UC")) throw failed("no-channel")
    page = { channelId: video.channelId }
    await step()
  } else page = lookup

  let channel: ChannelFound | null = null
  const byId = new Map<string, QuickVideo>()
  let capped = false
  const whole: VideoKind[] = []
  for (const { tab, kind } of TABS) {
    const read = await listTab(`${channelUrl(page)}/${tab}`, kind, run, known)
    await step()
    if (!read) {
      whole.push(kind)
      continue
    }
    channel ??= read.channel
    if (read.capped) capped = true
    if (read.whole) whole.push(kind)
    for (const video of read.videos) byId.set(video.id, video)
  }
  if (!channel) throw failed("no-channel")
  const videos = [...byId.values()]
  const undated = (kind: VideoKind) => videos.filter((video) => video.kind === kind && !video.postedAt && !known.has(video.id))
  // Now the dating reads are known, the steps left are counted exactly.
  total = done + (["long", "short", "stream"] as const).reduce((sum, kind) => sum + samplePlaces(undated(kind).length).length, 0)
  await dateUndated(undated, run, step)
  return { channel: { ...channel, videoCount: videos.length }, videos, capped, whole }
}

/**
 * How many of a tab's newest Get new videos lists first: about one page of
 * YouTube's, so the newest videos' views are read again on the way. A tab
 * with no known video in it is listed again five times as far, up to the cap.
 */
export const FIRST_LOOK = 30

/**
 * One tab, newest first, or null when the channel has no such tab. Without
 * `known` it is listed to `TALLY_VIDEO_CAP` in one go. `whole` says the tab
 * ran out (or reached the cap) rather than stopping at a known video.
 */
async function listTab(
  url: string,
  kind: VideoKind,
  run: YtDlp,
  known: ReadonlySet<string>
): Promise<{ channel: ChannelFound | null; videos: QuickVideo[]; whole: boolean; capped: boolean } | null> {
  let end = known.size ? FIRST_LOOK : TALLY_VIDEO_CAP
  for (;;) {
    let json: string
    try {
      json = await run(["--flat-playlist", "-J", "--no-warnings", "--playlist-end", String(end), "--extractor-args", "youtubetab:approximate_date", url])
    } catch (error) {
      const failure = failureOf(error)
      if (failure === "no-tab") return null
      throw failed(failure)
    }
    const read = readTab(json, kind)
    const ranOut = read.listed < end
    const atCap = end >= TALLY_VIDEO_CAP
    if (ranOut || atCap || read.videos.some((video) => known.has(video.id))) {
      return { channel: read.channel, videos: read.videos, whole: ranOut || atCap, capped: atCap && !ranOut }
    }
    end = Math.min(TALLY_VIDEO_CAP, end * 5)
  }
}

/** The most videos of one side read in full to date the rest of that side. */
export const DATE_SAMPLES = 5

/** Up to `most` places along a list of `length`, always the first and the last, evenly spread. */
export function samplePlaces(length: number, most: number = DATE_SAMPLES): number[] {
  if (length <= 0) return []
  const places = new Set<number>()
  const steps = Math.min(most, length)
  for (let step = 0; step < steps; step += 1) places.add(steps === 1 ? 0 : Math.round((step * (length - 1)) / (steps - 1)))
  return [...places]
}

/**
 * Dates each side's videos the tab gave no date, in place: Shorts, as
 * YouTube shows them. A few spread along the side are read in full, newest
 * first being the tab's own order, and each one between is dated by its place
 * between the two nearest read ones. One YouTube will not show is passed over;
 * a refusal of the server fails the whole read, as it would the next video.
 */
async function dateUndated(undatedOf: (kind: VideoKind) => QuickVideo[], run: YtDlp, step: () => Promise<void>) {
  for (const kind of ["long", "short", "stream"] as const) {
    const undated = undatedOf(kind)
    if (!undated.length) continue
    for (const place of samplePlaces(undated.length)) {
      const video = undated[place]
      try {
        video.full = await readVideoKeyless(video.id, run)
      } catch (error) {
        if (error instanceof KeylessReadError && (error.failure === "blocked" || error.failure === "missing")) throw error
        await step()
        continue
      }
      await step()
      video.postedAt = video.full.postedAt
    }
    const known = undated.flatMap((video, place) => (video.postedAt ? [{ place, at: Date.parse(video.postedAt) }] : []))
    if (!known.length) continue
    undated.forEach((video, place) => {
      if (video.postedAt) return
      const before = [...known].reverse().find((one) => one.place < place)
      const after = known.find((one) => one.place > place)
      const at =
        before && after
          ? before.at + ((after.at - before.at) * (place - before.place)) / (after.place - before.place)
          : (before ?? after)!.at
      video.postedAt = new Date(Math.round(at)).toISOString()
    })
  }
}
