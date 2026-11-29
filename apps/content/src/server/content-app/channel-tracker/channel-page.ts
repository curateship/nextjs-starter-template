/**
 * Whether a channel's YouTube page shows a Join button (Tools/01, Part 45),
 * the one public sign that a channel is in YouTube's Partner Program: only
 * those channels can sell memberships. Read from the page anyone sees, so it
 * needs no key and no yt-dlp, and runs wherever the tally is read.
 *
 * The button is YouTube's `SPONSORSHIP_STAR` button in the channel's header,
 * checked on 29 Nov 2026 on Lofi Girl, JerryRigEverything and a channel of a
 * few thousand views (shown), and on 3Blue1Brown and PewDiePie (not shown).
 * The `SOCS` cookie says no to YouTube's cookie question, which a server in
 * Europe is otherwise sent to answer first.
 */

const JOIN_BUTTON = '"iconName":"SPONSORSHIP_STAR"'

/** A page that is YouTube's channel page, and not a consent or error page. */
const CHANNEL_PAGE = "ytInitialData"

const PAGE_TIMEOUT_MS = 15_000

/** True or false from the channel's page; null when the page could not be read, so the last answer stays. */
export async function readJoinButton(channelId: string, fetchFn: typeof fetch = fetch): Promise<boolean | null> {
  if (!/^UC[A-Za-z0-9_-]{22}$/.test(channelId)) return null
  try {
    const response = await fetchFn(`https://www.youtube.com/channel/${channelId}?hl=en&gl=US`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
        "Accept-Language": "en-US",
        Cookie: "SOCS=CAI",
      },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const page = await response.text()
    if (!page.includes(CHANNEL_PAGE)) return null
    return page.includes(JOIN_BUTTON)
  } catch {
    return null
  }
}
