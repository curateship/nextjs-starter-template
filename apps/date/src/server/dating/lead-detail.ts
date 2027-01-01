import { and, eq, inArray } from "drizzle-orm"

import { chatTrend, type TrendRead } from "@/lib/dating/chat-trend"
import { wantsOtherDay, type DatePick } from "@/lib/dating/date-slots"
import { moveWarnings } from "@/lib/dating/move-check"
import type { AnyApp, CardFlag, ChatApp, DateOutcome, DraftKind, MatchFlag, MessageKind, MessageSender, MessageStatus, WalkKind } from "@/lib/dating/options"
import type { Gate } from "@/lib/dating/send-gate"
import type { TheirZone } from "@/lib/dating/their-zone"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { canTakeBack } from "@/server/chat-apps/walks"
import { dateChats, dateMatches, dateProfiles, dateWalks, type MatchFact } from "@/server/tinder/schema"
import { leadMessages, saidAt } from "@/server/tinder/store"

import { listChatAccounts } from "./accounts"
import { automaticGates, theirZones } from "./gate"
import { calendarConnection } from "./google-calendar"
import { asksToMove, isUnreachable } from "./lead-chats"
import { memberIsOwner, type DatingMember } from "./members"
import { knownAddress } from "./moves"
import { ownMatch } from "./owned"
import { chatsOf, placeOf } from "./places"
import { samePersonCards } from "./same-people"
import { dateAccounts } from "./schema"
import { readDatingRules } from "./settings"

/**
 * One lead's chats in full, for the right panel: every message on every app,
 * the draft and why it waits, and what the member can do. Reads only.
 */

type MessageView = {
  id: string
  /** Its chat in a chat app, or null for the dating app's own. */
  chatId: string | null
  direction: "in" | "out"
  sentBy: MessageSender
  /** A photo, voice note and the like shows as what it was (part 17). */
  kind: MessageKind
  text: string
  status: MessageStatus
  error: string
  sentAt: Date | null
  createdAt: Date
  /** The same words in English, when it is in another language, and what "What did they mean?" said. */
  english: string
  meaning: string
  photoId: string | null
  /** Our heart on a message of theirs, or that it is on its way. */
  reaction: string
  /** "Seen 9:16 PM", as the app says it under our message. */
  seenWords: string
  /** One that waits: when it goes, that they wrote ahead of it, and the messages that go with it. */
  sendAt: Date | null
  heldAt: Date | null
  batchId: string | null
  takenBackAt: Date | null
  /** Ours, and this app lets the phone take it back for both. */
  canTakeBack: boolean
}

/** One of the lead's chats, as the switch above the chat and the lines in it need it. */
export type ChatView = {
  /** Null for the dating app's own. */
  id: string | null
  app: AnyApp
  /** It can be written in. */
  open: boolean
  /** Its newest message, or when it was opened. */
  at: Date
  unread: number
  /** The AI writes nothing here until then, because the member answered on their own phone. */
  quietUntil: Date | null
  /** The rest is a chat app's own. */
  address: string
  startedAt: Date | null
  leftAt: Date | null
  unreachable: boolean
  blocked: boolean
  waitsForAccept: boolean
  contactName: string
  shownName: string
  shownPhotoId: string | null
  /** Their photo there is the same picture as one on their card. Null while Date has not looked. */
  shownPhotoSame: boolean | null
}

export type MatchDetail = {
  id: string
  /** Where they came from, also once that app was deleted here. A lead added by hand has only their chat app. */
  app: AnyApp
  theirName: string
  photoId: string | null
  matchedAt: Date
  /** The one that moved last first. */
  chats: ChatView[]
  /** The chat the AI answers in: where they wrote last (Tyler, 24 Dec 2026). */
  answersIn: string | null
  messages: MessageView[]
  draft: string
  /** The chat the draft answers. */
  draftChatId: string | null
  /** The draft in English, when it is in another language, and why the AI wrote it. */
  draftEnglish: string
  draftWhy: string
  draftMadeAt: Date | null
  draftSendAt: Date | null
  draftProposesDate: boolean
  /** The draft names a day or a place, so automate leaves it for the member's Send. */
  draftHeld: boolean
  /** The member brought this draft back with Undo, so automate leaves it for their Send. */
  draftWaits: boolean
  /** Whether the AI sends by itself on the draft's app, and what it would wait for. */
  draftAutomate: boolean
  draftGate: Gate
  /** The draft before this one, or the one dismissed, can still come back: nothing newer is in the chat. */
  canUndoDraft: boolean
  flagged: MatchFlag | null
  askQuestion: string
  aiError: string
  aiBusy: boolean
  dateProposedAt: Date | null
  unmatchedAt: Date | null
  /** There is no chat left with them: unmatched, and nothing open in a chat app. */
  gone: boolean
  messagesFromThem: number
  messagesFromUs: number
  draftKind: DraftKind
  /** Two more drafts from "Show 3", to pick from. */
  draftChoices: string[]
  /** What they told the member. Deleted ones are left out. */
  facts: MatchFact[]
  /** What the same person said in their chats on the member's other apps, once joined. */
  otherFacts: Array<{ matchId: string; app: AnyApp; facts: MatchFact[] }>
  /** Jokes the two share. The AI may bring one back. */
  jokes: Array<{ id: string; text: string }>
  memberNote: string
  aiOff: boolean
  endedAt: Date | null
  /** The member marked it as over, not the AI. */
  endedByMember: boolean
  endedLine: string
  movedToTextAt: Date | null
  unmatchedBy: "member" | "them" | null
  nudgedAt: Date | null
  dateAcceptedAt: Date | null
  dateAcceptedLine: string
  theirNumber: string
  /** Their number or username in each chat app the member set up, where Date has one. */
  reach: Partial<Record<ChatApp, string>>
  /** They want to go on in a chat app, with the line that says so; or they said yes and the AI leaves the move to the member. */
  wantsMove: string | null
  askMove: boolean
  /** Their number is on none of these. */
  unreachableOn: ChatApp[]
  /** They asked the member out, or want another day than the ones there are, with the line that says so. */
  askedOut: string | null
  otherDay: string | null
  /** When they said they can't make the time that is set, also once another was offered. Null again once the member sets a new one. */
  otherDayAt: Date | null
  /** The time they picked, for the window that sets it. */
  datePick: DatePick | null
  /** What does not fit after the move, in words. */
  moveWarnings: string[]
  zone: TheirZone
  dateAt: Date | null
  datePlace: string
  /** The date's map link, as the member checked it. */
  dateMap: string
  /** The date has an event in the member's Google Calendar, and clearing the time takes it out. */
  inGoogleCalendar: boolean
  briefLines: string[]
  /** Three questions to ask in person. */
  briefQuestions: string[]
  briefMadeAt: Date | null
  /** Why the brief could not be written the last time, in words, or empty. */
  briefError: string
  /** How the date went, once the member said, and what they noted about it. */
  dateOutcome: DateOutcome | null
  dateNote: string
  /** Catch me up's three lines, empty once something newer was said. */
  catchUp: string[]
  trend: TrendRead
  sample: boolean
  /** The card this match came from, when Date read it. */
  profile: { id: string; age: number | null; score: number | null; read: string[]; flags: CardFlag[]; photoIds: string[] } | null
  /** Walks for this match waiting for the phone, or on it now. */
  pending: WalkKind[]
  /** When the phone reported them to Facebook as a scam (part 20). */
  reportedAt: Date | null
  /** Whether Report is offered: a Facebook Dating chat flagged as a scam, not yet reported. */
  canReport: boolean
}

type MatchRow = typeof dateMatches.$inferSelect

/** What a joined person said in their other chats, one entry per chat that has any. */
async function factsElsewhere(match: MatchRow, db: CustomShellDb): Promise<MatchDetail["otherFacts"]> {
  const cards = match.profileId ? await samePersonCards(match.profileId, db) : []
  if (!cards.length) return []
  const rows = await db
    .select({ matchId: dateMatches.id, facts: dateMatches.facts, app: dateAccounts.app, fromApp: dateMatches.fromApp })
    .from(dateMatches)
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateMatches.accountId))
    .where(inArray(dateMatches.profileId, cards))
  return rows.map((row) => ({ matchId: row.matchId, app: row.fromApp ?? row.app, facts: row.facts.filter((fact) => !fact.deleted) })).filter((row) => row.facts.length > 0)
}

/** A dating app's message stays, and so does a text; the other chat apps can delete one for both. */
const takesBack = (chat: { app: ChatApp } | undefined) => chat !== undefined && canTakeBack(chat.app)

/** Every walk about this lead that waits for a phone, or is on one now. A chat app may run on another phone than their dating app. */
async function pendingWalks(match: MatchRow, db: CustomShellDb): Promise<WalkKind[]> {
  const rows = await db
    .select({ kind: dateWalks.kind, input: dateWalks.input })
    .from(dateWalks)
    .where(and(eq(dateWalks.userId, match.userId), inArray(dateWalks.status, ["waiting", "running"])))
  return rows.filter((walk) => walk.input.matchId === match.id).map((walk) => walk.kind)
}

/** Their number or username in each chat app the member set up, so Move to asks only for one Date does not have. */
async function reachOf(member: DatingMember, match: MatchRow, chats: Array<typeof dateChats.$inferSelect>, db: CustomShellDb): Promise<MatchDetail["reach"]> {
  const accounts = await listChatAccounts(member, db)
  const known = await Promise.all(accounts.map(async (account) => [account.app, chats.find((chat) => chat.app === account.app)?.address ?? (await knownAddress(match, account, chats, db))] as const))
  return Object.fromEntries(known.filter(([, address]) => address))
}

export async function loadMatchDetail(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<MatchDetail> {
  const row = await ownMatch(member, matchId, db)
  const [messages, profile, pending, [account], otherFacts, calendar, chats, zones] = await Promise.all([
    leadMessages(row.id, db),
    row.profileId ? db.select().from(dateProfiles).where(eq(dateProfiles.id, row.profileId)).limit(1) : Promise.resolve([]),
    pendingWalks(row, db),
    db.select().from(dateAccounts).where(eq(dateAccounts.id, row.accountId)).limit(1),
    factsElsewhere(row, db),
    calendarConnection(member, db),
    chatsOf([row.id], db).then((found) => found.get(row.id) ?? []),
    theirZones(member, [row], db),
  ])
  const app = row.fromApp ?? account.app
  const card = profile[0]
  // The lead's draft is held or sent by the Rules of the app it goes out on.
  const draftAccountId = chats.find((chat) => chat.id === row.draftChatId)?.accountId ?? row.accountId
  const [rules, gates, reach] = await Promise.all([readDatingRules(draftAccountId, db), automaticGates(member, [{ match: row, chatId: row.draftChatId }], db, now), reachOf(member, row, chats, db)])

  const counted = messages.filter((message) => message.direction === "in" || message.status === "sent")
  const newest = messages[messages.length - 1]
  const newestIn = (chatId: string | null) => messages.filter((message) => message.chatId === chatId).at(-1)
  const saidIn = (chatId: string | null) => {
    const here = counted.filter((message) => message.chatId === chatId)
    const theirs = here.filter((message) => message.direction === "in").at(-1)
    return { theirs: theirs ? saidAt(theirs) : null, seen: here.reduce<Date | null>((latest, message) => (!latest || message.createdAt > latest ? message.createdAt : latest), null) }
  }
  // Its dating app was deleted, or it never had one: then the lead is a chat app's own row.
  const outlived = chats.some((chat) => chat.accountId === row.accountId)
  const own = newestIn(null)
  const views: ChatView[] = [
    ...(outlived && !own
      ? []
      : [
          {
            id: null,
            app,
            open: !outlived && !row.unmatchedAt,
            at: own ? saidAt(own) : (row.lastMessageAt ?? row.matchedAt),
            unread: row.unreadCount,
            quietUntil: row.aiQuietUntil && row.aiQuietUntil > now ? row.aiQuietUntil : null,
            address: "",
            startedAt: null,
            leftAt: null,
            unreachable: false,
            blocked: false,
            waitsForAccept: false,
            contactName: "",
            shownName: "",
            shownPhotoId: null,
            shownPhotoSame: null,
          },
        ]),
    ...chats.map((chat) => {
      const last = newestIn(chat.id)
      return {
        id: chat.id,
        app: chat.app,
        open: !chat.leftAt && !chat.unreachableAt && !chat.blockedAt,
        at: last && saidAt(last) > chat.startedAt ? saidAt(last) : chat.startedAt,
        unread: chat.unreadCount,
        quietUntil: chat.aiQuietUntil && chat.aiQuietUntil > now ? chat.aiQuietUntil : null,
        address: chat.address,
        startedAt: chat.startedAt,
        leftAt: chat.leftAt,
        unreachable: chat.unreachableAt !== null,
        blocked: chat.blockedAt !== null,
        waitsForAccept: chat.waitsForAccept,
        contactName: chat.contactName,
        shownName: chat.shownName,
        shownPhotoId: chat.shownPhotoId,
        shownPhotoSame: chat.shownPhotoSame,
      }
    }),
  ]
  const gone = row.unmatchedAt !== null && !views.some((chat) => chat.open)
  const waiting = messages.filter((message) => message.status === "later")

  return {
    id: row.id,
    app,
    theirName: row.theirName,
    photoId: row.photoId,
    matchedAt: row.matchedAt,
    chats: views.sort((a, b) => Number(b.open) - Number(a.open) || b.at.getTime() - a.at.getTime()),
    answersIn: placeOf(row, chats, saidIn).chat?.id ?? null,
    // What waits for its time is under everything that was said, whatever came after it was written.
    messages: [...messages.filter((message) => message.status !== "later"), ...waiting].map((message) => ({
      id: message.id,
      chatId: message.chatId,
      direction: message.direction,
      sentBy: message.sentBy,
      kind: message.kind,
      text: message.text,
      status: message.status,
      error: message.error,
      sentAt: message.sentAt,
      createdAt: message.createdAt,
      english: message.english,
      meaning: message.meaning,
      photoId: message.photoId || null,
      reaction: message.reaction,
      seenWords: message.seenWords,
      sendAt: message.sendAt,
      heldAt: message.heldAt,
      batchId: message.batchId,
      takenBackAt: message.takenBackAt,
      canTakeBack: message.direction === "out" && message.status === "sent" && !message.takenBackAt && takesBack(chats.find((chat) => chat.id === message.chatId)),
    })),
    draft: row.draft,
    draftChatId: row.draftChatId,
    draftEnglish: row.draftEnglish,
    draftWhy: row.draftWhy,
    draftMadeAt: row.draftMadeAt,
    draftSendAt: row.draftSendAt,
    draftProposesDate: row.draftProposesDate,
    draftHeld: row.draftNamesDay,
    draftWaits: row.draftWaits,
    draftAutomate: rules.automate,
    draftGate: gates.get(row.id) ?? { go: true },
    canUndoDraft: row.draftBefore !== null && !(row.unmatchedAt && !row.draftBefore.chatId) && row.draftBefore.newestId === (newest?.id ?? null),
    flagged: row.flaggedReason,
    askQuestion: row.askQuestion,
    aiError: row.aiError,
    aiBusy: Boolean(row.aiStartedAt && now.getTime() - row.aiStartedAt.getTime() < 5 * 60_000 && !row.aiError),
    dateProposedAt: row.dateProposedAt,
    unmatchedAt: row.unmatchedAt,
    gone,
    messagesFromThem: row.messagesFromThem,
    messagesFromUs: row.messagesFromUs,
    draftKind: row.draftKind,
    draftChoices: row.draftChoices,
    facts: row.facts.filter((fact) => !fact.deleted),
    otherFacts,
    jokes: row.jokes.filter((joke) => !joke.deleted).map(({ id, text }) => ({ id, text })),
    memberNote: row.memberNote,
    aiOff: row.aiOff,
    endedAt: row.endedAt,
    endedByMember: row.endedBy === "member",
    endedLine: row.endedLine,
    movedToTextAt: row.movedToTextAt,
    unmatchedBy: row.unmatchedAt ? (row.unmatchedBy ?? "member") : null,
    nudgedAt: row.nudgedAt,
    dateAcceptedAt: row.dateAcceptedAt,
    dateAcceptedLine: row.dateAcceptedLine,
    theirNumber: row.theirNumber,
    reach,
    wantsMove: row.wantsMoveAt ? row.wantsMoveLine : null,
    askMove: asksToMove(row, chats.length, card?.aiScore ?? null) && (await hasTestedChatApp(member, db)),
    unreachableOn: isUnreachable(chats) ? chats.filter((chat) => chat.unreachableAt).map((chat) => chat.app) : [],
    askedOut: row.askedOutAt ? row.askedOutLine : null,
    otherDay: wantsOtherDay(row) ? row.otherDayLine : null,
    otherDayAt: row.otherDayAt,
    datePick: row.dateOutcome ? null : row.datePick,
    moveWarnings: moveWarnings({ theirName: row.theirName, livesIn: card?.livesIn ?? "" }, chats),
    zone: zones.get(row.id) as TheirZone,
    dateAt: row.dateAt,
    datePlace: row.datePlace,
    dateMap: row.dateMap,
    inGoogleCalendar: row.googleEventId !== "" && calendar.connected,
    briefLines: row.briefLines,
    briefQuestions: row.briefQuestions,
    briefMadeAt: row.briefMadeAt,
    briefError: row.briefError,
    dateOutcome: row.dateOutcome,
    dateNote: row.dateNote,
    catchUp: row.catchUpFor === (counted.at(-1)?.id ?? null) ? row.catchUp : [],
    trend: chatTrend(counted.map((message) => ({ direction: message.direction, length: message.text.length, at: message.createdAt }))),
    sample: row.sample,
    profile: card ? { id: card.id, age: card.age, score: card.aiScore, read: card.aiRead, flags: card.aiFlags, photoIds: card.photoIds } : null,
    pending,
    reportedAt: row.reportedAt,
    canReport: row.flaggedReason === "scam" && !row.reportedAt && !row.unmatchedAt && !outlived && app === "facebook",
  }
}

async function hasTestedChatApp(member: DatingMember, db: CustomShellDb): Promise<boolean> {
  return (await listChatAccounts(member, db)).some((account) => account.testedAt && account.phoneId)
}

/** Opening a chat on the dashboard is reading it: its unread count goes back to none, and the lead's other chats keep theirs. */
export async function markMatchSeen(member: DatingMember, matchId: string, chatId: string | null, db: CustomShellDb = defaultDb): Promise<void> {
  if (chatId) await db.update(dateChats).set({ unreadCount: 0 }).where(and(eq(dateChats.id, chatId), eq(dateChats.matchId, matchId), memberIsOwner(dateChats, member)))
  else await db.update(dateMatches).set({ unreadCount: 0 }).where(and(eq(dateMatches.id, matchId), memberIsOwner(dateMatches, member)))
}
