import { wallClockAt } from "@/lib/events/event-time"
import { memberComingUp, type ComingUp } from "@/lib/my-dashboard/coming-up"
import type { MemberNeed } from "@/lib/my-dashboard/needs-you"
import { db, type CustomShellDb } from "@/server/db"
import { siteTimeZone } from "@/server/directory/settings"
import { mySignUps, type MySignUp } from "@/server/events/sign-ups"
import { siteForJobs } from "@/server/jobs/site"
import { memberNeeds } from "@/server/my-dashboard/needs-you"
import { onAtSavedPlaces, type OnAtSaved } from "@/server/my-dashboard/saved-places"
import { myClaims, mySentIn, type MyClaim, type SentIn } from "@/server/my-dashboard/sent-in"
import { myDealCodes, type MyDealCode } from "@/server/promotions/claims"
import { listedDealsAt, type ListedDeal } from "@/server/promotions/deal-view"
import { myFollows } from "@/server/promotions/follows"
import { isSiteMember, sellsMemberships } from "@/server/promotions/members"
import { dealsAccessFor, readNewestDeals } from "@/server/promotions/public"
import { myViewings } from "@/server/real-estate/viewings"
import type { CustomShellUser } from "@/server/schema"

import { confirmedEmail, dashboardSiteId } from "./who"

/** How many members-only deals Overview names. */
const MEMBER_DEALS = 4

export type MyOverview = {
  needs: MemberNeed[]
  comingUp: ComingUp[]
  codes: MyDealCode[]
  signUps: MySignUp[]
  sentIn: SentIn[]
  claims: MyClaim[]
  onAt: OnAtSaved
  /** Null where the site sells no plan or has no members-only deal on. */
  memberDeals: { deals: ListedDeal[]; member: boolean } | null
  /** How many places they follow. Overview asks only whether there are any. */
  follows: number
}

const NOTHING: MyOverview = {
  needs: [],
  comingUp: [],
  codes: [],
  signUps: [],
  sentIn: [],
  claims: [],
  onAt: { events: [], deals: [] },
  memberDeals: null,
  follows: 0,
}

/** What the member's Overview adds to the pages it sums up (task directory/52, Parts 11, 13, 17 and 31). */
export async function myOverview(user: CustomShellUser, database: CustomShellDb = db, at: Date = new Date()): Promise<MyOverview> {
  const siteId = await dashboardSiteId(user)
  if (!siteId) return NOTHING
  const email = confirmedEmail(user)
  const zone = await siteTimeZone(siteId, database)
  const now = wallClockAt(zone, at)
  const [codes, signUps, sentIn, claims, onAt, memberDeals, follows, viewings] = await Promise.all([
    email ? myDealCodes(siteId, email, at, database) : [],
    email ? mySignUps(siteId, email, zone, at, database) : [],
    email ? mySentIn(siteId, email, database) : [],
    myClaims(siteId, user.id, database, at),
    onAtSavedPlaces(siteId, user.id, database, at),
    dealsForThisMember(siteId, user, now, at, database),
    myFollows(siteId, user.id, now, database),
    myViewings(siteId, user.id, email, database, at),
  ])
  const today = now.slice(0, 10)
  const needs = memberNeeds({ signUps, codes, sentIn, claims }, today)
  return {
    needs,
    comingUp: memberComingUp({ signUps, codes, viewings }, needs, today),
    codes,
    signUps,
    sentIn,
    claims,
    onAt,
    memberDeals,
    follows: follows.length,
  }
}

async function dealsForThisMember(siteId: string, user: CustomShellUser, now: string, at: Date, database: CustomShellDb) {
  if (!(await sellsMemberships(database)) || !(await dealsAccessFor(siteId, () => Promise.resolve(true), database))) return null
  const [deals, member] = await Promise.all([
    siteForJobs(siteId, database).then((site) => readNewestDeals(site, now, { limit: MEMBER_DEALS, membersOnly: true }, database)),
    isSiteMember(siteId, user, at, database),
  ])
  return deals.length ? { deals: listedDealsAt(deals, now), member } : null
}
