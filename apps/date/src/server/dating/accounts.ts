import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm"

import { appGoneWords, appName, CHAT_APPS, DATING_APP_WORDS, DATING_APPS, isChatApp, type AnyApp, type ChatApp, type DatingApp } from "@/lib/dating/options"
import { phoneDay } from "@/lib/dating/phone-clock"
import { DEFAULT_DATING_RULES } from "@/lib/dating/settings"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { cancelPhoneActions } from "@/server/phone/link"
import { datePhones } from "@/server/phone/schema"
import { appHasWalk, cancelAppWalks, queueWalk } from "@/server/tinder/jobs"
import { swipeLimits } from "@/server/tinder/limits"
import { dateChats, dateMatches, dateMessages, dateOwnProfiles, dateProfiles } from "@/server/tinder/schema"
import { NO_DRAFT } from "@/server/tinder/store"

import { deleteUnusedPictures } from "./forget-photos"
import { everythingPaused, memberIsOwner, type DatingMember } from "./members"
import { dateAccounts, dateButtons, dateMembers, dateSettings } from "./schema"
import { readDatingRules, readMemberSettings } from "./settings"
import { endLoop } from "./stops"
import { appZone, memberZone } from "./zone"

/**
 * The apps a member set up: at most one account per app (Tyler, 23 Dec 2026:
 * "One account per app"), all of them on one dashboard. The left panel's ⋮ adds
 * one, pauses it and deletes it. A server function that acts on an app is
 * told which, and finds the member's own account for it here (`ownApp`).
 */

export type AppAccount = typeof dateAccounts.$inferSelect

/** An app the member swipes on. */
export type DatingAccount = AppAccount & { app: DatingApp }

/** A chat app leads move to (task "features/12"): the same row, and never swiped on. */
export type ChatAccount = AppAccount & { app: ChatApp }

export function isChatAccount(account: AppAccount): account is ChatAccount {
  return isChatApp(account.app)
}

export function isDatingAccount(account: AppAccount): account is DatingAccount {
  return !isChatApp(account.app)
}

async function accountsOn<A extends AppAccount>(member: DatingMember, apps: readonly A["app"][], db: CustomShellDb): Promise<A[]> {
  const rows = await db
    .select()
    .from(dateAccounts)
    .where(and(memberIsOwner(dateAccounts, member), inArray(dateAccounts.app, apps)))
    .orderBy(asc(dateAccounts.createdAt), asc(dateAccounts.id))
  return rows as A[]
}

/** The member's dating apps on this site, the one set up first at the front. */
export async function listAccounts(member: DatingMember, db: CustomShellDb = defaultDb): Promise<DatingAccount[]> {
  return accountsOn<DatingAccount>(member, DATING_APPS, db)
}

/** The member's chat apps on this site, the one set up first at the front. */
export async function listChatAccounts(member: DatingMember, db: CustomShellDb = defaultDb): Promise<ChatAccount[]> {
  return accountsOn<ChatAccount>(member, CHAT_APPS, db)
}

/** The chat apps a lead can be written to on now, in the member's order: tested, with a phone, and neither paused nor stopped (part 6 of "features/12"). */
export async function readyChatApps(member: DatingMember, db: CustomShellDb = defaultDb): Promise<ChatAccount[]> {
  const [accounts, { chatAppOrder }] = await Promise.all([listChatAccounts(member, db), readMemberSettings(member, db)])
  return accounts
    .filter((account) => account.testedAt && account.phoneId && !account.pausedAt && !account.stoppedReason)
    .sort((a, b) => chatAppOrder.indexOf(a.app) - chatAppOrder.indexOf(b.app))
}

/** The member's own account for an app on this site, or a refusal. Another member's is never looked at. */
export async function ownApp<App extends AnyApp>(member: DatingMember, app: App, db: CustomShellDb = defaultDb): Promise<AppAccount & { app: App }> {
  const [account] = await db
    .select()
    .from(dateAccounts)
    .where(and(eq(dateAccounts.app, app), memberIsOwner(dateAccounts, member)))
    .limit(1)
  if (!account) throw new Error(appGoneWords(app))
  return account as AppAccount & { app: App }
}

/**
 * Add an app: only one not set up yet, and Hinge not until its walks are
 * built. Its Rules start as a copy of the app set up first, held to Facebook
 * Dating's own pace; everything under You is the member's already. The
 * database refuses a second account for an app too, so two clicks at once
 * make one.
 */
export async function addApp(member: DatingMember, app: DatingApp, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<DatingAccount> {
  const { name, ready } = DATING_APP_WORDS[app]
  if (!ready) throw new Error(`${name} isn't ready yet. Date runs Tinder and Facebook Dating for now.`)
  const [first] = await listAccounts(member, db)
  return db.transaction(async (tx) => {
    const [account] = await tx
      .insert(dateAccounts)
      .values({ id: uuid(), userId: member.userId, workspaceId: member.workspaceId, app, name, createdAt: now, updatedAt: now })
      .onConflictDoNothing({ target: [dateAccounts.userId, dateAccounts.workspaceId, dateAccounts.app] })
      .returning()
    if (!account) throw new Error(`${name} is set up already. Date runs one account per app.`)
    const start = first ? await readDatingRules(first.id, tx) : DEFAULT_DATING_RULES
    // Facebook Dating starts at its own pace, 50 a day and 20 an hour (task "facebook/01", part 4), the first app or not.
    const limits = swipeLimits(app, start)
    // Written straight, not through the Rules' check: the new app has no phone yet, so its hours can clash with nobody.
    await tx
      .insert(dateSettings)
      .values({ accountId: account.id, userId: account.userId, workspaceId: account.workspaceId, values: { ...start, swipesPerDay: limits.perDay, swipesPerHour: limits.perHour }, updatedAt: now })
    return account as DatingAccount
  })
}

/**
 * On Facebook Dating a pause also turns on Dating's own break, so nobody sees
 * the member there while Date isn't answering, and the resume turns it off
 * (part 22 of "facebook/01", Tyler's "Yes, both ways"). The phone reads the
 * switch back; a break it could not set shows as a failed walk in the Phone
 * panel.
 */
async function setAppBreak(account: AppAccount, on: boolean, db: CustomShellDb, now: Date): Promise<void> {
  if (!account.phoneId || !appHasWalk(account.app, "set-break")) return
  try {
    await queueWalk({ userId: account.userId, accountId: account.id, phoneId: account.phoneId, kind: "set-break", input: { on }, askedBy: "member" }, db, now)
  } catch (error) {
    // Paused all the same on Date's side: Phone and profile shows the break as not set.
    console.error(`Facebook Dating's break could not be put on phone ${account.phoneId}'s list`, error)
  }
}

/** A pause ends the app's loop, for good if it was only out of likes, and calls off what waits on its phone. */
async function stopForPause(account: AppAccount, why: string, db: CustomShellDb, now: Date): Promise<void> {
  await endLoop(account, why, db, now)
  await db.update(dateAccounts).set({ stopWhy: why, stopWhyAt: now, swipingAtStop: false, updatedAt: now }).where(eq(dateAccounts.id, account.id))
  if (account.phoneId) await cancelAppWalks(account.id, `${why} Nothing was done.`, db, now)
}

/** The day a pause ends by itself, checked against the phone's clock. "" is until Resume. */
function pauseEnd(paused: boolean, until: string, timeZone: string, now: Date): string {
  if (!paused || !until) return ""
  if (until <= phoneDay(timeZone, now)) throw new Error("A pause ends at 12:00 AM on the day you pick, so pick tomorrow or later.")
  return until
}

/**
 * Pause on an app's row stops its swiping, replies and AI calls until Resume,
 * or until 00:00 on the phone's clock on the day picked: the background pass
 * skips it, its loop stops, and its walks waiting on the
 * phone are called off. Resume starts nothing by itself; the schedule or
 * Start swiping does.
 */
export async function setAppPaused(account: AppAccount, paused: boolean, db: CustomShellDb = defaultDb, now: Date = new Date(), until = ""): Promise<void> {
  const pausedUntil = pauseEnd(paused, until, await appZone(account, db), now)
  await db
    .update(dateAccounts)
    .set({ pausedAt: paused ? now : null, pausedUntil, updatedAt: now })
    .where(eq(dateAccounts.id, account.id))
  if (paused) await stopForPause(account, `${appName(account.app)} was paused.`, db, now)
  // Resumed while everything is paused, the app is still paused, and so is its break.
  if (paused || !(await everythingPaused(account, db)).at) await setAppBreak(account, paused, db, now)
}

/**
 * Pause everything stops every app until Resume everything. It is a switch of
 * its own beside each app's pause (Tyler, 23 Dec 2026: "Each app, and
 * everything"), so resuming everything leaves an app that was paused by
 * itself still paused.
 */
export async function setEverythingPaused(member: DatingMember, paused: boolean, db: CustomShellDb = defaultDb, now: Date = new Date(), until = ""): Promise<void> {
  const pausedAt = paused ? now : null
  const pausedUntil = pauseEnd(paused, until, await memberZone(member, db), now)
  await db
    .insert(dateMembers)
    .values({ userId: member.userId, workspaceId: member.workspaceId, pausedAt, pausedUntil, updatedAt: now })
    .onConflictDoUpdate({ target: [dateMembers.userId, dateMembers.workspaceId], set: { pausedAt, pausedUntil, updatedAt: now } })
  // The chat apps too: Pause everything is the one switch that stops a lead who moved to WhatsApp.
  for (const account of [...(await listAccounts(member, db)), ...(await listChatAccounts(member, db))]) {
    if (paused) await stopForPause(account, "Everything was paused.", db, now)
    if (!account.pausedAt) await setAppBreak(account, paused, db, now)
  }
}

/**
 * Ends every pause whose day has come, the same way Resume does, so Facebook
 * Dating's own break goes off with it and nothing starts from it. Pause
 * everything goes first, so an app whose own pause ends the same day has its
 * break turned off too.
 */
export async function endDuePauses(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const [members, apps] = await Promise.all([
    db.select().from(dateMembers).where(and(isNotNull(dateMembers.pausedAt), ne(dateMembers.pausedUntil, ""))),
    db.select().from(dateAccounts).where(and(isNotNull(dateAccounts.pausedAt), ne(dateAccounts.pausedUntil, ""))),
  ])
  for (const member of members) {
    if (phoneDay(await memberZone(member, db), now) >= member.pausedUntil) await setEverythingPaused(member, false, db, now)
  }
  for (const app of apps) {
    if (phoneDay(await appZone(app, db), now) >= app.pausedUntil) await setAppPaused(app, false, db, now)
  }
}

/** A lead with a chat in a chat app, who outlives the dating app they came from. For a query on `date_matches`. */
const hasChatApp = sql`exists (select 1 from ${dateChats} where ${dateChats.matchId} = ${dateMatches.id})`

/** What Delete takes with it, for the confirm's words, and how many leads stay because they moved to a chat app. */
export async function accountCounts(accountId: string, db: CustomShellDb = defaultDb): Promise<{ leads: number; chats: number; staying: number }> {
  const [[cards], [chats]] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(dateProfiles).where(eq(dateProfiles.accountId, accountId)),
    db
      .select({
        count: sql<number>`(count(*) filter (where not ${hasChatApp}))::int`,
        cardless: sql<number>`(count(*) filter (where ${dateMatches.profileId} is null and not ${hasChatApp}))::int`,
        staying: sql<number>`(count(*) filter (where ${hasChatApp}))::int`,
        cardsStaying: sql<number>`(count(distinct ${dateMatches.profileId}) filter (where ${hasChatApp}))::int`,
      })
      .from(dateMatches)
      .where(eq(dateMatches.accountId, accountId)),
  ])
  return { leads: cards.count - chats.cardsStaying + chats.cardless, chats: chats.count, staying: chats.staying }
}

/**
 * The leads who moved to a chat app stay when their dating app is deleted
 * (part 2 of "features/12"): they and their card go to the chat app's own
 * account, with the app they came from kept as a word. A draft that was to go
 * out on the deleted app has nowhere to go, so it is dropped, and a message
 * that waited there says it was not sent, or the AI would wait for it for ever.
 */
async function keepMovedLeads(account: DatingAccount, tx: CustomShellDb, now: Date): Promise<void> {
  const moved = await tx
    .selectDistinctOn([dateMatches.id], { id: dateMatches.id, profileId: dateMatches.profileId, to: dateChats.accountId, phoneId: dateAccounts.phoneId, draftChatId: dateMatches.draftChatId })
    .from(dateMatches)
    .innerJoin(dateChats, eq(dateChats.matchId, dateMatches.id))
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateChats.accountId))
    .where(eq(dateMatches.accountId, account.id))
    .orderBy(dateMatches.id, desc(dateChats.startedAt))
  for (const lead of moved) {
    const here = { accountId: lead.to, phoneId: lead.phoneId, fromApp: account.app, updatedAt: now }
    await tx
      .update(dateMatches)
      .set({ ...here, ...(lead.draftChatId ? {} : NO_DRAFT), unreadCount: 0, needsRead: false })
      .where(eq(dateMatches.id, lead.id))
    if (lead.profileId) await tx.update(dateProfiles).set(here).where(eq(dateProfiles.id, lead.profileId))
    await tx
      .update(dateMessages)
      .set({ status: "failed", error: `${appName(account.app)} was deleted before it went.`, heldAt: null })
      .where(and(eq(dateMessages.matchId, lead.id), isNull(dateMessages.chatId), inArray(dateMessages.status, ["later", "sending"])))
  }
}

/**
 * Delete, after the confirm: the app goes with its cards, chats, messages,
 * walks, own profile and Rules (the database cascades them), and the pictures
 * nothing else of the member's still shows. A person joined across two apps
 * keeps the other app's half, and a lead who moved to a chat app stays
 * whole (`keepMovedLeads`). Its phone is unpaired and forgotten, so it can
 * be paired again, unless another app still runs on it. What is the member's
 * own stays: You, the cap, the left page, saved views and Google Calendar.
 */
export async function deleteApp(account: DatingAccount, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  // Read before the leads who stay are moved off it: a picture one of them still shows is kept further down.
  const [cards, chats, sent, own, buttons] = await Promise.all([
    db.select({ photoIds: dateProfiles.photoIds, instagramPhotoIds: dateProfiles.instagramPhotoIds }).from(dateProfiles).where(eq(dateProfiles.accountId, account.id)),
    db.select({ photoId: dateMatches.photoId }).from(dateMatches).where(eq(dateMatches.accountId, account.id)),
    db.select({ photoId: dateMessages.photoId }).from(dateMessages).innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId)).where(and(eq(dateMatches.accountId, account.id), isNotNull(dateMessages.photoId))),
    db.select({ photoIds: dateOwnProfiles.photoIds }).from(dateOwnProfiles).where(eq(dateOwnProfiles.accountId, account.id)),
    db.select({ pictureId: dateButtons.pictureId }).from(dateButtons).where(eq(dateButtons.accountId, account.id)),
  ])
  // The pictures of the stop screen and of the screens a button was missing on are the app's own and go with it.
  const pictures = new Set([
    ...cards.flatMap((card) => [...card.photoIds, ...card.instagramPhotoIds]),
    ...[...chats, ...sent].flatMap((row) => (row.photoId ? [row.photoId] : [])),
    ...own.flatMap((row) => row.photoIds),
    ...(account.stoppedPictureId ? [account.stoppedPictureId] : []),
    ...buttons.flatMap((row) => row.pictureId ?? []),
  ])

  // "You met Maya on Tinder" has nobody behind it once Tinder is gone, and would leave her card waiting on the member for ever.
  await db
    .update(dateProfiles)
    .set({ seenOnAccountId: null, seenOnProfileId: null, seenOnOutcome: null, updatedAt: now })
    .where(eq(dateProfiles.seenOnAccountId, account.id))
  await db.transaction(async (tx) => {
    await keepMovedLeads(account, tx, now)
    await tx.delete(dateAccounts).where(eq(dateAccounts.id, account.id))
  })

  if (account.phoneId) {
    const [shared] = await db.select({ id: dateAccounts.id }).from(dateAccounts).where(eq(dateAccounts.phoneId, account.phoneId)).limit(1)
    if (!shared) {
      await cancelPhoneActions(account.phoneId, `${appName(account.app)} was deleted.`, db, now)
      await db.delete(datePhones).where(eq(datePhones.id, account.phoneId))
    }
  }

  // The app is gone by now, so a picture left behind is only storage: it never undoes the delete.
  try {
    await deleteUnusedPictures([...pictures], db)
  } catch (error) {
    console.error("A deleted app's pictures could not all be removed", error)
  }
}
