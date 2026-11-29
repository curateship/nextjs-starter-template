import { describe, expect, it } from "vitest"

import { readJoinButton } from "@/server/content-app/channel-tracker/channel-page"

/** Part 45: the Join button on a channel's page, on saved page text. No network. */

const CHANNEL = `UC${"a".repeat(22)}`
const page = (body: string, status = 200) => (async () => new Response(body, { status })) as typeof fetch

describe("the Join button on a channel's page", () => {
  it("says yes when the header has YouTube's Join button, and no when it does not", async () => {
    const join = '{"buttonViewModel":{"iconName":"SPONSORSHIP_STAR","title":"Join"}}'
    expect(await readJoinButton(CHANNEL, page(`<script>var ytInitialData = ${join}</script>`))).toBe(true)
    expect(await readJoinButton(CHANNEL, page(`<script>var ytInitialData = {}</script>`))).toBe(false)
  })

  it("answers nothing when the page could not be read, so the last answer stays", async () => {
    expect(await readJoinButton(CHANNEL, page("", 429))).toBeNull()
    // YouTube's cookie question in place of the channel's page.
    expect(await readJoinButton(CHANNEL, page("<html>Before you continue to YouTube</html>"))).toBeNull()
    expect(await readJoinButton(CHANNEL, (async () => Promise.reject(new Error("offline"))) as typeof fetch)).toBeNull()
    expect(await readJoinButton("not-a-channel", page("ytInitialData"))).toBeNull()
  })
})
