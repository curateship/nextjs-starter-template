import { resolve4 } from "node:dns/promises"
import { request as httpRequest } from "node:http"
import { request as httpsRequest } from "node:https"
import { isIP } from "node:net"

import type { ProxyQuality, ReachSite, SiteAnswer } from "@/lib/browser/proxy-quality"

import { buildAgent, requestThrough, TIMEOUT_MS, type ProxyTestInput } from "./proxy-probe"

/**
 * The checks of a proxy's quality beyond "does it answer"
 * (`workspace/docs/browser/proxy-quality.md`), one function each. Each reads
 * and reports, never decides: the verdicts are `src/lib/browser/proxy-quality.ts`.
 *
 * Every function here answers with its reading, or `{ error }`, and never
 * throws, so one failed check never loses the others.
 *
 * Two kinds. Some ask about the exit address from this computer (ip-api.com,
 * IPQualityScore, the spam lists): nothing goes through the proxy. The rest
 * go through the proxy, because what matters is what a site sees from it.
 * `target.address` is the proxy's host already checked to be public
 * (`publicAddresses`), so a check never connects anywhere else.
 */

export type CheckTarget = { input: ProxyTestInput; address: string }

type Fetch = typeof fetch

const now = () => new Date().toISOString()

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message.replace(/\.?$/, ".")
  return "It failed."
}

/** A desktop Chrome's headers, so a site judges the address, not an unusual client. */
const BROWSER_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
}

/**
 * ip-api.com's answer about an address: its network, the network's number and
 * name, the host name, and whether it is a hosting company, a mobile carrier
 * or a known proxy. Free, 45 lookups a minute, and only over plain http, which
 * is why it is asked from the server about the address rather than through
 * the proxy.
 */
export async function lookUpNetwork(ip: string, fetchImpl: Fetch = fetch): Promise<NonNullable<ProxyQuality["network"]>> {
  if (!isIP(ip)) return { at: now(), error: "The exit address is not an address." }
  try {
    const fields = "status,message,countryCode,city,isp,org,as,reverse,mobile,proxy,hosting"
    const response = await fetchImpl(`http://ip-api.com/json/${ip}?fields=${fields}`, { signal: AbortSignal.timeout(8_000) })
    if (!response.ok) return { at: now(), error: `ip-api.com answered ${response.status}.` }
    const body = (await response.json()) as Record<string, unknown>
    if (body.status !== "success") return { at: now(), error: `ip-api.com said ${String(body.message ?? "no")}.` }
    const text = (value: unknown) => (typeof value === "string" ? value : "")
    const as = text(body.as)
    return {
      at: now(),
      address: ip,
      asn: as.match(/^AS\d+/)?.[0] ?? "",
      org: text(body.org) || text(body.isp) || as.replace(/^AS\d+\s*/, ""),
      hostname: text(body.reverse),
      hosting: body.hosting === true,
      mobile: body.mobile === true,
      proxy: body.proxy === true,
      country: text(body.countryCode).toUpperCase(),
      city: text(body.city),
    }
  } catch (error) {
    return { at: now(), error: errorText(error) }
  }
}

/** IPQualityScore's answer about an address, with the key from the ⋮ of Anti Detect, under Proxies. */
export async function lookUpIpqs(ip: string, key: string, fetchImpl: Fetch = fetch): Promise<NonNullable<ProxyQuality["ipqs"]>> {
  if (!isIP(ip)) return { at: now(), error: "The exit address is not an address." }
  try {
    const response = await fetchImpl(
      `https://ipqualityscore.com/api/json/ip/${encodeURIComponent(key)}/${ip}?strictness=1&allow_public_access_points=true`,
      { signal: AbortSignal.timeout(10_000) }
    )
    if (!response.ok) return { at: now(), error: `IPQualityScore answered ${response.status}.` }
    const body = (await response.json()) as Record<string, unknown>
    if (body.success !== true) return { at: now(), error: `IPQualityScore said: ${String(body.message ?? "no answer")}` }
    const text = (value: unknown) => (typeof value === "string" ? value : "")
    return {
      at: now(),
      address: ip,
      fraudScore: typeof body.fraud_score === "number" ? body.fraud_score : 0,
      proxy: body.proxy === true,
      vpn: body.vpn === true,
      tor: body.tor === true,
      recentAbuse: body.recent_abuse === true,
      bot: body.bot_status === true,
      connectionType: text(body.connection_type),
      country: text(body.country_code).toUpperCase(),
      city: text(body.city),
    }
  } catch (error) {
    return { at: now(), error: errorText(error) }
  }
}

/** Whether a key works, for the ⋮ of Anti Detect, under Proxies' Test this key. Uses one lookup. */
export async function testIpqsKey(key: string, fetchImpl: Fetch = fetch): Promise<{ ok: true } | { ok: false; message: string }> {
  const answer = await lookUpIpqs("8.8.8.8", key, fetchImpl)
  if ("error" in answer) return { ok: false, message: answer.error }
  return { ok: true }
}

/**
 * The public spam lists, asked by DNS with no key and no monthly cap. DroneBL
 * lists open proxies and hacked machines, which is the closest to what a
 * network bans.
 *
 * Spamhaus's PBL answers (127.0.0.10 and 11) are left out: they list home and
 * mobile addresses as a matter of policy, not for anything they did, so every
 * good residential proxy is on them. An answer in 127.255.255.x means the list
 * refused the question, usually because it was asked through a big public DNS
 * server, and is not a listing either.
 */
const SPAM_LISTS: Array<{ zone: string; name: string; ignore?: (answer: string) => boolean }> = [
  { zone: "zen.spamhaus.org", name: "Spamhaus", ignore: (answer) => answer === "127.0.0.10" || answer === "127.0.0.11" },
  { zone: "bl.spamcop.net", name: "SpamCop" },
  { zone: "dnsbl.dronebl.org", name: "DroneBL" },
]

export async function lookUpSpamLists(
  ip: string,
  resolve: (name: string) => Promise<string[]> = resolve4
): Promise<NonNullable<ProxyQuality["lists"]>> {
  // The lists are asked about IPv4 addresses; an IPv6 exit is on none of them.
  if (isIP(ip) !== 4) return { at: now(), address: ip, listed: [], checked: 0 }
  const reversed = ip.split(".").reverse().join(".")
  const answers = await Promise.all(
    SPAM_LISTS.map(async (list) => {
      try {
        const answers = await resolve(`${reversed}.${list.zone}`)
        // Every answer a refusal: the list would not say, so it was not asked.
        if (answers.every((answer) => answer.startsWith("127.255.255."))) return { name: list.name, listed: false, asked: false }
        const found = answers.filter((answer) => answer.startsWith("127.") && !answer.startsWith("127.255.255.") && !list.ignore?.(answer))
        return { name: list.name, listed: found.length > 0, asked: true }
      } catch (error) {
        // "Not found" is the answer for an address on no list.
        const code = (error as { code?: string }).code
        return { name: list.name, listed: false, asked: code === "ENOTFOUND" || code === "ENODATA" }
      }
    })
  )
  return {
    at: now(),
    address: ip,
    listed: answers.filter((answer) => answer.listed).map((answer) => answer.name),
    checked: answers.filter((answer) => answer.asked).length,
  }
}

/**
 * The headers the proxy adds that say it is a proxy, read from a proxy judge
 * (azenv.net), which prints every header it was sent. httpbin.org could not do
 * this: its own front door strips X-Forwarded-For.
 *
 * Only a plain http request lets a proxy touch the headers at all. An https
 * request goes through a sealed tunnel, and socks5 never reads them, so a
 * socks5 proxy is skipped.
 */
const PROXY_HEADERS: Record<string, string> = {
  HTTP_VIA: "Via",
  HTTP_X_FORWARDED_FOR: "X-Forwarded-For",
  HTTP_FORWARDED: "Forwarded",
  HTTP_X_REAL_IP: "X-Real-IP",
  HTTP_CLIENT_IP: "Client-IP",
  HTTP_X_PROXY_ID: "X-Proxy-ID",
  HTTP_PROXY_CONNECTION: "Proxy-Connection",
}

export function readJudge(page: string): string[] {
  const added: string[] = []
  for (const [variable, header] of Object.entries(PROXY_HEADERS)) {
    if (new RegExp(`^${variable}\\s*=`, "m").test(page)) added.push(header)
  }
  return added
}

export function checkHeaders(target: CheckTarget): Promise<NonNullable<ProxyQuality["headers"]>> {
  const { input, address } = target
  if (input.protocol === "socks5") return Promise.resolve({ at: now(), skipped: "socks5" as const })
  const auth = input.username
    ? { "proxy-authorization": `Basic ${Buffer.from(`${input.username}:${input.password ?? ""}`).toString("base64")}` }
    : {}
  const send = input.protocol === "https" ? httpsRequest : httpRequest
  return new Promise((resolve) => {
    const finish = (reading: NonNullable<ProxyQuality["headers"]>) => {
      clearTimeout(deadline)
      resolve(reading)
    }
    const req = send(
      {
        host: address,
        port: input.port,
        // Kept for an https proxy's certificate, which names the host.
        ...(input.protocol === "https" ? { servername: input.host } : {}),
        method: "GET",
        path: "http://azenv.net/",
        headers: { host: "azenv.net", "user-agent": BROWSER_HEADERS["user-agent"], ...auth },
      },
      (res) => {
        let page = ""
        res.setEncoding("utf8")
        res.on("data", (chunk: string) => {
          page += chunk
        })
        res.on("end", () => {
          if ((res.statusCode ?? 0) >= 400) finish({ at: now(), error: `The proxy answered ${res.statusCode}.` })
          else finish({ at: now(), added: readJudge(page) })
        })
      }
    )
    const deadline = setTimeout(() => {
      req.destroy()
      finish({ at: now(), error: "The proxy did not answer in time." })
    }, TIMEOUT_MS)
    req.on("error", (error) => finish({ at: now(), error: errorText(error) }))
    req.end()
  })
}

/** Words that mean a site is refusing the address, not the page being odd. */
const BLOCK_PHRASES: Array<[RegExp, string]> = [
  [/unusual traffic from your computer network/i, "shows its unusual traffic page"],
  [/blocked by network security|you've been blocked/i, "shows its blocked page"],
  [/please wait a few minutes before you try again/i, "asks it to wait a few minutes"],
  [/verify you are human|are you a robot/i, "asks it to prove it is a person"],
]

/** Whether a site's answer is a refusal, and how, from its status, where it points and its first page. */
export function readSiteAnswer(answer: { status: number; body: string; location?: string }): SiteAnswer {
  const location = answer.location ?? ""
  if (/\/sorry\/|captcha|challenge|checkpoint/i.test(location)) return { blocked: true, how: "sends it to a captcha" }
  for (const [phrase, how] of BLOCK_PHRASES) {
    if (phrase.test(answer.body)) return { blocked: true, how }
  }
  if (answer.status === 429) return { blocked: true, how: "answered 429, too many requests from this address" }
  if (answer.status === 403) return { blocked: true, how: "answered 403, refusing this address" }
  if (answer.status === 999) return { blocked: true, how: "answered 999, which it sends to addresses it distrusts" }
  return { blocked: false }
}

async function loadThrough(target: CheckTarget, url: string): Promise<SiteAnswer> {
  try {
    const answer = await requestThrough(url, buildAgent(target.input, target.address), {
      headers: BROWSER_HEADERS,
      maxBytes: 150_000,
    })
    if (answer.status === 407 || answer.status === 402) return { error: `The proxy answered ${answer.status}.` }
    const location = answer.headers.location
    return readSiteAnswer({ status: answer.status, body: answer.body, location: Array.isArray(location) ? location[0] : location })
  } catch (error) {
    return { error: errorText(error) }
  }
}

/**
 * Tyler's "manual Google test", done by the server: a search for "my ip"
 * through the proxy, as a browser would ask. Google's unusual traffic page,
 * its /sorry/ page or a captcha means Google does not trust the address.
 * Run daily and on Test only: many automatic searches would get the address
 * flagged by the test itself.
 */
export async function checkGoogle(target: CheckTarget): Promise<NonNullable<ProxyQuality["google"]>> {
  return { at: now(), ...(await loadThrough(target, "https://www.google.com/search?q=my+ip&hl=en")) }
}

const SITE_URLS: Record<ReachSite, string> = {
  reddit: "https://www.reddit.com/",
  instagram: "https://www.instagram.com/",
  youtube: "https://www.youtube.com/",
  x: "https://x.com/",
  linkedin: "https://www.linkedin.com/",
}

/** The networks Content posts to, each loaded through the proxy side by side. */
export async function checkSites(target: CheckTarget): Promise<NonNullable<ProxyQuality["sites"]>> {
  const entries = await Promise.all(
    (Object.keys(SITE_URLS) as ReachSite[]).map(async (site) => [site, await loadThrough(target, SITE_URLS[site])] as const)
  )
  return { at: now(), answers: Object.fromEntries(entries) }
}

/** Two megabytes, enough to time an upload without spending much of a seller's data. */
const UPLOAD_BYTES = 2_000_000

/**
 * Megabits a second up, pushing two megabytes through the proxy to
 * Cloudflare's speed test, which takes uploads and throws them away. On Test
 * only, never the regular re-test, since every run spends data the seller
 * charges for.
 */
export async function checkUpload(target: CheckTarget): Promise<NonNullable<ProxyQuality["upload"]>> {
  const startedAt = performance.now()
  try {
    const answer = await requestThrough("https://speed.cloudflare.com/__up", buildAgent(target.input, target.address), {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: Buffer.alloc(UPLOAD_BYTES),
      timeoutMs: 45_000,
    })
    if (answer.status < 200 || answer.status >= 300) return { at: now(), error: `The speed test answered ${answer.status}.` }
    const seconds = (performance.now() - startedAt) / 1000
    return { at: now(), mbps: Math.round(((UPLOAD_BYTES * 8) / 1_000_000 / seconds) * 10) / 10 }
  } catch (error) {
    return { at: now(), error: errorText(error) }
  }
}

/**
 * For a rotating proxy: how many different addresses 20 requests come back
 * from, each on a fresh connection, four at a time. A "rotating" proxy that
 * cycles three addresses links every account on it.
 */
export async function checkPool(target: CheckTarget, requests = 20): Promise<NonNullable<ProxyQuality["pool"]>> {
  const seen = new Set<string>()
  let answered = 0
  for (let start = 0; start < requests; start += 4) {
    await Promise.all(
      Array.from({ length: Math.min(4, requests - start) }, async () => {
        try {
          const answer = await requestThrough("https://api.ipify.org?format=json", buildAgent(target.input, target.address))
          const ip = (JSON.parse(answer.body) as { ip?: unknown }).ip
          if (typeof ip === "string") {
            seen.add(ip)
            answered += 1
          }
        } catch {
          // A request that failed says nothing about the pool.
        }
      })
    )
  }
  return { at: now(), requests: answered, addresses: seen.size }
}

/**
 * The system the connection itself looks like from outside, read by
 * tcpip.incolumitas.com from how the proxy's machine opens a connection. A
 * site comparing it with the browser's claimed system catches a "Windows"
 * browser on a Linux server. The comparison is a line in "Check what a site
 * sees" (`src/lib/browser/site-check.ts`).
 */
export async function checkConnection(target: CheckTarget): Promise<NonNullable<ProxyQuality["connection"]>> {
  try {
    const answer = await requestThrough("https://tcpip.incolumitas.com/classify", buildAgent(target.input, target.address))
    if (answer.status < 200 || answer.status >= 300) return { at: now(), error: `The reader answered ${answer.status}.` }
    const scores = (JSON.parse(answer.body) as { avg_score_os_class?: Record<string, number> }).avg_score_os_class ?? {}
    const best = Object.entries(scores).sort(([, a], [, b]) => b - a)[0]
    if (!best) return { at: now(), error: "The reader could not tell." }
    return { at: now(), os: best[0] === "Mac OS" ? "macOS" : best[0] }
  } catch (error) {
    return { at: now(), error: errorText(error) }
  }
}
