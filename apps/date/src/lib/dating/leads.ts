import type { CardSource, ChatTrend, DateOutcome, DatingApp, MatchFlag, SwipeDecision } from "@/lib/dating/options"
import { ASK_AFTER_DATE_MS, DATING_APPS, isLike, MATCHED_SOURCES } from "@/lib/dating/options"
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
export type LeadOverWhy = "ended" | "moved" | "no-spark" | "unmatched-them" | "unmatched-you"

export const LEAD_OVER_WORDS: Record<LeadOverWhy, string> = {
  ended: "The AI read it as over",
  moved: "Moved to text",
  "no-spark": "No spark after the date",
  "unmatched-them": "They unmatched",
  "unmatched-you": "You unmatched",
}

/**
 * What a lead waits on the member for: a flag to look at, the AI's question,
 * how a date went ("after"), a date's time once they answered his free
 * evenings ("time"), a draft to send, a card the member decides because
 * they met this person on another app and matched or chatted there (part 15 of
 * "facebook/01", "Matched or chatted there means Tyler decides"), or a card on
 * Facebook Dating's Second Look, which the AI passed by a few points (Tyler,
 * 24 Dec 2026: "it can just be a part of the "waiting on you" status"). The
 * most urgent first, which is the one a joined person's row shows.
 */
const WAITING_BY_URGENCY = ["flag", "question", "after", "time", "draft", "decide", "second-look"] as const
export type LeadWaiting = (typeof WAITING_BY_URGENCY)[number]

/** A person on one app. */
export type LeadHalf = {
  app: DatingApp
  /** The card's id, or the chat's when Date never read the card. `?open=` holds it. */
  id: string
  profileId: string | null
  matchId: string | null
  name: string
  age: number | null
  photoId: string | null
  score: number | null
  swipe: SwipeDecision
  swipedBy: "member" | "ai" | null
  status: LeadStatus
  overWhy: LeadOverWhy | null
  waiting: LeadWaiting | null
  /** Later was clicked: the lead waits on nobody until this moment. Null once it has passed. */
  laterUntil: Date | null
  starred: boolean
  /** Later may put it off: it waits on the member and is not flagged as a scam. */
  canPutOff: boolean
  /** Its card is on Second Look, so it can still be liked there. It stays so while Later puts the lead off. */
  secondLook: boolean
  /** The AI's draft waiting in the chat, for Send drafts. Empty when there is none, or the chat is over or flagged. */
  draft: string
  /** The chat's last line, empty for a card with no chat. */
  lastLine: string
  /** That line is the member's own or the AI's for them, so the row says "You:". */
  lastLineOurs: boolean
  /** When the lead last moved: its newest message, the match, the swipe, or the read. */
  changedAt: Date
  unreadCount: number
  trend: ChatTrend
  /** The chat has moved to text. One whose date is still asked about is not Over yet, so `overWhy` does not say it. */
  movedToText: boolean
  /** They said yes to a date, and it did not fall through. */
  dateAccepted: boolean
  dateAt: Date | null
  datePlace: string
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
  apps: DatingApp[]
  /** A joined person's halves, the one that moved last first. Empty for anybody on one app. */
  halves: LeadHalf[]
}

/** A card as the dashboard reads it, for `buildLeads`. */
export type LeadCard = {
  id: string
  app: DatingApp
  name: string
  age: number | null
  photoId: string | null
  score: number | null
  swipe: SwipeDecision
  swipedBy: "member" | "ai" | null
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
  app: DatingApp
  profileId: string | null
  theirName: string
  photoId: string | null
  lastLine: string
  /** False too when Date has only the app's chat list, which does not say who wrote. */
  lastLineOurs?: boolean
  lastMessageAt: Date | null
  matchedAt: Date
  unreadCount: number
  /** The AI's draft waiting, or empty. */
  draft: string
  draftSendsItself: boolean
  flagged: MatchFlag | null
  messagesFromThem: number
  messagesFromUs: number
  unmatchedBy: "member" | "them" | null
  ended: boolean
  movedToText: boolean
  aiOff: boolean
  dateAccepted: boolean
  dateAt: Date | null
  datePlace: string
  /** How the date went, or null while it is on or not answered for yet. */
  dateOutcome?: DateOutcome | null
  /** His free evenings were offered and their answer is the newest message. */
  eveningsAnswered?: boolean
  laterUntil?: Date | null
  starred?: boolean
  trend: ChatTrend
  sample: boolean
}

/** A date whose time passed three hours ago with no answer yet for how it went. */
function asksAfterDate(chat: { dateAccepted: boolean; dateOutcome?: DateOutcome | null; dateAt: Date | null }, now: Date): boolean {
  return chat.dateAccepted && !chat.dateOutcome && chat.dateAt !== null && now.getTime() - chat.dateAt.getTime() >= ASK_AFTER_DATE_MS
}

/** "How did it go?" for an open chat, as the same rule reads it, though not once either side unmatched. */
export function asksHowItWent(match: { unmatchedAt: Date | null; dateAcceptedAt: Date | null; dateOutcome: DateOutcome | null; dateAt: Date | null }): boolean {
  return !match.unmatchedAt && asksAfterDate({ dateAccepted: match.dateAcceptedAt !== null, dateOutcome: match.dateOutcome, dateAt: match.dateAt }, new Date())
}

/**
 * A date can happen after the chat moved to text, so what the date came to
 * is asked before "Moved to text" makes the lead over.
 */
function chatStatus(chat: LeadChat, now: Date): { status: LeadStatus; overWhy: LeadOverWhy | null } {
  if (chat.unmatchedBy) return { status: "over", overWhy: chat.unmatchedBy === "them" ? "unmatched-them" : "unmatched-you" }
  if (chat.ended) return { status: "over", overWhy: "ended" }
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
 * time is not waiting on anybody, and an over chat waits on nothing. Neither
 * does one put off with Later, unless it is flagged as a scam.
 */
function chatWaiting(chat: LeadChat, over: boolean, now: Date): LeadWaiting | null {
  if (over) return null
  if (putOff(chat.laterUntil, now) && chat.flagged !== "scam") return null
  if (chat.flagged === "missing_fact") return "question"
  if (chat.flagged) return "flag"
  if (asksAfterDate(chat, now)) return "after"
  if (chat.eveningsAnswered && chat.dateAccepted && !chat.dateOutcome && !chat.dateAt) return "time"
  if (chat.draft && !chat.draftSendsItself && !chat.aiOff) return "draft"
  return null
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
    leads.push({
      app: chat.app,
      id: cardId ?? chat.id,
      profileId: cardId,
      matchId: chat.id,
      name: chat.theirName || card?.name || "",
      age: card?.age ?? null,
      photoId: chat.photoId ?? card?.photoId ?? null,
      score: card?.score ?? null,
      swipe: card?.swipe ?? "like",
      swipedBy: card?.swipedBy ?? null,
      status,
      overWhy,
      waiting,
      canPutOff: waiting !== null && chat.flagged !== "scam",
      secondLook: false,
      draft: status === "over" || chat.flagged ? "" : chat.draft,
      laterUntil: putOff(chat.laterUntil, now),
      starred: Boolean(chat.starred || card?.starred),
      lastLine: chat.lastLine,
      lastLineOurs: Boolean(chat.lastLineOurs),
      movedToText: chat.movedToText,
      changedAt: chat.lastMessageAt ?? chat.matchedAt,
      unreadCount: chat.unreadCount,
      trend: chat.trend,
      dateAccepted: chat.dateAccepted && !chat.unmatchedBy && chat.dateOutcome !== "missed",
      dateAt: chat.dateAt,
      datePlace: chat.datePlace,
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
      name: card.name,
      age: card.age,
      photoId: card.photoId,
      score: card.score,
      swipe: card.swipe,
      swipedBy: card.swipedBy,
      status: cardStatus(card),
      overWhy: null,
      waiting,
      canPutOff: waiting !== null,
      secondLook,
      draft: "",
      laterUntil,
      starred: Boolean(card.starred),
      lastLine: "",
      lastLineOurs: false,
      movedToText: false,
      changedAt: card.swipedAt ?? card.readAt,
      unreadCount: 0,
      trend: "too_early",
      dateAccepted: false,
      dateAt: null,
      datePlace: "",
      sample: card.sample,
      source: card.source ?? "card",
    })
  }
  leads.sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime())
  return joinPeople(leads, pairs, (half) => cardsById.get(half.profileId ?? "")?.readAt.getTime() ?? 0)
}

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

function joinHalves(halves: LeadHalf[], readAt: (half: LeadHalf) => number): LeadListItem {
  const newer = halves.reduce((best, half) => (readAt(half) > readAt(best) ? half : best))
  const chat = halves.find((half) => half.matchId) ?? halves[0]
  const furthest = halves.reduce((best, half) => (STATUS_BY_PROGRESS.indexOf(half.status) < STATUS_BY_PROGRESS.indexOf(best.status) ? half : best))
  // Somebody with a chat on one app does not wait because the AI passed them on the other: the chat says what they need.
  const chatted = halves.some((half) => half.matchId)
  const waiting = WAITING_BY_URGENCY.find((need) => halves.some((half) => half.waiting === need) && !(need === "second-look" && chatted)) ?? null
  const withDate = halves.find((half) => half.dateAccepted && half.dateAt) ?? halves.find((half) => half.dateAccepted)
  return {
    app: chat.app,
    apps: DATING_APPS.filter((app) => halves.some((half) => half.app === app)),
    halves,
    id: newer.id,
    profileId: newer.profileId,
    matchId: chat.matchId,
    name: newer.name,
    age: newer.age ?? chat.age,
    photoId: newer.photoId ?? chat.photoId,
    score: newer.score ?? chat.score,
    swipe: newer.swipe,
    swipedBy: newer.swipedBy,
    status: furthest.status,
    overWhy: furthest.overWhy,
    waiting,
    canPutOff: waiting !== null && halves.every((half) => half.waiting === null || half.canPutOff),
    secondLook: halves.some((half) => half.secondLook),
    draft: chat.draft,
    laterUntil: waiting ? null : (halves.find((half) => half.laterUntil)?.laterUntil ?? null),
    starred: halves.some((half) => half.starred),
    lastLine: chat.lastLine,
    lastLineOurs: chat.lastLineOurs,
    movedToText: chat.movedToText,
    changedAt: halves[0].changedAt,
    unreadCount: halves.reduce((sum, half) => sum + half.unreadCount, 0),
    trend: chat.trend,
    dateAccepted: withDate !== undefined,
    dateAt: withDate?.dateAt ?? null,
    datePlace: withDate?.datePlace ?? "",
    sample: halves.every((half) => half.sample),
    source: newer.source,
  }
}

/** Every app's half of a lead, one for somebody on one app. */
export function leadHalves(lead: LeadListItem): LeadHalf[] {
  return lead.halves.length ? lead.halves : [lead]
}

export type TickedDraft = { matchId: string; name: string; text: string }

/** Which of the ticked chats have a draft to send, and how many are left out and why. A person on two apps may have one in each chat. */
export function draftsToSend(ticked: readonly LeadListItem[]): { drafts: TickedDraft[]; skipped: string } {
  const drafts: TickedDraft[] = []
  const left = new Map<string, number>()
  for (const half of ticked.flatMap(leadHalves)) {
    if (!half.matchId) continue
    const why = half.sample ? "sample" : half.status === "over" ? "over" : half.waiting === "flag" || half.waiting === "question" ? "flagged" : half.draft ? null : "with no draft waiting"
    if (why) left.set(why, (left.get(why) ?? 0) + 1)
    else drafts.push({ matchId: half.matchId, name: half.name, text: half.draft })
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

/** The lead an address names, by its own id or either half's card or chat. */
export function findLead(leads: LeadListItem[], id: string | undefined): LeadListItem | undefined {
  if (!id) return undefined
  return leads.find((lead) => lead.id === id) ?? leads.find((lead) => leadHalves(lead).some((half) => half.id === id || half.matchId === id))
}

// ------------------------------------------------------------- The view --

/**
 * The rows of the left page's Dashboards block (task
 * "features/07-three-panel-design"): Overview's widgets, every lead, those
 * who matched, and those who said yes to a date. They were the middle
 * header's tabs until the dashboard moved to the 3 panel design, so the
 * address still calls one `?tab=`.
 */
export const LEAD_TABS = ["overview", "all", "matches", "dates"] as const
export type LeadTab = (typeof LEAD_TABS)[number]

export const LEAD_TAB_WORDS: Record<LeadTab, string> = { overview: "Overview", all: "Leads", matches: "Matches", dates: "Dates" }

/** A left-panel group, which is also the Filter's Status row: a status, or waiting on the member. */
export const LEAD_GROUPS = ["waiting", ...LEAD_STATUSES] as const
export type LeadGroup = (typeof LEAD_GROUPS)[number]

export const LEAD_GROUP_WORDS: Record<LeadGroup, string> = { waiting: "Waiting on you", ...LEAD_STATUS_WORDS }

export const LEAD_SORTS = ["changed", "score", "name"] as const
export type LeadSort = (typeof LEAD_SORTS)[number]

export const LEAD_SORT_WORDS: Record<LeadSort, string> = { changed: "Last change", score: "Score", name: "Name" }

/** The lowest scores the Filter offers. */
export const LEAD_SCORE_FLOORS = [50, 60, 70, 80, 90] as const

/** What the address can hold about the list, every one optional. The defaults stay out. */
export type LeadView = {
  tab?: Exclude<LeadTab, "all">
  /** One app's leads: the middle header's tab. All of them when left out. */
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
  /** Only the leads with a star. */
  starred?: boolean
  sort?: Exclude<LeadSort, "changed">
  /** Only when it is not the sort's own: newest, highest and A to Z come first. */
  direction?: "asc" | "desc"
}

/** Each sort's own order: the newest change and the highest score first, names A to Z. */
export function defaultLeadDirection(sort: LeadSort): "asc" | "desc" {
  return sort === "name" ? "asc" : "desc"
}

/** How many of the Filter's own rows are set, for its button. The app is a tab, so it is not one of them. */
export function leadFilterCount(view: LeadView): number {
  return [view.group, view.by, view.score, view.starred, view.over, view.real].filter((value) => value !== undefined && value !== false).length
}

function matchesSearch(lead: LeadListItem, words: string): boolean {
  const text = `${lead.name} ${lead.lastLine}`.toLowerCase()
  return words
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word))
}

/** Whether a lead belongs in a group. */
function inGroup(lead: LeadListItem, group: LeadGroup): boolean {
  return group === "waiting" ? lead.waiting !== null : lead.status === group
}

/**
 * The leads the middle list shows, in its order. Over leads stay out until
 * Show over is on or the Over group is picked. With no sort picked, leads
 * waiting on the member come first, then the newest change.
 */
export function shownLeads(leads: LeadListItem[], view: LeadView): LeadListItem[] {
  const shown = leads.filter((lead) => {
    if (view.app && !lead.apps.includes(view.app)) return false
    if (view.tab === "matches" && !lead.matchId) return false
    if (view.tab === "dates" && !lead.dateAccepted) return false
    if (lead.status === "over" && !overAsked(view)) return false
    if (view.group && !inGroup(lead, view.group)) return false
    if (view.by && lead.swipedBy !== view.by) return false
    if (view.score !== undefined && (lead.score === null || lead.score < view.score)) return false
    if (view.starred && !lead.starred) return false
    if (view.real && lead.sample) return false
    if (view.q?.trim() && !matchesSearch(lead, view.q)) return false
    return true
  })
  const sort = view.sort ?? "changed"
  const up = (view.direction ?? defaultLeadDirection(sort)) === "asc" ? 1 : -1
  if (sort === "name") return shown.sort((a, b) => a.name.localeCompare(b.name) * up)
  // A card the AI has not scored goes last either way.
  if (sort === "score") return shown.sort((a, b) => (a.score === null ? 1 : 0) - (b.score === null ? 1 : 0) || ((a.score ?? 0) - (b.score ?? 0)) * up)
  return shown.sort((a, b) => Number(b.waiting !== null) - Number(a.waiting !== null) || (a.changedAt.getTime() - b.changedAt.getTime()) * up)
}

/** How many leads a search finds only among the ones that are over, which the list leaves out until they are asked for. */
export function overMatches(leads: LeadListItem[], view: LeadView): number {
  if (!view.q?.trim() || overAsked(view)) return 0
  return shownLeads(leads, { ...view, over: true }).filter((lead) => lead.status === "over").length
}

/** Whether the view asks for the leads that are over. */
export function overAsked(view: LeadView): boolean {
  return Boolean(view.over) || view.group === "over"
}

/** The chats Moved to text can move: neither moved already nor unmatched. A person on two apps may have two. */
export function chatsToMove(leads: LeadListItem[]): Array<{ id: string; name: string; matchIds: string[] }> {
  return leads
    .map((lead) => ({
      id: lead.id,
      name: lead.name,
      matchIds: leadHalves(lead).flatMap((half) => (half.matchId && !half.movedToText && half.overWhy !== "unmatched-them" && half.overWhy !== "unmatched-you" ? [half.matchId] : [])),
    }))
    .filter((lead) => lead.matchIds.length > 0)
}

/** How many leads of this view each app's tab shows, and All. A joined person is once in All and once under each of their apps. */
export function leadAppCounts(leads: LeadListItem[], view: LeadView): Record<DatingApp | "all", number> {
  const shown = shownLeads(leads, { ...view, app: undefined })
  const counts = Object.fromEntries(DATING_APPS.map((app) => [app, shown.filter((lead) => lead.apps.includes(app)).length])) as Record<DatingApp, number>
  return { all: shown.length, ...counts }
}

/** The counts on the left page's Leads block, over every lead that is not hidden as over. */
export function leadGroupCounts(leads: LeadListItem[]): Record<LeadGroup, number> {
  const counts = Object.fromEntries(LEAD_GROUPS.map((group) => [group, 0])) as Record<LeadGroup, number>
  for (const lead of leads) {
    for (const group of LEAD_GROUPS) if (inGroup(lead, group)) counts[group] += 1
  }
  return counts
}

function readFlag(value: unknown): true | undefined {
  return value === true || value === "true" ? true : undefined
}

/**
 * The list's view out of an address or a saved view, each value checked and
 * the defaults left out, so the same view is always the same address.
 */
export function readLeadView(values: Record<string, unknown>): LeadView {
  const view: LeadView = {}
  const tab = readOneOf(values.tab, LEAD_TABS)
  if (tab && tab !== "all") view.tab = tab
  const app = readOneOf(values.app, DATING_APPS)
  if (app) view.app = app
  const q = readSearchText(values.q)?.trim()
  if (q) view.q = q
  const group = readOneOf(values.group, LEAD_GROUPS)
  if (group) view.group = group
  const by = readOneOf(values.by, ["member", "ai"] as const)
  if (by) view.by = by
  const score = Number(values.score)
  if ((LEAD_SCORE_FLOORS as readonly number[]).includes(score)) view.score = score
  if (readFlag(values.over)) view.over = true
  if (readFlag(values.real)) view.real = true
  if (readFlag(values.starred)) view.starred = true
  const sort = readOneOf(values.sort, LEAD_SORTS)
  if (sort && sort !== "changed") view.sort = sort
  const direction = readOneOf(values.direction, ["asc", "desc"] as const)
  if (direction && direction !== defaultLeadDirection(sort ?? "changed")) view.direction = direction
  return view
}
