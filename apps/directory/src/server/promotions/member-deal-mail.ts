import { createHmac, timingSafeEqual } from "node:crypto"
import { and, asc, eq, gt, inArray, isNotNull, isNull, notExists } from "drizzle-orm"

import { wallClockAt } from "@/lib/events/event-time"
import { dealDaysText } from "@/lib/promotions/deal-days"
import { shownHeadline } from "@/lib/promotions/deal-headline"
import { now } from "@/server/auth/security"
import { activeSubscriptionCondition } from "@/server/billing/entitlements"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { siteTimeZone } from "@/server/directory/settings"
import { directorySiteUrl } from "@/server/directory/site-url"
import { plainLinkPage } from "@/server/directory/plain-page"
import { linkSigningKey } from "@/server/promotions/follows"
import {
  dealsForMembers,
  type DealForMembers,
} from "@/server/promotions/public"
import { memberDealMailStops, sitePromotions } from "@/server/promotions/schema"
import {
  customShellSubscriptions,
  customShellUsers,
  customShellWorkspaces,
} from "@/server/schema"

/**
 * The email a site's paying members get when it publishes members-only deals
 * (directory task 50, Part 3).
 *
 * **At most one email per site per day, naming every new members-only deal**,
 * the same two rules as a follower's email (`follow-mail.ts`):
 *
 * - **It waits for an hour of quiet.** It goes once the newest unsent
 *   members-only deal is an hour old, so deals posted in one sitting land in
 *   one email.
 * - **One a day.** Once the site's members have had one today, by the site's
 *   own calendar, anything newer waits for tomorrow's.
 *
 * Who gets it: every account on this site (an account belongs to one site,
 * Part 1) with a confirmed email and a live paid plan, less anyone who tapped
 * the stop link. Admins have no site, so they are never on the list.
 *
 * Each deal is stamped (`members_mailed_at`) before the email goes, so two
 * passes never send it twice. A send that fails for one member is logged and
 * not tried again: trying again would send everyone else a second copy.
 */

/** How long a site must be quiet before its members are told. */
export const MEMBER_DEAL_MAIL_QUIET_MS = 60 * 60 * 1000

/** How many members are read at once; a pass pages through all of them. */
const MEMBERS_PER_PAGE = 500

type Send = typeof sendDirectoryEmail

/** What the email says, built apart from sending it so a test can read it. */
export function memberDealsEmail(input: {
  siteName: string
  siteUrl: string
  deals: DealForMembers[]
}): { subject: string; lines: string[]; action: { label: string; url: string } } {
  const { siteName, siteUrl, deals } = input
  const first = deals[0]!
  const dealUrl = (deal: DealForMembers) => `${siteUrl}/deals/${deal.slug}`
  return {
    subject:
      deals.length === 1
        ? `New members-only deal at ${first.listingTitle}: ${shownHeadline(first.headline)}`
        : `${deals.length} new members-only deals on ${siteName}`,
    lines: [
      `${siteName} has ${deals.length === 1 ? "a new deal" : `${deals.length} new deals`} for members.`,
      ...deals.map(
        (deal) =>
          `${shownHeadline(deal.headline)} at ${deal.listingTitle}: ${deal.title}. ${dealDaysText(deal)}. ${dealUrl(deal)}`
      ),
      `You get this because you are a paying member of ${siteName}. It is one email a day at most.`,
    ],
    action:
      deals.length === 1
        ? { label: "See the deal", url: dealUrl(first) }
        : { label: "See the deals", url: `${siteUrl}/deals?on=members` },
  }
}

/** One pass over every site with members-only deals not yet emailed. */
export async function runMemberDealMailPass(
  database: CustomShellDb = db,
  at: Date = now(),
  send: Send = sendDirectoryEmail
): Promise<{ sent: number }> {
  // The partial index on unmailed members-only deals keeps this one small read.
  const sites = await database
    .selectDistinct({ id: sitePromotions.workspaceId })
    .from(sitePromotions)
    .where(
      and(
        eq(sitePromotions.membersOnly, true),
        isNull(sitePromotions.membersMailedAt),
        isNotNull(sitePromotions.publishedAt)
      )
    )
  let sent = 0
  for (const site of sites) {
    try {
      sent += await mailOneSite(site.id, database, at, send)
    } catch (error) {
      console.error("Members' deal email failed", error)
    }
  }
  return { sent }
}

async function mailOneSite(
  siteId: string,
  database: CustomShellDb,
  at: Date,
  send: Send
): Promise<number> {
  if ((await readPageVisibility(siteId, "/deals", database)) === "off") {
    return 0
  }
  const timeZone = await siteTimeZone(siteId, database)
  const clock = wallClockAt(timeZone, at)
  const today = clock.slice(0, 10)

  const { deals, lastMailedAt } = await dealsForMembers(siteId, clock, database)
  if (deals.length === 0) return 0
  // One a day, by the site's calendar.
  if (lastMailedAt && wallClockAt(timeZone, lastMailedAt).slice(0, 10) === today) {
    return 0
  }
  // Still posting: wait for an hour of quiet so it is one email.
  const newest = deals[deals.length - 1]!.publishedAt
  if (at.getTime() - newest.getTime() < MEMBER_DEAL_MAIL_QUIET_MS) return 0

  // The stamp is the claim: a second pass finds these deals taken.
  const claimed = await database
    .update(sitePromotions)
    .set({ membersMailedAt: at })
    .where(
      and(
        inArray(
          sitePromotions.id,
          deals.map((deal) => deal.id)
        ),
        isNull(sitePromotions.membersMailedAt)
      )
    )
    .returning({ id: sitePromotions.id })
  const claimedIds = new Set(claimed.map((row) => row.id))
  const told = deals.filter((deal) => claimedIds.has(deal.id))
  if (told.length === 0) return 0

  const [site] = await database
    .select({
      name: customShellWorkspaces.name,
      subdomain: customShellWorkspaces.subdomain,
      customDomain: customShellWorkspaces.customDomain,
    })
    .from(customShellWorkspaces)
    .where(eq(customShellWorkspaces.id, siteId))
    .limit(1)
  if (!site) return 0
  const siteUrl = directorySiteUrl(site)
  const email = memberDealsEmail({ siteName: site.name, siteUrl, deals: told })

  let sent = 0
  let afterId = ""
  for (;;) {
    const members = await siteMembersToMail(siteId, afterId, at, database)
    if (members.length === 0) break
    afterId = members[members.length - 1]!.id
    for (const member of members) {
      try {
        await send(
          {
            workspaceId: siteId,
            to: member.email,
            ...email,
            unsubscribeUrl: buildMemberDealStopUrl(siteUrl, siteId, member.id),
            unsubscribeLabel: "Stop emails about members-only deals",
          },
          database
        )
        sent += 1
      } catch (error) {
        console.error("Members' deal email failed for one member", error)
      }
    }
    if (members.length < MEMBERS_PER_PAGE) break
  }
  return sent
}

/** A page of this site's paying members who still want the email, in id order. */
async function siteMembersToMail(
  siteId: string,
  afterId: string,
  at: Date,
  database: CustomShellDb
) {
  return database
    .select({ id: customShellUsers.id, email: customShellUsers.email })
    .from(customShellUsers)
    .innerJoin(
      customShellSubscriptions,
      eq(customShellSubscriptions.userId, customShellUsers.id)
    )
    .where(
      and(
        eq(customShellUsers.siteId, siteId),
        gt(customShellUsers.id, afterId),
        eq(customShellUsers.status, "active"),
        isNull(customShellUsers.deletedAt),
        isNotNull(customShellUsers.emailVerifiedAt),
        activeSubscriptionCondition(at),
        notExists(
          database
            .select({ one: memberDealMailStops.userId })
            .from(memberDealMailStops)
            .where(
              and(
                eq(memberDealMailStops.workspaceId, siteId),
                eq(memberDealMailStops.userId, customShellUsers.id)
              )
            )
        )
      )
    )
    .orderBy(asc(customShellUsers.id))
    .limit(MEMBERS_PER_PAGE)
}

/** The last time this process ran a pass, so the 15-second loop asks once a minute. */
let lastPassAt = 0

/** The background loop's entry: at most one pass a minute per process. */
export async function memberDealMailTick(): Promise<void> {
  const at = now()
  if (at.getTime() - lastPassAt < 60_000) return
  lastPassAt = at.getTime()
  await runMemberDealMailPass(db, at)
}

// ---------------------------------------------------------------------------
// The one-tap stop link in every members' deal email.

/**
 * A signature over the site and the account. Without it, anybody who worked
 * out the link could stop anybody else's emails by guessing ids.
 */
function stopToken(siteId: string, userId: string) {
  return createHmac("sha256", linkSigningKey())
    .update(`member-deal-mail-stop:${siteId}:${userId}`, "utf8")
    .digest("hex")
    .slice(0, 32)
}

function verifyStopToken(siteId: string, userId: string, token: string) {
  const expected = Buffer.from(stopToken(siteId, userId), "utf8")
  const provided = Buffer.from(token, "utf8")
  return (
    expected.length === provided.length && timingSafeEqual(expected, provided)
  )
}

/** The link at the foot of a members' deal email, on the site it is from. */
export function buildMemberDealStopUrl(
  siteUrl: string,
  siteId: string,
  userId: string
) {
  const params = new URLSearchParams({
    s: siteId,
    u: userId,
    t: stopToken(siteId, userId),
  })
  return `${siteUrl}/api/member-deal-mail-stop?${params.toString()}`
}

/**
 * Stops one member's emails about this site's members-only deals, from the
 * link in one. No sign-in and no origin check: the signature is the proof the
 * link was one we sent, and it only ever stops the one member on the one site.
 * GET is somebody tapping it; POST is an inbox's own Unsubscribe button.
 */
export async function handleMemberDealStopLink(
  request: Request,
  database: CustomShellDb = db
): Promise<Response> {
  const url = new URL(request.url)
  const siteId = url.searchParams.get("s") ?? ""
  const userId = url.searchParams.get("u") ?? ""
  const token = url.searchParams.get("t") ?? ""
  if (
    !siteId ||
    !userId ||
    siteId.length > 36 ||
    userId.length > 36 ||
    !token ||
    !verifyStopToken(siteId, userId, token)
  ) {
    return plainLinkPage(
      "That link did not work",
      "This link is not one we recognise. Try the link in the most recent email.",
      400
    )
  }
  // An account or site that is gone already gets no email, so it gets the
  // same page: whoever tapped wants the emails to stop, and they have.
  const [account] = await database
    .select({ id: customShellUsers.id })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, userId))
    .limit(1)
  const [site] = await database
    .select({ id: customShellWorkspaces.id })
    .from(customShellWorkspaces)
    .where(eq(customShellWorkspaces.id, siteId))
    .limit(1)
  if (account && site) {
    await database
      .insert(memberDealMailStops)
      .values({ workspaceId: siteId, userId, createdAt: now() })
      .onConflictDoNothing()
  }
  return plainLinkPage(
    "Emails stopped",
    "You will not get any more emails about members-only deals from this site. The deals stay open to you on the site.",
    200
  )
}
