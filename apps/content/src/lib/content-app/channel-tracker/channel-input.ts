/**
 * What a person pasted into YT Channel Tracker's box (Part 2): a channel
 * link, an @handle, a plain handle, a channel id, or a video link, whose
 * channel is then looked up. Anything else is refused with a sentence before
 * anything is spent.
 */
export type ChannelLookup =
  | { handle: string }
  | { channelId: string }
  | { username: string }
  | { videoId: string }

/** A handle as YouTube allows them: 3 to 30 letters, digits, dots, dashes and underscores. */
const HANDLE = /^[A-Za-z0-9._-]{3,30}$/
/** A channel id: "UC" then 22 more. */
const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/
/** A video id: 11 characters. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

export const CHANNEL_INPUT_ERROR = "Paste a YouTube channel link, an @handle or a video link."

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"])

/** The lookup a pasted text names, or null when it names none. */
export function readChannelInput(text: string): ChannelLookup | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 300) return null
  if (CHANNEL_ID.test(trimmed)) return { channelId: trimmed }
  const bare = trimmed.replace(/^@/, "")
  if (!/[/:]/.test(trimmed) && HANDLE.test(bare)) return { handle: bare }

  let url: URL
  try {
    url = new URL(/^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  const parts = url.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part))
  if (host === "youtu.be") return parts[0] && VIDEO_ID.test(parts[0]) ? { videoId: parts[0] } : null
  if (!YOUTUBE_HOSTS.has(host)) return null

  const [first, second] = parts
  if (first?.startsWith("@")) {
    const handle = first.slice(1)
    return HANDLE.test(handle) ? { handle } : null
  }
  if (first === "channel" && second && CHANNEL_ID.test(second)) return { channelId: second }
  if (first === "user" && second && HANDLE.test(second)) return { username: second }
  // A custom address (/c/name) can't be asked of YouTube directly; it is usually the channel's handle too.
  if (first === "c" && second && HANDLE.test(second)) return { handle: second }
  if (first === "watch") {
    const id = url.searchParams.get("v")
    return id && VIDEO_ID.test(id) ? { videoId: id } : null
  }
  if ((first === "shorts" || first === "live" || first === "embed") && second && VIDEO_ID.test(second)) return { videoId: second }
  return null
}

/** The link a channel id is pasted back as, for "Tally this channel" from Research (Part 26). */
export function channelLink(channelId: string) {
  return `https://www.youtube.com/channel/${channelId}`
}
