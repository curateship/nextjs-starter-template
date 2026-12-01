import { describe, expect, it } from "vitest"

import { parseIsoDuration, resolveYoutubeChannel } from "@/server/viral/youtube"

/**
 * The YouTube Data API calls YT Channel Tracker and the key test make. A
 * refusal comes back as a sentence, never raw JSON, and the key never rides
 * in the address.
 */

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status })
}

describe("how a call fails", () => {
  it("turns a used-up quota into YOUTUBE_QUOTA, never raw JSON", async () => {
    const fetchFn = (async () =>
      jsonResponse({ error: { code: 403, message: "The request cannot be completed...", errors: [{ reason: "quotaExceeded" }] } }, 403)) as typeof fetch
    await expect(resolveYoutubeChannel({ handle: "YouTube" }, "key", fetchFn)).rejects.toThrow("YOUTUBE_QUOTA")
  })

  it("passes any other refusal on as a sentence with YouTube's own reason", async () => {
    const fetchFn = (async () =>
      jsonResponse({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", errors: [{ reason: "badRequest" }] } }, 400)) as typeof fetch
    await expect(resolveYoutubeChannel({ handle: "YouTube" }, "key", fetchFn)).rejects.toThrow("YouTube said: API key not valid. Please pass a valid API key.")
  })

  it("never puts the key in the address", async () => {
    const urls: string[] = []
    const fetchFn = (async (url: RequestInfo | URL) => {
      urls.push(String(url))
      return jsonResponse({ items: [] })
    }) as typeof fetch
    await resolveYoutubeChannel({ handle: "YouTube" }, "secret-key", fetchFn)
    expect(urls[0]).not.toContain("secret-key")
  })
})

describe("reading YouTube's durations", () => {
  it("adds hours, minutes and seconds", () => {
    expect(parseIsoDuration("PT2M41S")).toBe(161)
    expect(parseIsoDuration("PT1H")).toBe(3600)
    expect(parseIsoDuration("PT59S")).toBe(59)
  })

  it("refuses what is not a duration", () => {
    expect(parseIsoDuration(undefined)).toBeNull()
    expect(parseIsoDuration("tomorrow")).toBeNull()
  })
})
