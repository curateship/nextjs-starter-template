import { and, eq, inArray, isNull, or } from "drizzle-orm"

import { awardPagePath, awardPlaceLabel, awardStage, awardYear, type AwardPlace } from "@/lib/directory/awards"
import { timeZoneLabel } from "@/lib/events/event-time"
import { now } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { awardClosesText, ballotListingIds, settleAward } from "@/server/directory/awards"
import { sendDirectoryEmail } from "@/server/directory/mail"
import {
  directoryAwardPlaces,
  directoryAwardQuestions,
  directoryAwards,
  directoryClaims,
  directoryListings,
} from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { directorySiteUrl } from "@/server/directory/site-url"
import { customShellWorkspaces } from "@/server/schema"

/**
 * The readers' choice vote's two owner emails (Tyler, 13 Dec 2026: "Email
 * when voting opens", "Email to winners and finalists"), and the results
 * being counted when voting closes.
 *
 * - **When voting opens,** every approved owner with a listing on a ballot
 *   gets one email, naming each of their listings with its own "Vote for us"
 *   link.
 * - **When voting closes,** the counts are written once, and each winner's
 *   and finalist's owner gets one email with the result.
 *
 * Each email is claimed before it goes, by stamping the vote, so two servers
 * running the pass at once never send it twice. A send that fails is not
 * tried again: owners would rather miss one note than get three. Nothing goes
 * while the Awards page is switched off.
 */

type Send = typeof sendDirectoryEmail

type Owned = { email: string; listingId: string; listingTitle: string; listingSlug: string }

/** Approved owners of these listings, one row per owner and listing. */
async function ownersOf(siteId: string, listingIds: string[], database: CustomShellDb): Promise<Owned[]> {
  if (listingIds.length === 0) return []
  const rows = await database
    .select({
      email: directoryClaims.contactEmail,
      listingId: directoryListings.id,
      listingTitle: directoryListings.title,
      listingSlug: directoryListings.slug,
    })
    .from(directoryClaims)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
    .where(
      and(
        eq(directoryClaims.workspaceId, siteId),
        eq(directoryClaims.status, "approved"),
        eq(directoryListings.workspaceId, siteId),
        inArray(directoryListings.id, listingIds)
      )
    )
  const seen = new Set<string>()
  return rows.flatMap((row) => {
    const email = row.email.trim().toLowerCase()
    const key = `${email}|${row.listingId}`
    if (!email || seen.has(key)) return []
    seen.add(key)
    return [{ ...row, email }]
  })
}

function byOwner<T extends { email: string }>(rows: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const row of rows) out.set(row.email, [...(out.get(row.email) ?? []), row])
  return out
}

/** Stamps one of the vote's mail columns if nobody has; true when this pass won it. */
async function claim(
  awardId: string,
  column: "openingMailAt" | "resultsMailAt",
  at: Date,
  database: CustomShellDb
): Promise<boolean> {
  const target = directoryAwards[column]
  const won = await database
    .update(directoryAwards)
    .set({ [column]: at })
    .where(and(eq(directoryAwards.id, awardId), isNull(target)))
    .returning({ id: directoryAwards.id })
  return won.length > 0
}

/** The opening email, built apart from sending it so a test can read it. */
export function openingEmail(input: {
  siteName: string
  siteUrl: string
  awardTitle: string
  awardSlug: string
  closesText: string
  /** The site's time zone in words, "Eastern Time". */
  zone: string
  listings: { title: string; slug: string; questions: string[] }[]
}): { subject: string; lines: string[]; action: { label: string; url: string } } {
  const first = input.listings[0]!
  const linkFor = (listing: { slug: string }) => `${input.siteUrl}${awardPagePath(input.awardSlug, listing.slug)}`
  return {
    subject: `Voting is open in ${input.awardTitle}`,
    lines: [
      `Readers of ${input.siteName} are voting for their favourites in ${input.awardTitle}, until ${input.closesText} ${input.zone}.`,
      ...input.listings.map(
        (listing) => `${listing.title} is on the ballot for ${listing.questions.join(", ")}. Share this link: ${linkFor(listing)}`
      ),
      "Each link opens the award's page with your place already picked. Your business dashboard has a poster with a QR code to put up, under Promote.",
      "The winner and two finalists in each question get a badge for good.",
    ],
    action: { label: input.listings.length === 1 ? "Open your vote link" : `Open ${first.title}'s vote link`, url: linkFor(first) },
  }
}

/** The results email, built apart from sending it so a test can read it. */
export function resultsEmail(input: {
  siteName: string
  siteUrl: string
  awardTitle: string
  awardSlug: string
  places: { listingTitle: string; place: AwardPlace; label: string }[]
}): { subject: string; lines: string[]; action: { label: string; url: string } } {
  const won = input.places.some((place) => place.place === "winner")
  return {
    subject: won ? `You won in ${input.awardTitle}` : `You are a finalist in ${input.awardTitle}`,
    lines: [
      `Voting in ${input.awardTitle} on ${input.siteName} has closed, and the results are in.`,
      ...input.places.map((place) => `${place.listingTitle}: ${place.label}.`),
      "The badge now shows on your listing's page for good. If your site shows listing badges, your business dashboard has a Winner or Finalist version for your own website, under Promote.",
    ],
    action: { label: "See the results", url: `${input.siteUrl}/awards/${input.awardSlug}` },
  }
}

/**
 * One pass over every published vote still owed an email. Each vote is read
 * in its own site's time zone.
 */
export async function runAwardsPass(
  database: CustomShellDb = db,
  at: Date = now(),
  send: Send = sendDirectoryEmail
): Promise<{ opening: number; results: number }> {
  const awards = await database
    .select({
      award: directoryAwards,
      site: {
        name: customShellWorkspaces.name,
        subdomain: customShellWorkspaces.subdomain,
        customDomain: customShellWorkspaces.customDomain,
      },
    })
    .from(directoryAwards)
    .innerJoin(customShellWorkspaces, eq(customShellWorkspaces.id, directoryAwards.workspaceId))
    .where(
      and(
        eq(directoryAwards.status, "published"),
        or(isNull(directoryAwards.openingMailAt), isNull(directoryAwards.resultsMailAt))
      )
    )

  let opening = 0
  let results = 0
  for (const { award, site } of awards) {
    const siteId = award.workspaceId
    const timeZone = await siteTimeZone(siteId, database)
    const stage = awardStage(award, timeZone, at)
    if (stage === "upcoming") continue
    // While the page is off, the emails wait, so switching it on mid-vote
    // still tells owners.
    if ((await readPageVisibility(siteId, "/awards", database)) === "off") continue
    const siteUrl = directorySiteUrl(site)

    if (stage === "open" && !award.openingMailAt && (await claim(award.id, "openingMailAt", at, database))) {
      opening += await sendOpening(award, { id: siteId, name: site.name, url: siteUrl }, timeZoneLabel(timeZone), database, send)
    }

    if (stage === "closed") {
      // A vote published after it closed, or a pass that slept through it,
      // has nothing left to open.
      if (!award.openingMailAt) await claim(award.id, "openingMailAt", at, database)
      await settleAward(siteId, award.id, database, at)
      if (await claim(award.id, "resultsMailAt", at, database)) {
        results += await sendResults(award, { id: siteId, name: site.name, url: siteUrl }, database, send)
      }
    }
  }
  return { opening, results }
}

type AwardRow = typeof directoryAwards.$inferSelect
type Site = { id: string; name: string; url: string }

/** Who has a listing on one of this award's ballots, by owner, with the questions each listing is on. */
async function openingOwners(award: { id: string }, siteId: string, database: CustomShellDb) {
  const questions = await database
    .select({ title: directoryAwardQuestions.title, categoryId: directoryAwardQuestions.categoryId })
    .from(directoryAwardQuestions)
    .where(and(eq(directoryAwardQuestions.workspaceId, siteId), eq(directoryAwardQuestions.awardId, award.id)))
    .orderBy(directoryAwardQuestions.position)

  // Each listing on any ballot, with the questions it is on.
  const onWhich = new Map<string, string[]>()
  for (const question of questions) {
    if (!question.categoryId) continue
    for (const id of await ballotListingIds(siteId, question.categoryId, database)) {
      onWhich.set(id, [...(onWhich.get(id) ?? []), question.title])
    }
  }
  return { onWhich, owners: byOwner(await ownersOf(siteId, [...onWhich.keys()], database)) }
}

/**
 * How many owners will be emailed that voting is open once these drafts are
 * published, for the question Publish asks. An award whose email has gone, or
 * whose voting is over, tells nobody.
 */
export async function awardOpeningEmails(
  siteId: string,
  ids: string[],
  database: CustomShellDb = db,
  at: Date = now()
): Promise<number> {
  const awards = await database
    .select()
    .from(directoryAwards)
    .where(
      and(
        eq(directoryAwards.workspaceId, siteId),
        inArray(directoryAwards.id, ids),
        eq(directoryAwards.status, "draft"),
        isNull(directoryAwards.openingMailAt)
      )
    )
  const timeZone = await siteTimeZone(siteId, database)
  const emails = new Set<string>()
  for (const award of awards) {
    if (awardStage(award, timeZone, at) === "closed") continue
    for (const email of (await openingOwners(award, siteId, database)).owners.keys()) emails.add(email)
  }
  return emails.size
}

async function sendOpening(
  award: AwardRow,
  site: Site,
  zone: string,
  database: CustomShellDb,
  send: Send
): Promise<number> {
  const { onWhich, owners } = await openingOwners(award, site.id, database)
  let sent = 0
  for (const [email, rows] of owners) {
    const message = openingEmail({
      siteName: site.name,
      siteUrl: site.url,
      awardTitle: award.title,
      awardSlug: award.slug,
      closesText: awardClosesText(award),
      zone,
      listings: rows.map((row) => ({ title: row.listingTitle, slug: row.listingSlug, questions: onWhich.get(row.listingId) ?? [] })),
    })
    try {
      await send({ workspaceId: site.id, to: email, ...message })
      sent += 1
    } catch (error) {
      console.error("Award opening email failed", error)
    }
  }
  return sent
}

async function sendResults(award: AwardRow, site: Site, database: CustomShellDb, send: Send): Promise<number> {
  const places = await database
    .select({
      listingId: directoryAwardPlaces.listingId,
      place: directoryAwardPlaces.place,
      questionTitle: directoryAwardQuestions.title,
    })
    .from(directoryAwardPlaces)
    .innerJoin(directoryAwardQuestions, eq(directoryAwardQuestions.id, directoryAwardPlaces.questionId))
    .where(and(eq(directoryAwardPlaces.workspaceId, site.id), eq(directoryAwardPlaces.awardId, award.id)))
  if (places.length === 0) return 0
  const year = awardYear(award)
  const owners = await ownersOf(site.id, [...new Set(places.map((row) => row.listingId))], database)
  let sent = 0
  for (const [email, rows] of byOwner(owners)) {
    const theirs = rows.flatMap((row) =>
      places
        .filter((place) => place.listingId === row.listingId)
        .map((place) => {
          const kind = place.place as AwardPlace
          return { listingTitle: row.listingTitle, place: kind, label: awardPlaceLabel(kind, place.questionTitle, year) }
        })
    )
    const message = resultsEmail({
      siteName: site.name,
      siteUrl: site.url,
      awardTitle: award.title,
      awardSlug: award.slug,
      places: theirs,
    })
    try {
      await send({ workspaceId: site.id, to: email, ...message })
      sent += 1
    } catch (error) {
      console.error("Award results email failed", error)
    }
  }
  return sent
}

let lastPassAt = 0

/** The background loop's entry: at most one pass a minute per process. */
export async function awardsTick(): Promise<void> {
  const at = now()
  if (at.getTime() - lastPassAt < 60_000) return
  lastPassAt = at.getTime()
  await runAwardsPass(db, at)
}
