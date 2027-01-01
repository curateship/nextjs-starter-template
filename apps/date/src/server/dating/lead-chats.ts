import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm"

import { wantsOtherDay } from "@/lib/dating/date-slots"
import type { LeadChat } from "@/lib/dating/leads"
import { appName, type AnyApp, type ChatApp, type StopReason, type WalkStatus } from "@/lib/dating/options"
import type { DatingRules } from "@/lib/dating/settings"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import type { datePhones } from "@/server/phone/schema"
import { versionOnPhone } from "@/server/tinder/jobs"
import { recentMessages } from "@/server/tinder/limits"
import { dateMatches, dateMessages, dateStrangers, dateWalks } from "@/server/tinder/schema"
import { saidAt } from "@/server/tinder/store"

import type { AppAccount, ChatAccount } from "./accounts"
import { automaticGates, type GateQuestion } from "./gate"
import { memberIsOwner, type DatingMember } from "./members"
import { expectedIn, likeliest } from "./moves"
import { chatsOf } from "./places"
import { SAMPLE_SENDER } from "./samples"
import { dateAccounts } from "./schema"

/**
 * What chats outside the dating app add to the dashboard (task "features/12"):
 * the chat apps set up, the new numbers that may be a lead, and on each lead's
 * row its chats and what it waits on the member for. Reads only.
 */

type MatchRow = typeof dateMatches.$inferSelect

/** What stops an app until Resume, as its line on the dashboard says it. */
export type AppStop = { reason: StopReason; at: Date | null; words: string; pictureId: string | null; lookAgainAt: Date | null }

export function stopOf(account: AppAccount): AppStop | null {
  return account.stoppedReason
    ? { reason: account.stoppedReason, at: account.stoppedAt, words: account.stoppedWords, pictureId: account.stoppedPictureId, lookAgainAt: account.lookAgainAt }
    : null
}

/** One chat app the member set up, as the Chat apps toggle in Settings and Phone and profile show it. */
export type ChatAppView = {
  app: ChatApp
  paused: boolean
  pausedUntil: string
  phoneId: string | null
  stopped: AppStop | null
  /** When the member's own test message was last read back. Before that no lead is written to there. */
  testedAt: Date | null
  /** The number or username the test goes to, and where the last one stands. */
  testAddress: string
  test: { status: WalkStatus; error: string } | null
  /** Its version on the phone, or "" when it is not installed, and whether its buttons have to be found again first. */
  version: string
  buttonsOwed: boolean
  /** The number or username the AI may give out there. */
  giveAddress: string
  rules: Pick<DatingRules, "automate" | "messagesPerHour" | "quietStart" | "quietEnd"> & { timeZone: string }
  messagesThisHour: number
}

export async function chatAppViews(
  accounts: ChatAccount[],
  rulesOf: (accountId: string) => DatingRules,
  phones: Array<typeof datePhones.$inferSelect>,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<ChatAppView[]> {
  if (!accounts.length) return []
  const tests = await db
    .selectDistinctOn([dateWalks.accountId], { accountId: dateWalks.accountId, status: dateWalks.status, error: dateWalks.error })
    .from(dateWalks)
    .where(and(inArray(dateWalks.accountId, accounts.map((account) => account.id)), eq(dateWalks.kind, "test-chat")))
    .orderBy(dateWalks.accountId, desc(dateWalks.createdAt))
  return Promise.all(
    accounts.map(async (account) => {
      const phone = phones.find((row) => row.id === account.phoneId && row.keyEncrypted)
      const rules = rulesOf(account.id)
      const { version, checked } = phone ? versionOnPhone(account, phone) : { version: "", checked: "" }
      const test = tests.find((walk) => walk.accountId === account.id)
      return {
        app: account.app,
        paused: account.pausedAt !== null,
        pausedUntil: account.pausedUntil,
        phoneId: phone?.id ?? null,
        stopped: stopOf(account),
        testedAt: account.testedAt,
        testAddress: account.testAddress,
        test: test ? { status: test.status, error: test.error } : null,
        version,
        buttonsOwed: account.testedAt !== null && version !== "" && version !== checked,
        giveAddress: rules.giveAddress,
        rules: { automate: rules.automate, messagesPerHour: rules.messagesPerHour, quietStart: rules.quietStart, quietEnd: rules.quietEnd, timeZone: phone?.timeZone ?? "" },
        messagesThisHour: phone ? (await recentMessages(account.id, db, now)).lastHour : 0,
      }
    })
  )
}

/** A new number that wrote in a chat app, and the leads it could be, the likeliest first (part 14). */
export type StrangerView = { id: string; app: ChatApp; sender: string; words: string; at: Date; couldBe: Array<{ matchId: string; name: string; from: string }> }

/** The questions still open. One whose leads all wrote from elsewhere since, or were waited for too long, is not asked. */
export async function strangerViews(member: DatingMember, accounts: ChatAccount[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<StrangerView[]> {
  if (!accounts.length) return []
  const rows = await db
    .select()
    .from(dateStrangers)
    .where(and(memberIsOwner(dateStrangers, member), isNull(dateStrangers.notALeadAt)))
    .orderBy(asc(dateStrangers.createdAt))
  const sampleIds = rows.flatMap((row) => (row.senderMark.startsWith(SAMPLE_SENDER) ? [row.senderMark.slice(SAMPLE_SENDER.length)] : []))
  const samples = sampleIds.length
    ? (
        await db
          .select({ matchId: dateMatches.id, theirName: dateMatches.theirName, app: dateAccounts.app })
          .from(dateMatches)
          .innerJoin(dateAccounts, eq(dateAccounts.id, dateMatches.accountId))
          .where(and(memberIsOwner(dateMatches, member), inArray(dateMatches.id, sampleIds)))
      ).map((lead) => ({ matchId: lead.matchId, theirName: lead.theirName, from: appName(lead.app) }))
    : []
  const asked = accounts.filter((account) => rows.some((row) => row.accountId === account.id))
  const expected = new Map(await Promise.all(asked.map(async (account) => [account.id, await expectedIn(account, db, now)] as const)))
  return rows.flatMap((row) => {
    const account = accounts.find((each) => each.id === row.accountId)
    const couldBe = row.senderMark.startsWith(SAMPLE_SENDER) ? samples.filter((lead) => lead.matchId === row.senderMark.slice(SAMPLE_SENDER.length)) : likeliest(row.sender, expected.get(row.accountId) ?? [])
    if (!account || !couldBe.length) return []
    return [{ id: row.id, app: account.app, sender: row.sender, words: row.words, at: row.createdAt, couldBe: couldBe.map((lead) => ({ matchId: lead.matchId, name: lead.theirName, from: lead.from })) }]
  })
}

/** The newest message in every chat of each of these leads, one query for all of them. */
export async function newestPerChat(matchIds: string[], db: CustomShellDb = defaultDb) {
  if (!matchIds.length) return []
  return db
    .selectDistinctOn([dateMessages.matchId, dateMessages.chatId], {
      matchId: dateMessages.matchId,
      chatId: dateMessages.chatId,
      id: dateMessages.id,
      direction: dateMessages.direction,
      status: dateMessages.status,
      kind: dateMessages.kind,
      text: dateMessages.text,
      error: dateMessages.error,
      sendAt: dateMessages.sendAt,
      heldAt: dateMessages.heldAt,
      position: dateMessages.position,
      sentAt: dateMessages.sentAt,
      createdAt: dateMessages.createdAt,
    })
    .from(dateMessages)
    .where(inArray(dateMessages.matchId, matchIds))
    .orderBy(dateMessages.matchId, dateMessages.chatId, desc(dateMessages.position))
}

/** Each lead's newest message, whichever chat it is in: the latest of its chats' own newest. */
export function newestOfLeads<M extends Pick<Awaited<ReturnType<typeof newestPerChat>>[number], "matchId" | "sentAt" | "createdAt">>(perChat: M[]): Map<string, M> {
  const newest = new Map<string, M>()
  for (const message of perChat) {
    const other = newest.get(message.matchId)
    if (!other || saidAt(message) > saidAt(other)) newest.set(message.matchId, message)
  }
  return newest
}

/** The newest message of each of a lead's chats, as `newestPerChat` reads them. */
type NewestInChat = { matchId: string; chatId: string | null; sentAt: Date | null; createdAt: Date }

export type LeadChatFacts = Pick<LeadChat, "places" | "blocked" | "stranger" | "held" | "wantsMove" | "otherDay" | "dateOff" | "askedOut" | "unreachable" | "askMove" | "draftSendsItself" | "unreadCount">

/**
 * Each lead's chats and what they make it wait for. `accounts` is every app of
 * the member's. A draft sends itself only when its app's switch is on and
 * nothing holds it for the member (`automaticGates`), so the list, the reply
 * box and the pass never disagree.
 */
export async function leadChatFacts(
  member: DatingMember,
  matches: MatchRow[],
  known: {
    accounts: AppAccount[]
    rulesOf: (accountId: string) => DatingRules
    newest: NewestInChat[]
    strangers: StrangerView[]
    /** Each lead's app on screen: where they came from. */
    appOf: (match: MatchRow) => AnyApp
    /** Its card's score, or null while the AI has not scored one. */
    scoreOf: (match: MatchRow) => number | null
  },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<Map<string, LeadChatFacts>> {
  const ids = matches.map((match) => match.id)
  const chats = await chatsOf(ids, db)
  const ready = known.accounts.some((account) => account.testedAt && account.phoneId)
  const accountOf = (match: MatchRow) => (match.draftChatId ? (chats.get(match.id)?.find((chat) => chat.id === match.draftChatId)?.accountId ?? match.accountId) : match.accountId)
  const timed: GateQuestion[] = matches.filter((match) => match.draft && match.draftSendAt && known.rulesOf(accountOf(match)).automate).map((match) => ({ match, chatId: match.draftChatId }))
  const [gates, held] = await Promise.all([
    automaticGates(member, timed, db, now),
    ids.length
      ? db
          .selectDistinct({ matchId: dateMessages.matchId })
          .from(dateMessages)
          .where(and(inArray(dateMessages.matchId, ids), eq(dateMessages.status, "later"), isNotNull(dateMessages.heldAt)))
      : [],
  ])
  return new Map(
    matches.map((match) => {
      const theirs = chats.get(match.id) ?? []
      const at = (chatId: string | null) => {
        const message = known.newest.find((row) => row.matchId === match.id && row.chatId === chatId)
        return message ? saidAt(message) : null
      }
      const app = known.appOf(match)
      const ownAt = at(null)
      // Once its dating app was deleted, or for a lead added by hand, the lead is a chat app's own row.
      const outlived = theirs.some((chat) => chat.accountId === match.accountId)
      const lastAt = ownAt ?? (theirs.length ? match.matchedAt : (match.lastMessageAt ?? match.matchedAt))
      const own = outlived && !ownAt ? [] : [{ chatId: null, app, at: lastAt, open: !outlived && !match.unmatchedAt, address: "", canBlock: false }]
      const elsewhere = theirs.map((chat) => ({
        chatId: chat.id,
        app: chat.app as AnyApp,
        at: new Date(Math.max(at(chat.id)?.getTime() ?? 0, chat.startedAt.getTime())),
        open: !chat.leftAt && !chat.unreachableAt && !chat.blockedAt,
        address: chat.address,
        canBlock: !chat.unreachableAt && !chat.blockedAt,
      }))
      const gate = gates.get(match.id)
      return [
        match.id,
        {
          places: [...own, ...elsewhere],
          blocked: theirs.some((chat) => chat.blockedAt),
          unreadCount: match.unreadCount + theirs.reduce((sum, chat) => sum + chat.unreadCount, 0),
          draftSendsItself: gate !== undefined && (gate.go || gate.until !== null),
          stranger: known.strangers.some((stranger) => stranger.couldBe[0].matchId === match.id),
          held: held.some((row) => row.matchId === match.id),
          wantsMove: match.wantsMoveAt !== null,
          otherDay: wantsOtherDay(match),
          dateOff: match.otherDayAt !== null,
          askedOut: match.askedOutAt !== null,
          unreachable: isUnreachable(theirs),
          askMove: ready && asksToMove(match, theirs.length, known.scoreOf(match)),
        },
      ] as const
    })
  )
}

/** Their number is on none of the apps tried: the newest chat opened for them reached nobody, and no app was left to try. */
export function isUnreachable(chats: Array<{ startedAt: Date; unreachableAt: Date | null }>): boolean {
  const last = [...chats].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0]
  return Boolean(last?.unreachableAt)
}

/** "Move them over?" (part 11): a yes from a lead the AI never scored, so it does not suggest the move itself. */
export function asksToMove(match: MatchRow, chats: number, score: number | null): boolean {
  return score === null && chats === 0 && match.dateAcceptedAt !== null && !match.yesByHand && !match.dateOutcome && !match.unmatchedAt && !match.movedToTextAt && !match.moveSuggestedAt && !match.stayHereAt && !match.wantsMoveAt
}
