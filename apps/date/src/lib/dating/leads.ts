import type { CardSource, ChatTrend, DatingApp, MatchFlag, SwipeDecision } from "@/lib/dating/options"
import { DATING_APPS, isLike } from "@/lib/dating/options"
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

/** One status per lead, in the order a lead goes through them. */
export const LEAD_STATUSES = ["new", "liked", "passed", "matched", "chatting", "date", "over"] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const LEAD_STATUS_WORDS: Record<LeadStatus, string> = {
  new: "New",
  liked: "Liked",
  passed: "Passed",
  matched: "Matched",
  chatting: "Chatting",
  date: "Date set",
  over: "Over",
}

/** Why an over lead is over, said in its grey line. */
export type LeadOverWhy = "ended" | "moved" | "unmatched-them" | "unmatched-you"

export const LEAD_OVER_WORDS: Record<LeadOverWhy, string> = {
  ended: "The AI read it as over",
  moved: "Moved to text",
  "unmatched-them": "They unmatched",
  "unmatched-you": "You unmatched",
}

/**
 * What a lead waits on the member for: a draft to send, a flag to look at,
 * the AI's question, or a card the member decides because they met this
 * person on another app and matched or chatted there (part 15 of
 * "facebook/01", "Matched or chatted there means Tyler decides"). The most
 * urgent first, which is the one a joined person's row shows.
 */
const WAITING_BY_URGENCY = ["flag", "question", "draft", "decide"] as const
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
  /** The chat's last line, empty for a card with no chat. */
  lastLine: string
  /** When the lead last moved: its newest message, the match, the swipe, or the read. */
  changedAt: Date
  unreadCount: number
  trend: ChatTrend
  /** They said yes to a date. */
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
}

/** A chat as the dashboard reads it, for `buildLeads`. */
export type LeadChat = {
  id: string
  app: DatingApp
  profileId: string | null
  theirName: string
  photoId: string | null
  lastLine: string
  lastMessageAt: Date | null
  matchedAt: Date
  unreadCount: number
  hasDraft: boolean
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
  trend: ChatTrend
  sample: boolean
}

function chatStatus(chat: LeadChat): { status: LeadStatus; overWhy: LeadOverWhy | null } {
  if (chat.unmatchedBy) return { status: "over", overWhy: chat.unmatchedBy === "them" ? "unmatched-them" : "unmatched-you" }
  if (chat.movedToText) return { status: "over", overWhy: "moved" }
  if (chat.ended) return { status: "over", overWhy: "ended" }
  if (chat.dateAccepted) return { status: "date", overWhy: null }
  if (chat.messagesFromThem + chat.messagesFromUs > 0) return { status: "chatting", overWhy: null }
  return { status: "matched", overWhy: null }
}

function cardStatus(card: LeadCard): LeadStatus {
  if (card.swipe === "none") return "new"
  return isLike(card.swipe) ? "liked" : "passed"
}

/**
 * What the chat waits on the member for. A draft the AI sends by itself at its
 * time is not waiting on anybody, and an over chat waits on nothing.
 */
function chatWaiting(chat: LeadChat, over: boolean): LeadWaiting | null {
  if (over) return null
  if (chat.flagged === "missing_fact") return "question"
  if (chat.flagged) return "flag"
  if (chat.hasDraft && !chat.draftSendsItself && !chat.aiOff) return "draft"
  return null
}

/**
 * One lead per person: each chat joined to the card it came from, then every
 * card with no chat, then the cards the member said are one person (`pairs`)
 * joined into one row. Newest change first.
 */
export function buildLeads(cards: LeadCard[], chats: LeadChat[], pairs: ReadonlyArray<readonly [string, string]> = []): LeadListItem[] {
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
    const { status, overWhy } = chatStatus(chat)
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
      waiting: chatWaiting(chat, status === "over"),
      lastLine: chat.lastLine,
      changedAt: chat.lastMessageAt ?? chat.matchedAt,
      unreadCount: chat.unreadCount,
      trend: chat.trend,
      dateAccepted: chat.dateAccepted && !chat.unmatchedBy,
      dateAt: chat.dateAt,
      datePlace: chat.datePlace,
      sample: chat.sample,
      source: card?.source ?? null,
    })
  }
  for (const card of cards) {
    if (chatted.has(card.id)) continue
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
      waiting: card.yourCall && card.swipe === "none" ? "decide" : null,
      lastLine: "",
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
const STATUS_BY_PROGRESS = ["date", "chatting", "matched", "liked", "new", "over", "passed"] as const satisfies readonly LeadStatus[]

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
    waiting: WAITING_BY_URGENCY.find((need) => halves.some((half) => half.waiting === need)) ?? null,
    lastLine: chat.lastLine,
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

/**
 * The half still to like or pass, or none. Facebook's weekly surprise match is
 * a match already, and so is a card with a chat, whoever swiped it.
 */
export function halfToSwipe(lead: LeadListItem): LeadHalf | undefined {
  return leadHalves(lead).find((half) => half.profileId !== null && half.matchId === null && half.swipe === "none" && half.source !== "weekly")
}

/** The card the right panel opens: the one still to like or pass, or the newer of the two. */
export function leadCard(lead: LeadListItem): string | null {
  return halfToSwipe(lead)?.profileId ?? lead.profileId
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
  /** One app's leads: the middle header's tab, and a row of the Apps block. All of them when left out. */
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
  return [view.group, view.by, view.score, view.over, view.real].filter((value) => value !== undefined && value !== false).length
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
    if (lead.status === "over" && !view.over && view.group !== "over") return false
    if (view.group && !inGroup(lead, view.group)) return false
    if (view.by && lead.swipedBy !== view.by) return false
    if (view.score !== undefined && (lead.score === null || lead.score < view.score)) return false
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
  const sort = readOneOf(values.sort, LEAD_SORTS)
  if (sort && sort !== "changed") view.sort = sort
  const direction = readOneOf(values.direction, ["asc", "desc"] as const)
  if (direction && direction !== defaultLeadDirection(sort ?? "changed")) view.direction = direction
  return view
}
