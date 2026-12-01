/**
 * The YouTube Data API calls YT Channel Tracker and the key test on Settings
 * → YouTube make (`workspace/docs/tools.md`). Research searched YouTube here
 * until 30 Nov 2026, when it moved to IG Research and read Instagram alone
 * (`workspace/docs/ig-research.md`).
 *
 * The key travels in a header, never in the address: a key in an address
 * ends up in logs and proxy history.
 */

const API_BASE = "https://www.googleapis.com/youtube/v3"

/**
 * Who a YouTube channel is: its id, its name and its subscriber count.
 *
 * One unit. The handle has to be resolved to an id because listing somebody's
 * uploads needs the id, and a handle can be changed by its owner while the id
 * never moves.
 */
export async function resolveYoutubeChannel(
  lookup: { handle: string } | { channelId: string },
  apiKey: string,
  fetchFn: typeof fetch = fetch
): Promise<YoutubeChannel | null> {
  const params = new URLSearchParams({ part: "snippet,statistics" })
  if ("channelId" in lookup) params.set("id", lookup.channelId)
  else params.set("forHandle", `@${lookup.handle}`)

  const payload = await callYoutube(fetchFn, apiKey, "channels", params)
  const [item] = itemsOf(payload)
  if (!item) return null

  const id = stringAt(item, ["id"])
  if (!id) return null
  const hidden = valueAt(item, ["statistics", "hiddenSubscriberCount"])
  return {
    channelId: id,
    title: stringAt(item, ["snippet", "title"]) ?? null,
    handle: stringAt(item, ["snippet", "customUrl"])?.replace(/^@/, "") ?? null,
    subscribers:
      hidden === true ? null : countAt(item, ["statistics", "subscriberCount"]),
    avatarUrl:
      httpsOnly(stringAt(item, ["snippet", "thumbnails", "high", "url"])) ??
      httpsOnly(stringAt(item, ["snippet", "thumbnails", "default", "url"])) ??
      null,
  }
}

export type YoutubeChannel = {
  channelId: string
  title: string | null
  /** The @handle YouTube says is current, which may differ from the pasted one. */
  handle: string | null
  subscribers: number | null
  avatarUrl: string | null
}

/** What one call can ask YouTube for. */
export type YoutubeResource = "videos" | "channels" | "playlistItems"

/**
 * One API call, with YouTube's refusals turned into throwable sentences. Any
 * other refusal carries YouTube's own reasons on the error (`reasons`), so a
 * caller can tell "that list does not exist" from a real failure.
 */
export async function callYoutube(
  fetchFn: typeof fetch,
  apiKey: string,
  resource: YoutubeResource,
  params: URLSearchParams
): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetchFn(`${API_BASE}/${resource}?${params}`, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new Error("YOUTUBE_UNREACHABLE")
  }
  const payload = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >
  if (!response.ok) {
    const error = (payload.error ?? {}) as Record<string, unknown>
    const reasons = Array.isArray(error.errors)
      ? (error.errors as Record<string, unknown>[]).map((one) => one.reason)
      : []
    if (
      reasons.includes("quotaExceeded") ||
      reasons.includes("dailyLimitExceeded")
    ) {
      throw new Error("YOUTUBE_QUOTA")
    }
    const message =
      typeof error.message === "string" && error.message.trim()
        ? error.message.trim()
        : `HTTP ${response.status}`
    throw Object.assign(new Error(`YouTube said: ${message}`), { reasons })
  }
  return payload
}

export function itemsOf(payload: Record<string, unknown>): Record<string, unknown>[] {
  return Array.isArray(payload.items)
    ? (payload.items as Record<string, unknown>[])
    : []
}

/** Walks a path into API JSON; anything missing on the way is undefined. */
function valueAt(item: Record<string, unknown>, path: string[]): unknown {
  let current: unknown = item
  for (const key of path) {
    if (typeof current !== "object" || current === null) return undefined
    current = (current as Record<string, unknown>)[key]
  }
  return current
}

export function stringAt(item: Record<string, unknown>, path: string[]) {
  const value = valueAt(item, path)
  return typeof value === "string" ? value : undefined
}

/**
 * An address the browser will be handed as an <img src>. It comes from an
 * outside API, so anything that is not plainly https is dropped rather than
 * rendered.
 */
export function httpsOnly(value: string | undefined) {
  return value?.startsWith("https://") ? value : undefined
}

/** YouTube sends counts as strings; a missing one means the channel hides it. */
export function countAt(item: Record<string, unknown>, path: string[]) {
  const value = valueAt(item, path)
  const count = typeof value === "string" ? Number(value) : NaN
  return Number.isFinite(count) && count >= 0 ? count : null
}

/** "PT2M41S" → 161 seconds. Null when the string is not a duration. */
export function parseIsoDuration(value: string | undefined): number | null {
  if (!value) return null
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value)
  if (!match || (!match[1] && !match[2] && !match[3])) return null
  return (
    Number(match[1] ?? 0) * 3600 +
    Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0)
  )
}
