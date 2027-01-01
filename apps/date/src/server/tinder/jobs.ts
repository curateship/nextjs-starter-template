import { and, asc, desc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm"

import { appGoneWords, appName, HEART, isChatApp, noPhoneWords, pausedRefusal, REACTION_ON_ITS_WAY, skillMissing, stopReasonWords, WALK_KINDS, type AnyApp, type PhoneSkill, type WalkKind } from "@/lib/dating/options"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { FACEBOOK_SCREENS } from "@/server/facebook/screen-words"
import { FACEBOOK_WALKS } from "@/server/facebook/walks"
import { chatAppScreens } from "@/server/chat-apps/screen-words"
import { CHAT_APP_WALKS } from "@/server/chat-apps/walks"
import { addStepPictures, callPhone, forgetWalkScreenshots, PhoneActionError } from "@/server/phone/actions"
import { cancelPhoneActions } from "@/server/phone/link"
import { keepPicture } from "@/server/phone/pictures"
import { datePhoneActions, datePhones } from "@/server/phone/schema"
import { clearMissing, keepMissing, taughtLabels } from "@/server/dating/buttons"
import { automaticGates } from "@/server/dating/gate"
import { pauseOn } from "@/server/dating/members"
import { dateAccounts } from "@/server/dating/schema"
import { readDatingSettings } from "@/server/dating/settings"
import { noteStop } from "@/server/dating/stops"

import { TINDER_SCREENS, type AppScreens } from "./app-screens"
import { walkRefusal } from "./limits"
import { dateMatches, dateMessages, dateWalks } from "./schema"
import { outOfLikesWait } from "./stop-screens"
import { NO_DRAFT, withdrawMessages } from "./store"
import { readOwnProfile, reorderPhotos, setBio, setPrompt, whoIsSignedIn } from "./walks/account"
import { readCard, readOpenProfile, swipe } from "./walks/card"
import { checkTinderLabels } from "./walks/check"
import { setDiscovery } from "./walks/discovery"
import { messageIdsOf, readConversation, readMatches, readMatchProfile, sendMessage, unmatch } from "./walks/chat"
import { FrozenError, StopScreenError, walkKit, WalkError, type MissingButton, type PhoneDriver, type WalkContext, type WalkRunner } from "./walks/kit"

/**
 * The job list of walks. The dashboard and the AI ask for a walk here and
 * nowhere else; the shell's background pass hands each phone its oldest
 * waiting walk, one at a time, and runs it.
 *
 * A walk belongs to one of the member's apps, which decides which walks it
 * has and how its screens look: Tinder's here, Facebook Dating's in
 * `src/server/facebook/` (task "facebook/01"). Two apps can share one phone;
 * the phone still runs one walk at a time, but a stop screen, the limits and
 * the loop are each app's own (part 2).
 *
 * A walk is run apart from the pass, so a card that takes a minute to read
 * never holds up the shell's emails and automations. The walk row's lease is
 * moved on before every step; a walk past its lease belonged to a process
 * that stopped, and is marked as stopped part-way.
 */

const TINDER_WALKS: Partial<Record<WalkKind, WalkRunner>> = {
  "who-is-signed-in": (ctx, kit) => whoIsSignedIn(ctx, kit),
  "read-card": (ctx, kit) => readCard(ctx, kit),
  like: (ctx, kit, input, askedBy) => swipe(ctx, kit, "like", input, askedBy),
  "super-like": (ctx, kit, input, askedBy) => swipe(ctx, kit, "super", input, askedBy),
  pass: (ctx, kit, input, askedBy) => swipe(ctx, kit, "pass", input, askedBy),
  "read-matches": (ctx, kit) => readMatches(ctx, kit),
  "read-conversation": (ctx, kit, input) => readConversation(ctx, kit, input),
  "read-match-profile": (ctx, kit, input) => readMatchProfile(ctx, kit, input, readOpenProfile),
  "send-message": (ctx, kit, input) => sendMessage(ctx, kit, input),
  unmatch: (ctx, kit, input) => unmatch(ctx, kit, input),
  "read-own-profile": (ctx, kit) => readOwnProfile(ctx, kit),
  "set-discovery": (ctx, kit, input) => setDiscovery(ctx, kit, input),
  "reorder-photos": (ctx, kit, input) => reorderPhotos(ctx, kit, input),
  "set-bio": (ctx, kit, input) => setBio(ctx, kit, input),
  "set-prompt": (ctx, kit, input) => setPrompt(ctx, kit, input),
  "check-labels": (ctx, kit, input) => checkTinderLabels(ctx, kit, input),
}

/** Each app's walks and screens. Hinge has none until its walks are built (task "features/04"). */
const APPS: Record<AnyApp, { screens: AppScreens | null; walks: Partial<Record<WalkKind, WalkRunner>> }> = {
  tinder: { screens: TINDER_SCREENS, walks: TINDER_WALKS },
  hinge: { screens: null, walks: {} },
  facebook: { screens: FACEBOOK_SCREENS, walks: FACEBOOK_WALKS },
  ...CHAT_APP_WALKS,
}

/** How the app's screens look, or null while Date has none for it. */
export function appScreens(app: AnyApp): AppScreens | null {
  return APPS[app].screens
}

/** The app's screens on this phone: Text is whichever app the phone keeps its messages in. */
function screensOn(app: AnyApp, phone: Pick<typeof datePhones.$inferSelect, "smsPackage">): AppScreens | null {
  return app === "text" && phone.smsPackage ? chatAppScreens(app, appName(app), phone.smsPackage) : appScreens(app)
}

/** Whether the app has this walk. */
export function appHasWalk(app: AnyApp, kind: WalkKind): boolean {
  return Boolean(APPS[app].walks[kind])
}

/** What a chat app's walk needs the Date app on the phone to know. A dating app's walks use the steps every version has. */
function skillFor(app: AnyApp, kind: WalkKind): PhoneSkill | null {
  if (!isChatApp(app) || kind === "who-is-signed-in") return null
  if (kind === "save-contact" || kind === "delete-contact") return "contacts"
  return kind === "send-photo" ? "share-photo" : "open-link"
}

/** The walks that carry a message of ours. */
const SENDS: readonly WalkKind[] = ["send-message", "send-photo"]

/** A paused app may still have Facebook Dating's break set, which is what Pause asks for (part 22). */
const ALLOWED_WHILE_PAUSED: readonly WalkKind[] = ["set-break"]

/** How long a walk may go between steps before it counts as dropped. Longer than one step's longest wait. */
const LEASE_MS = 5 * 60_000

export type WalkRequest = {
  userId: string
  /** The app's account whose walk it is, which must run on this phone. */
  accountId: string
  phoneId: string
  kind: WalkKind
  input?: Record<string, unknown>
  askedBy: "member" | "ai"
}

/**
 * Whether a walk may go on this phone's list now, refused in words for a
 * walk the app does not have, a paused app, a phone that is not the app's,
 * not paired or switched off, or has too old a Date app for it, an app
 * stopped on one of its own screens, and a
 * walk a limit stops right now. The few seconds between
 * swipes are not a refusal: a swipe waits its turn on the list. Returns the
 * phone.
 */
export async function checkWalkAllowed(
  request: Pick<WalkRequest, "userId" | "accountId" | "phoneId" | "kind" | "input">,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
) {
  if (!(WALK_KINDS as readonly string[]).includes(request.kind)) throw new Error("That is not something Date does on an app.")
  const [[phone], [account]] = await Promise.all([
    db
      .select()
      .from(datePhones)
      .where(and(eq(datePhones.id, request.phoneId), eq(datePhones.userId, request.userId)))
      .limit(1),
    db
      .select({ phoneId: dateAccounts.phoneId, app: dateAccounts.app, stoppedReason: dateAccounts.stoppedReason })
      .from(dateAccounts)
      .where(and(eq(dateAccounts.id, request.accountId), eq(dateAccounts.userId, request.userId)))
      .limit(1),
  ])
  if (!phone) throw new Error("That phone does not exist.")
  if (!account) throw new Error(appGoneWords())
  if (!appHasWalk(account.app, request.kind)) throw new Error(`Date does not do that on ${appName(account.app)}.`)
  if (account.phoneId !== phone.id) throw new Error(`${phone.name} is not the phone ${appName(account.app)} runs on.`)
  const paused = ALLOWED_WHILE_PAUSED.includes(request.kind) ? null : await pauseOn(request.accountId, db)
  if (paused) throw new Error(pausedRefusal(paused))
  if (!phone.keyEncrypted) throw new Error(`${phone.name} is not paired. Pair it under Phone and profile on the dashboard first.`)
  if (!phone.inControl) throw new Error(`Date is switched off for ${phone.name}. Switch it on under Phone and profile on the dashboard first.`)
  const skill = skillFor(account.app, request.kind)
  const missing = skill && skillMissing(phone.can, skill)
  if (missing) throw new Error(missing)
  if (account.stoppedReason) {
    throw new Error(`${stopReasonWords(account.stoppedReason, account.app)}. Click Resume under Phone and profile on the dashboard once it is sorted.`)
  }
  const settings = await readDatingSettings(request.accountId, db)
  const refusal = await walkRefusal({ accountId: request.accountId, app: account.app, timeZone: phone.timeZone }, request.kind, settings, db, now, messageOf(request.input))
  if (refusal && refusal.limit !== "gap") throw new Error(refusal.words)
  return phone
}

/**
 * Puts a walk on a phone's list, once `checkWalkAllowed` says it may go. The
 * same walk already waiting is not added twice.
 */
export async function queueWalk(request: WalkRequest, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  const input = request.input ?? {}
  const phone = await checkWalkAllowed(request, db, now)

  const [same] = await db
    .select({ id: dateWalks.id })
    .from(dateWalks)
    .where(
      and(
        eq(dateWalks.phoneId, phone.id),
        eq(dateWalks.accountId, request.accountId),
        eq(dateWalks.kind, request.kind),
        sql`${dateWalks.input} = ${JSON.stringify(input)}::jsonb`,
        inArray(dateWalks.status, ["waiting", "running"])
      )
    )
    .limit(1)
  if (same) return same.id

  const id = uuid()
  await db.insert(dateWalks).values({
    id,
    userId: request.userId,
    workspaceId: phone.workspaceId,
    phoneId: phone.id,
    accountId: request.accountId,
    kind: request.kind,
    input,
    askedBy: request.askedBy,
    createdAt: now,
  })
  return id
}

/** The message a send was written down as, or empty for any other walk. */
function messageOf(input: Record<string, unknown> | undefined): string {
  return typeof input?.messageId === "string" ? input.messageId : ""
}

type WalkRow = typeof dateWalks.$inferSelect

/**
 * Takes the phone's oldest waiting walk, when none is running on it, in one
 * statement, so two processes never run the same walk. A walk whose app is
 * paused or stopped, or that a limit stops now, is cancelled with the
 * reason, except a swipe waiting out the few seconds between swipes, which
 * waits.
 */
export async function claimNextWalk(phoneId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<WalkRow | null> {
  for (let tries = 0; tries < 5; tries += 1) {
    const [next] = await db
      .select()
      .from(dateWalks)
      .where(and(eq(dateWalks.phoneId, phoneId), eq(dateWalks.status, "waiting")))
      .orderBy(asc(dateWalks.createdAt))
      .limit(1)
    if (!next) return null
    const [phone] = await db.select().from(datePhones).where(eq(datePhones.id, phoneId)).limit(1)
    if (!phone || !phone.keyEncrypted || !phone.inControl) return null
    const [account] = await db.select().from(dateAccounts).where(eq(dateAccounts.id, next.accountId)).limit(1)
    const [settings, paused] = await Promise.all([readDatingSettings(next.accountId, db), ALLOWED_WHILE_PAUSED.includes(next.kind) ? null : pauseOn(next.accountId, db)])
    const refusal = !account
      ? { limit: "gone" as const, words: appGoneWords() }
      : paused
        ? { limit: "paused" as const, words: pausedRefusal(paused) }
        : account.stoppedReason
          ? { limit: "stopped" as const, words: `${stopReasonWords(account.stoppedReason, account.app)}, so this was not done.` }
          : await walkRefusal({ accountId: account.id, app: account.app, timeZone: phone.timeZone }, next.kind, settings, db, now, messageOf(next.input))
    if (refusal?.limit === "gap") return null
    if (refusal) {
      await db
        .update(dateWalks)
        .set({ status: "cancelled", error: refusal.words, finishedAt: now })
        .where(and(eq(dateWalks.id, next.id), eq(dateWalks.status, "waiting")))
      await settleWalkMessage(next, "failed", refusal.words, db)
      continue
    }
    const late = await tooLateForTheAi(next, db, now)
    if (late) {
      await db
        .update(dateWalks)
        .set({ status: "cancelled", error: late, finishedAt: now })
        .where(and(eq(dateWalks.id, next.id), eq(dateWalks.status, "waiting")))
      // Never typed and never the member's, so it is taken away and the next pass writes afresh. A heart is taken off the message it was for.
      if (next.kind === "react") await takeHeartOff(messageOf(next.input), db)
      else await withdrawMessages(messageIdsOf(next.input), db)
      continue
    }
    const claimed = await db.execute(sql`
      UPDATE "date_walks"
      SET "status" = 'running', "started_at" = ${now}, "lease_until" = ${new Date(now.getTime() + LEASE_MS)}
      WHERE "date_walks"."id" = ${next.id}
        AND "date_walks"."status" = 'waiting'
        AND NOT EXISTS (
          SELECT 1 FROM "date_walks" AS "busy"
          WHERE "busy"."phone_id" = ${phoneId} AND "busy"."status" = 'running'
        )
      RETURNING "date_walks"."id"
    `)
    if (!(claimed.rows as unknown[]).length) return null
    const [row] = await db.select().from(dateWalks).where(eq(dateWalks.id, next.id)).limit(1)
    return row ?? null
  }
  return null
}

/**
 * Why a message or a heart the AI sends by itself may not go after all, asked as the phone
 * takes it: it may have waited behind other walks while they wrote again, the
 * member starred them, or a date began (`automaticGate`). Null when it may.
 */
async function tooLateForTheAi(walk: WalkRow, db: CustomShellDb, now: Date): Promise<string | null> {
  if (walk.askedBy !== "ai" || (walk.kind !== "send-message" && walk.kind !== "react")) return null
  const [match] = await db.select().from(dateMatches).where(eq(dateMatches.id, String(walk.input.matchId ?? ""))).limit(1)
  if (!match) return null
  const chatId = typeof walk.input.chatId === "string" ? walk.input.chatId : null
  // The draft it came from is gone already. What waits now, if anything, is another one.
  const asItWas = { ...match, draftKind: "reply" as const, draftNamesDay: false, draftWaits: false }
  const gate = (await automaticGates(match, [{ match: asItWas, chatId }], db, now)).get(match.id)
  return gate && !gate.go ? gate.why : null
}

/** A send walk that never ran leaves its message as not sent, with the reason, and so does the rest of its short burst. A heart is a draft again. */
async function settleWalkMessage(walk: WalkRow, status: "failed", error: string, db: CustomShellDb) {
  if (walk.kind === "react") await giveTheHeartBack(walk, error, db)
  if (walk.kind === "delete-contact") await sayTheContactStays(walk, error, db)
  if (!SENDS.includes(walk.kind)) return
  const ids = messageIdsOf(walk.input)
  if (!ids.length) return
  await db
    .update(dateMessages)
    .set({ status, error })
    .where(and(inArray(dateMessages.id, ids), eq(dateMessages.status, "sending")))
}

export type RunOptions = {
  /** Stands in for the phone, in tests. */
  drive?: PhoneDriver
  now?: () => Date
}

/**
 * Runs one claimed walk to its end and writes how it ended. Never throws: a
 * walk that fails is written as failed, with the reason in words and a
 * picture of the screen it stopped on.
 *
 * An app that froze is closed, opened again and the walk started over, once
 * (part 6 of "facebook/01"). Never after anything was typed or pressed that
 * can't be taken back: a message half-typed into a frozen app may have gone,
 * and a like or a report may have counted, so that walk fails instead.
 */
export async function runWalk(walk: WalkRow, db: CustomShellDb = defaultDb, options: RunOptions = {}): Promise<void> {
  const clock = options.now ?? (() => new Date())
  const [[phone], [account]] = await Promise.all([
    db.select().from(datePhones).where(eq(datePhones.id, walk.phoneId)).limit(1),
    db.select({ app: dateAccounts.app, versionChecked: dateAccounts.versionChecked, testAddress: dateAccounts.testAddress }).from(dateAccounts).where(eq(dateAccounts.id, walk.accountId)).limit(1),
  ])
  if (!phone || !account) return
  const screens = screensOn(account.app, phone)
  const runner = APPS[account.app].walks[walk.kind]
  if (!screens || !runner) {
    await db
      .update(dateWalks)
      .set({ status: "failed", error: `Date does not do that on ${appName(account.app)}.`, finishedAt: clock() })
      .where(eq(dateWalks.id, walk.id))
    return
  }
  const walkPhone = { id: phone.id, userId: phone.userId, workspaceId: phone.workspaceId, name: phone.name, accountId: walk.accountId }
  const toPhone: PhoneDriver = options.drive ?? ((kind, payload, limit) => callPhone(walkPhone, walk.id, kind, payload, limit, db))
  const drive: PhoneDriver = async (kind, payload, limit) => {
    // The lease moves on before every step, so a slow phone is never taken for a dropped walk.
    await db.update(dateWalks).set({ leaseUntil: new Date(clock().getTime() + LEASE_MS) }).where(eq(dateWalks.id, walk.id))
    return toPhone(kind, payload, limit)
  }
  const ctx: WalkContext = { phone: walkPhone, app: screens, walkId: walk.id, taught: await taughtLabels(walk.accountId, screens, db), drive, db, now: clock }
  let kit = walkKit(ctx)

  try {
    let result: Record<string, unknown>
    try {
      result = await runner(ctx, kit, walk.input, walk.askedBy)
    } catch (error) {
      if (!(error instanceof FrozenError) || kit.committed) throw error
      await kit.closeApp()
      kit = walkKit(ctx)
      result = { ...(await runner(ctx, kit, walk.input, walk.askedBy)), restarted: true }
    }
    await db
      .update(dateWalks)
      .set({ status: "done", result, error: "", finishedAt: clock() })
      .where(eq(dateWalks.id, walk.id))
    await followUp(walk, result, db, clock())
  } catch (error) {
    let words: string
    let shot: Buffer | null = kit.lastSeen?.shot ?? null
    const missing = error instanceof StopScreenError || error instanceof WalkError ? error.missing : []
    if (error instanceof StopScreenError && error.reason === "left_dating") {
      // Tyler, 22 Oct 2026, "Stop until Resume": a step that left Dating stops everything on the phone,
      // so every app on it stops, each until its own Resume.
      const onPhone = await db.select({ id: dateAccounts.id, userId: dateAccounts.userId, workspaceId: dateAccounts.workspaceId, app: dateAccounts.app }).from(dateAccounts).where(eq(dateAccounts.phoneId, phone.id))
      for (const each of onPhone) await stopAppForScreen({ ...each, phoneId: phone.id }, error, db, clock())
      words = `${stopReasonWords(error.reason, account.app)}. Everything on the phone has stopped until you click Resume under Phone and profile on the dashboard.`
      shot = null
    } else if (error instanceof StopScreenError) {
      await stopAppForScreen({ id: walk.accountId, userId: walk.userId, workspaceId: walk.workspaceId, app: account.app, phoneId: phone.id }, error, db, clock())
      words = `${stopReasonWords(error.reason, account.app)}. Everything on ${appName(account.app)} has stopped until you click Resume under Phone and profile on the dashboard.`
      shot = null
    } else if (error instanceof FrozenError) {
      words = kit.committed
        ? `${error.message} Something had already been typed or pressed, so it was not started over. Check the phone to see whether it went through.`
        : `${error.message} It was closed and opened again once, and froze again.`
      shot = error.shot ?? shot
    } else if (error instanceof WalkError) {
      words = error.message
      shot = error.shot ?? shot
    } else if (error instanceof PhoneActionError) {
      words = error.message
    } else {
      console.error(`Walk ${walk.kind} failed`, error)
      words = "Something went wrong on the server during this. It is in the server's log."
    }
    await db
      .update(dateWalks)
      .set({ status: "failed", error: words.slice(0, 2_000), finishedAt: clock() })
      .where(eq(dateWalks.id, walk.id))
    // A send that never reached typing is not sent; one that did stays unsure for the next read of the chat.
    await settleWalkMessage(walk, "failed", words.slice(0, 2_000), db)
    // A chat app holds more than the member's leads: a walk that failed there keeps its reason and no picture.
    if (shot && !screens.private) await keepFailurePicture(walk, shot, db, clock())
    if (missing.length) {
      if (!screens.private) await keepMissingScreens(walk, missing, db, clock())
      if (error instanceof WalkError) await checkAfterMissing({ id: walk.accountId, userId: walk.userId, app: account.app, versionChecked: account.versionChecked, testAddress: account.testAddress }, phone, db, clock())
    }
  } finally {
    await forgetWalkScreenshots(walk.id, db, Boolean(screens.private))
  }
}

/**
 * A walk that failed for a missing button has every button looked for right
 * after it. The check finds them all and nothing is missing after all, or it
 * stops the app until the member clicks the right box, so nothing swipes or
 * sends past a button that moved. In quiet hours the check waits for a click.
 */
async function checkAfterMissing(account: { id: string; userId: string; app: AnyApp; versionChecked: string; testAddress: string }, phone: typeof datePhones.$inferSelect, db: CustomShellDb, now: Date): Promise<void> {
  try {
    await checkButtons(account, phone, "ai", db, now)
  } catch (error) {
    console.error("The check after a missing button could not be asked for", error)
  }
}

/** The screens a button could not be found on, kept for the member to click it there. */
async function keepMissingScreens(walk: WalkRow, missing: MissingButton[], db: CustomShellDb, now: Date): Promise<void> {
  try {
    await keepMissing({ accountId: walk.accountId, userId: walk.userId, workspaceId: walk.workspaceId }, missing, db, now)
  } catch (error) {
    console.error("The screen of a missing button could not be kept", error)
  }
}

/** The screen a failed walk stopped on, kept on its last step so Phone and profile on the dashboard can show where it went wrong. */
async function keepFailurePicture(walk: WalkRow, shot: Buffer, db: CustomShellDb, now: Date): Promise<void> {
  try {
    const [last] = await db
      .select({ id: datePhoneActions.id })
      .from(datePhoneActions)
      .where(eq(datePhoneActions.walkId, walk.id))
      .orderBy(desc(datePhoneActions.createdAt))
      .limit(1)
    if (!last) return
    await addStepPictures(last.id, [await keepPicture(walk.userId, shot, "step", db, now)], db)
  } catch (error) {
    console.error("The picture of a failed walk could not be kept", error)
  }
}

/**
 * What a finished walk leads to: a chat list with changed conversations has
 * each one read; a check after an update marks the version checked; Facebook
 * Dating's break, read back, is kept on the app's account.
 */
async function followUp(walk: WalkRow, result: Record<string, unknown>, db: CustomShellDb, now: Date): Promise<void> {
  if (walk.kind === "test-chat" && result.tested === true) {
    await db.update(dateAccounts).set({ testedAt: now, versionChecked: typeof result.version === "string" ? result.version : "", updatedAt: now }).where(eq(dateAccounts.id, walk.accountId))
    return
  }
  if (walk.kind === "check-labels" && typeof result.version === "string") {
    const [account] = await db.select({ app: dateAccounts.app }).from(dateAccounts).where(eq(dateAccounts.id, walk.accountId)).limit(1)
    if (account && isChatApp(account.app)) {
      await db.update(dateAccounts).set({ versionChecked: result.version, updatedAt: now }).where(eq(dateAccounts.id, walk.accountId))
    } else {
      const column = account?.app === "facebook" ? { facebookVersionChecked: result.version } : { tinderVersionChecked: result.version }
      await db.update(datePhones).set(column).where(eq(datePhones.id, walk.phoneId))
    }
    await clearMissing(walk.accountId, db)
    return
  }
  if (walk.kind === "set-break" && typeof result.breakOn === "boolean") {
    await db.update(dateAccounts).set({ appBreak: result.breakOn, appBreakAt: now }).where(eq(dateAccounts.id, walk.accountId))
    return
  }
  if (walk.kind === "block" && result.blocked === true && typeof walk.input.matchId === "string") {
    // The member's own click ended it, so the lead is over (part 17 of "features/12").
    await db.update(dateMatches).set({ ...NO_DRAFT, endedAt: now, endedLine: "", endedBy: null, updatedAt: now }).where(eq(dateMatches.id, walk.input.matchId))
    return
  }
  if (walk.kind !== "read-matches" || !Array.isArray(result.toRead)) return
  for (const matchId of result.toRead) {
    if (typeof matchId !== "string") continue
    try {
      await queueWalk({ userId: walk.userId, accountId: walk.accountId, phoneId: walk.phoneId, kind: "read-conversation", input: { matchId }, askedBy: walk.askedBy }, db, now)
    } catch (error) {
      console.error("A conversation could not be put on the list", error)
    }
  }
}

/** Their message has no heart on its way any more. False when there was none. */
async function takeHeartOff(messageId: string, db: CustomShellDb): Promise<boolean> {
  const taken = await db
    .update(dateMessages)
    .set({ reaction: "" })
    .where(and(eq(dateMessages.id, messageId), eq(dateMessages.reaction, REACTION_ON_ITS_WAY)))
    .returning({ id: dateMessages.id })
  return taken.length > 0
}

/** A contact Date made that the phone did not delete. The name goes from the walk whatever became of it, because the person was to be forgotten, and the member is told how to find the contact. */
async function sayTheContactStays(walk: WalkRow, why: string, db: CustomShellDb): Promise<void> {
  const from = /\(([^()]+)\)$/.exec(String(walk.input.name ?? ""))?.[1]
  const words = `${why} A contact Date made is still on the phone. Delete it there${from ? `: its name ends in (${from})` : ""}.`
  await db.update(dateWalks).set({ input: {}, error: words.slice(0, 2_000) }).where(eq(dateWalks.id, walk.id))
}

/** A heart the phone could not put on their message: it is the draft again, waiting for the member, with why. */
async function giveTheHeartBack(walk: WalkRow, why: string, db: CustomShellDb, now: Date = new Date()): Promise<void> {
  const { matchId, chatId, messageId } = walk.input
  if (typeof matchId !== "string" || typeof chatId !== "string" || typeof messageId !== "string") return
  if (!(await takeHeartOff(messageId, db))) return
  await db
    .update(dateMatches)
    .set({ ...NO_DRAFT, draft: HEART, draftKind: "react", draftMadeAt: now, draftForMessageId: messageId, draftChatId: chatId, draftWaits: true, draftWhy: `The heart did not go: ${why}`.slice(0, 300), updatedAt: now })
    .where(and(eq(dateMatches.id, matchId), eq(dateMatches.draft, "")))
}

/**
 * A stop screen: the app stops doing anything until Resume. Its loop is
 * switched off, its walks waiting are cancelled, what was waiting on the
 * phone for it is called off, and the screen is kept so the dashboard's Phone
 * panel shows what the app said. Another app on the same phone carries on.
 *
 * Out of likes is the one stop that ends by itself (part 20 of
 * "features/10"): when the app names its wait, the moment it ends is kept, and
 * whether swiping was running, for `afterOutOfLikes` in the worker. One that
 * names no wait stays for Resume, like every other stop screen.
 */
async function stopAppForScreen(
  account: { id: string; userId: string; workspaceId: string; app: AnyApp; phoneId: string },
  stop: StopScreenError,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  let pictureId: string | null = null
  if (stop.shot && !isChatApp(account.app)) {
    try {
      pictureId = await keepPicture(account.userId, stop.shot, "stop", db, now)
    } catch (error) {
      console.error("The stop screen's picture could not be kept", error)
    }
  }
  const words = stopReasonWords(stop.reason, account.app)
  const seconds = stop.reason === "out_of_likes" ? outOfLikesWait(stop.words) : null
  await db
    .update(dateAccounts)
    .set({
      stoppedReason: stop.reason,
      stoppedAt: now,
      stoppedWords: seconds === null ? stop.words.slice(0, 600) : outOfLikesWaitWords(seconds, account.app),
      stoppedPictureId: pictureId,
      lookAgainAt: seconds === null ? null : new Date(now.getTime() + seconds * 1_000 + LOOK_AGAIN_AFTER_MS),
      swipingAtStop: seconds === null ? false : sql`${dateAccounts.running} or ${dateAccounts.swipingAtStop}`,
      running: false,
      stopWhy: words,
      stopWhyAt: now,
      updatedAt: now,
    })
    .where(eq(dateAccounts.id, account.id))
  await noteStop(account, words, db, now)
  await cancelAppWalks(account.id, `${words}, so this was not done.`, db, now)
  await cancelPhoneActions(account.phoneId, `${words}.`, db, now)
}

/** A minute after the wait the app named, so its own clock has passed it too. */
const LOOK_AGAIN_AFTER_MS = 60_000

function outOfLikesWaitWords(seconds: number, app: AnyApp): string {
  const total = Math.max(1, Math.round(seconds / 60))
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  const parts = [hours ? `${hours} hour${hours === 1 ? "" : "s"}` : "", minutes ? `${minutes} minute${minutes === 1 ? "" : "s"}` : ""]
  return `${appName(app)} gives likes again in about ${parts.filter(Boolean).join(" ")}.`
}

/** Cancels every walk still waiting for one app, with the reason. A send that never ran is marked not sent. */
export async function cancelAppWalks(accountId: string, reason: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const cancelled = await db
    .update(dateWalks)
    .set({ status: "cancelled", error: reason, finishedAt: now })
    .where(and(eq(dateWalks.accountId, accountId), eq(dateWalks.status, "waiting")))
    .returning()
  for (const walk of cancelled) await settleWalkMessage(walk, "failed", reason, db)
}

/** Calls off what waits on the phone's list to go out in one chat app chat, with the reason. */
export async function cancelSends(chatId: string, reason: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const cancelled = await db
    .update(dateWalks)
    .set({ status: "cancelled", error: reason, finishedAt: now })
    .where(and(inArray(dateWalks.kind, [...SENDS, "react"]), eq(dateWalks.status, "waiting"), sql`${dateWalks.input}->>'chatId' = ${chatId}`))
    .returning()
  for (const walk of cancelled) await settleWalkMessage(walk, "failed", reason, db)
}

/**
 * Resume under Phone and profile on the dashboard: the app's stop is cleared and
 * the app is looked at again at once. If the same screen is still there, it
 * stops again, with how long the app says is left. A stop for buttons that
 * went missing after an update runs the check again instead (part 7). The
 * app's distance and ages are set again from Date's on the next pass after
 * that. The worker does the same by itself once out of likes has passed, and
 * only then does swiping start again: the member's Resume starts nothing.
 */
export async function resumeApp(
  account: { id: string; userId: string; app: AnyApp; phoneId: string | null },
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  askedBy: "member" | "ai" = "member"
): Promise<string> {
  if (!account.phoneId) throw new Error(noPhoneWords(account.app))
  const [before] = await db.select().from(dateAccounts).where(and(eq(dateAccounts.id, account.id), eq(dateAccounts.userId, account.userId))).limit(1)
  if (!before) throw new Error(appGoneWords(account.app))
  const [phone] = await db.select().from(datePhones).where(and(eq(datePhones.id, account.phoneId), eq(datePhones.userId, account.userId))).limit(1)
  if (!phone) throw new Error("That phone does not exist.")
  await db
    .update(dateAccounts)
    .set({
      stoppedReason: null,
      stoppedAt: null,
      stoppedWords: "",
      stoppedPictureId: null,
      lookAgainAt: null,
      ...(askedBy === "member" ? { swipingAtStop: false } : {}),
      discoveryOwed: true,
      updatedAt: now,
    })
    .where(eq(dateAccounts.id, account.id))
  if (before.stoppedReason === "app_changed") return checkButtons(before, phone, askedBy, db, now)
  return queueWalk({ userId: account.userId, accountId: account.id, phoneId: phone.id, kind: "who-is-signed-in", askedBy }, db, now)
}

type VersionedPhone = Pick<typeof datePhones.$inferSelect, "id" | "facebookVersion" | "tinderVersion" | "facebookVersionChecked" | "tinderVersionChecked" | "chatAppVersions">

/** The app's version on the phone, and the one whose buttons a check last found. Both empty for an app that is not there. */
export function versionOnPhone(account: { app: AnyApp; versionChecked: string }, phone: VersionedPhone): { version: string; checked: string } {
  if (isChatApp(account.app)) return { version: phone.chatAppVersions[account.app] ?? "", checked: account.versionChecked }
  return account.app === "facebook" ? { version: phone.facebookVersion, checked: phone.facebookVersionChecked } : { version: phone.tinderVersion, checked: phone.tinderVersionChecked }
}

/** Puts the read-only check of the app's buttons on the phone's list, for the version on the phone now. */
export async function checkButtons(
  account: { id: string; userId: string; app: AnyApp; versionChecked: string; testAddress: string },
  phone: VersionedPhone,
  askedBy: "member" | "ai",
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string> {
  const { version } = versionOnPhone(account, phone)
  return queueWalk({ userId: account.userId, accountId: account.id, phoneId: phone.id, kind: "check-labels", input: { version, ...(isChatApp(account.app) ? { address: account.testAddress } : {}) }, askedBy }, db, now)
}

/**
 * Walks whose lease ran out belonged to a process that stopped. They are
 * marked as stopped part-way; a message that was mid-send stays unsure for
 * the next read of its chat to settle, or not sent if Send was never tapped.
 */
export async function expireWalkLeases(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const dropped = await db
    .update(dateWalks)
    .set({ status: "failed", error: "Stopped part-way: the server restarted while this was running.", finishedAt: now })
    .where(and(eq(dateWalks.status, "running"), isNotNull(dateWalks.leaseUntil), lt(dateWalks.leaseUntil, now)))
    .returning()
  if (!dropped.length) return
  const apps = await db.select({ id: dateAccounts.id, app: dateAccounts.app }).from(dateAccounts).where(inArray(dateAccounts.id, dropped.map((walk) => walk.accountId)))
  for (const walk of dropped) {
    await settleWalkMessage(walk, "failed", "The server restarted before it was typed, so it was not sent.", db)
    await forgetWalkScreenshots(walk.id, db, apps.some((account) => account.id === walk.accountId && isChatApp(account.app)))
  }
}

/** Walks running in this process, so one pass never starts a walk another pass of the same process started. */
const running = new Set<string>()

/**
 * One pass of the job list: drop walks whose process went, then start the
 * next walk on every phone with one waiting and none running. Returns the
 * walks it started, still going, so a test can wait for them; the background
 * pass does not wait.
 */
export async function runWalkList(db: CustomShellDb = defaultDb, now: Date = new Date(), options: RunOptions = {}): Promise<Promise<void>[]> {
  await expireWalkLeases(db, now)
  const phones = await db
    .selectDistinct({ phoneId: dateWalks.phoneId })
    .from(dateWalks)
    .where(eq(dateWalks.status, "waiting"))
  const started: Promise<void>[] = []
  for (const { phoneId } of phones) {
    const walk = await claimNextWalk(phoneId, db, now)
    if (!walk || running.has(walk.id)) continue
    running.add(walk.id)
    started.push(
      runWalk(walk, db, options)
        .catch((error) => console.error("A walk could not be run", error))
        .finally(() => running.delete(walk.id))
    )
  }
  return started
}

/** Whether a phone has a walk running or waiting, for any app on it. */
export async function phoneIsBusy(phoneId: string, db: CustomShellDb = defaultDb): Promise<boolean> {
  const [busy] = await db
    .select({ id: dateWalks.id })
    .from(dateWalks)
    .where(and(eq(dateWalks.phoneId, phoneId), inArray(dateWalks.status, ["waiting", "running"])))
    .limit(1)
  return Boolean(busy)
}
