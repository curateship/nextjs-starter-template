import { lookup } from "node:dns/promises"
import type { Agent, IncomingHttpHeaders } from "node:http"
import { request as httpsRequest } from "node:https"
import { connect, isIP, type LookupFunction } from "node:net"
import { createGunzip } from "node:zlib"

import { HttpsProxyAgent } from "https-proxy-agent"
import { SocksProxyAgent } from "socks-proxy-agent"

import type { ProxyProtocol, ProxyTestResult } from "@/lib/social/options"

/**
 * Proving a proxy works before the browser is asked to live behind it.
 *
 * Two apps already had a version of this and each had something the other
 * lacked. Anti-detect probes ipinfo.io, which hands back an IANA timezone;
 * that timezone is what keeps the browser's clock agreeing with its exit IP,
 * and a US exit on a Moscow clock is an instant tell. Core has the check that
 * the host is not something inside the network. This has both.
 */

/**
 * ipinfo echoes the exit IP's country, city, network AND an IANA timezone. The
 * timezone is the reason for choosing it over any other echo service.
 */
const PROBE_URL = "https://ipinfo.io/json"

/**
 * The second echo, asked only when ipinfo.io does not answer through a proxy
 * that otherwise works. geojs.io also gives the clock zone, which the
 * browser's clock is set from, so a proxy read through it is as usable.
 * Without it, an hour of ipinfo being down marked every proxy dead and rang
 * the bell for each.
 */
const BACKUP_PROBE_URL = "https://get.geojs.io/v1/ip/geo.json"

/** A proxy slower than this is not usable for browsing anyway. */
export const TIMEOUT_MS = 12_000

/** Opening a connection to the proxy itself gives up after this. */
const CONNECT_TIMEOUT_MS = 5_000

export type ProxyTestInput = {
  protocol: ProxyProtocol
  host: string
  port: number
  username?: string | null
  /** Already decrypted by the caller. Never logged. */
  password?: string | null
}

/**
 * Refuses a proxy address that points back inside the network.
 *
 * Without this, a proxy row is a way to make the server fetch its own
 * neighbours: a host resolving to 169.254.169.254 reaches a cloud metadata
 * service, and 127.0.0.1 reaches whatever else is on this machine. The check
 * resolves the name first, because a public-looking name can answer with a
 * private address.
 */
export async function assertPublicProxyHost(host: string): Promise<void> {
  if (!(await publicAddresses(host))) {
    throw new Error("A proxy host has to resolve to a public address.")
  }
}

/**
 * Every address a host resolves to, or null when any of them is inside the
 * network, or it resolves to none. The one rule for anything the server is
 * about to reach on somebody else's say-so: a proxy, or the page a Reddit post
 * links to (`src/server/social/link-page.ts`). A DNS failure throws.
 *
 * The caller connects to one of these addresses rather than looking the name
 * up again, so a name cannot answer public here and private a moment later.
 */
export async function publicAddresses(host: string): Promise<string[] | null> {
  // An IPv6 address in a URL comes wrapped in brackets.
  const bare = host.replace(/^\[(.*)\]$/, "$1")
  const addresses = isIP(bare)
    ? [bare]
    : (await lookup(bare, { all: true })).map(({ address }) => address)
  if (!addresses.length || addresses.some(isBlockedIp)) return null
  return addresses
}

/**
 * Whether an address another app gave Promo to call back (Video, Viral) is
 * on the public internet. Without this, whoever holds that app's key could
 * point Promo at a server inside its own network, and Promo would fetch from
 * it and send its key along. Checked when the address is kept and again
 * before every call.
 *
 * On the live server only: away from it, two apps on one computer talk over
 * localhost on purpose. The name is looked up again when the call connects,
 * so a name that changes its answer in that moment is not refused; the
 * address a call is sent to is still one the key holder had to set first.
 */
export async function isPublicCallbackUrl(url: string): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") return true
  try {
    return (await publicAddresses(new URL(url).hostname)) !== null
  } catch {
    return false
  }
}

function isBlockedIp(address: string) {
  const mapped = address.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return isBlockedIpv4(mapped[1])
  return isIP(address) === 4 ? isBlockedIpv4(address) : isBlockedIpv6(address)
}

function isBlockedIpv4(address: string) {
  const parts = address.split(".").map((part) => Number.parseInt(part, 10))
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return true

  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  )
}

/**
 * Only the public internet's own range, 2000::/3, is let through, rather than
 * listing the private ranges one by one. Listing them missed the ways an IPv6
 * address can carry an IPv4 one: a URL parser writes ::ffff:127.0.0.1 as
 * ::ffff:7f00:1, which the dotted check above never sees, and that reached
 * this machine. Inside 2000::/3, 6to4 (2002::/16) and Teredo (2001::/32) also
 * carry an IPv4 address, and 2001:db8::/32 is for documentation only.
 */
function isBlockedIpv6(address: string) {
  const groups = address.split("%")[0].toLowerCase().split(":")
  const first = Number.parseInt(groups[0] || "0", 16)
  const second = Number.parseInt(groups[1] || "0", 16)

  return (
    !(first >= 0x2000 && first <= 0x3fff) ||
    first === 0x2002 ||
    (first === 0x2001 && (second === 0 || second === 0xdb8))
  )
}

/**
 * The agent for this kind of proxy. Credentials are URL-encoded so a password
 * with an @ or a colon in it survives being put in an address.
 *
 * The connection to the proxy goes to `address`, the one already checked,
 * whatever the name answers now, so a name cannot answer public for the
 * check and private for the connection. The name stays in the address, so an
 * https proxy's certificate is still checked against it.
 */
export function buildAgent(input: ProxyTestInput, address: string): Agent {
  const auth = input.username
    ? `${encodeURIComponent(input.username)}:${encodeURIComponent(input.password ?? "")}@`
    : ""
  const url = `${input.protocol}://${auth}${input.host}:${input.port}`
  const family = isIP(address) === 6 ? 6 : 4
  const lookup: LookupFunction = (_host, options, callback) => {
    if (options.all) callback(null, [{ address, family }])
    else callback(null, address, family)
  }
  return input.protocol === "socks5"
    ? (new SocksProxyAgent(url, { socketOptions: { lookup } }) as unknown as Agent)
    : (new HttpsProxyAgent(url, { lookup }) as unknown as Agent)
}

export type ThroughOptions = {
  method?: "GET" | "POST"
  headers?: Record<string, string>
  body?: Buffer
  timeoutMs?: number
  /** Stop reading the answer past this many bytes; a page's first part says enough. */
  maxBytes?: number
  /** Ask for the answer compressed, for pages read in bulk through a proxy that may charge by data. */
  gzip?: boolean
}

export type ThroughAnswer = { status: number; body: string; headers: IncomingHttpHeaders }

/**
 * One https request through an agent, or straight from this computer when the
 * agent is undefined. Never follows a redirect: the caller reads where it
 * points from the headers.
 */
export function requestThrough(url: string, agent: Agent | undefined, options: ThroughOptions = {}): Promise<ThroughAnswer> {
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        agent,
        method: options.method ?? "GET",
        headers: { ...options.headers, ...(options.gzip ? { "accept-encoding": "gzip" } : {}), ...(options.body ? { "content-length": String(options.body.length) } : {}) },
        timeout: timeoutMs,
      },
      (res) => {
        let data = ""
        const zipped = options.gzip === true && res.headers["content-encoding"] === "gzip"
        const body = zipped ? res.pipe(createGunzip()) : res
        body.setEncoding("utf8")
        body.on("data", (chunk: string) => {
          data += chunk
          if (options.maxBytes && data.length >= options.maxBytes) res.destroy()
        })
        const finish = () => {
          clearTimeout(deadline)
          resolve({ status: res.statusCode ?? 0, body: data, headers: res.headers })
        }
        body.on("end", finish)
        if (zipped) {
          // Half a compressed page is no page: a connection cut short is a failure, not a short answer.
          const broken = () => {
            clearTimeout(deadline)
            reject(new Error("The answer was cut short."))
          }
          body.on("error", broken)
          res.on("aborted", broken)
        } else {
          res.on("close", finish)
        }
      }
    )
    // One deadline for the whole test, connecting included, and it settles
    // the answer itself. Node's own `timeout` only counts silence on a socket
    // that already exists, and a request still connecting through the proxy
    // agent does not report being destroyed, so a proxy that drops the
    // connection attempt kept a test, and the ticker pass waiting on it,
    // hanging past a minute. Measured on 5 Oct 2026 against 8.8.4.4:8080,
    // which answers nothing.
    const deadline = setTimeout(() => {
      const error = new Error("The proxy did not answer in time.")
      reject(error)
      req.destroy(error)
    }, timeoutMs)
    req.on("timeout", () => req.destroy(new Error("The proxy did not answer in time.")))
    req.on("error", (error) => {
      clearTimeout(deadline)
      reject(error)
    })
    req.end(options.body)
  })
}

/**
 * How long opening a connection to the proxy itself takes, the "ping" of
 * Tyler's list. Timed apart from the whole request, whose time includes the
 * secure handshake through the proxy and reads two or three times higher.
 * Null when no connection opened.
 */
export function connectTime(address: string, port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const startedAt = performance.now()
    const socket = connect({ host: address, port, timeout: CONNECT_TIMEOUT_MS })
    const done = (ms: number | null) => {
      socket.destroy()
      resolve(ms)
    }
    socket.once("connect", () => done(Math.round(performance.now() - startedAt)))
    socket.once("timeout", () => done(null))
    socket.once("error", () => done(null))
  })
}

/**
 * A failed test in words a person can act on, from the status the proxy
 * answered with, or the error, and the first part of its page.
 *
 * Sellers answer 407 for a wrong username or password, 402 when the data
 * bought has run out, 403 when the address asking is not on its allow list,
 * and 502 or 503 when their gateway could not reach the site.
 */
export function failureWords(failure: { status?: number; error?: string; body?: string }): string {
  const body = (failure.body ?? "").toLowerCase()
  const outOfData = /traffic|bandwidth|balance|quota|insufficient|expired|exceeded/.test(body)
  if (failure.status !== undefined) {
    if (failure.status === 407) return "The proxy refused the username or password."
    if (failure.status === 402 || outOfData) return "The proxy says it is out of data, or its plan has ended."
    if (failure.status === 403) return "The proxy refused the request. Its seller may only let in addresses on an allow list."
    if (failure.status === 429) return "The proxy refused: too many connections at once."
    if (failure.status === 502 || failure.status === 503 || failure.status === 504) {
      return `The seller's gateway could not reach the test site (it answered ${failure.status}).`
    }
    return `The proxy answered ${failure.status}, which is not a working answer.`
  }
  const error = failure.error ?? ""
  if (/authentication failed|auth.*fail/i.test(error)) return "The proxy refused the username or password."
  if (/ECONNREFUSED/.test(error)) return "The proxy refused the connection: nothing answers on that port."
  if (/ECONNRESET|socket hang up|closed/i.test(error)) return "The proxy dropped the connection."
  if (/ENOTFOUND|EAI_AGAIN/.test(error)) return "The proxy's host name does not exist."
  if (/rejected connection/i.test(error)) return "The proxy refused to connect to the test site."
  if (/did not answer in time|ETIMEDOUT|timeout/i.test(error)) return "The proxy did not answer within 12 seconds."
  if (/public address/.test(error)) return "A proxy host has to resolve to a public address."
  return error || "The proxy test failed."
}

/** ipinfo's `org` reads "AS15169 Google LLC"; the ASN prefix is noise here. */
function cleanIsp(org: unknown): string | undefined {
  if (typeof org !== "string" || !org) return undefined
  return org.replace(/^AS\d+\s*/, "").trim() || undefined
}

/** What an echo answer says, from ipinfo's fields or geojs's. */
function readEcho(body: string, backup: boolean) {
  const echo = JSON.parse(body) as Record<string, unknown>
  const text = (value: unknown) => (typeof value === "string" && value ? value : undefined)
  return backup
    ? {
        ip: text(echo.ip),
        country: text(echo.country_code),
        city: text(echo.city),
        isp: text(echo.organization_name),
        timezone: text(echo.timezone),
      }
    : {
        ip: text(echo.ip),
        country: text(echo.country),
        city: text(echo.city),
        isp: cleanIsp(echo.org),
        timezone: text(echo.timezone),
      }
}

/**
 * Routes one probe through the proxy and reports what the far end saw, with
 * how long connecting to the proxy itself took.
 *
 * Never throws. A proxy that is down is an answer, not an error, and the
 * screen shows it next to the row: a failed test that threw would take the
 * whole save with it.
 */
export async function testProxyConnection(
  input: ProxyTestInput
): Promise<ProxyTestResult> {
  const startedAt = Date.now()
  let connectMs: number | undefined
  try {
    const addresses = await publicAddresses(input.host)
    if (!addresses) throw new Error("A proxy host has to resolve to a public address.")
    connectMs = (await connectTime(addresses[0], input.port)) ?? undefined
    const agent = buildAgent(input, addresses[0])

    let answer: ThroughAnswer | null = null
    let firstError: unknown = null
    try {
      answer = await requestThrough(PROBE_URL, agent, { timeoutMs: TIMEOUT_MS })
    } catch (error) {
      firstError = error
    }
    const latencyMs = Date.now() - startedAt
    // The proxy's own refusals (407, 402, 403) are about the proxy, not
    // ipinfo, so only silence or ipinfo's own errors try the backup.
    const proxyRefused = answer && [402, 403, 407].includes(answer.status)
    if (answer && answer.status >= 200 && answer.status < 300) {
      return { ok: true, ...readEcho(answer.body, false), latencyMs, connectMs, echo: "ipinfo" }
    }
    if (!proxyRefused && connectMs !== undefined) {
      try {
        const backup = await requestThrough(BACKUP_PROBE_URL, buildAgent(input, addresses[0]), { timeoutMs: TIMEOUT_MS })
        if (backup.status >= 200 && backup.status < 300) {
          return { ok: true, ...readEcho(backup.body, true), latencyMs: Date.now() - startedAt, connectMs, echo: "backup" }
        }
      } catch {
        // The first failure is the one worth reporting.
      }
    }
    return {
      ok: false,
      error: answer
        ? failureWords({ status: answer.status, body: answer.body.slice(0, 2000) })
        : failureWords({ error: firstError instanceof Error ? firstError.message : String(firstError) }),
      latencyMs,
      connectMs,
    }
  } catch (error) {
    return {
      ok: false,
      error: failureWords({ error: error instanceof Error ? error.message : String(error) }),
      latencyMs: Date.now() - startedAt,
      connectMs,
    }
  }
}

/**
 * What the echo service sees when this computer asks it directly, with no
 * proxy: this computer's own outside address. "Check what a site sees" on a
 * profile with no proxy compares against this. The backup echo answers when
 * ipinfo does not. Null when neither did.
 */
export async function thisComputersAddress(): Promise<{
  ip: string
  country: string
  timezone: string
} | null> {
  for (const [url, backup] of [[PROBE_URL, false], [BACKUP_PROBE_URL, true]] as const) {
    try {
      const { status, body } = await requestThrough(url, undefined, { timeoutMs: TIMEOUT_MS })
      if (status < 200 || status >= 300) continue
      const echo = readEcho(body, backup)
      return { ip: echo.ip ?? "", country: echo.country ?? "", timezone: echo.timezone ?? "" }
    } catch {
      // Try the next echo.
    }
  }
  return null
}
