import type { AnyApp, CardSource, ChatApp, ChatTrend, DateOutcome, DatingApp, MatchFlag, SwipeDecision } from "@/lib/dating/options"
import { ANY_APPS, ASK_AFTER_DATE_MS, CHAT_APPS, DATING_APPS, HEART, isLike, MATCHED_SOURCES } from "@/lib/dating/options"
import { readOneOf, readSearchText } from "@/lib/nav/list-search"

/**
 * Leads: the Dating dashboard's middle list (task "features/05-dashboard-layout",
 * Tyler, 20 Oct 2026: "middle is a list of all the leads and its status"). A
 * lead is one person: the card the phone read, and the chat once they match.
 * A chat whose card Date never read is a lead of its own. Every app's leads
 * are one list, and a person the member said is the same on two apps is one
 * lead made of two halves (Tyler, 23 Dec 2026: "One row after you confirm").
 *
 * Everything here is worked out from the rows the dashboard already reads, so
 * the browser filters and sorts without asking the server again.
 */

/** One status per lead, in the order a lead goes through them. Dated is a date that went well (Tyler, 24 Dec 2026: "Stays, AI keeps drafting"). */
export const LEAD_STATUSES = ["new", "liked", "passed", "matched", "chatting", "date", "dated", "over"] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const LEAD_STATUS_WORDS: Record<LeadStatus, string> = {
  new: "New",
  liked: "Liked",
  passed: "Passed",
  matched: "Matched",
  chatting: "Chatting",
  date: "Date set",
  dated: "Dated",
  over: "Over",
}

/** Why an over lead is over, said in its grey line. */
export type LeadOverWhy = "ended" | "ended-you" | "moved" | "no-spark" | "unmatched-them" | "unmatched-you" | "blocked"

export const LEAD_OVER_WORDS: Record<LeadOverWhy, string> = {
  ended: "The AI read it as over",
  "ended-you": "You marked this as over",
  moved: "Moved to text",
  "no-spark": "No spark after the date",
  "unmatched-them": "They unmatched",
  "unmatched-you": "You unmatched",
  blocked: "You blocked them",
}

/**
 * What a lead waits on the member for, the most urgent first, which is the one
 * a joined person's row shows:
 *
 * - **flag**, **question**: a flag to look at, or the AI's question.
 * - **stranger**: a new number wrote, and this lead is the likeliest to be it.
 * - **after**: how a date went.
 * - **held**: a message that waited for its time, and they wrote first.
 * - **move**: they want to go on in a chat app before a yes.
 * - **other-day**, **asked-out**, **time**: they want another day, asked the
 *   member out, or answered the free evenings.
 * - **unreachable**: their number is on none of the chat apps.
 * - **ask-move**: a yes from a lead with no score, so the move is the
 *   member's to suggest.
 * - **draft**: a draft to send.
 * - **decide**: a card the member decides because they met this person on
 *   another app and matched or chatted there (part 15 of "facebook/01",
 *   "Matched or chatted there means Tyler decides").
 * - **second-look**: a card on Facebook Dating's Second Look, which the AI
 *   passed by a few points (Tyler, 24 Dec 2026: "it can just be a part of the
 *   "waiting on you" status").
 */
const WAITING_BY_URGENCY = [
  "flag",
  "question",
  "stranger",
  "after",
  "held",
  "move",
  "other-day",
  "asked-out",
  "time",
  "unreachable",
  "ask-move",
  "draft",
  "decide",
  "second-look",
] as const
export type LeadWaiting = (typeof WAITING_BY_URGENCY)[number]

/** One of a lead's chats: the dating app's own, or one in a chat app. */
export type LeadPlace = {
  matchId: string
  /** The chat's id, or null for the dating app's own. */
  chatId: string | null
  app: AnyApp
  /** Its newest message, or when it was opened. */
  at: Date
  /** It can still be written in. Not once unmatched, left, or not reachable there. */
  open: boolean
  /** Their number or username in a chat app. Empty for the dating app's own chat. */
  address: string
  /** They can be blocked there: a chat app's chat that reached them, and where they are not blocked yet. */
  canBlock: boolean
}

/** Why our newest message to a lead has not gone: it failed, or it waits. `at` is when it goes by itself, or null when it waits for the member or the phone. */
export type LastLineUnsent = { why: "failed" | "waiting"; at: Date | null }

/** What a lead's card keeps of Wrong call. */
export type WrongCall = { made: boolean; repeats: boolean }

/** A person on one app. */
export type LeadHalf = {
  /** The dating app they came from. For somebody added by hand it is the chat app they are on. */
  app: AnyApp
  /** The card's id, or the chat's when Date never read the card. `?open=` holds it. */
  id: string
  profileId: string | null
  matchId: string | null
  /** What the member calls them, or the app's name while they typed none. */
  name: string
  /** The app's own name, which the phone and the AI go by. */
  nameOnApp: string
  /** What the member typed for the name, or empty. */
  ownName: string
  age: number | null
  photoId: string | null
  /** The member's own score, or the AI's while they gave none. It shows, sorts and filters, and decides nothing. */
  score: number | null
  aiScore: number | null
  ownScore: number | null
  swipe: SwipeDecision
  swipedBy: "member" | "ai" | null
  /** A like or pass on its card that the phone has not done yet. */
  swipeOnWay: boolean
  /** The AI swiped its card by its score, so the member may say that was wrong: whether they did, and whether the swipe only repeated an earlier one. Null when there is nothing to say. */
  wrongCall: WrongCall | null
  status: LeadStatus
  overWhy: LeadOverWhy | null
  waiting: LeadWaiting | null
  /** Since when it waits (`waitStarted`), or null while it waits for nothing. */
  waitingSince: Date | null
  /** Later was clicked: the lead waits on nobody until this moment. Null once it has passed. */
  laterUntil: Date | null
  starred: boolean
  /** Later may put it off: it waits on the member and is not flagged as a scam. */
  canPutOff: boolean
  /** Its card is on Second Look, so it can still be liked there. It stays so while Later puts the lead off. */
  secondLook: boolean
  /** The AI's draft waiting in the chat, for Send drafts. Empty when there is none, or the chat is over or flagged. */
  draft: string
  /** The app of the chat that draft answers, or null with no draft. */
  draftApp: AnyApp | null
  /** The chat's last line, empty for a card with no chat. */
  lastLine: string
  /** That line is the member's own or the AI's for them, so the row says "You:". */
  lastLineOurs: boolean
  /** It is ours and has not gone, so the row says that instead. */
  lastLineUnsent: LastLineUnsent | null
  /** When the lead last moved: its newest message, the match, the swipe, or the read. */
  changedAt: Date
  unreadCount: number
  trend: ChatTrend
  /** The chat was moved to text the old way, before 24 Dec 2026. One whose date is still asked about is not Over yet, so `overWhy` does not say it. */
  movedToText: boolean
  /** Their chats, the open ones first and of those the one that moved last. */
  places: LeadPlace[]
  /** They said yes to a date, and it did not fall through. */
  dateAccepted: boolean
  dateAt: Date | null
  datePlace: string
  /** How the date went, or null while it is on or not answered for yet. */
  dateOutcome: DateOutcome | null
  sample: boolean
  /** Where its card came from: the cards in front, Facebook's Likes you list or its weekly match. Null for a chat with no card. */
  source: CardSource | null
}

/**
 * One row of the list. For somebody on one app it is that app's own card and
 * chat. For a joined person `app` and `matchId` are the chat that moved last,
 * `profileId` and what the row shows of them the newer card, and the rest is
 * worked out from both (`joinHalves`).
 */
export type LeadListItem = LeadHalf & {
  /** Every app this person is on, in the apps' own order. */
  apps: AnyApp[]
  /** A joined person's halves, the one that moved last first. Empty for anybody on one app. */
  halves: LeadHalf[]
}

/** A card as the dashboard reads it, for `buildLeads`. */
export type LeadCard = {
  id: string
  app: AnyApp
  name: string
  /** What the member calls them, and the score they gave (part 61 of "Polish/01"). */
  ownName?: string
  ownScore?: number | null
  age: number | null
  photoId: string | null
  /** The AI's. */
  score: number | null
  swipe: SwipeDecision
  swipedBy: "member" | "ai" | null
  swipeOnWay?: boolean
  wrongCall?: WrongCall | null
  swipedAt: Date | null
  readAt: Date
  sample: boolean
  source?: CardSource
  /** Met on another app and matched or chatted there: the member likes or passes it. */
  yourCall?: boolean
  /** On Facebook Dating's Second Look (`onSecondLook`). */
  secondLook?: boolean
  laterUntil?: Date | null
  starred?: boolean
}

/** A chat as the dashboard reads it, for `buildLeads`. */
export type LeadChat = {
  id: string
  app: AnyApp
  profileId: string | null
  theirName: string
  ownName?: string
  ownScore?: number | null
  photoId: string | null
  lastLine: string
  /** False too when Date has only the app's chat list, which does not say who wrote. */
  lastLineOurs?: boolean
  lastLineUnsent?: LastLineUnsent | null
  lastMessageAt: Date | null
  matchedAt: Date
  unreadCount: number
  /** The AI's draft waiting, or empty, and the chat it answers: null for the dating app's own. */
  draft: string
  draftChatId?: string | null
  draftSendsItself: boolean
  flagged: MatchFlag | null
  messagesFromThem: number
  messagesFromUs: number
  unmatchedBy: "member" | "them" | null
  ended: boolean
  /** The member marked it as over, not the AI. */
  endedByMember?: boolean
  movedToText: boolean
  aiOff: boolean
  dateAccepted: boolean
  dateAt: Date | null
  datePlace: string
  /** How the date went, or null while it is on or not answered for yet. */
  dateOutcome?: DateOutcome | null
  /** The free times were offered and their answer is the newest message. */
  eveningsAnswered?: boolean
  laterUntil?: Date | null
  starred?: boolean
  trend: ChatTrend
  sample: boolean
  /** Their chats, on the dating app and in chat apps. Left out, there is only the dating app's own. */
  places?: Array<Omit<LeadPlace, "matchId">>
  /** The member blocked them in a chat app. */
  blocked?: boolean
  /** What else it waits on the member for (task "features/12"), as `WAITING_BY_URGENCY` says. */
  stranger?: boolean
  held?: boolean
  wantsMove?: boolean
  /** They want another day, and none was offered since. */
  otherDay?: boolean
  /** They can't make the time that is set, whatever was offered since. */
  dateOff?: boolean
  askedOut?: boolean
  unreachable?: boolean
  askMove?: boolean
}

/** A date whose time passed three hours ago with no answer yet for how it went. One they could not make never was. */
function asksAfterDate(chat: { dateAccepted: boolean; dateOutcome?: DateOutcome | null; dateAt: Date | null; dateOff?: boolean }, now: Date): boolean {
  return chat.dateAccepted && !chat.dateOutcome && !chat.dateOff && chat.dateAt !== null && now.getTime() - chat.dateAt.getTime() >= ASK_AFTER_DATE_MS
}

/** "How did it go?" for an open chat, as the same rule reads it, though not once there is no chat left with them. */
export function asksHowItWent(match: { gone: boolean; dateAcceptedAt: Date | null; dateOutcome: DateOutcome | null; dateAt: Date | null; otherDayAt: Date | null }): boolean {
  return !match.gone && asksAfterDate({ dateAccepted: match.dateAcceptedAt !== null, dateOutcome: match.dateOutcome, dateAt: match.dateAt, dateOff: match.otherDayAt !== null }, new Date())
}

/** An unmatch, by either side, ends only the dating app's own chat: somebody who moved to WhatsApp is still there. */
function isGone(chat: LeadChat): boolean {
  return chat.unmatchedBy !== null && !chat.places?.some((place) => place.open)
}

/**
 * A date can happen after the chat moved to text, so what the date came to
 * is asked before "Moved to text" makes the lead over.
 */
function chatStatus(chat: LeadChat, now: Date): { status: LeadStatus; overWhy: LeadOverWhy | null } {
  if (chat.ended && chat.blocked) return { status: "over", overWhy: "blocked" }
  if (isGone(chat)) return { status: "over", overWhy: chat.unmatchedBy === "them" ? "unmatched-them" : "unmatched-you" }
  if (chat.ended) return { status: "over", overWhy: chat.endedByMember ? "ended-you" : "ended" }
  if (chat.dateOutcome === "no_spark") return { status: "over", overWhy: "no-spark" }
  if (chat.dateOutcome === "well") return { status: "dated", overWhy: null }
  if (chat.movedToText && !asksAfterDate(chat, now)) return { status: "over", overWhy: "moved" }
  if (chat.dateAccepted && !chat.dateOutcome) return { status: "date", overWhy: null }
  if (chat.messagesFromThem + chat.messagesFromUs > 0) return { status: "chatting", overWhy: null }
  return { status: "matched", overWhy: null }
}

function cardStatus(card: LeadCard): LeadStatus {
  if (card.swipe === "none") return "new"
  return isLike(card.swipe) ? "liked" : "passed"
}

/** Later, while its time has not come. */
function putOff(laterUntil: Date | null | undefined, now: Date): Date | null {
  return laterUntil && laterUntil > now ? laterUntil : null
}

/**
 * What the chat waits on the member for. A draft the AI sends by itself at its
 * time is not waiting on anybody. An over chat waits on nothing but a new
 * number that may be them, and neither does one put off with Later, unless it
 * is flagged as a scam.
 */
function chatWaiting(chat: LeadChat, over: boolean, now: Date): LeadWaiting | null {
  if (over) return chat.stranger ? "stranger" : null
  if (putOff(chat.laterUntil, now) && chat.flagged !== "scam") return null
  if (chat.flagged === "missing_fact") return "question"
  if (chat.flagged) return "flag"
  if (chat.stranger) return "stranger"
  if (asksAfterDate(chat, now)) return "after"
  if (chat.held) return "held"
  if (chat.wantsMove) return "move"
  if (chat.otherDay) return "other-day"
  if (chat.askedOut) return "asked-out"
  if (chat.eveningsAnswered && chat.dateAccepted && !chat.dateOutcome && (!chat.dateAt || chat.dateOff)) return "time"
  if (chat.unreachable) return "unreachable"
  if (chat.askMove) return "ask-move"
  if (chat.draft && !chat.draftSendsItself && !chat.aiOff) return "draft"
  return null
}

/**
 * When a wait started, for Needs you's order and for what has waited too
 * long. Nothing keeps the moment itself, so it is read off what made the lead
 * wait: three hours after the date for "How did it go?", when the card was
 * read for Your call, when it was swiped for Second Look, and the last
 * message for the rest.
 */
export function waitStarted(waiting: LeadWaiting | null, at: { dateAt?: Date | null; readAt?: Date; swipedAt?: Date | null; lastMessageAt?: Date }): Date | null {
  if (!waiting) return null
  if (waiting === "after" && at.dateAt) return new Date(at.dateAt.getTime() + ASK_AFTER_DATE_MS)
  return at.lastMessageAt ?? (waiting === "second-look" ? at.swipedAt : null) ?? at.readAt ?? null
}

function placesOf(chat: LeadChat): LeadPlace[] {
  const places = chat.places ?? [{ chatId: null, app: chat.app, at: chat.lastMessageAt ?? chat.matchedAt, open: !chat.unmatchedBy, address: "", canBlock: false }]
  return places.map((place) => ({ matchId: chat.id, ...place })).sort(newestOpenFirst)
}

function newestOpenFirst(a: LeadPlace, b: LeadPlace): number {
  return Number(b.open) - Number(a.open) || b.at.getTime() - a.at.getTime()
}

/**
 * One lead per person: each chat joined to the card it came from, then every
 * card with no chat, then the cards the member said are one person (`pairs`)
 * joined into one row. Newest change first.
 */
export function buildLeads(cards: LeadCard[], chats: LeadChat[], pairs: ReadonlyArray<readonly [string, string]> = [], now: Date = new Date()): LeadListItem[] {
  const cardsById = new Map(cards.map((card) => [card.id, card]))
  const chatted = new Set<string>()
  const leads: LeadHalf[] = []
  for (const chat of chats) {
    // A second chat tied to a card that already has one is a lead of its own,
    // so no two leads share an id. A card outside the ones read in here still
    // opens on the right by its id, with its details left out of the row.
    const cardId = chat.profileId && !chatted.has(chat.profileId) ? chat.profileId : null
    const card = cardId ? cardsById.get(cardId) : undefined
    if (cardId) chatted.add(cardId)
    const { status, overWhy } = chatStatus(chat, now)
    const waiting = chatWaiting(chat, status === "over", now)
    const draft = status === "over" || chat.flagged ? "" : chat.draft
    leads.push({
      app: chat.app,
      id: cardId ?? chat.id,
      profileId: cardId,
      matchId: chat.id,
      ...named(chat.theirName || card?.name || "", chat.ownName || card?.ownName || ""),
      ...scored(card?.score ?? null, chat.ownScore ?? card?.ownScore ?? null),
      age: card?.age ?? null,
      photoId: chat.photoId ?? card?.photoId ?? null,
      swipe: card?.swipe ?? "like",
      swipedBy: card?.swipedBy ?? null,
      swipeOnWay: Boolean(card?.swipeOnWay),
      wrongCall: card?.wrongCall ?? null,
      status,
      overWhy,
      waiting,
      waitingSince: waitStarted(waiting, { dateAt: chat.dateAt, lastMessageAt: chat.lastMessageAt ?? chat.matchedAt }),
      canPutOff: waiting !== null && chat.flagged !== "scam",
      secondLook: false,
      draft,
      draftApp: draft ? (chat.places?.find((place) => place.chatId === (chat.draftChatId ?? null))?.app ?? chat.app) : null,
      laterUntil: putOff(chat.laterUntil, now),
      starred: Boolean(chat.starred || card?.starred),
      lastLine: chat.lastLine,
      lastLineOurs: Boolean(chat.lastLineOurs),
      lastLineUnsent: chat.lastLineUnsent ?? null,
      movedToText: chat.movedToText,
      places: placesOf(chat),
      changedAt: chat.lastMessageAt ?? chat.matchedAt,
      unreadCount: chat.unreadCount,
      trend: chat.trend,
      dateAccepted: chat.dateAccepted && !isGone(chat) && chat.dateOutcome !== "missed",
      dateAt: chat.dateAt,
      datePlace: chat.datePlace,
      dateOutcome: chat.dateOutcome ?? null,
      sample: chat.sample,
      source: card?.source ?? null,
    })
  }
  for (const card of cards) {
    if (chatted.has(card.id)) continue
    const laterUntil = putOff(card.laterUntil, now)
    const secondLook = Boolean(card.secondLook)
    const waiting: LeadWaiting | null = laterUntil ? null : card.yourCall && card.swipe === "none" ? "decide" : secondLook ? "second-look" : null
    leads.push({
      app: card.app,
      id: card.id,
      profileId: card.id,
      matchId: null,
      ...named(card.name, card.ownName ?? ""),
      ...scored(card.score, card.ownScore ?? null),
      age: card.age,
      photoId: card.photoId,
      swipe: card.swipe,
      swipedBy: card.swipedBy,
      swipeOnWay: Boolean(card.swipeOnWay),
      wrongCall: card.wrongCall ?? null,
      status: cardStatus(card),
      overWhy: null,
      waiting,
      waitingSince: waitStarted(waiting, card),
      canPutOff: waiting !== null,
      secondLook,
      draft: "",
      draftApp: null,
      laterUntil,
      starred: Boolean(card.starred),
      lastLine: "",
      lastLineOurs: false,
      lastLineUnsent: null,
      movedToText: false,
      places: [],
      changedAt: card.swipedAt ?? card.readAt,
      unreadCount: 0,
      trend: "too_early",
      dateAccepted: false,
      dateAt: null,
      datePlace: "",
      dateOutcome: null,
      sample: card.sample,
      source: card.source ?? "card",
    })
  }
  leads.sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime())
  return joinPeople(leads, pairs, (half) => cardsById.get(half.profileId ?? "")?.readAt.getTime() ?? 0)
}

const named = (nameOnApp: string, ownName: string) => ({ nameOnApp, ownName, name: ownName || nameOnApp })
const scored = (aiScore: number | null, ownScore: number | null) => ({ aiScore, ownScore, score: ownScore ?? aiScore })

/** The further along of a joined person's halves is their status, so one that ended never hides one still going. */
const STATUS_BY_PROGRESS = ["date", "dated", "chatting", "matched", "liked", "new", "over", "passed"] as const satisfies readonly LeadStatus[]

function joinPeople(leads: LeadHalf[], pairs: ReadonlyArray<readonly [string, string]>, readAt: (half: LeadHalf) => number): LeadListItem[] {
  // Every card of one person points at the same first card, so three apps join as well as two.
  const person = new Map<string, string>()
  const personOf = (id: string): string => {
    const next = person.get(id)
    return next === undefined ? id : personOf(next)
  }
  for (const [a, b] of pairs) {
    const [first, second] = [personOf(a), personOf(b)]
    if (first !== second) person.set(second, first)
  }

  const joined = new Map<string, LeadHalf[]>()
  for (const lead of leads) {
    const key = lead.profileId ? personOf(lead.profileId) : lead.id
    joined.set(key, [...(joined.get(key) ?? []), lead])
  }
  // The halves came newest change first, and so do the people.
  return [...joined.values()].map((halves) => (halves.length === 1 ? { ...halves[0], apps: [halves[0].app], halves: [] } : joinHalves(halves, readAt)))
}

function joinHalves(apart: LeadHalf[], readAt: (half: LeadHalf) => number): LeadListItem {
  // A name or score the member gave one half is the person's, so both say it.
  const ownName = apart.find((half) => half.ownName)?.ownName ?? ""
  const ownScore = apart.find((half) => half.ownScore !== null)?.ownScore ?? null
  const halves = apart.map((half) => ({ ...half, ...named(half.nameOnApp, ownName), ...scored(half.aiScore, ownScore) }))
  const newer = halves.reduce((best, half) => (readAt(half) > readAt(best) ? half : best))
  const chat = halves.find((half) => half.matchId) ?? halves[0]
  const furthest = halves.reduce((best, half) => (STATUS_BY_PROGRESS.indexOf(half.status) < STATUS_BY_PROGRESS.indexOf(best.status) ? half : best))
  // Somebody with a chat on one app does not wait because the AI passed them on the other: the chat says what they need.
  const chatted = halves.some((half) => half.matchId)
  const waiting = WAITING_BY_URGENCY.find((need) => halves.some((half) => half.waiting === need) && !(need === "second-look" && chatted)) ?? null
  const withDate = halves.find((half) => half.dateAccepted && half.dateAt) ?? halves.find((half) => half.dateAccepted)
  return {
    app: chat.app,
    apps: ANY_APPS.filter((app) => halves.some((half) => half.app === app)),
    halves,
    id: newer.id,
    profileId: newer.profileId,
    matchId: chat.matchId,
    ...named(newer.nameOnApp, ownName),
    ...scored(newer.aiScore ?? chat.aiScore, ownScore),
    age: newer.age ?? chat.age,
    photoId: newer.photoId ?? chat.photoId,
    swipe: newer.swipe,
    swipedBy: newer.swipedBy,
    swipeOnWay: newer.swipeOnWay,
    wrongCall: newer.wrongCall,
    status: furthest.status,
    overWhy: furthest.overWhy,
    waiting,
    waitingSince: (waiting && halves.find((half) => half.waiting === waiting)?.waitingSince) || null,
    canPutOff: waiting !== null && halves.every((half) => half.waiting === null || half.canPutOff),
    secondLook: halves.some((half) => half.secondLook),
    draft: chat.draft,
    draftApp: chat.draftApp,
    laterUntil: waiting ? null : (halves.find((half) => half.laterUntil)?.laterUntil ?? null),
    starred: halves.some((half) => half.starred),
    lastLine: chat.lastLine,
    lastLineOurs: chat.lastLineOurs,
    lastLineUnsent: chat.lastLineUnsent,
    movedToText: chat.movedToText,
    places: halves.flatMap((half) => half.places).sort(newestOpenFirst),
    changedAt: halves[0].changedAt,
    unreadCount: halves.reduce((sum, half) => sum + half.unreadCount, 0),
    trend: chat.trend,
    dateAccepted: withDate !== undefined,
    dateAt: withDate?.dateAt ?? null,
    datePlace: withDate?.datePlace ?? "",
    dateOutcome: chat.dateOutcome,
    sample: halves.every((half) => half.sample),
    source: newer.source,
  }
}

/** Every app a lead is on, for its row and its header: the dating apps, then the chat apps their chat moved to. */
export function leadApps(lead: LeadListItem): AnyApp[] {
  return ANY_APPS.filter((app) => lead.apps.includes(app) || lead.places.some((place) => place.open && place.app === app))
}

/** Every app's half of a lead, one for somebody on one app. */
export function leadHalves(lead: LeadListItem): LeadHalf[] {
  return lead.halves.length ? lead.halves : [lead]
}

/** How many of these leads wait on the member in a chat, each person once: the number Pause swiping at holds the swiping at. */
export function countWaiting(leads: LeadListItem[]): number {
  return leads.filter((lead) => !lead.sample && leadHalves(lead).some((half) => half.matchId !== null && half.waiting !== null)).length
}

/** One draft of Send drafts, and the app of the chat it goes to. */
export type TickedDraft = { matchId: string; name: string; app: AnyApp; text: string }

/** Which of the ticked chats have a draft to send, and how many are left out and why. A person on two apps may have one in each chat. */
export function draftsToSend(ticked: readonly LeadListItem[]): { drafts: TickedDraft[]; skipped: string } {
  const drafts: TickedDraft[] = []
  const left = new Map<string, number>()
  for (const half of ticked.flatMap(leadHalves)) {
    if (!half.matchId) continue
    const why = half.sample
      ? "sample"
      : half.status === "over"
        ? "over"
        : half.waiting === "flag" || half.waiting === "question"
          ? "flagged"
          : half.draft === HEART
            ? "with a heart to send, not words"
            : half.draft
              ? null
              : "with no draft waiting"
    if (why) left.set(why, (left.get(why) ?? 0) + 1)
    else drafts.push({ matchId: half.matchId, name: half.name, app: half.draftApp ?? half.app, text: half.draft })
  }
  return { drafts, skipped: [...left].map(([why, count]) => `${count} ${why === "sample" && count > 1 ? "samples" : why}`).join(", ") }
}

/**
 * The half still to like or pass, or none. Facebook's weekly surprise match is
 * a match already, and so is a card read from a chat or with one, whoever
 * swiped it.
 */
export function halfToSwipe(lead: LeadListItem): LeadHalf | undefined {
  return leadHalves(lead).find((half) => half.profileId !== null && half.matchId === null && half.swipe === "none" && !(half.source && MATCHED_SOURCES.includes(half.source)))
}

/**
 * The card the right panel opens: the one still to like or pass, the one on
 * Second Look, or the newer of the two. A lead that waits because of Second
 * Look opens that card, since its Like is only at that card's foot.
 */
export function leadCard(lead: LeadListItem): string | null {
  const onSecondLook = leadHalves(lead).find((half) => half.secondLook)
  const toSwipe = halfToSwipe(lead)
  return (lead.waiting === "second-look" ? onSecondLook : (toSwipe ?? onSecondLook))?.profileId ?? lead.profileId
}

/** What a lead's Status can be changed to, and the half the change is for. */
export type StatusChoice = { to: "liked" | "passed" | "date" | "dated" | "over" | "not-over"; half: LeadHalf }

/**
 * What the Status cell offers (part 61 of "Polish/01"). A status is worked out
 * from the card and the chat, so each choice does the thing that leads to it,
 * and a lead with none is plain text. Matched and Chatting are never offered:
 * only a match or a message makes them. Dated needs a date whose time came,
 * as `setDateOutcome` does.
 */
export function statusChoices(lead: LeadListItem, now: Date = new Date()): StatusChoice[] {
  if (lead.status === "new" || lead.status === "passed") {
    const half = lead.status === "new" ? halfToSwipe(lead) : leadHalves(lead).find((each) => each.secondLook)
    // A sample's swipe would reach no phone, and one on its way is done already.
    if (!half || half.sample || half.swipeOnWay) return []
    return lead.status === "new" ? [{ to: "liked", half }, { to: "passed", half }] : [{ to: "liked", half }]
  }
  const halves = leadHalves(lead).filter((each) => each.matchId && each.status === lead.status)
  const half = halves.find((each) => each.matchId === lead.matchId) ?? halves[0]
  if (!half) return []
  const offer = (...to: StatusChoice["to"][]): StatusChoice[] => to.map((each) => ({ to: each, half }))
  if (half.status === "matched" || half.status === "chatting") return offer("date", "over")
  if (half.status === "date") return half.dateAt && half.dateAt <= now ? offer("date", "dated", "over") : offer("date", "over")
  if (half.status === "dated") return offer("dated", "date", "over")
  if (half.overWhy === "ended" || half.overWhy === "ended-you") return offer("not-over")
  return half.overWhy === "no-spark" ? offer("dated") : []
}

/** Unmatch reaches the phone: the dating app's own chat is open, and the lead is no sample. */
export function canUnmatch(half: LeadHalf): boolean {
  return !half.sample && half.places.some((place) => place.chatId === null && place.open)
}

/** The lead an address names, by its own id or either half's card or chat. */
export function findLead(leads: LeadListItem[], id: string | undefined): LeadListItem | undefined {
  if (!id) return undefined
  return leads.find((lead) => lead.id === id) ?? leads.find((lead) => leadHalves(lead).some((half) => half.id === id || half.matchId === id))
}

// ------------------------------------------------------------- The view --

/**
 * The rows of the left page's Dashboards block: Overview's widgets, every
 * lead, those who said yes to a date, and the phones with the member's own
 * profile. The address calls one `?tab=`, and the page keeps which are
 * hidden and their order, so a key is never renamed.
 */
export const LEAD_TABS = ["overview", "all", "dates", "devices"] as const
export type LeadTab = (typeof LEAD_TABS)[number]

export const LEAD_TAB_WORDS: Record<LeadTab, string> = { overview: "Overview", all: "Leads", dates: "Dates", devices: "Phone and profile" }

/** What `?group=` holds: one status, picked in Filter, or `waiting` for the Needs you tab. */
export const LEAD_GROUPS = ["waiting", ...LEAD_STATUSES] as const
export type LeadGroup = (typeof LEAD_GROUPS)[number]

export const LEAD_GROUP_WORDS: Record<LeadGroup, string> = { waiting: "Needs you", ...LEAD_STATUS_WORDS }

export const LEAD_SORTS = ["changed", "score", "name"] as const
export type LeadSort = (typeof LEAD_SORTS)[number]

export const LEAD_SORT_WORDS: Record<LeadSort, string> = { changed: "Last change", score: "Score", name: "Name" }

/** The lowest scores the Filter offers. */
export const LEAD_SCORE_FLOORS = [50, 60, 70, 80, 90] as const

/** What the address can hold about the list, every one optional. The defaults stay out. */
export type LeadView = {
  tab?: Exclude<LeadTab, "all">
  /** One app's leads: the middle header's tab, or on Needs you a row of Filter. All of them when left out. */
  app?: DatingApp
  q?: string
  group?: LeadGroup
  /** Who swiped. */
  by?: "member" | "ai"
  /** The lowest score shown. */
  score?: number
  /** Over leads are hidden unless this is on, or the Over group is picked. */
  over?: boolean
  /** Sample leads are hidden when this is on. */
  real?: boolean
  /** Only the leads with a chat. */
  matches?: boolean
  /** Only the leads with a star. */
  starred?: boolean
  /** Only the leads with no message either way for 7 days. */
  quiet?: boolean
  /** Only the leads with a chat in this chat app. */
  chatApp?: ChatApp
  sort?: Exclude<LeadSort, "changed">
  /** Only when it is not the sort's own: newest, highest and A to Z come first. */
  direction?: "asc" | "desc"
}

/** Each sort's own order: the newest change and the highest score first, names A to Z. */
export function defaultLeadDirection(sort: LeadSort): "asc" | "desc" {
  return sort === "name" ? "asc" : "desc"
}

/** Whether the view is the Needs you tab: every lead waiting on the member, from every app. */
export function onNeedsYou(view: LeadView): boolean {
  return view.group === "waiting"
}

/** How many of the Filter's own rows are set, for its button. Needs you has a row for the app in place of the status; elsewhere the app is a tab. */
export function leadFilterCount(view: LeadView): number {
  return [onNeedsYou(view) ? view.app : view.group, view.by, view.matches, view.score, view.chatApp, view.starred, view.quiet, view.over, view.real].filter((value) => value !== undefined && value !== false).length
}

function matchesSearch(lead: LeadListItem, words: string): boolean {
  const text = [lead.name, ...leadHalves(lead).map((half) => half.nameOnApp), lead.lastLine].join(" ").toLowerCase()
  return words
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word))
}

/** Leads with the searched words in one of their messages, by chat, as the server found them (part 55 of "features/12"). */
export type FoundInMessages = ReadonlyMap<string, FoundLine>
/** The message with the words, and the part of it to show on the row. */
export type FoundLine = { chatId: string | null; messageId: string; line: string }

const NOTHING_FOUND: FoundInMessages = new Map()

/** The message a search found this lead by, or undefined when its name or last line has the words itself. */
export function foundMessage(lead: LeadListItem, words: string | undefined, found: FoundInMessages): ({ matchId: string } & FoundLine) | undefined {
  if (!words?.trim() || matchesSearch(lead, words)) return undefined
  for (const { matchId } of leadHalves(lead)) {
    const message = matchId ? found.get(matchId) : undefined
    if (matchId && message) return { matchId, ...message }
  }
  return undefined
}

/** Whether a lead belongs in a group. */
function inGroup(lead: LeadListItem, group: LeadGroup): boolean {
  return group === "waiting" ? lead.waiting !== null : lead.status === group
}

/** A chat with no message either way for this long has gone quiet (part 56 of "features/12"). */
export const QUIET_AFTER_MS = 7 * 86_400_000

/**
 * The leads the middle list shows, in its order: the newest change first,
 * with a starred lead on top of its heading, or of the whole list once a
 * column sorts it (Tyler, 24 Dec 2026: "star user should go on top"). Over
 * leads stay out until Show over is on or the Over status is picked, except
 * one that a new number may be. Needs you starts with who has waited the
 * longest, and Second Look's cards come last there, since nobody is waiting
 * for an answer.
 */
export function shownLeads(leads: LeadListItem[], view: LeadView, now: Date = new Date(), found: FoundInMessages = NOTHING_FOUND): LeadListItem[] {
  const shown = leads.filter((lead) => {
    if (view.app && !lead.apps.includes(view.app)) return false
    if (view.matches && !lead.matchId) return false
    if (view.tab === "dates" && !lead.dateAccepted) return false
    if (lead.status === "over" && lead.waiting === null && !overAsked(view)) return false
    if (view.group && !inGroup(lead, view.group)) return false
    if (view.by && lead.swipedBy !== view.by) return false
    if (view.score !== undefined && (lead.score === null || lead.score < view.score)) return false
    if (view.starred && !lead.starred) return false
    if (view.quiet && !(lead.matchId && lead.status !== "over" && now.getTime() - lead.changedAt.getTime() >= QUIET_AFTER_MS)) return false
    if (view.chatApp && !lead.places.some((place) => place.open && place.app === view.chatApp)) return false
    if (view.real && lead.sample) return false
    if (view.q?.trim() && !matchesSearch(lead, view.q) && !foundMessage(lead, view.q, found)) return false
    return true
  })
  const sort = view.sort ?? "changed"
  const up = (view.direction ?? defaultLeadDirection(sort)) === "asc" ? 1 : -1
  const starred = (a: LeadListItem, b: LeadListItem) => Number(b.starred) - Number(a.starred)
  if (sort === "name") return shown.sort((a, b) => starred(a, b) || a.name.localeCompare(b.name) * up)
  // A card the AI has not scored goes last either way.
  if (sort === "score") return shown.sort((a, b) => starred(a, b) || (a.score === null ? 1 : 0) - (b.score === null ? 1 : 0) || ((a.score ?? 0) - (b.score ?? 0)) * up)
  if (onNeedsYou(view) && !view.direction) {
    const nobodyWaits = (lead: LeadListItem) => Number(lead.waiting === "second-look")
    const since = (lead: LeadListItem) => (lead.waitingSince ?? lead.changedAt).getTime()
    return shown.sort((a, b) => starred(a, b) || nobodyWaits(a) - nobodyWaits(b) || since(a) - since(b))
  }
  return shown.sort((a, b) => starred(a, b) || (a.changedAt.getTime() - b.changedAt.getTime()) * up)
}

/** How many leads a search finds only among the ones that are over, which the list leaves out until they are asked for. */
export function overMatches(leads: LeadListItem[], view: LeadView, found: FoundInMessages = NOTHING_FOUND): number {
  if (!view.q?.trim() || overAsked(view) || onNeedsYou(view)) return 0
  return shownLeads(leads, { ...view, over: true }, new Date(), found).filter((lead) => lead.status === "over").length
}

/** Whether the view asks for the leads that are over. */
export function overAsked(view: LeadView): boolean {
  return Boolean(view.over) || view.group === "over"
}

/** How many leads each app's tab shows with this view's filters, and All. A joined person is once in All and once under each of their apps. */
export function leadAppCounts(leads: LeadListItem[], view: LeadView, found: FoundInMessages = NOTHING_FOUND): Record<DatingApp | "all", number> {
  const shown = shownLeads(leads, { ...view, app: undefined, group: onNeedsYou(view) ? undefined : view.group }, new Date(), found)
  const counts = Object.fromEntries(DATING_APPS.map((app) => [app, shown.filter((lead) => lead.apps.includes(app)).length])) as Record<DatingApp, number>
  return { all: shown.length, ...counts }
}

/** Needs you's number: the rows it shows with no filter. Not `countWaiting`, which leaves out samples and cards with no chat. */
export function needsYouCount(leads: LeadListItem[]): number {
  return leads.filter((lead) => lead.waiting !== null).length
}

function readFlag(value: unknown): true | undefined {
  return value === true || value === "true" ? true : undefined
}

/**
 * The list's view out of an address or a saved view, each value checked and
 * the defaults left out, so the same view is always the same address. Matches
 * was a row on the left until 31 Dec 2026, so an old address or saved view
 * that names it opens Leads with that filter on. Needs you is a tab of Leads,
 * whatever row an old one named with it.
 */
export function readLeadView(values: Record<string, unknown>): LeadView {
  const view: LeadView = {}
  const group = readOneOf(values.group, LEAD_GROUPS)
  const tab = readOneOf(values.tab, LEAD_TABS)
  if (tab && tab !== "all" && group !== "waiting") view.tab = tab
  const app = readOneOf(values.app, DATING_APPS)
  if (app) view.app = app
  const q = readSearchText(values.q)?.trim()
  if (q) view.q = q
  if (group) view.group = group
  const by = readOneOf(values.by, ["member", "ai"] as const)
  if (by) view.by = by
  const score = Number(values.score)
  if ((LEAD_SCORE_FLOORS as readonly number[]).includes(score)) view.score = score
  if (readFlag(values.over)) view.over = true
  if (readFlag(values.real)) view.real = true
  if (readFlag(values.matches) || values.tab === "matches") view.matches = true
  if (readFlag(values.starred)) view.starred = true
  if (readFlag(values.quiet)) view.quiet = true
  const chatApp = readOneOf(values.chatApp, CHAT_APPS)
  if (chatApp) view.chatApp = chatApp
  const sort = readOneOf(values.sort, LEAD_SORTS)
  if (sort && sort !== "changed") view.sort = sort
  const direction = readOneOf(values.direction, ["asc", "desc"] as const)
  if (direction && direction !== defaultLeadDirection(sort ?? "changed")) view.direction = direction
  return view
}

/** The rows of Phone and profile, in `?open=`: a phone has its own id, and the member's Tinder profile this. */
export const MY_PROFILE = "me"

/**
 * The dashboard's whole address: the view, and the record open beside it.
 * `?open=phone` and `?open=me` opened a panel over the leads until 31 Dec
 * 2026, and now open their row. `phone` stays as it is, and the list opens
 * the first phone for it.
 */
export function readDatingSearch(values: Record<string, unknown>): LeadView & { open?: string } {
  const open = typeof values.open === "string" ? values.open : undefined
  const view = readLeadView(values)
  if (open !== "phone" && open !== MY_PROFILE) return { ...view, ...(open ? { open } : {}) }
  return { tab: "devices", open }
}
