import { and, asc, eq } from "drizzle-orm"

import { personName } from "@/lib/directory-people/person-fields"
import type { PageWords } from "@/lib/directory/page-words"
import { wallClockAt } from "@/lib/events/event-time"
import { MEMBER_ENTRIES, type MemberEntry } from "@/lib/my-dashboard/entries"
import { codeToUse } from "@/lib/my-dashboard/needs-you"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople, directoryPersonClaims } from "@/server/directory-people/schema"
import { directoryClaims, directoryListings } from "@/server/directory/schema"
import { readTypedPageWords, siteTimeZone } from "@/server/directory/settings"
import { siteTakesSignUps } from "@/server/events/public"
import { mySignUps } from "@/server/events/sign-ups"
import { jobApplications, siteJobs } from "@/server/jobs/schema"
import { hasHelpPage } from "@/server/my-dashboard/help"
import { hasSentIn } from "@/server/my-dashboard/sent-in"
import { mySentMessages } from "@/server/my-dashboard/sent-messages"
import { myDealCodes } from "@/server/promotions/claims"
import { siteHasDeals } from "@/server/promotions/public"
import { realEstateEnquiries, realEstateViewingBookings, siteRealEstate } from "@/server/real-estate/schema"
import { bookedBy } from "@/server/real-estate/viewings"
import type { CustomShellUser } from "@/server/schema"

import { confirmedEmail, dashboardSiteId } from "./who"

/** What somebody looks after on their site: the names the business dashboard goes by. */
export type MyBusiness = {
  /** The first listing by name, or the person whose page it is. */
  name: string
  listings: number
}

/** What the member dashboard's left list and heading need, and nothing its pages load. */
export type MyFrame = {
  entries: MemberEntry[]
  business: MyBusiness | null
  /** How many deal codes are still to be used, the number beside Deal codes. */
  codesToUse: number
  /** What the admin typed for the heading, empty where nothing was. */
  words: PageWords
}

/** Null for a member who looks after nothing on this site. */
export async function businessOf(userId: string, siteId: string, database: CustomShellDb = db): Promise<MyBusiness | null> {
  const [listings, people] = await Promise.all([
    database
      .select({ title: directoryListings.title })
      .from(directoryClaims)
      .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
      .where(and(eq(directoryClaims.userId, userId), eq(directoryClaims.workspaceId, siteId), eq(directoryClaims.status, "approved")))
      .orderBy(asc(directoryListings.title)),
    database
      .select({ firstName: directoryPeople.firstName, lastName: directoryPeople.lastName })
      .from(directoryPersonClaims)
      .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
      .where(
        and(
          eq(directoryPersonClaims.userId, userId),
          eq(directoryPersonClaims.workspaceId, siteId),
          eq(directoryPersonClaims.status, "approved")
        )
      )
      .orderBy(asc(directoryPeople.lastName), asc(directoryPeople.id))
      .limit(1),
  ])
  if (listings[0]) return { name: listings[0].title, listings: listings.length }
  return people[0] ? { name: personName(people[0]), listings: 0 } : null
}

/**
 * An entry is there once the site has what it is about: its page is on and
 * holds something. One this member already has something in keeps its entry
 * when the page is switched off later, so nothing of theirs is lost.
 */
export async function myFrame(
  user: Pick<CustomShellUser, "id" | "siteId" | "email" | "emailVerifiedAt">,
  database: CustomShellDb = db
): Promise<MyFrame> {
  const siteId = await dashboardSiteId(user)
  if (!siteId) return { entries: ["overview", "saved", "profile"], business: null, codesToUse: 0, words: { title: "", intro: "" } }
  const email = confirmedEmail(user)
  const now = wallClockAt(await siteTimeZone(siteId, database), new Date())
  const has = async (rows: PromiseLike<unknown[]>) => (await rows).length > 0
  const on = async (page: "/add-listing" | "/jobs" | "/real-estate") => (await readPageVisibility(siteId, page, database)) !== "off"
  const byEmail = (ask: (email: string) => Promise<boolean>) => (email ? ask(email) : Promise.resolve(false))

  const [business, enquiries, applications, mine, hasDeals, events, sent, help, words] = await Promise.all([
    businessOf(user.id, siteId, database),
    anyOf([
      has(
        database
          .select({ id: realEstateEnquiries.id })
          .from(realEstateEnquiries)
          .where(and(eq(realEstateEnquiries.workspaceId, siteId), eq(realEstateEnquiries.userId, user.id)))
          .limit(1)
      ),
      has(
        database
          .select({ id: realEstateViewingBookings.id })
          .from(realEstateViewingBookings)
          .where(and(eq(realEstateViewingBookings.workspaceId, siteId), bookedBy(user.id, email)))
          .limit(1)
      ),
      byEmail((address) => has(mySentMessages(siteId, address, database))),
      allOf([
        has(database.select({ id: siteRealEstate.id }).from(siteRealEstate).where(eq(siteRealEstate.workspaceId, siteId)).limit(1)),
        on("/real-estate"),
      ]),
    ]),
    anyOf([
      has(
        database
          .select({ id: jobApplications.id })
          .from(jobApplications)
          .where(and(eq(jobApplications.workspaceId, siteId), eq(jobApplications.userId, user.id)))
          .limit(1)
      ),
      allOf([has(database.select({ id: siteJobs.id }).from(siteJobs).where(eq(siteJobs.workspaceId, siteId)).limit(1)), on("/jobs")]),
    ]),
    email ? myDealCodes(siteId, email, new Date(), database) : [],
    siteHasDeals(siteId, now, database),
    anyOf([
      byEmail(async (address) => has(mySignUps(siteId, address, await siteTimeZone(siteId, database), new Date(), database))),
      siteTakesSignUps(siteId, now, database),
    ]),
    anyOf([
      byEmail((address) => hasSentIn(siteId, address, database)),
      // Anybody can send a listing in while that form is on.
      on("/add-listing"),
    ]),
    hasHelpPage(siteId, database),
    readTypedPageWords(siteId, database),
  ])
  const shown: Partial<Record<MemberEntry, boolean>> = { enquiries, applications, codes: hasDeals || mine.length > 0, events, sent, help }
  return {
    entries: MEMBER_ENTRIES.filter((entry) => shown[entry] !== false),
    business,
    codesToUse: mine.filter(codeToUse).length,
    words: words.my,
  }
}

const anyOf = async (asked: Promise<boolean>[]) => (await Promise.all(asked)).some(Boolean)
const allOf = async (asked: Promise<boolean>[]) => (await Promise.all(asked)).every(Boolean)
