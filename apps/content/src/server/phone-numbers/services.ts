import { createHash } from "node:crypto"

import { countryName } from "@/lib/account-emails/mailbox"
import { codeFromText, NUMBER_APP_LABELS, type NumberApp, type NumberKind, type NumberService } from "@/lib/phone-numbers/options"

/**
 * The two number services, spoken to over their own APIs (Numbers task,
 * part 2). Every path, field and answer below was read from the services' own
 * specs on 14 Dec 2026:
 *
 * - TextVerified: `https://backend.textverified.com/swagger/v2/swagger.json`
 *   (the spec its docs page at app.textverified.com/docs/api/v2 draws).
 * - SMSPool: `https://api.smspool.net/openapi.json` (the spec its official
 *   `@smspool/sdk` is generated from).
 *
 * Both take an `Idempotency-Key` on a purchase, so a retried purchase never
 * buys twice, and every purchase is capped at the price the box showed.
 * Nothing here writes to the database; `numbers.ts` does.
 */

export type ServiceCredentials = { username: string; key: string }

/** A purchase, as the service answered it. */
export type Purchase = {
  externalId: string
  /** The whole number in digits with its country code. */
  digits: string
  endsAt: Date | null
  costCents: number
  renewing: boolean
}

/** One text the number received. */
export type ReceivedText = { id: string; text: string; code: string | null; at: Date }

/** What the service says about a number now. */
export type NumberReading = {
  state: "waiting" | "done" | "cancelled" | "ended" | "active" | "ending"
  endsAt: Date | null
  texts: ReceivedText[]
}

export type NumberClient = {
  balanceCents(): Promise<number>
  quoteCents(app: NumberApp, kind: NumberKind, country: string): Promise<number>
  buy(app: NumberApp, kind: NumberKind, country: string, maxCents: number, idempotencyKey: string): Promise<Purchase>
  read(externalId: string, kind: NumberKind): Promise<NumberReading>
  /** Cancels a one-time number; true when the money came back. */
  cancel(externalId: string): Promise<boolean>
  stopRenewing(externalId: string): Promise<void>
}

const toCents = (dollars: number | string) => Math.round(Number(dollars) * 100)
const toDollars = (cents: number) => Number((cents / 100).toFixed(2))

function dateOrNull(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") return null
  const date = typeof value === "number" ? new Date(value * 1000) : new Date(value)
  return Number.isFinite(date.getTime()) ? date : null
}

/** A US number as TextVerified gives it, "2223334444", with its country code put in front. */
export function usDigits(number: string): string {
  const digits = number.replace(/\D/g, "")
  return digits.length === 10 ? `1${digits}` : digits
}

function priceWords(cents: number) {
  return `$${(cents / 100).toFixed(2)}`
}

// --- TextVerified ----------------------------------------------------------

const TV_BASE = "https://www.textverified.com"

/** Bearer tokens kept until shortly before they run out: the sign-in call is rate limited. On `globalThis` so the dev server's reloads keep them. */
const holder = globalThis as unknown as {
  __promoNumberTokens?: Map<string, { token: string; expiresAt: number }>
  __promoNumberLookups?: Map<string, { at: number; value: unknown }>
}
const tokens = (holder.__promoNumberTokens ??= new Map())
const lookups = (holder.__promoNumberLookups ??= new Map())

const LOOKUP_KEEP_MS = 60 * 60_000

/** Forgets kept tokens and lists, for tests. */
export function forgetNumberServiceCachesForTests() {
  tokens.clear()
  lookups.clear()
}

async function cached<T>(key: string, read: () => Promise<T>): Promise<T> {
  const hit = lookups.get(key)
  if (hit && Date.now() - hit.at < LOOKUP_KEEP_MS) return hit.value as T
  const value = await read()
  lookups.set(key, { at: Date.now(), value })
  return value
}

/** Only TextVerified's own addresses are ever followed from a Location header or a link. */
function tvUrl(href: string): string {
  if (href.startsWith("/api/pub/v2/")) return `${TV_BASE}${href}`
  const url = new URL(href)
  if (url.protocol !== "https:" || !/(^|\.)textverified\.com$/.test(url.hostname)) {
    throw new Error("TextVerified sent a link to somewhere else, so it was not followed.")
  }
  return url.toString()
}

async function tvToken(creds: ServiceCredentials, fresh = false): Promise<string> {
  const id = `${creds.username}:${createHash("sha256").update(creds.key).digest("hex")}`
  const kept = tokens.get(id)
  if (!fresh && kept && kept.expiresAt - 60_000 > Date.now()) return kept.token
  const response = await fetch(`${TV_BASE}/api/pub/v2/auth`, {
    method: "POST",
    headers: { "X-API-KEY": creds.key, "X-API-USERNAME": creds.username },
  })
  if (response.status === 401) throw new Error("TextVerified did not accept the API key and username. Check both in the ⋮ of Anti Detect, under Numbers.")
  if (!response.ok) throw new Error(`TextVerified would not sign in (it answered ${response.status}). Try again in a moment.`)
  const body = (await response.json()) as { token?: string; expiresAt?: string }
  if (!body.token) throw new Error("TextVerified signed in but sent no token. Try again in a moment.")
  const expiresAt = dateOrNull(body.expiresAt)?.getTime() ?? Date.now() + 10 * 60_000
  tokens.set(id, { token: body.token, expiresAt })
  return body.token
}

async function tvError(response: Response): Promise<Error> {
  let words = ""
  try {
    const body = (await response.json()) as { errorDescription?: string }
    words = body.errorDescription ?? ""
  } catch {
    // No body to read; the status says enough.
  }
  if (response.status === 429) return new Error("TextVerified is asking Content to slow down. Try again in a minute.")
  return new Error(words ? `TextVerified said: ${words}` : `TextVerified refused it (it answered ${response.status}).`)
}

/** One call with the kept token, signing in again once if the token ran out. */
async function tvFetch(creds: ServiceCredentials, href: string, init: { method?: string; body?: unknown; idempotencyKey?: string } = {}): Promise<Response> {
  const send = async (fresh: boolean) =>
    fetch(tvUrl(href), {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${await tvToken(creds, fresh)}`,
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(init.idempotencyKey ? { "Idempotency-Key": init.idempotencyKey } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  let response = await send(false)
  if (response.status === 401) response = await send(true)
  if (!response.ok) throw await tvError(response)
  return response
}

async function tvJson<T>(creds: ServiceCredentials, href: string, init?: Parameters<typeof tvFetch>[2]): Promise<T> {
  return (await (await tvFetch(creds, href, init)).json()) as T
}

/** Where a 201 points: the Location header, or the link in its body. */
async function tvCreated(response: Response): Promise<string> {
  const location = response.headers.get("location")
  if (location) return location
  const body = (await response.json().catch(() => null)) as { href?: string } | null
  if (body?.href) return body.href
  throw new Error("TextVerified took the order but did not say where it is. Look on TextVerified before buying again.")
}

const TV_SERVICE_WORDS: Record<NumberApp, string[]> = {
  instagram: ["instagram"],
  tiktok: ["tiktok"],
  google: ["google", "gmail", "youtube"],
  reddit: ["reddit"],
  gmail: ["gmail", "google"],
  outlook: ["outlook", "microsoft", "hotmail"],
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "")

/**
 * TextVerified's own name for an app's service, picked from its service list:
 * a name that is the app's word, else the shortest that starts with it. Null
 * when it lists none, which is said, never guessed.
 */
export function pickTextVerifiedService(names: readonly string[], app: NumberApp): string | null {
  for (const word of TV_SERVICE_WORDS[app]) {
    const exact = names.find((name) => plain(name) === word)
    if (exact) return exact
  }
  for (const word of TV_SERVICE_WORDS[app]) {
    const starts = names.filter((name) => plain(name).startsWith(word)).sort((a, b) => a.length - b.length)[0]
    if (starts) return starts
  }
  return null
}

type TvVerification = { id: string; number: string; endsAt: string; totalCost: number; state: string }
type TvRental = { id: string; number: string; endsAt: string | null; state: string; isIncludedForNextRenewal: boolean }
type TvSms = { id: string; smsContent: string | null; parsedCode: string | null; createdAt: string }

export function textVerifiedClient(creds: ServiceCredentials): NumberClient {
  const reservationType = (kind: NumberKind) => (kind === "rented" ? "renewable" : "verification")
  async function serviceName(app: NumberApp, kind: NumberKind): Promise<string> {
    const list = await cached(`tv-services:${reservationType(kind)}`, () =>
      tvJson<Array<{ serviceName: string }>>(creds, `/api/pub/v2/services?numberType=mobile&reservationType=${reservationType(kind)}`)
    )
    const name = pickTextVerifiedService(list.map((service) => service.serviceName), app)
    if (!name) throw new Error(`TextVerified has no ${NUMBER_APP_LABELS[app]} numbers${kind === "rented" ? " to rent" : ""} right now.`)
    return name
  }
  async function texts(id: string, kind: NumberKind): Promise<ReceivedText[]> {
    const page = await tvJson<{ data: TvSms[] }>(creds, `/api/pub/v2/sms?reservationId=${encodeURIComponent(id)}&reservationType=${reservationType(kind)}`)
    return page.data.map((sms) => ({
      id: sms.id,
      text: sms.smsContent ?? "",
      code: sms.parsedCode || codeFromText(sms.smsContent ?? ""),
      at: dateOrNull(sms.createdAt) ?? new Date(),
    }))
  }
  return {
    async balanceCents() {
      const me = await tvJson<{ currentBalance?: number }>(creds, "/api/pub/v2/account/me")
      return toCents(me.currentBalance ?? 0)
    },
    async quoteCents(app, kind) {
      const name = await serviceName(app, kind)
      const quote =
        kind === "rented"
          ? await tvJson<{ price: number }>(creds, "/api/pub/v2/pricing/rentals", {
              method: "POST",
              body: { serviceName: name, areaCode: false, numberType: "mobile", capability: "sms", isRenewable: true, duration: "thirtyDay" },
            })
          : await tvJson<{ price: number }>(creds, "/api/pub/v2/pricing/verifications", {
              method: "POST",
              body: { serviceName: name, areaCode: false, carrier: false, numberType: "mobile", capability: "sms" },
            })
      return toCents(quote.price)
    },
    async buy(app, kind, _country, maxCents, idempotencyKey) {
      const name = await serviceName(app, kind)
      if (kind === "one_time") {
        const created = await tvFetch(creds, "/api/pub/v2/verifications", {
          method: "POST",
          body: { serviceName: name, capability: "sms", maxPrice: toDollars(maxCents) },
          idempotencyKey,
        })
        const verification = await tvJson<TvVerification>(creds, await tvCreated(created))
        return {
          externalId: verification.id,
          digits: usDigits(verification.number),
          endsAt: dateOrNull(verification.endsAt),
          costCents: toCents(verification.totalCost),
          renewing: false,
        }
      }
      // A rental takes no price cap of its own, so its price is read again just before.
      const price = await this.quoteCents(app, kind, "US")
      if (price > maxCents) throw new Error(`The rental's price went up to ${priceWords(price)}. Click Rent again to pay that.`)
      const created = await tvFetch(creds, "/api/pub/v2/reservations/rental", {
        method: "POST",
        body: { serviceName: name, capability: "sms", numberType: "mobile", isRenewable: true, duration: "thirtyDay", allowBackOrderReservations: false },
        idempotencyKey,
      })
      const sale = await tvJson<{ total?: number; reservations: Array<{ id: string; link: { href: string | null }; reservationType: string }> }>(creds, await tvCreated(created))
      const reservation = sale.reservations.find((one) => one.reservationType === "renewable") ?? sale.reservations[0]
      if (!reservation) throw new Error("TextVerified took the order but has no number on it yet. Look on TextVerified before renting again.")
      const rental = await tvJson<TvRental>(creds, reservation.link.href ?? `/api/pub/v2/reservations/rental/renewable/${encodeURIComponent(reservation.id)}`)
      return {
        externalId: rental.id,
        digits: usDigits(rental.number),
        endsAt: dateOrNull(rental.endsAt),
        costCents: toCents(sale.total ?? price / 100),
        renewing: rental.isIncludedForNextRenewal,
      }
    },
    async read(externalId, kind) {
      if (kind === "rented") {
        const rental = await tvJson<TvRental>(creds, `/api/pub/v2/reservations/rental/renewable/${encodeURIComponent(externalId)}`)
        const state = rental.state === "renewableActive" || rental.state === "renewableOverdue" ? (rental.isIncludedForNextRenewal ? "active" : "ending") : "ended"
        return { state, endsAt: dateOrNull(rental.endsAt), texts: state === "ended" ? [] : await texts(externalId, kind) }
      }
      const verification = await tvJson<TvVerification>(creds, `/api/pub/v2/verifications/${encodeURIComponent(externalId)}`)
      const state =
        verification.state === "verificationCompleted"
          ? "done"
          : verification.state === "verificationCanceled" || verification.state === "verificationRefunded"
            ? "cancelled"
            : verification.state === "verificationTimedOut" || verification.state === "verificationReported"
              ? "ended"
              : "waiting"
      return { state, endsAt: dateOrNull(verification.endsAt), texts: await texts(externalId, kind) }
    },
    async cancel(externalId) {
      await tvFetch(creds, `/api/pub/v2/verifications/${encodeURIComponent(externalId)}/cancel`, { method: "POST" })
      return true
    },
    async stopRenewing(externalId) {
      await tvFetch(creds, `/api/pub/v2/reservations/rental/renewable/${encodeURIComponent(externalId)}`, { method: "POST", body: { includeForRenewal: false } })
    },
  }
}

// --- SMSPool ---------------------------------------------------------------

const SP_BASE = "https://api.smspool.net"

/**
 * SMSPool's own ids for each app, read from its public service list
 * (`/service/retrieve_all`): "Instagram / Threads" 457, "TikTok/Douyin" 924,
 * "Google/Gmail" 395 and "Reddit" 1554 on 14 Dec 2026, "Microsoft / Outlook"
 * 1072 on 22 Dec 2026. A Gmail mailbox and a YouTube account are both Google.
 */
export const SMSPOOL_SERVICE_IDS: Record<NumberApp, number> = {
  instagram: 457,
  tiktok: 924,
  google: 395,
  reddit: 1554,
  gmail: 395,
  outlook: 1072,
}

/** SMSPool answers a refusal with HTTP 200 and `success: 0`, so every answer is checked. */
async function spPost<T>(key: string, path: string, fields: Record<string, string | number>, idempotencyKey?: string): Promise<T> {
  const response = await fetch(`${SP_BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: new URLSearchParams(Object.entries(fields).map(([name, value]) => [name, String(value)])).toString(),
  })
  const body = (await response.json().catch(() => null)) as (T & { success?: number; message?: string; type?: string }) | null
  if (response.status === 401 || response.status === 403 || body?.type === "INVALID_KEY") {
    throw new Error("SMSPool did not accept the API key. Check it in the ⋮ of Anti Detect, under Numbers.")
  }
  if (response.status === 429) throw new Error("SMSPool is asking Content to slow down. Try again in a minute.")
  if (!body) throw new Error(`SMSPool sent an answer Content can't read (it answered ${response.status}).`)
  if (body.success === 0) throw new Error(`SMSPool said: ${body.message || "it refused."}`)
  if (!response.ok) throw new Error(`SMSPool refused it (it answered ${response.status}).`)
  return body
}

type SpRentalListing = { ID: number; name: string; pricing: Record<string, number> }

/** SMSPool texts its rentals' times as "2024-01-06 17:37:53" with no zone; read as UTC. */
function spTime(value: string): Date {
  return dateOrNull(`${value.replace(" ", "T")}Z`) ?? new Date()
}

export function smsPoolClient(creds: ServiceCredentials): NumberClient {
  const key = creds.key
  /** The monthly rental listing for a country: SMSPool lists rentals by country name. */
  async function rentalListing(country: string): Promise<SpRentalListing> {
    const name = countryName(country)
    const listings = await cached("sp-rentals", () => spPost<{ data: SpRentalListing[] }>(key, "/rental/retrieve_all", { type: 1 }))
    const listing = listings.data.filter((one) => one.name === name && one.pricing["30"] !== undefined)[0]
    if (!listing) throw new Error(`SMSPool has no monthly rental in ${name} right now.`)
    return listing
  }
  return {
    async balanceCents() {
      const body = await spPost<{ balance: string }>(key, "/request/balance", {})
      return toCents(body.balance)
    },
    async quoteCents(app, kind, country) {
      if (kind === "rented") {
        const listing = await rentalListing(country)
        const body = await spPost<{ pricing?: Record<string, number> }>(key, "/rental/retrieve_pricing", { id: listing.ID, service: SMSPOOL_SERVICE_IDS[app] })
        const price = body.pricing?.["30"] ?? listing.pricing["30"]
        return toCents(price)
      }
      const body = await spPost<{ price?: string }>(key, "/request/price", { country, service: SMSPOOL_SERVICE_IDS[app] })
      if (!body.price) throw new Error(`SMSPool has no ${NUMBER_APP_LABELS[app]} numbers in ${countryName(country)} right now.`)
      return toCents(body.price)
    },
    async buy(app, kind, country, maxCents, idempotencyKey) {
      if (kind === "one_time") {
        const order = await spPost<{ order_id: string; number: number | string; cc?: string; phonenumber?: string; expiration?: number; cost?: string }>(
          key,
          "/purchase/sms",
          { country, service: SMSPOOL_SERVICE_IDS[app], max_price: toDollars(maxCents), pricing_option: 1 },
          idempotencyKey
        )
        const digits = String(order.number ?? `${order.cc ?? ""}${order.phonenumber ?? ""}`).replace(/\D/g, "")
        return { externalId: order.order_id, digits, endsAt: dateOrNull(order.expiration), costCents: toCents(order.cost ?? 0), renewing: false }
      }
      const listing = await rentalListing(country)
      const price = await this.quoteCents(app, kind, country)
      if (price > maxCents) throw new Error(`The rental's price went up to ${priceWords(price)}. Click Rent again to pay that.`)
      const rental = await spPost<{ rental_code: string; phonenumber: string; expiry?: number }>(
        key,
        "/purchase/rental",
        { id: listing.ID, days: 30, service_id: SMSPOOL_SERVICE_IDS[app] },
        idempotencyKey
      )
      const status = await spPost<{ status: { phonenumber: string; expiry: number; auto_extend: number } }>(key, "/rental/retrieve_status", { rental_code: rental.rental_code })
      // `auto_extend` switches each time it is called, so it is called only while it is off.
      if (status.status.auto_extend !== 1) await spPost(key, "/rental/auto_extend", { rental_code: rental.rental_code })
      return {
        externalId: rental.rental_code,
        digits: String(status.status.phonenumber || rental.phonenumber).replace(/\D/g, ""),
        endsAt: dateOrNull(status.status.expiry ?? rental.expiry),
        costCents: price,
        renewing: true,
      }
    },
    async read(externalId, kind) {
      if (kind === "rented") {
        const status = await spPost<{ status: { available: number; expiry: number; auto_extend: number } }>(key, "/rental/retrieve_status", { rental_code: externalId })
        const endsAt = dateOrNull(status.status.expiry)
        if (!status.status.available || (endsAt && endsAt.getTime() < Date.now())) return { state: "ended", endsAt, texts: [] }
        const body = await spPost<{ messages?: Array<{ ID: number; message: string; timestamp: string }> }>(key, "/rental/retrieve_messages", { rental_code: externalId })
        return {
          state: status.status.auto_extend === 1 ? "active" : "ending",
          endsAt,
          texts: (body.messages ?? []).map((one) => ({ id: String(one.ID), text: one.message, code: codeFromText(one.message), at: spTime(one.timestamp) })),
        }
      }
      const check = await spPost<{ status: number; sms?: string; full_sms?: string; expiration?: number }>(key, "/sms/check", { orderid: externalId })
      const endsAt = dateOrNull(check.expiration)
      if (check.status === 3 && check.sms) {
        return { state: "done", endsAt, texts: [{ id: `${externalId}:${check.sms}`, text: check.full_sms ?? check.sms, code: check.sms, at: new Date() }] }
      }
      if (check.status === 6) return { state: "cancelled", endsAt, texts: [] }
      if (check.status === 1 && !(endsAt && endsAt.getTime() < Date.now())) return { state: "waiting", endsAt, texts: [] }
      return { state: "ended", endsAt, texts: [] }
    },
    async cancel(externalId) {
      const body = await spPost<{ action?: string }>(key, "/sms/cancel", { orderid: externalId })
      return body.action === "refunded"
    },
    async stopRenewing(externalId) {
      const status = await spPost<{ status: { auto_extend: number } }>(key, "/rental/retrieve_status", { rental_code: externalId })
      // Called only while it is on, so this never switches renewal back on.
      if (status.status.auto_extend === 1) await spPost(key, "/rental/auto_extend", { rental_code: externalId })
    },
  }
}

export function numberClient(service: NumberService, creds: ServiceCredentials): NumberClient {
  return service === "textverified" ? textVerifiedClient(creds) : smsPoolClient(creds)
}
