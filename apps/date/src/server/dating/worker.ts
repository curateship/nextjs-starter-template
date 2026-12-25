import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, ne, notInArray, or, sql } from "drizzle-orm"

import { burstsOf } from "@/lib/dating/chat-words"
import { appName, LIKE_COMMENT_OVER, MATCHED_SOURCES, noPhoneWords, pausedRefusal, WALK_WORDS } from "@/lib/dating/options"
import { hourWords, phoneDay } from "@/lib/dating/phone-clock"
import { inHourWindow, swipeWindows, type DatingSettings, type SwipeWindow } from "@/lib/dating/settings"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { cancelAbandonedActions } from "@/server/phone/actions"
import { tidyOldPictures } from "@/server/phone/pictures"
import { datePhones } from "@/server/phone/schema"
import { likesRefusal, phoneClock, phoneHour, phoneMidnight, inQuietHours, recentMessagesLeft, walkRefusal } from "@/server/tinder/limits"
import { appHasWalk, phoneIsBusy, queueWalk, resumeApp, runWalkList, versionOnPhone, type RunOptions } from "@/server/tinder/jobs"
import { dateChats, dateMatches, dateOwnProfiles, dateProfiles, dateWalks } from "@/server/tinder/schema"
import { createOutgoingMessages, settleMessage } from "@/server/tinder/store"

import { endDuePauses, isChatAccount, isDatingAccount, type AppAccount, type DatingAccount } from "./accounts"

import {
  decideSwipe,
  draftReply,
  makeDateBrief,
  NO_LIKE_COMMENT,
  readChatNotes,
  replyDelayMs,
  reviewOwnProfile,
  scoreCard,
  SUPER_LIKE_SCORE,
  theirPace,
  writeLikeComment,
  type AiDeps,
} from "./ai"
import { moveOnFromUnreachable, readOneChat, settleUnsure } from "./chat-app-pass"
import { dayOfDates } from "./dates"
import { forgetPassedPhotos } from "./forget-photos"
import { automaticGates } from "./gate"
import { photoTestStep } from "./own-profile"
import { newestOfLeads, newestPerChat } from "./dashboard"
import { accountsMember, pauseOn } from "./members"
import { dropOldStrangers, moveAfterYes } from "./moves"
import { chatsOf, replyPlaces } from "./places"
import { sendHeart, sendWaiting } from "./send"
import { readDatingSettings } from "./settings"
import { dateAccounts, dateMembers } from "./schema"
import { aiSpendStopped, type SpendOwner } from "./spend"
import { endLoop, forgetOldStops, noteStart } from "./stops"
import { afterDateIsDue, unaskedDraft } from "./unasked"

/**
 * Date's one background job, run on every pass of the shell's 15-second loop
 * (`background.workers` in `src/app/server-options.ts`).
 *
 * Every pass it starts the next walk on each phone, and for each app with a
 * paired phone that is not paused has the AI read new cards
 * and draft replies, sends drafts whose time has come when the automate
 * switch is on, and, while its phone is running, takes the swipe loop one
 * step: read the card in front, wait for the AI's score, like or pass, and
 * again. Each app is run on its own Rules, and every app on what the member
 * typed under You and their one spend cap.
 * A first-photo test is moved on too: a week closed when its seven days are
 * up, and the next photo put first (`own-profile.ts`).
 *
 * Slow work, a walk or an AI call, is started and not waited for, so the pass
 * never holds up the shell's own jobs; each one claims its record so a second
 * pass cannot start it twice. A test waits for it through `work`.
 *
 * What ends the loop, in Tyler's words of 17 Oct 2026: Stop, a hit limit, a
 * stop screen, the spend cap, or the phone going away. Quiet hours pause it.
 * With a swiping schedule (18 Oct 2026), the schedule starts it at a
 * window's first hour and stops it at its end; see `scheduleStep`. Since 24
 * Dec 2026 a day may have two windows, the AI may be held to a number of likes
 * a day, and an app that ran out of likes is looked at again by itself.
 *
 * An app that is not swiping still has its chats read every 30 minutes, and a
 * match with no card has its profile read from the chat.
 *
 * The chat apps (task "features/12") are accounts of the member's like the
 * dating apps and run beside them, so a lead who moved to WhatsApp is answered
 * whatever becomes of Tinder. They swipe nowhere and have no list to look
 * through: `chat-app-pass.ts` reads one lead's chat at a time.
 *
 * The loop's state is each app's own (part 2 of "facebook/01"), so Tinder and
 * Facebook Dating share one phone, each in its own hours. The phone still
 * runs one walk at a time for either. On Facebook Dating the
 * loop reads Likes you before the suggested profiles (part 9), has the AI
 * write a comment for a like 10 or more over the line (part 10), waits a day
 * when Facebook has nobody left to suggest (part 5), and leaves a card the
 * member met on another app to the member when it matched or chatted there
 * (part 15). A new app version on the phone is checked before the app swipes
 * again (part 7).
 */

/** The walks the loop itself asks for. */
const LOOP_WALKS = ["read-card", "like", "super-like", "pass", "read-matches"] as const

/** On Facebook Dating, Likes you is looked at again this often once it was empty (part 9). */
const LIKES_YOU_EVERY_MS = 15 * 60_000

/** A check after an update that failed without stopping the app is tried again after this long (part 7). */
const CHECK_AGAIN_MS = 10 * 60_000

/** A phone silent this long while running has gone away, and the loop stops. */
const AWAY_STOPS_LOOP_MS = 2 * 60_000

/** While running, the chat list is looked at this often, for new matches and new messages. */
const READ_MATCHES_EVERY_MS = 10 * 60_000

/** While not swiping, this often (Tyler, 24 Dec 2026: "Every 30 minutes"). */
const READ_CHATS_IDLE_MS = 30 * 60_000

/** A match's profile is looked for from the chat this many times, a day apart, before it is left alone. */
const PROFILE_TRIES = 3
const PROFILE_AGAIN_MS = 24 * 60 * 60_000

/** At most this many cards are read by the AI on one pass. */
const CARDS_PER_PASS = 10

/** Tidying old pictures runs at most this often in one process. */
const TIDY_EVERY_MS = 60 * 60_000
let lastTidy = 0

/** Deleting old passes' photos runs once a day in one process. */
const FORGET_EVERY_MS = 24 * 60 * 60_000
let lastForget = 0

export type PassOptions = RunOptions & AiDeps

export async function runDatingPass(
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  options: PassOptions = {}
): Promise<{ work: Promise<unknown>[] }> {
  const work: Promise<unknown>[] = []
  await cancelAbandonedActions(db, now)
  if (now.getTime() - lastTidy > TIDY_EVERY_MS) {
    lastTidy = now.getTime()
    work.push(tidyOldPictures(db, now).catch((error) => console.error("Old Date pictures could not be tidied", error)))
  }
  if (now.getTime() - lastForget > FORGET_EVERY_MS) {
    lastForget = now.getTime()
    work.push(forgetPassedPhotos(db, now).catch((error) => console.error("Old passes' photos could not be deleted", error)))
    work.push(dropOldStrangers(db, now).catch((error) => console.error("Old questions about new numbers could not be deleted", error)))
    work.push(forgetOldStops(db, now).catch((error) => console.error("Old stops could not be deleted", error)))
  }
  try {
    await endDuePauses(db, now)
  } catch (error) {
    console.error("A pause whose day has come could not be ended", error)
  }

  // A paused app gets nothing, by itself or by Pause everything: the pause already stopped its loop and called off its walks.
  const runners = await db
    .select({ account: dateAccounts, phone: datePhones })
    .from(dateAccounts)
    .innerJoin(datePhones, eq(datePhones.id, dateAccounts.phoneId))
    .leftJoin(dateMembers, accountsMember)
    .where(and(isNotNull(datePhones.keyEncrypted), isNull(dateAccounts.pausedAt), isNull(dateMembers.pausedAt)))
  for (const { account, phone } of runners) {
    try {
      const settings = await readDatingSettings(account.id, db)
      work.push(...aiWork(account, phone, db, now, options))
      await sendWaiting(account, db, now)
      await sendDueDrafts(account, phone, settings, db, now)
      await checkNewVersion(account, phone, db, now)
      if (await phoneIsFree(account, phone, settings, db, now)) await settleUnsure(account, phone, db, now)
      // A chat app has no cards, no matches and no list of chats to look at: only the leads who moved there.
      if (isChatAccount(account)) {
        await moveOnFromUnreachable(account, db, now)
        if (await phoneIsFree(account, phone, settings, db, now)) await readOneChat(account, phone, db, now)
        continue
      }
      if (!isDatingAccount(account)) continue
      await setDiscoveryIfOwed(account, phone, settings, db, now)
      await photoTestStep(account, db, now)
      const back = await afterOutOfLikes(account, phone, settings, db, now)
      const scheduled = await scheduleStep(back, phone, settings, db, now)
      if (scheduled.running) await loopStep(scheduled, phone, settings, db, now, work, options)
      else await readChatsWhileIdle(scheduled, phone, settings, db, now)
      // Last of the app's own, so it only takes a phone the swiping and the chats leave free.
      await readAMatchProfile(scheduled, phone, settings, db, now)
    } catch (error) {
      console.error(`The Date pass failed for ${account.app} ${account.id} on phone ${phone.id}`, error)
    }
  }

  // Last, so a walk queued above starts on this pass.
  work.push(...(await runWalkList(db, now, options)))
  return { work }
}

type Phone = typeof datePhones.$inferSelect

/** AI calls already going in this process, so a pass never starts one a pass before it started. */
const going = new Set<string>()

function detached(key: string, job: () => Promise<unknown>): Promise<unknown>[] {
  if (going.has(key)) return []
  going.add(key)
  return [
    job()
      .catch((error) => console.error(`Date AI job ${key} failed`, error))
      .finally(() => going.delete(key)),
  ]
}

/**
 * The AI's part of a pass: new cards read; chats with something new read
 * for notes; a lead who said yes and sent a number moved to its chat app;
 * replies drafted where their message is newest; a first message for a new
 * match whose card Date read; the one message a quiet chat may get
 * (`unasked.ts`); the brief for an agreed date, and on its morning the
 * brief again and the draft that confirms it; and the member's own profile
 * reviewed once it is read. Sample records are never sent to the AI, and a
 * chat that is over, moved to text or taken over by the member is left
 * alone.
 *
 * Each app works the leads it answers now (`leadsHere`), so a lead who
 * moved to WhatsApp has their draft whatever happens to Tinder.
 */
function aiWork(account: AppAccount, phone: Phone, db: CustomShellDb, now: Date, deps: AiDeps): Promise<unknown>[] {
  return detached(`ai:${account.id}`, async () => {
    const settings = await readDatingSettings(account.id, db)
    if (await aiSpendStopped(spendOwner(account), settings.spendCapDollars, db, now)) return
    if (isDatingAccount(account)) await readNewCards(account, db, now, deps)

    const live = await leadsHere(account, db)
    const ids = live.map((match) => match.id)
    const perChat = await newestPerChat(ids, db)
    const newest = newestOfLeads(perChat)
    const chats = await chatsOf(ids, db)

    // Notes first, so a draft written on this pass already knows the new facts.
    for (const match of live) {
      const readThrough = (chatId: string | null) => (chatId === null ? match.notesReadThrough : (chats.get(match.id)?.find((chat) => chat.id === chatId)?.notesReadThrough ?? 0))
      const unread = perChat.some((last) => last.matchId === match.id && last.position > readThrough(last.chatId))
      if (match.messagesFromThem === 0 || !unread) continue
      await readChatNotes(match.id, db, now, deps)
      const [read] = await db.select().from(dateMatches).where(eq(dateMatches.id, match.id)).limit(1)
      if (read) await moveAfterYes(read, db, now)
    }

    // Before the replies, because the draft that confirms a date answers their newest message too.
    const confirmed = await dayOfDates(ids, phone.timeZone, db, now, deps)

    const writable = live.filter(
      (match) =>
        !confirmed.has(match.id) &&
        !match.flaggedReason &&
        !match.endedAt &&
        !match.movedToTextAt &&
        match.dateOutcome !== "no_spark" &&
        !match.aiOff &&
        match.draft === "" &&
        match.aiError === ""
    )
    for (const match of writable) {
      const last = newest.get(match.id)
      const saidAt = last ? (last.sentAt ?? last.createdAt) : null
      // The message after a good date comes before an answer: nobody has written since.
      if (afterDateIsDue(match, saidAt, now)) {
        await draftReply(match.id, db, now, deps, { mode: "after" })
        continue
      }
      // The member dismissed the draft for this very message: no new one until the chat moves on.
      if (match.draftDismissedFor !== null && match.draftDismissedFor === (last?.id ?? "opener")) continue
      if (!last) {
        // Nothing was said anywhere yet: a lead added by hand, whose first message goes to the chat app.
        if (isChatAccount(account)) {
          await draftReply(match.id, db, now, deps)
          continue
        }
        // A new match nobody has written to, whose card Date read: a first
        // message. Not while the chat list says there is something to read.
        if (match.profileId && !match.needsRead) await draftReply(match.id, db, now, deps, { mode: "opener" })
        continue
      }
      // Their move otherwise. `draftReply` makes the final call.
      if (last.direction === "in" || last.status !== "sent") {
        await draftReply(match.id, db, now, deps)
        continue
      }
      const start = saidAt ? unaskedDraft(match, saidAt, phone.timeZone, now) : null
      if (start) await draftReply(match.id, db, now, deps, start)
    }

    // Read again: the notes above may have just noted a yes.
    const agreed = ids.length
      ? await db
          .select({ id: dateMatches.id })
          .from(dateMatches)
          .where(and(inArray(dateMatches.id, ids), isNotNull(dateMatches.dateAcceptedAt), isNull(dateMatches.dateOutcome), isNull(dateMatches.briefMadeAt)))
      : []
    for (const match of agreed) await makeDateBrief(match.id, db, now, deps)

    if (!isDatingAccount(account)) return
    const [own] = await db
      .select({ accountId: dateOwnProfiles.accountId })
      .from(dateOwnProfiles)
      .where(and(eq(dateOwnProfiles.accountId, account.id), isNull(dateOwnProfiles.reviewMadeAt), eq(dateOwnProfiles.aiError, "")))
      .limit(1)
    if (own) await reviewOwnProfile(account.id, db, now, deps)
  })
}

async function readNewCards(account: DatingAccount, db: CustomShellDb, now: Date, deps: AiDeps): Promise<void> {
  const cards = await db
    .select({ id: dateProfiles.id })
    .from(dateProfiles)
    .where(and(eq(dateProfiles.accountId, account.id), isNull(dateProfiles.aiReadAt), eq(dateProfiles.aiError, ""), eq(dateProfiles.sample, false)))
    .orderBy(desc(dateProfiles.readAt))
    .limit(CARDS_PER_PASS)
  for (const card of cards) await scoreCard(card.id, db, now, deps)
}

/** The leads this app answers now: a dating app's own matches, or the ones who moved to this chat app, each where they wrote last (`places.ts`). */
async function leadsHere(account: AppAccount, db: CustomShellDb): Promise<Array<typeof dateMatches.$inferSelect>> {
  const mine = isChatAccount(account)
    ? inArray(dateMatches.id, db.select({ id: dateChats.matchId }).from(dateChats).where(eq(dateChats.accountId, account.id)))
    : and(eq(dateMatches.accountId, account.id), isNull(dateMatches.unmatchedAt))
  const matches = await db.select().from(dateMatches).where(and(mine, eq(dateMatches.sample, false)))
  const places = await replyPlaces(matches, db)
  return matches.filter((match) => {
    const place = places.get(match.id)
    return place?.accountId === account.id && (place.chat !== null) === isChatAccount(account)
  })
}

/**
 * With the automate switch on, a draft whose time has come goes out: it is
 * written down as the AI's message and a send walk is put on the list. A draft
 * made while the switch was off is given its time now. Switching automate off
 * stops new sends; a send already on the list still goes.
 *
 * Whether one may go is `automaticGate`'s, asked here right before it does
 * (section C of "features/12"): never within five minutes of reading their
 * message, never at their night or while the member is on a date, and never a
 * draft that waits for the member's Send. When several are due, a lead with a
 * date set goes first, then the best score, then the one who waited longest,
 * and what the hour's messages leave no room for waits (part 25).
 */
async function sendDueDrafts(account: AppAccount, phone: Phone, settings: DatingSettings, db: CustomShellDb, now: Date): Promise<void> {
  if (!settings.automate || account.stoppedReason || !phone.inControl) return
  // The drafts that go out on this app: a chat app's answer its own chats, whatever became of the dating app.
  const here = isChatAccount(account)
    ? inArray(dateMatches.draftChatId, db.select({ id: dateChats.id }).from(dateChats).where(eq(dateChats.accountId, account.id)))
    : and(eq(dateMatches.accountId, account.id), isNull(dateMatches.draftChatId), isNull(dateMatches.unmatchedAt))
  const rows = await db
    .select({ match: dateMatches, score: dateProfiles.aiScore })
    .from(dateMatches)
    .leftJoin(dateProfiles, eq(dateProfiles.id, dateMatches.profileId))
    .where(
      and(
        here,
        eq(dateMatches.sample, false),
        isNull(dateMatches.flaggedReason),
        isNull(dateMatches.endedAt),
        isNull(dateMatches.movedToTextAt),
        eq(dateMatches.aiOff, false),
        eq(dateMatches.draftNamesDay, false),
        eq(dateMatches.draftWaits, false),
        or(isNull(dateMatches.dateOutcome), ne(dateMatches.dateOutcome, "no_spark")),
        ne(dateMatches.draft, "")
      )
    )
  const due: typeof rows = []
  for (const row of rows) {
    const { match } = row
    if (match.draftSendAt) {
      if (match.draftSendAt <= now) due.push(row)
      continue
    }
    const pace = match.draftKind === "reply" && settings.replyPace === "theirs" ? await theirPace(match.id, db, match.draftChatId) : null
    const delay = replyDelayMs(settings, pace)
    await db
      .update(dateMatches)
      .set({ draftSendAt: new Date((match.draftMadeAt ?? now).getTime() + delay) })
      .where(eq(dateMatches.id, match.id))
  }
  if (!due.length) return
  const gates = await automaticGates(account, due.map(({ match }) => ({ match, chatId: match.draftChatId })), db, now)
  const dateSet = (match: typeof dateMatches.$inferSelect) => Number(match.dateAt !== null && !match.dateOutcome)
  const waited = (match: typeof dateMatches.$inferSelect) => match.draftMadeAt?.getTime() ?? 0
  due.sort((a, b) => dateSet(b.match) - dateSet(a.match) || (b.score ?? -1) - (a.score ?? -1) || waited(a.match) - waited(b.match))
  for (const { match } of due) {
    if (!gates.get(match.id)?.go) continue
    if (match.draftKind === "react") {
      // Refused for now, such as in quiet hours: the heart waits like any draft.
      await sendHeart(match, "ai", db, now).catch(() => undefined)
      continue
    }
    if (await walkRefusal(limitOwner(account, phone), "send-message", settings, db, now)) return
    const parts = burstsOf(match.draft, match.draftChatId !== null)
    if ((await recentMessagesLeft(account.id, settings.messagesPerHour, db, now)) < parts.length) return
    // The first draft only: two more from "Show 3" are for the member to pick from.
    const ids = await createOutgoingMessages(
      match.id,
      parts,
      "ai",
      { proposesDate: match.draftProposesDate, draftText: match.draft, openerStyle: match.draftKind === "opener" ? match.draftOpenerStyle : null, chatId: match.draftChatId, english: match.draftEnglish },
      db,
      now
    )
    const input = { matchId: match.id, messageId: ids[0], ...(ids.length > 1 ? { then: ids.slice(1) } : {}), ...(match.draftChatId ? { chatId: match.draftChatId } : {}) }
    try {
      await queueWalk({ userId: phone.userId, accountId: account.id, phoneId: phone.id, kind: "send-message", input, askedBy: "ai" }, db, now)
    } catch (error) {
      for (const id of ids) await settleMessage(id, "failed", error instanceof Error ? error.message : "It could not be put on the phone's list.", db, now)
    }
  }
}

/** Whose AI spend it is: the app, and its member. */
function spendOwner(account: AppAccount): SpendOwner {
  return { userId: account.userId, workspaceId: account.workspaceId, accountId: account.id }
}

/** Whose limits a walk counts against: the app's account, the app and its phone's clock. */
function limitOwner(account: AppAccount, phone: Phone) {
  return { accountId: account.id, app: account.app, timeZone: phone.timeZone }
}

/** The phone can take a walk of Date's now: paired, in control and checking in. */
function phoneIsReady(phone: Phone, now: Date): boolean {
  return phone.keyEncrypted !== null && phone.inControl && phone.lastSeenAt !== null && now.getTime() - phone.lastSeenAt.getTime() <= AWAY_STOPS_LOOP_MS
}

/** Whether the background may put a walk of its own on the phone for this app now: ready, free, outside quiet hours, and no other app swiping on it. */
async function phoneIsFree(account: AppAccount, phone: Phone, settings: DatingSettings, db: CustomShellDb, now: Date): Promise<boolean> {
  if (account.stoppedReason || !phoneIsReady(phone, now) || inQuietHours(settings, phoneHour(phone.timeZone, now)) || (await phoneIsBusy(phone.id, db))) return false
  return !(await otherAppSwiping(account, phone, db))
}

/** The phone runs one app at a time: the other app swiping on it now, or null. */
async function otherAppSwiping(account: AppAccount, phone: Phone, db: CustomShellDb): Promise<AppAccount["app"] | null> {
  const [other] = await db
    .select({ app: dateAccounts.app })
    .from(dateAccounts)
    .where(and(eq(dateAccounts.phoneId, phone.id), ne(dateAccounts.id, account.id), eq(dateAccounts.running, true)))
    .limit(1)
  return other?.app ?? null
}

/** The swiping window that is open on the phone's clock now, or null. */
function openWindow(settings: DatingSettings, phone: Phone, at: Date): SwipeWindow | null {
  const hour = phoneHour(phone.timeZone, at)
  return swipeWindows(settings).find((window) => inHourWindow(window.start, window.end, hour)) ?? null
}

/** The mark that a window's start has been used for the day it opened, by the schedule, a Start or a Stop inside it. */
function windowUsed(window: SwipeWindow, phone: Phone, now: Date): { scheduleDay: string } | { scheduleDay2: string } {
  const day = windowDay(window.start, phone.timeZone, now)
  return window.slot === 1 ? { scheduleDay: day } : { scheduleDay2: day }
}

/**
 * Switches the app's swiping on, unless another app on the phone is swiping:
 * the phone runs one app at a time. Started inside a swiping window, by hand
 * or not, it counts as that window's start.
 */
async function beginLoop(account: DatingAccount, phone: Phone, startedBy: "member" | "schedule", settings: DatingSettings, db: CustomShellDb, now: Date): Promise<DatingAccount | null> {
  const window = openWindow(settings, phone, now)
  const [started] = await db
    .update(dateAccounts)
    .set({
      running: true,
      runningSince: now,
      startedBy,
      resumeAt: null,
      swipingAtStop: false,
      stopWhy: "",
      stopWhyAt: null,
      updatedAt: now,
      ...(window ? windowUsed(window, phone, now) : {}),
    })
    .where(
      and(
        eq(dateAccounts.id, account.id),
        sql`not exists (select 1 from "date_accounts" "other" where "other"."phone_id" = ${phone.id} and "other"."id" <> ${account.id} and "other"."running")`
      )
    )
    .returning()
  if (started) await noteStart(account.id, db, now)
  return started ? { ...account, ...started, app: account.app } : null
}

/** The app's loop walks waiting on the phone are called off, with the reason. A send already on its way is not. */
async function cancelLoopWalks(accountId: string, why: string, db: CustomShellDb, now: Date): Promise<void> {
  await db
    .update(dateWalks)
    .set({ status: "cancelled", error: why, finishedAt: now })
    .where(and(eq(dateWalks.accountId, accountId), eq(dateWalks.status, "waiting"), eq(dateWalks.askedBy, "ai"), inArray(dateWalks.kind, LOOP_WALKS)))
}

/**
 * A new version of the app on the phone (part 7 of "facebook/01"): a
 * read-only check of its buttons goes on the list before anything else of the
 * app's, so the loop waits behind it. Missing buttons stop the app; all found
 * marks the version checked. One that failed for another
 * reason, such as the phone being picked up, is tried again ten minutes
 * later.
 */
async function checkNewVersion(account: AppAccount, phone: Phone, db: CustomShellDb, now: Date): Promise<void> {
  if (!appHasWalk(account.app, "check-labels") || account.stoppedReason || !phoneIsReady(phone, now)) return
  const { version, checked } = versionOnPhone(account, phone)
  if (!version || version === checked) return
  const [recent] = await db
    .select({ id: dateWalks.id })
    .from(dateWalks)
    .where(and(eq(dateWalks.accountId, account.id), eq(dateWalks.kind, "check-labels"), gt(dateWalks.createdAt, new Date(now.getTime() - CHECK_AGAIN_MS))))
    .limit(1)
  if (recent) return
  try {
    await queueWalk({ userId: phone.userId, accountId: account.id, phoneId: phone.id, kind: "check-labels", input: { version }, askedBy: "ai" }, db, now)
  } catch (error) {
    console.error(`The check of ${appName(account.app)} ${version} could not be put on phone ${phone.id}'s list`, error)
  }
}

/**
 * The phone-clock day a swiping window opened, such as "2099-01-01", for a
 * moment inside it. A time zone the server does not know counts as UTC, the
 * same as `phoneHour`, so one odd phone never stops its own pass.
 */
function windowDay(start: number, timeZone: string, now: Date): string {
  const hoursIn = (phoneHour(timeZone, now) - start + 24) % 24
  return phoneDay(timeZone, new Date(now.getTime() - hoursIn * 3_600_000))
}

/**
 * The swiping schedule, Tyler's choice of 18 Oct 2026: a window every day,
 * such as 19:00 to 22:00 on the phone's clock, and since 24 Dec 2026 a second
 * one if he likes ("Same two every day"). Each is started and held by itself.
 *
 * - Inside a window the schedule starts the loop once, when the phone is
 *   here, paired, in control and not stopped on one of the app's screens, the
 *   spend cap has room and Looking for is filled in. It never resumes a stop
 *   screen: that needs Resume, but for out of likes (`afterOutOfLikes`).
 * - A limit that ended the loop inside the window (an hour's swipes) lets the
 *   schedule start it again once the limit allows, and a phone that went away
 *   for a while gets it started again once it is back. Anything else that
 *   ended it (Stop, a failed walk, nobody new) holds until the next
 *   window. Stop pressed inside the window holds it the same way.
 * - At a window's end the schedule stops a loop that started inside a
 *   window, by the schedule or by hand. A loop the member started by hand
 *   outside the windows is theirs to stop.
 *
 * Returns the account as it now stands.
 */
async function scheduleStep(account: DatingAccount, phone: Phone, settings: DatingSettings, db: CustomShellDb, now: Date): Promise<DatingAccount> {
  const windows = swipeWindows(settings)
  if (!windows.length) return account
  const open = openWindow(settings, phone, now)

  if (!open) {
    const startedInWindow = account.runningSince !== null && now.getTime() - account.runningSince.getTime() < 24 * 3_600_000 && openWindow(settings, phone, account.runningSince) !== null
    if (!account.running || (account.startedBy !== "schedule" && !startedInWindow)) return account
    const hour = phoneHour(phone.timeZone, now)
    // The window that closed last, and the one that opens next.
    const ended = Math.min(...windows.map((window) => (hour - window.end + 24) % 24))
    const next = Math.min(...windows.map((window) => (window.start - hour + 24) % 24))
    const why = `Schedule: swiping ends at ${hourWords((hour - ended + 24) % 24)} on the phone's clock, and starts again at ${hourWords((hour + next) % 24)}.`
    await endLoop(account, why, db, now)
    await cancelLoopWalks(account.id, why, db, now)
    return { ...account, running: false }
  }

  if (account.running) return account
  const day = windowDay(open.start, phone.timeZone, now)
  const limitPassed = account.resumeAt !== null && account.resumeAt <= now
  if ((open.slot === 1 ? account.scheduleDay : account.scheduleDay2) === day && !limitPassed) return account
  if (!phoneIsReady(phone, now) || account.stoppedReason) return account
  if (!settings.lookingFor.trim() || (await aiSpendStopped(spendOwner(account), settings.spendCapDollars, db, now))) return account
  // While another app on the phone swipes, such as one started by hand outside
  // its own windows, this one waits and the schedule tries again on the next pass.
  return (await beginLoop(account, phone, "schedule", settings, db, now)) ?? account
}

/**
 * Out of likes ends by itself (part 20 of "features/10"): once the wait the
 * app named has passed, the app is looked at again, the way Resume does. Still
 * out of likes stops it again with the new wait. Swiping that ran when the
 * likes ran out then starts again, unless Stop or a pause came between, and
 * not while Looking for is empty: one
 * the member started, at once; one the schedule started, by the schedule's own
 * rules, so only inside a window. Every other stop screen waits for Resume.
 *
 * Returns the account as it now stands.
 */
async function afterOutOfLikes(account: DatingAccount, phone: Phone, settings: DatingSettings, db: CustomShellDb, now: Date): Promise<DatingAccount> {
  if (account.stoppedReason) {
    if (account.stoppedReason !== "out_of_likes" || !account.lookAgainAt || account.lookAgainAt > now) return account
    if (!(await phoneIsFree({ ...account, stoppedReason: null }, phone, settings, db, now))) return account
    await resumeApp(account, db, now, "ai")
    return { ...account, stoppedReason: null, lookAgainAt: null }
  }
  // The look itself is a walk, so while it is on the phone's list the phone is not free.
  if (!account.swipingAtStop || account.running || !settings.lookingFor.trim() || !(await phoneIsFree(account, phone, settings, db, now))) return account
  if (account.startedBy === "schedule") {
    const [back] = await db.update(dateAccounts).set({ swipingAtStop: false, resumeAt: now }).where(eq(dateAccounts.id, account.id)).returning()
    return (back as DatingAccount | undefined) ?? account
  }
  return (await beginLoop(account, phone, "member", settings, db, now)) ?? account
}

/** When a walk of this kind was last put on the phone's list for this app, or null. */
async function lastAsked(account: DatingAccount, kind: (typeof LOOP_WALKS)[number], db: CustomShellDb): Promise<Date | null> {
  const [last] = await db
    .select({ createdAt: dateWalks.createdAt })
    .from(dateWalks)
    .where(and(eq(dateWalks.accountId, account.id), eq(dateWalks.kind, kind)))
    .orderBy(desc(dateWalks.createdAt))
    .limit(1)
  return last?.createdAt ?? null
}

/**
 * Chats read all day (part 14 of "features/10"): an app that is not swiping
 * has its chat list read every 30 minutes, and the conversations that changed
 * after it, so an answer at lunch gets its draft at lunch. Counted from the
 * last read or from when swiping stopped, whichever is later. On a phone two
 * apps share it waits while the other one swipes.
 */
async function readChatsWhileIdle(account: DatingAccount, phone: Phone, settings: DatingSettings, db: CustomShellDb, now: Date): Promise<void> {
  const since = Math.max((await lastAsked(account, "read-matches", db))?.getTime() ?? 0, account.stopWhyAt?.getTime() ?? 0)
  if (now.getTime() - since < READ_CHATS_IDLE_MS || !(await phoneIsFree(account, phone, settings, db, now))) return
  await queueWalk({ userId: phone.userId, accountId: account.id, phoneId: phone.id, kind: "read-matches", askedBy: "ai" }, db, now)
}

/**
 * A match Date holds no card for has its profile read from the chat (part 15
 * of "features/10", Tyler: "By itself"), one at a time, so the AI has
 * something to write a first message from. Chats that are over, moved to text
 * or flagged are left alone. One that can't be read is tried three times, a
 * day apart.
 */
async function readAMatchProfile(account: DatingAccount, phone: Phone, settings: DatingSettings, db: CustomShellDb, now: Date): Promise<void> {
  if (!appHasWalk(account.app, "read-match-profile") || !(await phoneIsFree(account, phone, settings, db, now))) return
  const tries = (since: Date | null) => sql<number>`(
    select count(*) from ${dateWalks} "tried"
    where "tried"."account_id" = ${account.id} and "tried"."kind" = 'read-match-profile' and "tried"."status" <> 'cancelled'
      and "tried"."input" ->> 'matchId' = ${dateMatches.id} ${since ? sql`and "tried"."created_at" > ${since}` : sql``}
  )`
  const [match] = await db
    .select({ id: dateMatches.id })
    .from(dateMatches)
    .where(
      and(
        eq(dateMatches.accountId, account.id),
        eq(dateMatches.sample, false),
        isNull(dateMatches.profileId),
        isNull(dateMatches.unmatchedAt),
        isNull(dateMatches.endedAt),
        isNull(dateMatches.movedToTextAt),
        isNull(dateMatches.flaggedReason),
        or(isNull(dateMatches.dateOutcome), ne(dateMatches.dateOutcome, "no_spark")),
        sql`${tries(new Date(now.getTime() - PROFILE_AGAIN_MS))} = 0`,
        sql`${tries(null)} < ${PROFILE_TRIES}`
      )
    )
    .orderBy(desc(dateMatches.matchedAt))
    .limit(1)
  if (match) await queueWalk({ userId: phone.userId, accountId: account.id, phoneId: phone.id, kind: "read-match-profile", input: { matchId: match.id }, askedBy: "ai" }, db, now)
}

/**
 * The app's own distance and ages are set to Date's when a setting changed
 * or Resume was pressed: one `set-discovery` walk, put on the list when the
 * phone is here and free. On Facebook Dating it sets Dating's own settings
 * (part 13 of "facebook/01"). A walk that fails is not tried again by
 * itself; changing a setting or Resume tries again.
 */
async function setDiscoveryIfOwed(account: DatingAccount, phone: Phone, settings: DatingSettings, db: CustomShellDb, now: Date): Promise<void> {
  // A phone asleep in a pocket would leave the walk waiting until it is called off; it goes once the phone is checking in.
  if (!account.discoveryOwed || !appHasWalk(account.app, "set-discovery") || !phoneIsReady(phone, now) || account.stoppedReason) return
  if (inQuietHours(settings, phoneHour(phone.timeZone, now)) || (await phoneIsBusy(phone.id, db))) return
  // Marked done before it is queued, so a refusal can never hold up the rest of the pass on every pass.
  await db.update(dateAccounts).set({ discoveryOwed: false }).where(eq(dateAccounts.id, account.id))
  try {
    await queueWalk(
      {
        userId: phone.userId,
        accountId: account.id,
        phoneId: phone.id,
        kind: "set-discovery",
        input: { distanceKm: settings.maxDistanceKm, ageMin: settings.ageMin, ageMax: settings.ageMax },
        askedBy: "ai",
      },
      db,
      now
    )
  } catch (error) {
    console.error(`${appName(account.app)}'s distance and ages could not be put on phone ${phone.id}'s list`, error)
  }
}

/**
 * A like is a Super Like when the card scored 95 or more and no Super Like
 * was tried for this app since midnight on its phone's clock. A try that
 * met Tinder's offer to buy more ended as a plain like, and still counts as
 * today's, so the offer is met once a day at most. Facebook Dating has no
 * Super Like.
 */
async function superLikeDue(account: DatingAccount, phone: Phone, score: number | null, db: CustomShellDb, now: Date): Promise<boolean> {
  if (score === null || score < SUPER_LIKE_SCORE || !appHasWalk(account.app, "super-like")) return false
  const [tried] = await db
    .select({ id: dateWalks.id })
    .from(dateWalks)
    .where(
      and(
        eq(dateWalks.accountId, account.id),
        eq(dateWalks.kind, "super-like"),
        inArray(dateWalks.status, ["waiting", "running", "done", "failed"]),
        gte(dateWalks.createdAt, phoneMidnight(phone.timeZone, now))
      )
    )
    .limit(1)
  return !tried
}

/**
 * One step of the app's swipe loop. The phone must be here, in control and
 * free, and the app not stopped. The card read last is liked or
 * passed once the AI has scored it; with no card waiting, the next one is
 * read. Every ten minutes the chat list is read too.
 *
 * On Facebook Dating the next card comes from Likes you while anyone is on
 * it, and the suggested profiles after that; Likes you is looked at again
 * fifteen minutes after it was last empty (part 9).
 */
async function loopStep(
  account: DatingAccount,
  phone: Phone,
  settings: DatingSettings,
  db: CustomShellDb,
  now: Date,
  work: Promise<unknown>[],
  deps: AiDeps
): Promise<void> {
  const name = appName(account.app)
  if (account.stoppedReason || !phone.inControl) {
    await endLoop(account, account.stoppedReason ? `A ${name} screen stopped it.` : "Date was switched off in the dashboard's Phone panel.", db, now)
    return
  }
  if (!phone.lastSeenAt || now.getTime() - phone.lastSeenAt.getTime() > AWAY_STOPS_LOOP_MS) {
    const since = phone.lastSeenAt ? ` since ${phoneClock(phone.timeZone, phone.lastSeenAt)}` : ""
    // Allowed again at once: the schedule starts the loop again when the phone is back inside its window.
    await endLoop(account, `The phone went away${since}: it stopped checking in.`, db, now, now)
    return
  }
  const cap = await aiSpendStopped(spendOwner(account), settings.spendCapDollars, db, now)
  if (cap) {
    await endLoop(account, cap, db, now)
    return
  }
  if (inQuietHours(settings, phoneHour(phone.timeZone, now))) return
  // The phone runs one walk at a time, for this app or another on it.
  if (await phoneIsBusy(phone.id, db)) return

  // The loop's own last walk since Start: one that failed ends the loop
  // rather than being tried again and again, and the app saying nobody new
  // is around ends it too. On Facebook that waits for the next day.
  const runningSince = account.runningSince ?? now
  const [lastWalk] = await db
    .select()
    .from(dateWalks)
    .where(and(eq(dateWalks.accountId, account.id), eq(dateWalks.askedBy, "ai"), inArray(dateWalks.kind, LOOP_WALKS), gt(dateWalks.createdAt, new Date(runningSince.getTime() - 1))))
    .orderBy(desc(dateWalks.createdAt))
    .limit(1)
  if (lastWalk?.status === "failed") {
    await endLoop(account, `${WALK_WORDS[lastWalk.kind]} failed: ${lastWalk.error}`, db, now)
    return
  }
  if (lastWalk?.kind === "read-card" && lastWalk.status === "done" && lastWalk.result?.empty === true && lastWalk.input.likesYou !== true) {
    if (lastWalk.result.outOfSuggestions === true) {
      const tomorrow = new Date(phoneMidnight(phone.timeZone, now).getTime() + 24 * 3_600_000)
      await endLoop(account, `Facebook Dating has nobody more to suggest today. Swiping can start again after midnight, at ${phoneClock(phone.timeZone, tomorrow)}.`, db, now, tomorrow)
      return
    }
    await endLoop(account, `${name} has nobody new to show nearby right now.`, db, now)
    return
  }

  // Before the next card is read, so no AI call goes to a card that could not be liked today.
  const enough = await likesRefusal(limitOwner(account, phone), settings, db, now)
  if (enough) {
    await endLoop(account, enough.words, db, now, enough.until)
    return
  }

  const lastLook = await lastAsked(account, "read-matches", db)
  if (!lastLook || now.getTime() - lastLook.getTime() > READ_MATCHES_EVERY_MS) {
    await queueWalk({ userId: phone.userId, accountId: account.id, phoneId: phone.id, kind: "read-matches", askedBy: "ai" }, db, now)
    return
  }

  // The card read since Start that nobody has swiped yet. A weekly match, and
  // a card read from a chat, is already a match and is never swiped.
  const [waiting] = await db
    .select()
    .from(dateProfiles)
    .where(
      and(
        eq(dateProfiles.accountId, account.id),
        eq(dateProfiles.swipe, "none"),
        eq(dateProfiles.sample, false),
        notInArray(dateProfiles.source, [...MATCHED_SOURCES]),
        gt(dateProfiles.readAt, new Date(runningSince.getTime() - 1)),
        lte(dateProfiles.readAt, now)
      )
    )
    .orderBy(desc(dateProfiles.readAt))
    .limit(1)
  if (!waiting) {
    const likesYou = account.app === "facebook" && (await likesYouDue(account, db, now))
    await queueWalk({ userId: phone.userId, accountId: account.id, phoneId: phone.id, kind: "read-card", ...(likesYou ? { input: { likesYou: true } } : {}), askedBy: "ai" }, db, now)
    return
  }
  // Met on another app and matched or chatted there: the member decides (part 15). The loop waits on them.
  if (waiting.seenOnOutcome === "matched" || waiting.seenOnOutcome === "chatted") return
  if (waiting.aiError) {
    await endLoop(account, `The AI could not read ${waiting.name}'s card: ${waiting.aiError}`, db, now)
    return
  }
  const decision = decideSwipe(waiting, settings)
  if (!decision) {
    // Not scored yet: the AI's part of the pass is on it.
    work.push(...aiWork(account, phone, db, now, deps))
    return
  }
  // A Facebook like 10 or more over the line carries a comment the AI writes first (part 10).
  if (
    account.app === "facebook" &&
    decision === "like" &&
    (waiting.aiScore ?? 0) >= settings.likeAbove + LIKE_COMMENT_OVER &&
    !waiting.likeComment &&
    waiting.likeCommentOn !== NO_LIKE_COMMENT
  ) {
    work.push(...detached(`comment:${waiting.id}`, () => writeLikeComment(waiting.id, db, now, deps)))
    return
  }
  const kind = decision === "like" && (await superLikeDue(account, phone, waiting.aiScore, db, now)) ? "super-like" : decision
  const refusal = await walkRefusal(limitOwner(account, phone), kind, settings, db, now)
  if (refusal?.limit === "gap") return
  if (refusal) {
    await endLoop(account, refusal.words, db, now, refusal.until)
    return
  }
  await queueWalk({ userId: phone.userId, accountId: account.id, phoneId: phone.id, kind, input: { profileId: waiting.id }, askedBy: "ai" }, db, now)
}

/**
 * Whether Likes you is read next, on Facebook Dating: when it has never been
 * read, when the last read found someone, or fifteen minutes after it was
 * last empty.
 */
async function likesYouDue(account: DatingAccount, db: CustomShellDb, now: Date): Promise<boolean> {
  const [last] = await db
    .select({ status: dateWalks.status, result: dateWalks.result, createdAt: dateWalks.createdAt })
    .from(dateWalks)
    .where(and(eq(dateWalks.accountId, account.id), eq(dateWalks.kind, "read-card"), sql`${dateWalks.input} ->> 'likesYou' = 'true'`, notInArray(dateWalks.status, ["waiting", "running"])))
    .orderBy(desc(dateWalks.createdAt))
    .limit(1)
  if (!last) return true
  if (last.status === "done" && last.result?.empty !== true) return true
  return now.getTime() - last.createdAt.getTime() > LIKES_YOU_EVERY_MS
}

/** The app's paired phone, or a refusal saying how to get one. */
async function accountPhone(account: DatingAccount, db: CustomShellDb): Promise<Phone> {
  const [phone] = account.phoneId
    ? await db
        .select()
        .from(datePhones)
        .where(and(eq(datePhones.id, account.phoneId), eq(datePhones.userId, account.userId)))
        .limit(1)
    : []
  if (!phone) throw new Error(noPhoneWords(account.app))
  return phone
}

/** Start swiping on the dashboard: the app's loop runs from the next pass until Stop or a limit. */
export async function startLoop(account: DatingAccount, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const paused = await pauseOn(account.id, db)
  if (paused) throw new Error(pausedRefusal(paused))
  const phone = await accountPhone(account, db)
  if (!phone.keyEncrypted) throw new Error(`${phone.name} is not paired. Pair it in the dashboard's Phone panel first.`)
  if (!phone.inControl) throw new Error(`Date is switched off for ${phone.name}. Switch it on in the dashboard's Phone panel first.`)
  if (account.stoppedReason) throw new Error(`A ${appName(account.app)} screen stopped it. Click Resume in the dashboard's Phone panel once it is sorted.`)
  const settings = await readDatingSettings(account.id, db)
  // Tyler, 24 Dec 2026: "Looking for blocks". Without it the AI would judge every card on warmth and clear photos alone.
  if (!settings.lookingFor.trim()) throw new Error("Looking for is empty, so the AI has nothing to judge a card by. Fill it in under You in the Dating settings first.")
  const cap = await aiSpendStopped(spendOwner(account), settings.spendCapDollars, db, now)
  if (cap) throw new Error(cap)
  // Two apps on one phone take turns: the other one swiping now has the phone.
  const other = await otherAppSwiping(account, phone, db)
  if (other) throw new Error(`${appName(other)} is swiping on ${phone.name} now. Stop it first; the phone runs one app at a time.`)
  await beginLoop(account, phone, "member", settings, db, now)
}

/** Stop on the dashboard. The walk already on the phone finishes; nothing new starts for this app. */
export async function stopLoopByHand(account: DatingAccount, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const phone = await accountPhone(account, db)
  await endLoop(account, "Stopped by you.", db, now)
  // Inside a swiping window, Stop holds until the next one. An app waiting for likes stays stopped once they are back.
  const open = openWindow(await readDatingSettings(account.id, db), phone, now)
  await db
    .update(dateAccounts)
    .set({ swipingAtStop: false, ...(open ? { ...windowUsed(open, phone, now), resumeAt: null } : {}) })
    .where(eq(dateAccounts.id, account.id))
  // What the loop queued and the phone has not started is called off with
  // it. An automated reply already on its way is not: Stop is the swiping.
  await cancelLoopWalks(account.id, "Stopped by you.", db, now)
}
