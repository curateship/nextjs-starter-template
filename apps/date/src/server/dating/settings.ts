import { and, eq, isNull, ne, sql } from "drizzle-orm"
import type { z } from "zod"

import { checkedAddress } from "@/lib/dating/chat-address"
import { appName, isChatApp, type AnyApp, type ChatApp } from "@/lib/dating/options"
import {
  chatAppOrderShape,
  datingMemberShape,
  datingRulesProblem,
  datingRulesShape,
  datingYouProblem,
  datingYouShape,
  hourWindowsOverlap,
  moveAtScoreShape,
  pauseSwipingShape,
  rulesShapeOf,
  spendCapShape,
  swipeWindows,
  swipeWindowWords,
  type DatingMemberSettings,
  type DatingRules,
  type DatingSettings,
  type DatingYou,
} from "@/lib/dating/settings"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateChats, dateMatches } from "@/server/tinder/schema"

import { accountsMember, memberIs, memberIsOwner, type DatingMember } from "./members"
import { dateAccounts, dateMembers, dateSettings } from "./schema"

/**
 * The Dating settings, kept in two places (Tyler, 23 Dec 2026: "You once,
 * Rules per app"): You and the AI spend cap once for the member, and one set
 * of Rules per app. Each is saved by itself, so a change to one app's Rules
 * never touches another's.
 */

/** What saving an app's Rules needs to know about it. */
export type RulesOwner = { id: string; app: AnyApp; phoneId: string | null; userId: string; workspaceId: string }

/** Saved values read through their shape. One that no longer passes its check takes its default, so one bad value never blanks the rest. */
function readThrough<Shape extends z.ZodRawShape>(shape: z.ZodObject<Shape>, saved: Record<string, unknown> | undefined): z.infer<z.ZodObject<Shape>> {
  const result: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(shape.shape) as Array<[string, z.ZodType]>) {
    const parsed = field.safeParse(saved?.[key])
    result[key] = parsed.success ? parsed.data : field.parse(undefined)
  }
  return result as z.infer<z.ZodObject<Shape>>
}

/** You and the cap, every value filled in. */
export async function readMemberSettings(member: DatingMember, db: CustomShellDb = defaultDb): Promise<DatingMemberSettings> {
  const [row] = await db.select({ values: dateMembers.values }).from(dateMembers).where(memberIs(member)).limit(1)
  return readThrough(datingMemberShape, row?.values)
}

/** One app's Rules, every value filled in. */
export async function readDatingRules(accountId: string, db: CustomShellDb = defaultDb): Promise<DatingRules> {
  const [row] = await db
    .select({ app: dateAccounts.app, values: dateSettings.values })
    .from(dateAccounts)
    .leftJoin(dateSettings, eq(dateSettings.accountId, dateAccounts.id))
    .where(eq(dateAccounts.id, accountId))
    .limit(1)
  return readThrough(row ? rulesShapeOf(row.app) : datingRulesShape, row?.values ?? undefined)
}

/** Every app's Rules, by its account's id. */
export async function rulesByAccount(member: DatingMember, db: CustomShellDb = defaultDb): Promise<Map<string, DatingRules>> {
  const rows = await db
    .select({ id: dateAccounts.id, app: dateAccounts.app, values: dateSettings.values })
    .from(dateAccounts)
    .leftJoin(dateSettings, eq(dateSettings.accountId, dateAccounts.id))
    .where(memberIsOwner(dateAccounts, member))
  return new Map(rows.map((row) => [row.id, readThrough(rulesShapeOf(row.app), row.values ?? undefined)]))
}

/** Everything one app runs on: the member's own settings and the app's Rules, for its walks, its loop and the AI. */
export async function readDatingSettings(accountId: string, db: CustomShellDb = defaultDb): Promise<DatingSettings> {
  const [row] = await db
    .select({ app: dateAccounts.app, rules: dateSettings.values, own: dateMembers.values })
    .from(dateAccounts)
    .leftJoin(dateSettings, eq(dateSettings.accountId, dateAccounts.id))
    .leftJoin(dateMembers, accountsMember)
    .where(eq(dateAccounts.id, accountId))
    .limit(1)
  return { ...readThrough(datingMemberShape, row?.own ?? undefined), ...readThrough(row ? rulesShapeOf(row.app) : datingRulesShape, row?.rules ?? undefined) }
}

/**
 * Another app on the same phone with a swiping window that shares an hour with
 * one of these, in words, or null. The phone runs one app at a time.
 */
export async function scheduleClash(
  owner: Pick<RulesOwner, "id" | "phoneId">,
  rules: DatingRules,
  db: CustomShellDb
): Promise<string | null> {
  const mine = swipeWindows(rules)
  if (!owner.phoneId || !mine.length) return null
  const others = await db
    .select({ id: dateAccounts.id, app: dateAccounts.app })
    .from(dateAccounts)
    .where(and(eq(dateAccounts.phoneId, owner.phoneId), ne(dateAccounts.id, owner.id)))
  for (const other of others) {
    const theirs = swipeWindows(await readDatingRules(other.id, db))
    const clash = theirs.filter((window) => mine.some((own) => hourWindowsOverlap(own, window)))
    if (!clash.length) continue
    return `${appName(other.app)} swipes on this phone from ${swipeWindowWords(clash)}. Pick hours that don't overlap it.`
  }
  return null
}

/** Writes some of the member's own values, worked out from what is kept, over it, and returns those. A second save at the same moment waits, so neither drops the other's. */
export async function keepMemberValues<Change extends Partial<DatingMemberSettings>>(
  member: DatingMember,
  change: (kept: DatingMemberSettings) => Change,
  db: CustomShellDb,
  now: Date
): Promise<Change> {
  // The row first: a member who never saved anything has none. The lock then keeps a second save waiting for this one.
  return db.transaction(async (tx) => {
    await tx.insert(dateMembers).values({ userId: member.userId, workspaceId: member.workspaceId, updatedAt: now }).onConflictDoNothing()
    const [row] = await tx.select({ values: dateMembers.values }).from(dateMembers).where(memberIs(member)).for("update")
    const changed = change(readThrough(datingMemberShape, row.values))
    await tx
      .update(dateMembers)
      .set({ values: { ...row.values, ...changed }, updatedAt: now })
      .where(memberIs(member))
    return changed
  })
}

/**
 * Saves You, once for every app. When the ages or the distance changed, each
 * app's own filters are owed a change too: its phone sets them on its next
 * free pass.
 */
export async function saveDatingYou(member: DatingMember, values: DatingYou, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<DatingYou> {
  const checked = datingYouShape.parse(values)
  const you = { ...checked, examples: checked.examples.map((line) => line.trim()).filter(Boolean) }
  const problem = datingYouProblem(you)
  if (problem) throw new Error(problem)
  const before = await readMemberSettings(member, db)
  await keepMemberValues(member, () => you, db, now)
  if (before.maxDistanceKm !== you.maxDistanceKm || before.ageMin !== you.ageMin || before.ageMax !== you.ageMax) {
    await db
      .update(dateAccounts)
      .set({ discoveryOwed: true })
      .where(memberIsOwner(dateAccounts, member))
  }
  return you
}

/** Saves the one monthly cap on AI spend, across every app. */
export async function saveSpendCap(member: DatingMember, dollars: number, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const spendCapDollars = spendCapShape.parse(dollars)
  await keepMemberValues(member, () => ({ spendCapDollars }), db, now)
}

/** Saves how many waiting leads hold the swiping, across every app, or null for no limit (part 6 of "features/14"). */
export async function savePauseSwiping(member: DatingMember, leads: number | null, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const pauseSwipingAt = pauseSwipingShape.parse(leads)
  await keepMemberValues(member, () => ({ pauseSwipingAt }), db, now)
}

/** Saves how leads move to a chat app: the member's order of the apps, and the score from which the AI suggests it (parts 9 and 11 of "features/12"). */
export async function saveMoving(member: DatingMember, values: { chatAppOrder: ChatApp[]; moveAtScore: number }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const moving = { chatAppOrder: chatAppOrderShape.parse(values.chatAppOrder), moveAtScore: moveAtScoreShape.parse(values.moveAtScore) }
  await keepMemberValues(member, () => moving, db, now)
}

/** The leads whose draft goes out on this app: a chat app's answer its own chats, and never wait on the dating app's switch. */
export function draftsOnApp(account: Pick<RulesOwner, "id" | "app">) {
  return isChatApp(account.app)
    ? sql`${dateMatches.draftChatId} in (select ${dateChats.id} from ${dateChats} where ${dateChats.accountId} = ${account.id})`
    : and(eq(dateMatches.accountId, account.id), isNull(dateMatches.draftChatId))
}

/**
 * Saves one app's Rules. Refused with the reason when a value fails its
 * check, two values disagree, or the swiping hours overlap another app's on
 * the same phone.
 *
 * Automate switched off: drafts keep their words but lose their send time, so
 * switching it on again later never sends an old draft at once.
 */
export async function saveDatingRules(owner: RulesOwner, values: DatingRules, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<DatingRules> {
  const checked = rulesShapeOf(owner.app).parse(values)
  // A number or username the AI may give out is checked whole, because it is sent exactly as it is typed here.
  const rules = { ...checked, giveAddress: isChatApp(owner.app) && checked.giveAddress ? checkedAddress(owner.app, checked.giveAddress) : "" }
  const problem = datingRulesProblem(rules) ?? (await scheduleClash(owner, rules, db))
  if (problem) throw new Error(problem)
  await db
    .insert(dateSettings)
    .values({ accountId: owner.id, userId: owner.userId, workspaceId: owner.workspaceId, values: rules, updatedAt: now })
    .onConflictDoUpdate({ target: dateSettings.accountId, set: { values: rules, updatedAt: now } })
  if (!rules.automate) {
    await db
      .update(dateMatches)
      .set({ draftSendAt: null })
      .where(and(draftsOnApp(owner), ne(dateMatches.draft, "")))
  }
  return rules
}

/** Adds an answer to one of the AI's questions to what the AI may say about the member, on every app. */
export async function addToAboutMe(member: DatingMember, question: string, answer: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const line = question.trim() ? `${question.trim()} ${answer.trim()}` : answer.trim()
  await keepMemberValues(member, (kept) => ({ aboutMe: [kept.aboutMe.trim(), line].filter(Boolean).join("\n").slice(0, 4_000) }), db, now)
}
