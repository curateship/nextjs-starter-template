import { createHmac, timingSafeEqual } from "node:crypto"

import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import { endedWordsFor, priceText, readDeal } from "@/lib/real-estate/real-estate-fields"
import { openHouseText } from "@/lib/real-estate/real-estate-times"
import { now } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { directorySaveItems } from "@/server/directory/schema"
import { siteForJobs } from "@/server/jobs/site"
import { linkSigningKey } from "@/server/promotions/follows"
import { isAProperty } from "@/server/real-estate/lister"
import { cardOf } from "@/server/real-estate/public"
import { realEstateMatching } from "@/server/real-estate/public-filters"
import { readRealEstate } from "@/server/real-estate/real-estate"
import {
  realEstateAlerts,
  realEstateMailReaders,
  realEstateOpenHouses,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { siteClock, stillToCome } from "@/server/real-estate/times"
import { customShellUsers } from "@/server/schema"

/**
 * The one real estate email a day (task real-estate/01, Parts 40 and 41). It
 * names every new property that matches one of the account's alerts, and
 * every change to a property the account saved: a price drop, a new open
 * house, and Sold or Rented.
 *
 * **At most one email per account per site per day**, by the site's own
 * calendar, whatever the number of alerts and saved properties. Two rules
 * make it so, the ones a listing's followers are emailed by
 * (`server/promotions/follow-mail.ts`):
 *
 * - **It waits for an hour of quiet.** The email goes once the newest thing
 *   it would name is an hour old, so ten properties posted in one sitting are
 *   one email.
 * - **One a day.** Once an account has had today's email, anything newer
 *   waits for tomorrow's.
 *
 * A property in two alerts is named once. A property that ended before its
 * email is left out of the new ones. A hidden address stays hidden. Nothing
 * is sent while the Real estate page is switched off; it waits.
 */

/** How long the newest thing must be before the email that names it goes. */
const REAL_ESTATE_MAIL_QUIET_MS = 60 * 60 * 1000

/** A send older than this never finished, and the next pass tries again. */
const CLAIM_EXPIRES_MS = 10 * 60 * 1000

/** How many accounts are read at once; a pass pages through all of them. */
const READERS_PER_PAGE = 200

/** The most properties one email names in each of its two parts. */
const NAMED_MOST = 25

type Send = typeof sendDirectoryEmail

/** A new property that matched an alert, in a visitor's words. */
type MailedMatch = { title: string; price: string; specs: string; address: string; url: string }
/** A change to a saved property: "Price dropped from $989,000 to $949,000". */
type MailedChange = { title: string; words: string; url: string }

/** What the email says, built apart from sending it so it can be read in a test. */
export function realEstateEmail(input: {
  siteName: string
  siteUrl: string
  matches: MailedMatch[]
  /** More matched than the email names. */
  moreMatches: boolean
  changes: MailedChange[]
}): { subject: string; lines: string[]; action: { label: string; url: string } } {
  const { siteName, siteUrl, matches, changes } = input
  const firstMatch = matches[0]
  const firstChange = changes[0]
  const newWords = matches.length === 1 ? "1 new property" : `${matches.length} new properties`
  const changeWords = changes.length === 1 ? "1 update" : `${changes.length} updates`
  const subject =
    matches.length && changes.length
      ? `${newWords} and ${changeWords} on ${siteName}`
      : matches.length === 1 && firstMatch
        ? `New on ${siteName}: ${firstMatch.title}, ${firstMatch.price}`
        : matches.length
          ? `${newWords} on ${siteName}`
          : changes.length === 1 && firstChange
            ? `${firstChange.title}: ${firstChange.words}`
            : `${changeWords} on properties you saved`
  const only = matches.length + changes.length === 1 ? (firstMatch ?? firstChange) : undefined
  return {
    subject,
    lines: [
      ...(matches.length
        ? [
            matches.length === 1 ? "A new property matches your alerts:" : "New properties that match your alerts:",
            ...matches.map((match) => `${[`${match.title}, ${match.price}`, match.specs, match.address].filter(Boolean).join(". ")}. ${match.url}`),
            ...(input.moreMatches ? [`More matched than this email names. They are all on ${siteUrl}/real-estate`] : []),
          ]
        : []),
      ...(changes.length
        ? ["Properties you saved:", ...changes.map((change) => `${change.title}: ${change.words}. ${change.url}`)]
        : []),
      `You get this because you asked ${siteName} for real estate emails. It is one email a day at most.`,
    ],
    action: only ? { label: "See the property", url: only.url } : { label: "See the properties", url: `${siteUrl}/real-estate` },
  }
}

// ---------------------------------------------------------------------------
// The stop link
// ---------------------------------------------------------------------------

/**
 * A signature over the account's own row for the site. Without it, anybody
 * who worked out the link could stop somebody else's emails by guessing ids.
 */
function stopToken(readerId: string) {
  return createHmac("sha256", linkSigningKey()).update(`real-estate-mail-stop:${readerId}`, "utf8").digest("hex").slice(0, 32)
}

function stopTokenMatches(readerId: string, token: string) {
  const expected = Buffer.from(stopToken(readerId), "utf8")
  const provided = Buffer.from(token, "utf8")
  // Constant time, so the answer cannot be worked out a character at a time.
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

/** The link at the foot of every real estate email, on the site the email is from. */
export function buildRealEstateMailStopUrl(siteUrl: string, readerId: string) {
  const params = new URLSearchParams({ r: readerId, t: stopToken(readerId) })
  return `${siteUrl}/api/real-estate-mail-stop?${params.toString()}`
}

/**
 * A plain page that renders with no JavaScript and no session, because it is
 * opened from inside a mail client. `button` is one button that posts to an
 * address on this site.
 */
function page(title: string, message: string, status: number, button?: { label: string; action: string }) {
  const escape = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  const form = button
    ? `<form method="post" action="${escape(button.action)}"><button type="submit" style="font:inherit;font-size:15px;padding:10px 16px;border:0;border-radius:8px;background:#111;color:#fff;cursor:pointer">${escape(button.label)}</button></form>`
    : ""
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)}</title></head><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:48px auto;padding:0 16px;color:#111"><h1 style="font-size:20px">${escape(title)}</h1><p style="font-size:15px;line-height:1.5">${escape(message)}</p>${form}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } }
  )
}

/**
 * Stops every real estate email one account gets from one site: its alerts
 * are deleted and "Email me when a saved property changes" is switched off.
 * Its saved properties stay saved. No sign-in and no origin check: the
 * signature is the proof the link was one we sent, and it can only ever stop
 * the one account's emails it was made for.
 *
 * Opening the link changes nothing. A mail scanner opens every link in an
 * email, and one of those must not delete anybody's alerts. The page that
 * opens has one button, which posts to the same address. An inbox's own
 * Unsubscribe button posts there too, which the email's headers ask for.
 */
export async function handleRealEstateMailStop(request: Request, database: CustomShellDb = db): Promise<Response> {
  const url = new URL(request.url)
  const readerId = url.searchParams.get("r") ?? ""
  const token = url.searchParams.get("t") ?? ""
  if (!readerId || readerId.length > 36 || !token || !stopTokenMatches(readerId, token)) {
    return page(
      "That link did not work",
      "This link is not one we recognise. Try the link in the most recent email, or delete your alerts on your saved page.",
      400
    )
  }
  if (request.method !== "POST") {
    return page(
      "Stop real estate emails?",
      "Your alerts on this site will be deleted and you will not hear about your saved properties. They stay saved.",
      200,
      { label: "Stop these emails", action: `${url.pathname}${url.search}` }
    )
  }
  const [reader] = await database
    .update(realEstateMailReaders)
    .set({ savedChangesSince: null })
    .where(eq(realEstateMailReaders.id, readerId))
    .returning({ workspaceId: realEstateMailReaders.workspaceId, userId: realEstateMailReaders.userId })
  if (reader) {
    await database
      .delete(realEstateAlerts)
      .where(and(eq(realEstateAlerts.workspaceId, reader.workspaceId), eq(realEstateAlerts.userId, reader.userId)))
  }
  return page(
    "Real estate emails are stopped",
    "Your alerts are deleted and you will not hear about your saved properties. They stay saved, and you can switch the emails back on from your saved page.",
    200
  )
}

// ---------------------------------------------------------------------------
// The pass
// ---------------------------------------------------------------------------

const asDate = (value: unknown): Date | null => (value ? new Date(value as string | Date) : null)
const latest = (...moments: (Date | null)[]): Date | null =>
  moments.reduce<Date | null>((found, each) => (each && (!found || each > found) ? each : found), null)

/**
 * The moment of the newest thing on the site an email could be about: a
 * property going up, a price drop, an open house added, or a sale or a
 * rental. An account already told through it has nothing to hear, so a pass
 * over a quiet site reads this and stops.
 */
async function newestOnSite(siteId: string, database: CustomShellDb): Promise<Date | null> {
  const [[property], [openHouse]] = await Promise.all([
    database
      .select({
        listed: sql<unknown>`max(${siteRealEstate.listedAt})`,
        dropped: sql<unknown>`max(${siteRealEstate.priceDroppedAt})`,
        ended: sql<unknown>`max(${siteRealEstate.endedAt}) filter (where ${siteRealEstate.endReason} in ('sold', 'rented'))`,
      })
      .from(siteRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, siteId), isAProperty)),
    database
      .select({ added: sql<unknown>`max(${realEstateOpenHouses.createdAt})` })
      .from(realEstateOpenHouses)
      .where(eq(realEstateOpenHouses.workspaceId, siteId)),
  ])
  return latest(asDate(property?.listed), asDate(property?.dropped), asDate(property?.ended), asDate(openHouse?.added))
}

type Reader = { id: string; userId: string; toldThrough: Date; savedChangesSince: Date | null }
type Alert = typeof realEstateAlerts.$inferSelect
type Timed<T> = T & { at: Date }

/** The new properties that match this account's alerts, newest first, each one once. */
async function newMatchesFor(
  site: { id: string; url: string },
  reader: Reader,
  alerts: Alert[],
  database: CustomShellDb,
  at: Date
): Promise<Timed<MailedMatch>[]> {
  const found = new Map<string, Timed<MailedMatch>>()
  for (const alert of alerts) {
    const since = latest(reader.toldThrough, alert.createdAt)!
    const rows = await readRealEstate(
      and(
        realEstateMatching(
          site.id,
          {
            deal: readDeal(alert.deal),
            kindId: alert.kindId ?? undefined,
            neighbourhoodId: alert.neighbourhoodId ?? undefined,
            minCents: alert.minCents ?? undefined,
            maxCents: alert.maxCents ?? undefined,
            beds: alert.beds ?? undefined,
          },
          at
        ),
        gt(siteRealEstate.listedAt, since)
      ),
      database,
      { order: [desc(siteRealEstate.listedAt)], limit: NAMED_MOST + 1 }
    )
    for (const row of rows) {
      if (found.has(row.id) || !row.listedAt) continue
      const card = cardOf(row, at)
      found.set(row.id, {
        title: card.title,
        price: card.price,
        specs: card.specs,
        address: [card.address, card.neighbourhood].filter(Boolean).join(", "),
        url: `${site.url}/real-estate/${card.slug}`,
        at: row.listedAt,
      })
    }
  }
  return [...found.values()].sort((a, b) => b.at.getTime() - a.at.getTime())
}

/**
 * What changed on the properties this account saved since it was last told,
 * since it switched these emails on, and since it saved each one, whichever
 * is latest. A property saved in two lists is one property.
 */
async function savedChangesFor(
  site: { id: string; url: string },
  reader: Reader & { savedChangesSince: Date },
  database: CustomShellDb,
  at: Date,
  wallClock: string
): Promise<Timed<MailedChange>[]> {
  const rows = await database
    .select({
      id: siteRealEstate.id,
      title: siteRealEstate.title,
      slug: siteRealEstate.slug,
      deal: siteRealEstate.deal,
      status: siteRealEstate.status,
      endsAt: siteRealEstate.endsAt,
      endedAt: siteRealEstate.endedAt,
      endReason: siteRealEstate.endReason,
      showAsEnded: siteRealEstate.showAsEnded,
      priceCents: siteRealEstate.priceCents,
      priceWasCents: siteRealEstate.priceWasCents,
      priceDroppedAt: siteRealEstate.priceDroppedAt,
      savedAt: sql<unknown>`min(${directorySaveItems.createdAt})`,
    })
    .from(directorySaveItems)
    .innerJoin(siteRealEstate, and(eq(siteRealEstate.id, directorySaveItems.propertyId), isAProperty))
    .where(
      and(
        eq(directorySaveItems.workspaceId, site.id),
        eq(directorySaveItems.userId, reader.userId),
        eq(siteRealEstate.workspaceId, site.id)
      )
    )
    .groupBy(siteRealEstate.id)
  const sinceOf = new Map(
    rows.map((row) => [row.id, latest(reader.toldThrough, reader.savedChangesSince, asDate(row.savedAt))!])
  )
  const changes: Timed<MailedChange>[] = []
  const up: string[] = []
  for (const row of rows) {
    const since = sinceOf.get(row.id)!
    const url = `${site.url}/real-estate/${row.slug}`
    const deal = readDeal(row.deal)
    if (row.status === "active" && row.endsAt && row.endsAt > at) {
      up.push(row.id)
      if (row.priceDroppedAt && row.priceWasCents !== null && row.priceDroppedAt > since) {
        changes.push({
          title: row.title,
          words: `Price dropped from ${priceText({ deal: "sale", priceCents: row.priceWasCents })} to ${priceText({ deal, priceCents: row.priceCents })}`,
          url,
          at: row.priceDroppedAt,
        })
      }
    } else if (
      row.status === "ended" &&
      (row.endReason === "sold" || row.endReason === "rented") &&
      row.endedAt &&
      row.endedAt > since
    ) {
      // What its own page says: Sold or Rented only where its poster chose to show that.
      changes.push({ title: row.title, words: endedWordsFor(row), url, at: row.endedAt })
    }
  }
  if (up.length) {
    const openHouses = await database
      .select({
        propertyId: realEstateOpenHouses.propertyId,
        day: realEstateOpenHouses.day,
        starts: realEstateOpenHouses.starts,
        ends: realEstateOpenHouses.ends,
        createdAt: realEstateOpenHouses.createdAt,
      })
      .from(realEstateOpenHouses)
      .where(
        and(
          inArray(realEstateOpenHouses.propertyId, up),
          isNotNull(realEstateOpenHouses.createdAt),
          stillToCome(realEstateOpenHouses.day, realEstateOpenHouses.ends, wallClock)
        )
      )
      .orderBy(asc(realEstateOpenHouses.day), asc(realEstateOpenHouses.starts))
    for (const openHouse of openHouses) {
      const row = rows.find((each) => each.id === openHouse.propertyId)
      if (!row || !openHouse.createdAt || openHouse.createdAt <= sinceOf.get(row.id)!) continue
      changes.push({
        title: row.title,
        words: `Open house ${openHouseText(openHouse)}`,
        url: `${site.url}/real-estate/${row.slug}`,
        at: openHouse.createdAt,
      })
    }
  }
  return changes.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, NAMED_MOST)
}

async function mailOneSite(siteId: string, database: CustomShellDb, at: Date, send: Send): Promise<number> {
  if ((await readPageVisibility(siteId, "/real-estate", database)) === "off") return 0
  const newest = await newestOnSite(siteId, database)
  if (!newest) return 0
  const [site, clock] = await Promise.all([siteForJobs(siteId, database), siteClock(siteId, database, at)])
  const claimExpired = new Date(at.getTime() - CLAIM_EXPIRES_MS)
  const notMailedToday = or(isNull(realEstateMailReaders.lastMailedDay), lt(realEstateMailReaders.lastMailedDay, clock.today))
  const notClaimed = or(isNull(realEstateMailReaders.claimedAt), lt(realEstateMailReaders.claimedAt, claimExpired))

  let sent = 0
  // A page of accounts at a time, in id order, so a site with more than one
  // page still reaches every one of them.
  let afterId = ""
  for (;;) {
    const readers = await database
      .select({
        id: realEstateMailReaders.id,
        userId: realEstateMailReaders.userId,
        toldThrough: realEstateMailReaders.toldThrough,
        savedChangesSince: realEstateMailReaders.savedChangesSince,
        email: customShellUsers.email,
      })
      .from(realEstateMailReaders)
      .innerJoin(customShellUsers, eq(customShellUsers.id, realEstateMailReaders.userId))
      .where(
        and(
          eq(realEstateMailReaders.workspaceId, siteId),
          gt(realEstateMailReaders.id, afterId),
          // Told through the newest thing on the site: nothing to hear.
          lt(realEstateMailReaders.toldThrough, newest),
          notMailedToday,
          notClaimed
        )
      )
      .orderBy(asc(realEstateMailReaders.id))
      .limit(READERS_PER_PAGE)
    if (readers.length === 0) break
    afterId = readers[readers.length - 1]!.id

    const alerts = await database
      .select()
      .from(realEstateAlerts)
      .where(
        and(
          eq(realEstateAlerts.workspaceId, siteId),
          inArray(
            realEstateAlerts.userId,
            readers.map((reader) => reader.userId)
          )
        )
      )
    for (const reader of readers) {
      const { savedChangesSince } = reader
      const [matches, changes] = await Promise.all([
        newMatchesFor(
          site,
          reader,
          alerts.filter((alert) => alert.userId === reader.userId),
          database,
          at
        ),
        savedChangesSince ? savedChangesFor(site, { ...reader, savedChangesSince }, database, at, clock.wallClock) : [],
      ])
      const unmoved = and(eq(realEstateMailReaders.id, reader.id), eq(realEstateMailReaders.toldThrough, reader.toldThrough))
      const newestNamed = latest(...matches.map((each) => each.at), ...changes.map((each) => each.at))
      if (!newestNamed) {
        // Nothing on the site so far is for this account, so it is not looked at again until something new is.
        await database.update(realEstateMailReaders).set({ toldThrough: newest }).where(unmoved)
        continue
      }
      // Still happening: wait for an hour of quiet so it is one email.
      if (at.getTime() - newestNamed.getTime() < REAL_ESTATE_MAIL_QUIET_MS) continue

      const [claimed] = await database
        .update(realEstateMailReaders)
        .set({ claimedAt: at })
        // A pass that read this row before another pass mailed it finds it moved on, and leaves it.
        .where(and(unmoved, notMailedToday, notClaimed))
        .returning({ id: realEstateMailReaders.id })
      if (!claimed) continue
      try {
        await send(
          {
            workspaceId: siteId,
            to: reader.email,
            ...realEstateEmail({
              siteName: site.name,
              siteUrl: site.url,
              matches: matches.slice(0, NAMED_MOST),
              moreMatches: matches.length > NAMED_MOST,
              changes,
            }),
            unsubscribeUrl: buildRealEstateMailStopUrl(site.url, reader.id),
            unsubscribeLabel: `Stop real estate emails from ${site.name}`,
          },
          database
        )
        sent += 1
      } catch (error) {
        // The claim stays, so the next pass after it expires tries again.
        console.error("Real estate email failed", error)
        continue
      }
      await database
        .update(realEstateMailReaders)
        .set({ toldThrough: latest(newest, newestNamed)!, claimedAt: null, lastMailedDay: clock.today })
        .where(eq(realEstateMailReaders.id, reader.id))
    }
    if (readers.length < READERS_PER_PAGE) break
  }
  return sent
}

/**
 * One pass over every site somebody gets real estate email from. Each account
 * is claimed before its email goes, so two passes at once never send it
 * twice, and a send that throws keeps its claim until it expires and is tried
 * again.
 */
export async function runRealEstateMailPass(
  database: CustomShellDb = db,
  at: Date = now(),
  send: Send = sendDirectoryEmail
): Promise<{ sent: number }> {
  const sites = await database.selectDistinct({ id: realEstateMailReaders.workspaceId }).from(realEstateMailReaders)
  let sent = 0
  for (const site of sites) sent += await mailOneSite(site.id, database, at, send)
  return { sent }
}

/** The last time this server ran a pass. */
let lastPassAt = 0

/**
 * How often a server runs the pass. An email waits an hour anyway, so ten
 * minutes costs nobody anything, and an account that is waiting for its hour
 * is looked at six times and not sixty.
 */
const PASS_EVERY_MS = 10 * 60 * 1000

/** The background step's entry: at most one pass every ten minutes on this server. */
export async function realEstateMailTick(): Promise<void> {
  const at = now()
  if (at.getTime() - lastPassAt < PASS_EVERY_MS) return
  lastPassAt = at.getTime()
  await runRealEstateMailPass(db, at)
}
