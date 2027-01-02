import { and, eq, isNull, sql } from "drizzle-orm"

import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { memberChoices, saveMemberChoices } from "@/server/my-dashboard/choices"
import { newsletterCanSend } from "@/server/newsletter/sign-ups"
import { setContactStatus } from "@/server/people/contacts"
import { isSiteMember, sellsMemberships } from "@/server/promotions/members"
import { listingFollows, memberDealMailStops } from "@/server/promotions/schema"
import { realEstateMailForUser, setSavedChangesMail } from "@/server/real-estate/alerts"
import { customShellContacts, customShellUsers, type CustomShellUser } from "@/server/schema"

/**
 * Every email the site sends a member, each with its switch (task
 * directory/52, Part 8). Each switch changes the very row the email's own stop
 * link changes, so the two never disagree.
 */

export const MEMBER_EMAILS = ["newsletter", "follows", "saved-properties", "member-deals", "automated"] as const
export type MemberEmail = (typeof MEMBER_EMAILS)[number]

export type MemberEmailSwitch = {
  email: MemberEmail
  on: boolean
  /** An address that bounced or complained. It cannot be put back on from here. */
  refused?: true
}

export type MemberEmails = {
  switches: MemberEmailSwitch[]
  /** Real estate alerts, which are changed and deleted one at a time on Saved. */
  alerts: number
}

async function newsletterContact(siteId: string, email: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: customShellContacts.id, status: customShellContacts.status })
    .from(customShellContacts)
    .where(and(eq(customShellContacts.workspaceId, siteId), eq(sql`lower(${customShellContacts.email})`, email)))
    .limit(1)
  return row ?? null
}

/** The emails that could reach this member. One the site could never send them is left out. */
export async function memberEmails(
  siteId: string,
  user: CustomShellUser,
  email: string | null,
  database: CustomShellDb = db
): Promise<MemberEmails> {
  const [canSend, contact, choices, [follow], mail, sells, [stopped], member] = await Promise.all([
    newsletterCanSend(siteId, database),
    email ? newsletterContact(siteId, email, database) : null,
    memberChoices(siteId, user.id, database),
    database
      .select({ id: listingFollows.id })
      .from(listingFollows)
      .where(and(eq(listingFollows.workspaceId, siteId), eq(listingFollows.userId, user.id)))
      .limit(1),
    realEstateMailForUser(user.id, database),
    sellsMemberships(database),
    database
      .select({ userId: memberDealMailStops.userId })
      .from(memberDealMailStops)
      .where(and(eq(memberDealMailStops.workspaceId, siteId), eq(memberDealMailStops.userId, user.id)))
      .limit(1),
    // An admin belongs to no site, so the members' email never goes to one.
    user.siteId ? isSiteMember(siteId, user, new Date(), database) : false,
  ])
  const realEstate = mail.find((site) => site.siteId === siteId)
  const switches: MemberEmailSwitch[] = []
  if (contact || (email && canSend)) {
    const refused = contact?.status === "bounced" || contact?.status === "complained"
    switches.push({ email: "newsletter", on: contact?.status === "subscribed", ...(refused ? { refused: true } : {}) })
  }
  if (follow || !choices.followMail) switches.push({ email: "follows", on: choices.followMail })
  if (realEstate) switches.push({ email: "saved-properties", on: realEstate.savedChanges })
  if (member && sells) switches.push({ email: "member-deals", on: !stopped })
  switches.push({ email: "automated", on: user.automatedMailOffAt === null })
  return { switches, alerts: realEstate?.alerts.length ?? 0 }
}

/**
 * Switches one of them. Turning the newsletter on is not done here: it needs
 * the click in an email that signing up needs, so the endpoint sends that.
 */
export async function setMemberEmail(
  siteId: string,
  user: Pick<CustomShellUser, "id">,
  email: string | null,
  change: { email: MemberEmail; on: boolean },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  switch (change.email) {
    case "newsletter": {
      if (change.on) throw new Error("The newsletter starts from the link in an email.")
      const contact = email ? await newsletterContact(siteId, email, database) : null
      if (contact?.status === "subscribed") await setContactStatus(siteId, [contact.id], "unsubscribed", database)
      return
    }
    case "follows":
      return saveMemberChoices(siteId, user.id, { followMail: change.on }, database, at)
    case "saved-properties":
      return setSavedChangesMail(siteId, user.id, change.on, database, at)
    case "member-deals":
      if (change.on) {
        await database
          .delete(memberDealMailStops)
          .where(and(eq(memberDealMailStops.workspaceId, siteId), eq(memberDealMailStops.userId, user.id)))
      } else {
        await database.insert(memberDealMailStops).values({ workspaceId: siteId, userId: user.id, createdAt: at }).onConflictDoNothing()
      }
      return
    case "automated":
      await database
        .update(customShellUsers)
        .set({ automatedMailOffAt: change.on ? null : at })
        .where(and(eq(customShellUsers.id, user.id), change.on ? undefined : isNull(customShellUsers.automatedMailOffAt)))
  }
}
