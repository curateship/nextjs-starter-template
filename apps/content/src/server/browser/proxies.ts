import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm"

import { proxyBanCounts } from "@/server/bans/rules"
import type { ProxyGrade, ProxyQuality, QualityLine } from "@/lib/browser/proxy-quality"
import { gradeProxy } from "@/lib/browser/proxy-quality"
import {
  PROXY_KINDS,
  PROXY_PROTOCOLS,
  type ProxyKind,
  type ProxyProtocol,
  type ProxyTestResult,
} from "@/lib/social/options"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { uuid } from "@/server/auth/security"
import { promoPhones } from "@/server/phones/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { refuseProxiesLeavingIsp } from "@/server/social/isp-only"

import { writeProxyDeadNotice } from "./notices"
import { assertPublicProxyHost, testProxyConnection, thisComputersAddress } from "./proxy-probe"
import {
  afterAddressChange,
  factsFor,
  kindFromCheck,
  loadGradeExtras,
  afterNewAddress,
  regradeProxy,
  runQualityChecks,
  sweepProxyQuality,
  type GradeExtras,
} from "./proxy-quality"
import { readProxySettings } from "./proxy-settings"
import { promoProfiles, promoProxies, promoProxyAddresses } from "./schema"

/**
 * Proxies: everything the Proxies dashboard does with them. Proving one works
 * and refusing one that points inside the network is `./proxy-probe`.
 *
 * A proxy is used by browser profiles, not by any network, which is why it
 * lives beside the browser rather than under `social/`. Every query is scoped
 * by the person's id, and that filter is the ownership check: a foreign id
 * finds nothing.
 *
 * The password never comes back out. `ProxyView` has a `hasPassword` flag and
 * no password: the only code that ever decrypts it builds the browser
 * container's environment, or sends a test through the proxy.
 */

/** How many address changes a proxy keeps before the oldest go. */
const ADDRESS_HISTORY_CAP = 200

/** The most lines one paste may hold. */
const IMPORT_LINE_CAP = 500

/** A proxy as a dashboard may see it. */
export type ProxyView = {
  id: string
  label: string
  kind: ProxyKind
  protocol: ProxyProtocol
  host: string
  port: number
  username: string
  /** Whether a password is stored, never the password. */
  hasPassword: boolean
  country: string
  lastTestedAt: Date | null
  lastTestResult: ProxyTestResult | null
  /** What it costs a month, typed in by a person. Null when nobody said. */
  monthlyCost: number | null
  /** The day it renews, as "2026-11-03". Null when nobody said. */
  renewsOn: string | null
  updatedAt: Date
  /** The browser profiles pointing at it, by name. */
  usedBy: Array<{ id: string; name: string }>
  /** The Wi-Fi phones going out through it. Apart from `usedBy`, because Replace it moves profiles only. */
  usedByPhones: Array<{ id: string; name: string }>
  /** What the record of its outside address says. */
  addresses: AddressSummary
  /**
   * The apps a counted ban happened on through this proxy, and how many
   * times (Bans task, part 13). Such a proxy is refused for that app.
   */
  bannedOn: Record<string, number>
  /** Typed by a person (`workspace/docs/browser/proxy-quality.md`). */
  seller: string
  boughtCountry: string
  fixedAddress: boolean
  stickyMinutes: number | null
  /** What the checks last read, the grade they add up to, and each check's line. */
  quality: ProxyQuality | null
  grade: ProxyGrade | null
  gradeReasons: string[]
  badSince: Date | null
  releasedAt: Date | null
  fullCheckedAt: Date | null
  lines: QualityLine[]
  /** The accounts going out through it, by network, for the one-per-network warning. */
  accounts: GradeExtras["accounts"]
}

type AddressSummary = {
  /** How many different addresses have been recorded, ever. */
  total: number
  /** How many times it changed in the last 24 hours. */
  changesToday: number
  /** When the current address was first seen, or null with none recorded. */
  currentSince: Date | null
}

export type ProxyInput = {
  label: string
  kind: ProxyKind
  protocol: ProxyProtocol
  host: string
  port: number
  username: string
  /**
   * Only sent when it is being changed. Undefined keeps whatever is stored,
   * so saving the form without retyping the password does not wipe it.
   */
  password?: string
  /** What it costs a month. Null clears it; undefined, as a paste sends, keeps it. */
  monthlyCost?: number | null
  /** The day it renews, "2026-11-03". Null clears it; undefined keeps it. */
  renewsOn?: string | null
  /** Each undefined keeps what is stored, as a paste sends. */
  seller?: string
  boughtCountry?: string
  fixedAddress?: boolean
  stickyMinutes?: number | null
}

/** Every proxy the person has, newest first, with who uses each. */
export async function listProxies(
  userId: string,
  db: CustomShellDb = defaultDb
): Promise<ProxyView[]> {
  const rows = await db
    .select()
    .from(promoProxies)
    .where(eq(promoProxies.userId, userId))
    .orderBy(desc(promoProxies.createdAt))
  if (!rows.length) return []
  const ids = rows.map((row) => row.id)

  const users = await db
    .select({ id: promoProfiles.id, name: promoProfiles.name, proxyId: promoProfiles.proxyId })
    .from(promoProfiles)
    .where(and(eq(promoProfiles.userId, userId), inArray(promoProfiles.proxyId, ids)))
    .orderBy(asc(promoProfiles.name))
  const phones = await db
    .select({ id: promoPhones.id, name: promoPhones.name, proxyId: promoPhones.proxyId })
    .from(promoPhones)
    .where(and(eq(promoPhones.userId, userId), inArray(promoPhones.proxyId, ids)))
    .orderBy(asc(promoPhones.name))

  const dayAgo = new Date(Date.now() - 24 * 60 * 60_000)
  const stats = await db
    .select({
      proxyId: promoProxyAddresses.proxyId,
      total: sql<number>`count(*)::int`,
      changesToday: sql<number>`count(*) filter (where ${promoProxyAddresses.seenAt} > ${dayAgo})::int`,
      currentSince: sql<Date | null>`max(${promoProxyAddresses.seenAt})`,
      firstSeen: sql<Date | null>`min(${promoProxyAddresses.seenAt})`,
    })
    .from(promoProxyAddresses)
    .where(inArray(promoProxyAddresses.proxyId, ids))
    .groupBy(promoProxyAddresses.proxyId)

  const bans = await proxyBanCounts(userId, ids, db)
  const [extras, settings] = await Promise.all([loadGradeExtras(userId, rows, db), readProxySettings(db)])

  return rows.map((row) => {
    const stat = stats.find((each) => each.proxyId === row.id)
    const extra = extras.get(row.id)!
    return {
      ...proxyView(row),
      lines: gradeProxy(factsFor(row, extra), settings.limits).lines,
      accounts: extra.accounts,
      bannedOn: bans.get(row.id) ?? {},
      usedBy: users
        .filter((user) => user.proxyId === row.id)
        .map(({ id, name }) => ({ id, name })),
      usedByPhones: phones
        .filter((phone) => phone.proxyId === row.id)
        .map(({ id, name }) => ({ id, name })),
      addresses: {
        total: stat?.total ?? 0,
        // The first address seen is not a change, so a proxy whose only
        // record is from today has changed zero times.
        // The first address ever seen is not a change, so it is taken off
        // when it falls inside the day.
        changesToday: stat
          ? stat.changesToday - (stat.firstSeen && new Date(stat.firstSeen) > dayAgo ? 1 : 0)
          : 0,
        currentSince: stat?.currentSince ? new Date(stat.currentSince) : null,
      },
    }
  })
}

function proxyView(row: typeof promoProxies.$inferSelect) {
  return {
    id: row.id,
    label: row.label,
    kind: row.kind,
    protocol: row.protocol,
    host: row.host,
    port: row.port,
    username: row.username,
    hasPassword: Boolean(row.passwordEncrypted),
    country: row.country,
    lastTestedAt: row.lastTestedAt,
    lastTestResult: row.lastTestResult,
    monthlyCost: row.monthlyCost,
    renewsOn: row.renewsOn,
    updatedAt: row.updatedAt,
    seller: row.seller,
    boughtCountry: row.boughtCountry,
    fixedAddress: row.fixedAddress,
    stickyMinutes: row.stickyMinutes,
    quality: row.quality,
    grade: row.grade,
    gradeReasons: row.gradeReasons,
    badSince: row.badSince,
    releasedAt: row.releasedAt,
    fullCheckedAt: row.fullCheckedAt,
  }
}

/**
 * The fields to store, or the reason they cannot be.
 *
 * The host is checked against the inside of the network here, on every save,
 * not only when Test is pressed. A proxy saved and never tested is still handed
 * to a browser, and a host resolving to something inside the network would
 * make that browser fetch this machine's own neighbours.
 */
async function cleanProxyInput(input: ProxyInput) {
  const host = input.host.trim()
  if (!host) throw new Error("A proxy needs a host.")
  if (!PROXY_PROTOCOLS.includes(input.protocol)) {
    throw new Error("A proxy has to be http, https or socks5.")
  }
  if (!PROXY_KINDS.includes(input.kind)) {
    throw new Error("A proxy has to be residential, mobile, datacenter or ISP.")
  }
  if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65_535) {
    throw new Error("A proxy port has to be a number between 1 and 65535.")
  }
  await assertPublicProxyHost(host)

  return {
    label: input.label.trim().slice(0, 120) || host.slice(0, 120),
    kind: input.kind,
    protocol: input.protocol,
    host: host.slice(0, 255),
    port: input.port,
    username: input.username.trim().slice(0, 255),
    updatedAt: new Date(),
    ...(input.password !== undefined
      ? { passwordEncrypted: input.password ? encryptSecret(input.password) : "" }
      : {}),
    ...(input.monthlyCost !== undefined ? { monthlyCost: cleanCost(input.monthlyCost) } : {}),
    ...(input.renewsOn !== undefined ? { renewsOn: cleanDay(input.renewsOn) } : {}),
    ...(input.seller !== undefined ? { seller: input.seller.trim().slice(0, 120) } : {}),
    ...(input.boughtCountry !== undefined ? { boughtCountry: cleanCountry(input.boughtCountry) } : {}),
    ...(input.fixedAddress !== undefined ? { fixedAddress: input.fixedAddress } : {}),
    ...(input.stickyMinutes !== undefined ? { stickyMinutes: cleanMinutes(input.stickyMinutes) } : {}),
  }
}

/** Two letters, "US", or "" for not said. */
function cleanCountry(country: string): string {
  const code = country.trim().toUpperCase()
  if (code && !/^[A-Z]{2}$/.test(code)) throw new Error("A country paid for is two letters, such as US.")
  return code
}

/** Minutes a sticky session is sold for, or null. */
function cleanMinutes(minutes: number | null): number | null {
  if (minutes === null) return null
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 10_080) {
    throw new Error("A sticky session is a whole number of minutes from 1 to 10080.")
  }
  return minutes
}

/** A month's cost in dollars and cents, or null. Refused when it is not a sensible amount. */
function cleanCost(cost: number | null): number | null {
  if (cost === null) return null
  if (!Number.isFinite(cost) || cost < 0 || cost > 100_000) {
    throw new Error("A proxy's monthly cost has to be an amount from 0 to 100000.")
  }
  return Math.round(cost * 100) / 100
}

/** A calendar day as "2026-11-03", or null. Refused when it is not a real day. */
function cleanDay(day: string | null): string | null {
  if (!day) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim())
  const date = match ? new Date(`${match[0]}T00:00:00Z`) : null
  if (!match || !date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== match[0]) {
    throw new Error("A proxy's renewal date has to be a real day.")
  }
  return match[0]
}

/**
 * Proxies renewing between today and `days` from now, by the calendar day,
 * for the bell. A date already past is left alone: it either renewed or it
 * did not, and the dead-proxy notice covers the second.
 */
export async function proxiesRenewingSoon(
  today: string,
  lastDay: string,
  db: CustomShellDb = defaultDb
): Promise<
  Array<{ id: string; userId: string; label: string; host: string; renewsOn: string; monthlyCost: number | null; grade: ProxyGrade | null }>
> {
  const rows = await db
    .select({
      id: promoProxies.id,
      userId: promoProxies.userId,
      label: promoProxies.label,
      host: promoProxies.host,
      renewsOn: promoProxies.renewsOn,
      monthlyCost: promoProxies.monthlyCost,
      grade: promoProxies.grade,
    })
    .from(promoProxies)
    .where(and(gte(promoProxies.renewsOn, today), lte(promoProxies.renewsOn, lastDay)))
  return rows.flatMap((row) => (row.renewsOn ? [{ ...row, renewsOn: row.renewsOn }] : []))
}

/**
 * Saves a new proxy. With `check`, every quality check runs before this
 * answers, so New proxy shows it already graded (part 48); with `kindGuessed`
 * the network check sets its kind (part 47).
 */
export async function createProxy(
  userId: string,
  input: ProxyInput & { kindGuessed?: boolean },
  db: CustomShellDb = defaultDb,
  options: { check?: boolean } = {}
): Promise<string> {
  const fields = await cleanProxyInput(input)
  const id = uuid()
  await refuseDuplicate(userId, fields, db)
  await db.insert(promoProxies).values({ id, userId, ...fields, kindGuessed: Boolean(input.kindGuessed) })
  if (options.check) await testProxy(userId, id, db)
  return id
}

/** The same host, port and username as a saved proxy is the same proxy twice. */
function sameProxyKey(proxy: { host: string; port: number; username: string }): string {
  return `${proxy.host.toLowerCase()}:${proxy.port}:${proxy.username}`
}

async function refuseDuplicate(userId: string, fields: { host: string; port: number; username: string }, db: CustomShellDb) {
  const [found] = await db
    .select({ label: promoProxies.label, host: promoProxies.host })
    .from(promoProxies)
    .where(
      and(
        eq(promoProxies.userId, userId),
        sql`lower(${promoProxies.host}) = ${fields.host.toLowerCase()}`,
        eq(promoProxies.port, fields.port),
        eq(promoProxies.username, fields.username)
      )
    )
    .limit(1)
  if (found) throw new Error(`That proxy is already saved, as ${found.label || found.host}.`)
}

/** Saves a proxy. A blank or untouched password keeps the stored one. */
export async function updateProxy(
  userId: string,
  proxyId: string,
  input: ProxyInput,
  db: CustomShellDb = defaultDb
): Promise<void> {
  const fields = await cleanProxyInput(input)
  await refuseProxiesLeavingIsp(userId, [proxyId], fields.kind, db)
  const [stored] = await db.select({ kind: promoProxies.kind }).from(promoProxies).where(eq(promoProxies.id, proxyId)).limit(1)
  const updated = await db
    .update(promoProxies)
    // A kind a person picked is theirs: the network check no longer sets it (part 47).
    .set({ ...fields, ...(stored && stored.kind !== fields.kind ? { kindGuessed: false } : {}) })
    .where(and(eq(promoProxies.id, proxyId), eq(promoProxies.userId, userId)))
    .returning({ id: promoProxies.id })
  if (!updated.length) throw new Error("That proxy does not exist.")
  // The kind, the country paid for and the address promises are read by the grade.
  await regradeProxy(proxyId, { confirm: true }, db)
}

/**
 * Deletes proxies. The profiles using one are kept and go out from this
 * machine's own address until they are given another.
 */
export async function deleteProxies(
  userId: string,
  ids: string[],
  db: CustomShellDb = defaultDb
): Promise<{ deleted: string[] }> {
  if (!ids.length) return { deleted: [] }
  await refuseProxiesLeavingIsp(userId, ids, null, db)
  const deleted = await db
    .delete(promoProxies)
    .where(and(inArray(promoProxies.id, ids), eq(promoProxies.userId, userId)))
    .returning({ id: promoProxies.id })
  return { deleted: deleted.map((row) => row.id) }
}

export type ImportProblem = { line: number; reason: string }

/** What a pasted batch carries for every line: who sold them, what each costs, and when they renew (part 52). */
export type ImportExtras = { seller?: string; monthlyCost?: number | null; renewsOn?: string | null }

/**
 * Adds a pasted list of proxies, one per line, and reports line by line.
 *
 * Unlike anti-detect's import, one bad line does not throw the rest away: the
 * good lines are saved and each bad one is named with its line number and
 * what was wrong. Proxies are bought in lists, and refusing fifty because the
 * seventh had no port sends somebody hunting through the paste by hand.
 *
 * A line is `host:port`, `host:port:user:password`, or an address such as
 * `socks5://user:password@host:port`. A colon inside the password survives.
 * A line the same as a saved proxy, or as a line above it, is skipped and
 * listed as already saved (part 51), never kept in the box. A line naming
 * no protocol is tried as http, socks5 and https by its first test (part
 * 50), and every pasted proxy's kind comes from its network (part 47).
 */
export async function importProxies(
  userId: string,
  text: string,
  db: CustomShellDb = defaultDb,
  extras: ImportExtras = {}
): Promise<{ added: number; problems: ImportProblem[]; skipped: ImportProblem[] }> {
  const lines = text.split(/\r?\n/)
  const filled = lines.filter((line) => line.trim()).length
  if (!filled) throw new Error("There are no proxies in that paste.")
  if (filled > IMPORT_LINE_CAP) {
    throw new Error(`One paste can hold at most ${IMPORT_LINE_CAP} proxies.`)
  }

  const saved = await db
    .select({ host: promoProxies.host, port: promoProxies.port, username: promoProxies.username, label: promoProxies.label })
    .from(promoProxies)
    .where(eq(promoProxies.userId, userId))
  const taken = new Map(saved.map((proxy) => [sameProxyKey(proxy), proxy.label || proxy.host]))

  const problems: ImportProblem[] = []
  const skipped: ImportProblem[] = []
  const rows: Array<typeof promoProxies.$inferInsert> = []

  for (const [index, raw] of lines.entries()) {
    const line = raw.trim()
    if (!line) continue
    const parsed = parseProxyLine(line)
    if ("reason" in parsed) {
      problems.push({ line: index + 1, reason: parsed.reason })
      continue
    }
    try {
      const { protocolGiven, ...input } = parsed
      const fields = await cleanProxyInput({
        ...input,
        label: "",
        kind: "residential",
        ...(extras.seller !== undefined ? { seller: extras.seller } : {}),
        ...(extras.monthlyCost !== undefined ? { monthlyCost: extras.monthlyCost } : {}),
        ...(extras.renewsOn !== undefined ? { renewsOn: extras.renewsOn } : {}),
      })
      const key = sameProxyKey(fields)
      const already = taken.get(key)
      if (already) {
        skipped.push({ line: index + 1, reason: `already saved, as ${already}` })
        continue
      }
      taken.set(key, fields.label)
      rows.push({ id: uuid(), userId, ...fields, kindGuessed: true, protocolGuessed: !protocolGiven })
    } catch (error) {
      problems.push({ line: index + 1, reason: importReason(error) })
    }
  }

  if (rows.length) await db.insert(promoProxies).values(rows)
  return { added: rows.length, problems, skipped }
}

/** The short words an import report uses for a refusal. */
function importReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes("public address")) return "points inside the network"
  if (message.includes("ENCRYPTION_NOT_CONFIGURED")) {
    return "its password cannot be stored until CUSTOM_SHELL_SECRET_ENCRYPTION_KEY is set"
  }
  if (message.includes("ENOTFOUND") || message.includes("EAI_AGAIN")) {
    return "the host name does not exist"
  }
  return message.replace(/\.$/, "")
}

export function parseProxyLine(
  line: string
): (Omit<ProxyInput, "label" | "kind"> & { protocolGiven: boolean }) | { reason: string } {
  const withScheme = line.match(/^([a-z0-9]+):\/\/(.+)$/i)
  if (withScheme) {
    const protocol = withScheme[1].toLowerCase()
    if (!PROXY_PROTOCOLS.includes(protocol as ProxyProtocol)) {
      return { reason: `"${withScheme[1]}" is not http, https or socks5` }
    }
    let url: URL
    try {
      url = new URL(line)
    } catch {
      return { reason: "not an address" }
    }
    if (!url.port) return { reason: "no port" }
    return {
      protocol: protocol as ProxyProtocol,
      protocolGiven: true,
      host: url.hostname,
      port: Number(url.port),
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
    }
  }

  const [host, portText, username, ...rest] = line.split(":")
  if (!host) return { reason: "no host" }
  if (portText === undefined || portText === "") return { reason: "no port" }
  if (!/^\d+$/.test(portText)) return { reason: `"${portText}" is not a port` }
  const port = Number(portText)
  if (port < 1 || port > 65_535) return { reason: "the port is not between 1 and 65535" }
  return {
    protocol: "http",
    protocolGiven: false,
    host,
    port,
    username: username ?? "",
    password: rest.join(":"),
  }
}

/** The protocols a line naming none is tried as, most common first. */
const PROTOCOL_ORDER: ProxyProtocol[] = ["http", "socks5", "https"]

/**
 * Tests pasted lines before anything is saved, for Paste in a list's "Test
 * them first" (part 49). The screen sends a few lines at a time and draws the
 * progress between them. A line naming no protocol is tried as each in turn
 * and comes back with the one that worked (part 50).
 */
export async function testPastedLines(
  lines: Array<{ line: number; text: string }>
): Promise<Array<{ line: number; ok: boolean; reason?: string; text?: string }>> {
  return Promise.all(
    lines.map(async ({ line, text }) => {
      const parsed = parseProxyLine(text.trim())
      if ("reason" in parsed) return { line, ok: false, reason: parsed.reason }
      const tries = parsed.protocolGiven ? [parsed.protocol] : PROTOCOL_ORDER
      let reason = ""
      for (const protocol of tries) {
        const result = await testProxyConnection({ ...parsed, protocol })
        if (result.ok) {
          const auth = parsed.username ? `${encodeURIComponent(parsed.username)}:${encodeURIComponent(parsed.password ?? "")}@` : ""
          return { line, ok: true, text: `${protocol}://${auth}${parsed.host}:${parsed.port}` }
        }
        reason = reason || (result.error ?? "it did not answer")
      }
      return { line, ok: false, reason: reason.replace(/\.$/, "") }
    })
  )
}

/**
 * Tests one of the person's proxies with every quality check, Test's and
 * Full check's (part 26), and saves what came back. The grade is stored at
 * once: a person pressing Test wants the answer, not a minute's wait.
 */
export async function testProxy(
  userId: string,
  proxyId: string,
  db: CustomShellDb = defaultDb
): Promise<ProxyTestResult> {
  const [row] = await db
    .select()
    .from(promoProxies)
    .where(and(eq(promoProxies.id, proxyId), eq(promoProxies.userId, userId)))
    .limit(1)
  if (!row) throw new Error("That proxy does not exist.")
  const result = await testAndRecordProxy(row, db, { quality: false })
  const [tested] = await db.select().from(promoProxies).where(eq(promoProxies.id, proxyId)).limit(1)
  if (tested) {
    await runQualityChecks(tested, "full", { confirm: true }, db)
    if (tested.kindGuessed) await kindFromCheck(proxyId, db)
  }
  return result
}

/**
 * True only when a proxy goes from working, or never tested, to failing.
 * Copied from anti-detect, so a proxy that stays dead raises one notice
 * rather than one every ten minutes.
 */
export function proxyBecameDead(
  previous: ProxyTestResult | null | undefined,
  current: ProxyTestResult
): boolean {
  return !current.ok && previous?.ok !== false
}

/**
 * Sends one probe through a stored proxy and saves the answer on its row.
 *
 * The country it reports is stored, because the browser's clock and language
 * are set from it: a US exit IP on a Moscow clock is the kind of mismatch a
 * site checks for. A changed outside address is added to the proxy's record,
 * and a proxy that has just stopped working rings the bell once.
 */
export async function testAndRecordProxy(
  row: typeof promoProxies.$inferSelect,
  db: CustomShellDb = defaultDb,
  options: { quality?: boolean } = {}
): Promise<ProxyTestResult> {
  const input = {
    protocol: row.protocol,
    host: row.host,
    port: row.port,
    username: row.username,
    password: row.passwordEncrypted ? decryptSecret(row.passwordEncrypted) : "",
  }
  let result = await testProxyConnection(input)
  let protocol = row.protocol

  // A pasted line that named no protocol: its first test tries the others
  // and keeps the one that works (part 50).
  if (!result.ok && row.protocolGuessed) {
    for (const other of PROXY_PROTOCOLS.filter((each) => each !== row.protocol)) {
      const tried = await testProxyConnection({ ...input, protocol: other })
      if (tried.ok) {
        result = tried
        protocol = other
        break
      }
    }
  }

  // Both echo services silent from this computer too: the test sites are
  // down, not the proxy, so nothing is recorded and the bell stays quiet
  // (part 12).
  if (!result.ok && !(await thisComputersAddress())) return result

  await db
    .update(promoProxies)
    .set({
      lastTestedAt: new Date(),
      lastTestResult: result,
      // A working test settles the protocol, guessed or not.
      ...(result.ok ? { protocol, protocolGuessed: false } : {}),
      // Every test times the connection, the speed verdict's reading (part 1).
      ...(result.ok && result.connectMs !== undefined
        ? { quality: { ...(row.quality ?? {}), speed: { at: new Date().toISOString(), connectMs: result.connectMs } } }
        : {}),
      // Only filled in from a test that worked, and only when the field is
      // empty: a hand-typed country is not overwritten by a probe.
      ...(result.ok && result.country && !row.country
        ? { country: result.country.slice(0, 2).toUpperCase() }
        : {}),
    })
    .where(eq(promoProxies.id, row.id))

  if (result.ok && result.ip) {
    const recorded = await recordAddress(row.id, result.ip, result.country ?? "", db)
    if (recorded) await afterNewAddress(row, result.ip, recorded === "first", db)
  }
  if (proxyBecameDead(row.lastTestResult, result)) {
    await writeProxyDeadNotice(row.userId, row, result, db)
  }

  if (options.quality !== false) {
    if (result.ok) {
      await afterAddressChange(row, result, db)
      if (row.kindGuessed) await kindFromCheck(row.id, db)
    }
    await regradeProxy(row.id, { before: row }, db)
  }

  return result
}

/**
 * Adds an address to the proxy's record when it differs from the last one.
 * Says whether it was the proxy's first, a changed one, or null for the same.
 */
async function recordAddress(
  proxyId: string,
  ip: string,
  country: string,
  db: CustomShellDb
): Promise<"first" | "changed" | null> {
  const [last] = await db
    .select({ ip: promoProxyAddresses.ip })
    .from(promoProxyAddresses)
    .where(eq(promoProxyAddresses.proxyId, proxyId))
    .orderBy(desc(promoProxyAddresses.seenAt))
    .limit(1)
  if (last?.ip === ip) return null

  await db.insert(promoProxyAddresses).values({
    id: uuid(),
    proxyId,
    ip: ip.slice(0, 64),
    country: country.slice(0, 2).toUpperCase(),
  })

  // Trimmed on the way in, so a proxy that rotates every minute can never
  // fill the table.
  const keep = db
    .select({ id: promoProxyAddresses.id })
    .from(promoProxyAddresses)
    .where(eq(promoProxyAddresses.proxyId, proxyId))
    .orderBy(desc(promoProxyAddresses.seenAt))
    .limit(ADDRESS_HISTORY_CAP)
  await db
    .delete(promoProxyAddresses)
    .where(
      and(eq(promoProxyAddresses.proxyId, proxyId), notInArray(promoProxyAddresses.id, keep))
    )
  return last ? "changed" : "first"
}

/** How many proxies one ticker pass re-tests. */
const SWEEP_PER_PASS = 3

/** How long between re-tests of one proxy. */
const SWEEP_EVERY_MINUTES = 10

/**
 * Re-tests the proxies that have waited longest, a few per pass.
 *
 * Oldest-tested first, with never-tested ones at the very front, so fifty
 * pasted proxies are all checked within seventeen passes of the ticker, about
 * four minutes, rather than never. A small fixed number per pass keeps the
 * shell's shared ticker quick.
 */
export async function sweepProxyHealth(
  db: CustomShellDb = defaultDb
): Promise<number> {
  const cutoff = new Date(Date.now() - SWEEP_EVERY_MINUTES * 60_000)
  const due = await db
    .select()
    .from(promoProxies)
    .where(or(isNull(promoProxies.lastTestedAt), lt(promoProxies.lastTestedAt, cutoff)))
    .orderBy(sql`${promoProxies.lastTestedAt} asc nulls first`)
    .limit(SWEEP_PER_PASS)

  // Side by side, so three dead proxies hold the shared ticker for one 12
  // second test rather than three in a row.
  await Promise.all(due.map((row) => testAndRecordProxy(row, db)))
  // Then at most one proxy's heavier checks: a Bad held for its minute, the
  // daily site tests or the weekly blacklist.
  await sweepProxyQuality(db)
  // Every open browser's daily site check (Proxy quality, part 21).
  const { queueDailySiteChecks } = await import("./site-check")
  await queueDailySiteChecks(db)
  return due.length
}

/**
 * Refuses a proxy whose last test failed, in words that name it.
 *
 * Without this a dead proxy reads as "the browser did not answer within 300
 * seconds" five minutes later, which sends a person looking at Docker.
 */
export function deadProxyMessage(
  proxy: Pick<typeof promoProxies.$inferSelect, "label" | "host" | "lastTestedAt" | "lastTestResult">
): string | null {
  if (proxy.lastTestResult?.ok !== false) return null
  const name = proxy.label || proxy.host
  const at = proxy.lastTestedAt ? ` at ${clockTime(proxy.lastTestedAt)}` : ""
  return `The proxy ${name} failed its last test${at}. Run a Full check on it in the Anti Detect dashboard's Proxies.`
}

function clockTime(when: Date): string {
  return when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
}
