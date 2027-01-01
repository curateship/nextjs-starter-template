import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm"

import { chatTrend, TREND_NEEDS_FROM_THEM, type TrendMessage, type TrendRead } from "@/lib/dating/chat-trend"
import { capPace, type ChatEnds, type HourNumbers, type LikeLineHint, type MovedNumbers, type PassReasons } from "@/lib/dating/insights"
import { goesNow } from "@/lib/dating/chat-words"
import { buildLeads, countWaiting, type LeadChat, type LeadListItem } from "@/lib/dating/leads"
import { openerLean } from "@/lib/dating/opener-lean"
import {
  CHAT_APPS,
  DATING_APPS,
  isLike,
  isRepeat,
  SECOND_LOOK_POINTS,
  type AnyApp,
  type CardFlag,
  type CardSource,
  type ChatApp,
  type DatingApp,
  type OpenerStyle,
  type SwipeDecision,
  type WalkKind,
  type WalkStatus,
} from "@/lib/dating/options"
import { DEFAULT_DATING_RULES, swipeWindows, type DatingMemberSettings, type DatingRules, type SwipeWindow } from "@/lib/dating/settings"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { phoneView, type PhoneView } from "@/server/phone/link"
import { datePhones } from "@/server/phone/schema"
import { hourCounts, swipeLimits } from "@/server/tinder/limits"
import {
  dateMatches,
  dateMessages,
  dateOwnProfiles,
  dateProfiles,
  dateWalks,
  type ProfileHandles,
  type ProfileSection,
  type SeenOutcome,
} from "@/server/tinder/schema"
import { inTimeOrder } from "@/server/tinder/store"

import { listAccounts, listChatAccounts, type DatingAccount } from "./accounts"
import { ALWAYS_PASS, membersCall, NO_LIKE_COMMENT, overruledCards } from "./ai"
import { compareApps, type Comparison } from "./compare"
import { calendarConnection } from "./google-calendar"
import { addBands, afterTheMove, hourNumbers, likeLineHints, whereChatsEnd, whyPassed } from "./insights"
import { canBeWrongCall } from "./lead-marks"
import { openerTally, type OpenerTally } from "./openers"
import { chatAppViews, leadChatFacts, newestOfLeads, newestPerChat, stopOf, strangerViews, type AppStop, type ChatAppView, type LeadChatFacts, type StrangerView } from "./lead-chats"
import { everythingPaused, type DatingMember } from "./members"
import { DATING_MODEL } from "./model"
import { ownCard } from "./owned"
import { ownProfileView, type OwnProfileView } from "./own-profile"
import { samePairs } from "./same-people"
import { dateAccounts } from "./schema"
import { readMemberSettings, rulesByAccount } from "./settings"
import { matchedOnApp, monthMatchCost, monthSpend, type MatchCost, type MonthSpend } from "./spend"
import { breakEnds, nextStart } from "./swipe-times"
import { leadChatOf, timesAnswered } from "./waiting-leads"

/**
 * What the Dating dashboard draws: every app of the member's on one list
 * (Tyler, 23 Dec 2026, on one dashboard for all apps). The leads, the tally
 * and the spend are the member's; the loop, the limits and the phone come per
 * app (`apps`), with the chat apps beside them (`chatApps`). Also one card in
 * full; one conversation is in `lead-detail.ts`. Reads only.
 */

export type WalkView = {
  id: string
  kind: WalkKind
  status: WalkStatus
  error: string
  askedBy: "member" | "ai"
  createdAt: Date
  finishedAt: Date | null
  /** The card or match the walk is about, when it is about one. */
  profileId: string | null
  matchId: string | null
}

/** What the member can ask the phone to read again: the card in front, an app's chat list, one chat, or their own profile. */
const READS = ["read-card", "read-matches", "read-conversation", "read-own-profile"] as const satisfies readonly WalkKind[]

/** One of those reads waiting its turn for the phone, or on it now. */
export type PhoneRead = { kind: (typeof READS)[number]; app: AnyApp; running: boolean; /** The chat, for one chat's read. */ matchId: string | null }

export type DayTally = { day: string; swipes: number; likes: number; matches: number; messages: number; datesProposed: number }

/** How liked cards of one band of scores turned out: matches, matches that replied, and dates that went well. */
export type ScoreBand = { from: number; to: number; likes: number; matches: number; replied: number; datesWell: number }

/** The app's own distance and ages on the phone, as the last `set-discovery` walk left them. */
export type DiscoveryView =
  | { state: "never" | "owed" | "setting" }
  | { state: "set"; distance: string; ageMin: number; ageMax: number; at: Date | null }
  | { state: "failed"; error: string; at: Date | null }

/** Second Look keeps passes this many days. */
const SECOND_LOOK_DAYS = 14

/** Cards, and chats, read for each app. */
const LEADS_PER_APP = 300

/** One app of the member's: what is its own, because the apps are separate on the phone. */
export type AppView = {
  app: DatingApp
  /** Paused by itself. Pause everything is `everythingPaused`, a switch of its own. */
  paused: boolean
  /** The day its pause ends by itself, such as "2099-01-05", or "" for until Resume. */
  pausedUntil: string
  /** The phone it runs on, one of `phones`. */
  phoneId: string | null
  running: boolean
  runningSince: Date | null
  /** Who started the loop running now: the member's Start swiping, or the swiping schedule. */
  startedBy: "member" | "schedule" | null
  stopWhy: string
  stopWhyAt: Date | null
  /** The screen that stopped it until Resume. Out of likes is looked at again by itself at `lookAgainAt`. */
  stopped: AppStop | null
  /** Why the running loop takes no new card now: the member's number of leads wait on them, or it is on a break (parts 6 and 7 of "features/14"). */
  hold: { why: "leads"; leads: number; goesOnAt: number } | { why: "break"; until: Date } | null
  /** When the schedule starts it next, or null while it runs or can't start. */
  startsAt: Date | null
  /** It ran out of likes while swiping, and swipes again by itself once they are back. */
  swipesAgain: boolean
  /** Its Rules, held to the app's own pace. */
  rules: Pick<DatingRules, "likeAbove" | "automate" | "swipesPerHour" | "swipesPerDay" | "messagesPerHour" | "likesPerDay" | "quietStart" | "quietEnd"> & { windows: SwipeWindow[]; timeZone: string }
  hour: { swipes: number; messages: number; swipesToday: number; likesToday: number }
  discovery: DiscoveryView
  /** The walk on the phone now, and the ones waiting. */
  walks: { current: WalkView | null; waiting: number; recent: WalkView[] }
  /** Facebook Dating's own break as last read back (part 22 of "facebook/01"): on, off, or null before it ever was. */
  appBreak: { on: boolean | null; at: Date | null }
}

export type DatingDashboard = {
  /** The site it is for, which the member's saved views are kept against. */
  siteId: string
  /** The apps set up, in the apps' own order. */
  apps: AppView[]
  /** The chat apps set up, in their own order: where a lead's chat can move to. */
  chatApps: ChatAppView[]
  /** The reads on every app's phone that are not done, for the buttons that ask for one. */
  reads: PhoneRead[]
  /** New numbers that wrote in a chat app and may be a lead, waiting for the member's answer. */
  strangers: StrangerView[]
  /** Pause everything is on, and the day it ends by itself, or "" for until Resume. */
  everythingPaused: boolean
  everythingPausedUntil: string
  /** Every phone the member's apps run on, each once. */
  phones: PhoneView[]
  /** The order Move to and Try the next app take the chat apps in, and the score from which the AI suggests moving. */
  chatAppOrder: ChatApp[]
  moveAtScore: number
  /** Who the member looks for, on every app. */
  filters: Pick<DatingMemberSettings, "maxDistanceKm" | "ageMin" | "ageMax">
  /** Looking for, which swiping needs, and About me, which it can start without (part 17 of "features/10"). */
  filledIn: { lookingFor: boolean; aboutMe: boolean }
  /** The member's usual places, as picks in the window that sets a date's time. */
  usualPlaces: string[]
  /** The days marked as not free on the Dates month, "2099-01-05". */
  daysOff: string[]
  /** This month's AI spend on every app together, against the one cap. */
  spend: MonthSpend & { capDollars: number; /** Where the month is heading, in words, or empty (part 31 of "features/10"). */ pace: string }
  /** This month's spend over this month's matches and agreed dates. */
  matchCost: MatchCost
  /** How many of the member's overruled cards the AI is shown when it scores, up to 10. */
  learningFrom: number
  /** Liked cards by band of 10 points, best first, with how they turned out. */
  bands: ScoreBand[]
  /** Each app whose like line sits in a band that matches far less than the one above it, in words. */
  likeLines: LikeLineHint[]
  /** Why chats end, why this month's cards were passed, and matches by the hour liked, for Overview's three widgets of 24 Dec 2026. */
  chatEnds: ChatEnds
  passReasons: PassReasons
  hours: HourNumbers[]
  /** Leads who moved to a chat app, how many wrote there, and dates. */
  afterMove: MovedNumbers[]
  /** Every person on every app: their card, and their chat once they match (`src/lib/dating/leads.ts`). */
  leads: LeadListItem[]
  /** The member's own Tinder profile. */
  own: OwnProfileView | null
  tally: DayTally[]
  /** Of the member's last 20 sends that started as the AI's draft, how many went unchanged. */
  drafts: { unchanged: number; of: number }
  openers: OpenerTally[]
  /** The kind of first message the AI leans to now, or null while nothing clearly leads. */
  openerLean: OpenerStyle | null
  /** The apps side by side this month, and whether to move hours (parts 23 and 24 of "facebook/01"). */
  compare: Comparison
  /** Whether a Google Calendar is connected, so a date's button only promises a calendar when there is one. */
  calendarConnected: boolean
}

/** The calendar day a moment falls on in a time zone, as "2099-01-01". */
function dayOf(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(at)
  } catch {
    return at.toISOString().slice(0, 10)
  }
}

function walkView(row: typeof dateWalks.$inferSelect): WalkView {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    error: row.error,
    askedBy: row.askedBy,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
    profileId: typeof row.input.profileId === "string" ? row.input.profileId : null,
    matchId: typeof row.input.matchId === "string" ? row.input.matchId : null,
  }
}

type CardRow = typeof dateProfiles.$inferSelect
type ChatRow = typeof dateMatches.$inferSelect

/** What one app adds to the dashboard: its own part, and its newest cards and chats. */
async function loadApp(account: DatingAccount, rules: DatingRules, phone: PhoneView | undefined, db: CustomShellDb, now: Date): Promise<{ view: AppView; cards: CardRow[]; chats: ChatRow[] }> {
  const timeZone = phone?.timeZone ?? ""
  const [cards, chats, walks, hour, discovery] = await Promise.all([
    db.select().from(dateProfiles).where(eq(dateProfiles.accountId, account.id)).orderBy(desc(dateProfiles.readAt)).limit(LEADS_PER_APP),
    db.select().from(dateMatches).where(eq(dateMatches.accountId, account.id)).orderBy(desc(dateMatches.lastMessageAt), desc(dateMatches.matchedAt)).limit(LEADS_PER_APP),
    db.select().from(dateWalks).where(eq(dateWalks.accountId, account.id)).orderBy(desc(dateWalks.createdAt)).limit(20),
    phone ? hourCounts({ accountId: account.id, timeZone }, db, now) : Promise.resolve({ swipes: 0, messages: 0, swipesToday: 0, likesToday: 0 }),
    phone ? discoveryView(account, db) : Promise.resolve<DiscoveryView>({ state: "never" }),
  ])
  // What the limits really are: on Facebook Dating never over its pace, whatever the Rules say.
  const limits = swipeLimits(account.app, rules)
  const current = walks.find((walk) => walk.status === "running")
  const breakUntil = account.running && account.runningSince ? breakEnds(account.id, timeZone, account.runningSince, now) : null
  const mayStart = !account.running && phone?.inControl && !account.pausedAt && !account.stoppedReason
  return {
    cards,
    chats,
    view: {
      app: account.app,
      paused: account.pausedAt !== null,
      pausedUntil: account.pausedUntil,
      phoneId: phone?.id ?? null,
      running: account.running,
      runningSince: account.runningSince,
      startedBy: account.startedBy ?? null,
      stopWhy: account.stopWhy,
      stopWhyAt: account.stopWhyAt,
      stopped: stopOf(account),
      hold: breakUntil ? { why: "break", until: breakUntil } : null,
      startsAt: mayStart ? nextStart(account, rules, timeZone, now) : null,
      swipesAgain: account.swipingAtStop,
      rules: {
        likeAbove: rules.likeAbove,
        automate: rules.automate,
        swipesPerHour: limits.perHour,
        swipesPerDay: limits.perDay,
        messagesPerHour: rules.messagesPerHour,
        likesPerDay: rules.likesPerDay,
        quietStart: rules.quietStart,
        quietEnd: rules.quietEnd,
        windows: swipeWindows(rules),
        timeZone,
      },
      hour,
      discovery,
      walks: { current: current ? walkView(current) : null, waiting: walks.filter((walk) => walk.status === "waiting").length, recent: walks.slice(0, 8).map(walkView) },
      appBreak: { on: account.appBreak, at: account.appBreakAt },
    },
  }
}

/** The cards and chats of joined people that fell outside the newest ones read above, so both halves of a person are always there. */
async function joinedRows(pairs: ReadonlyArray<readonly [string, string]>, cards: CardRow[], chats: ChatRow[], db: CustomShellDb): Promise<{ cards: CardRow[]; chats: ChatRow[] }> {
  const ids = [...new Set(pairs.flat())]
  if (!ids.length) return { cards, chats }
  const haveCards = new Set(cards.map((card) => card.id))
  const haveChats = new Set(chats.map((chat) => chat.id))
  const missing = ids.filter((id) => !haveCards.has(id))
  const [moreCards, joinedChats] = await Promise.all([
    missing.length ? db.select().from(dateProfiles).where(inArray(dateProfiles.id, missing)) : Promise.resolve([]),
    db.select().from(dateMatches).where(inArray(dateMatches.profileId, ids)),
  ])
  return { cards: [...cards, ...moreCards], chats: [...chats, ...joinedChats.filter((chat) => !haveChats.has(chat.id))] }
}

/** The reads not done yet, on every app of the member's. The same one asked for twice is there once, as running when either is. */
async function phoneReads(accounts: Array<{ id: string; app: AnyApp }>, db: CustomShellDb): Promise<PhoneRead[]> {
  if (!accounts.length) return []
  const rows = await db
    .select({ kind: dateWalks.kind, status: dateWalks.status, accountId: dateWalks.accountId, input: dateWalks.input })
    .from(dateWalks)
    .where(and(inArray(dateWalks.accountId, accounts.map((account) => account.id)), inArray(dateWalks.kind, [...READS]), inArray(dateWalks.status, ["waiting", "running"])))
  const reads = new Map<string, PhoneRead>()
  for (const row of rows) {
    const kind = READS.find((read) => read === row.kind)
    const app = accounts.find((account) => account.id === row.accountId)?.app
    if (!kind || !app) continue
    const matchId = typeof row.input.matchId === "string" ? row.input.matchId : null
    const key = `${kind}:${app}:${matchId ?? ""}`
    reads.set(key, { kind, app, running: row.status === "running" || reads.get(key)?.running === true, matchId })
  }
  return [...reads.values()]
}

/** The walks that swipe a card. */
const SWIPES = ["like", "super-like", "pass"] as const satisfies readonly WalkKind[]

/** The cards with a like or a pass waiting for the phone, or on it now. */
async function cardsBeingSwiped(accountIds: string[], db: CustomShellDb): Promise<Set<unknown>> {
  if (!accountIds.length) return new Set()
  const rows = await db
    .select({ input: dateWalks.input })
    .from(dateWalks)
    .where(and(inArray(dateWalks.accountId, accountIds), inArray(dateWalks.kind, [...SWIPES]), inArray(dateWalks.status, ["waiting", "running"])))
  return new Set(rows.map((row) => row.input.profileId))
}

/** The newest cards and chats that belong to a chat app itself, with no dating app here behind them. */
async function rowsOfChatApps(accountIds: string[], db: CustomShellDb): Promise<{ cards: CardRow[]; chats: ChatRow[] }> {
  if (!accountIds.length) return { cards: [], chats: [] }
  const [cards, chats] = await Promise.all([
    db.select().from(dateProfiles).where(inArray(dateProfiles.accountId, accountIds)).orderBy(desc(dateProfiles.readAt)).limit(LEADS_PER_APP),
    db.select().from(dateMatches).where(inArray(dateMatches.accountId, accountIds)).orderBy(desc(dateMatches.lastMessageAt), desc(dateMatches.matchedAt)).limit(LEADS_PER_APP),
  ])
  return { cards, chats }
}

export async function loadDashboard(member: DatingMember, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<DatingDashboard> {
  const [accounts, chatAccounts, rules, settings, paused, pairs, spend, calendar] = await Promise.all([
    listAccounts(member, db).then((rows) => [...rows].sort((a, b) => DATING_APPS.indexOf(a.app) - DATING_APPS.indexOf(b.app))),
    listChatAccounts(member, db).then((rows) => [...rows].sort((a, b) => CHAT_APPS.indexOf(a.app) - CHAT_APPS.indexOf(b.app))),
    rulesByAccount(member, db),
    readMemberSettings(member, db),
    everythingPaused(member, db),
    samePairs(member, db),
    monthSpend(member, db, now),
    calendarConnection(member, db),
  ])
  // A chat app's own leads are the ones added by hand, and the ones whose dating app was deleted here.
  const everyAccount = [...accounts, ...chatAccounts]
  const ids = everyAccount.map((account) => account.id)
  const phoneIds = [...new Set(everyAccount.flatMap((account) => (account.phoneId ? [account.phoneId] : [])))]
  const phoneRows = phoneIds.length ? await db.select().from(datePhones).where(inArray(datePhones.id, phoneIds)).orderBy(asc(datePhones.createdAt), asc(datePhones.id)) : []
  const phones = phoneRows.map((row) => phoneView(row, now))
  const rulesOf = (accountId: string) => rules.get(accountId) ?? DEFAULT_DATING_RULES

  const loaded = await Promise.all(accounts.map((account) => loadApp(account, rulesOf(account.id), phones.find((phone) => phone.id === account.phoneId), db, now)))
  const kept = await rowsOfChatApps(chatAccounts.map((account) => account.id), db)
  const { cards: listed, chats } = await joinedRows(
    pairs,
    [...loaded.flatMap((app) => app.cards), ...kept.cards],
    [...loaded.flatMap((app) => app.chats), ...kept.chats],
    db
  )
  const facebook = accounts.find((account) => account.app === "facebook")
  const tinder = accounts.find((account) => account.app === "tinder")

  const [perChat, answered, trends, drafts, openers, overruled, bandsByApp, chatEnds, passReasons, hours, tally, matchCost, compare, nearMisses, [own], strangers, afterMove, reads, swipesOnWay] = await Promise.all([
    newestPerChat(chats.map((chat) => chat.id), db),
    timesAnswered(chats, db),
    // A chat with fewer messages from them than a trend needs is too early to tell, so its messages are not read.
    trendsFor(chats.filter((chat) => !chat.unmatchedAt && chat.messagesFromThem >= TREND_NEEDS_FROM_THEM).map((chat) => chat.id), db),
    draftsSentUnchanged(ids, db),
    openerTally(ids, db),
    overruledCards(rules, db),
    Promise.all(ids.map((id) => scoreBands([id], db))),
    whereChatsEnd(ids, db, now),
    whyPassed(ids, settings.dealbreakers, db, now),
    hourNumbers(accounts.map((account) => ({ accountId: account.id, timeZone: phones.find((phone) => phone.id === account.phoneId)?.timeZone ?? "" })), db),
    // One person has one calendar day, their first phone's.
    dailyTally(ids, phones[0]?.timeZone ?? "", db, now),
    monthMatchCost(spend.dollars, ids, db, now),
    compareApps(accounts, spend.byApp, db, now),
    facebook ? secondLookCards(facebook.id, rulesOf(facebook.id).likeAbove, db, now) : Promise.resolve([]),
    tinder ? db.select().from(dateOwnProfiles).where(eq(dateOwnProfiles.accountId, tinder.id)).limit(1) : Promise.resolve([]),
    strangerViews(member, chatAccounts, db, now),
    chatAccounts.length ? afterTheMove(member, db) : Promise.resolve([]),
    phoneReads(everyAccount, db),
    cardsBeingSwiped(ids, db),
  ])
  // A near miss outside the newest cards read above is a lead all the same.
  const secondLook = new Set(nearMisses.map((card) => card.id))
  const cards = [...listed, ...nearMisses.filter((card) => !listed.some((row) => row.id === card.id))]
  // Each chat's last line: the newest message kept, or what the chat list showed.
  const lastLines = newestOfLeads(perChat)
  const accountApps = new Map(everyAccount.map((account) => [account.id, account.app]))
  const cameFrom = (row: { accountId: string; fromApp: DatingApp | null }) => row.fromApp ?? (accountApps.get(row.accountId) as AnyApp)
  const scores = new Map(cards.map((card) => [card.id, card.aiScore]))
  const [chatApps, facts] = await Promise.all([
    chatAppViews(chatAccounts, rulesOf, phoneRows, db, now),
    leadChatFacts(member, chats, { accounts: everyAccount, rulesOf, newest: perChat, strangers, appOf: cameFrom, scoreOf: (match) => (match.profileId ? (scores.get(match.profileId) ?? null) : null) }, db, now),
  ])

  const leads = buildLeads(
    cards.map((row) => ({
      id: row.id,
      app: cameFrom(row),
      name: row.name,
      age: row.age,
      photoId: row.photoIds[0] ?? null,
      ownName: row.ownName,
      ownScore: row.ownScore,
      score: row.aiScore,
      swipe: row.swipe,
      swipedBy: row.swipedBy ?? null,
      swipeOnWay: swipesOnWay.has(row.id),
      wrongCall: canBeWrongCall(row) ? { made: row.wrongCallAt !== null, repeats: isRepeat(row) } : null,
      swipedAt: row.swipedAt,
      readAt: row.readAt,
      sample: row.sample,
      source: row.source,
      yourCall: row.swipe === "none" && membersCall(row),
      secondLook: secondLook.has(row.id),
      laterUntil: row.laterUntil,
      starred: row.starredAt !== null,
    })),
    chats.map((row) => ({
      ...leadChatOf(row, facts.get(row.id) as LeadChatFacts, answered),
      app: cameFrom(row),
      // The chat list never says who wrote its line, so only a kept message can be the member's.
      ...lastLineOf(lastLines.get(row.id), row.lastPreview, now),
      trend: trends.get(row.id)?.trend ?? "too_early",
    })),
    pairs,
    now
  )
  const waiting = countWaiting(leads)
  const heldAt = settings.pauseSwipingAt !== null && waiting >= settings.pauseSwipingAt ? settings.pauseSwipingAt : null
  // What keeps the schedule from starting any app (`scheduleStep`), so no start is promised.
  const mayStart = paused.at === null && settings.lookingFor.trim() !== "" && spend.dollars < settings.spendCapDollars

  return {
    siteId: member.workspaceId,
    apps: loaded.map(({ view }) => ({
      ...view,
      hold: view.running && heldAt !== null ? { why: "leads" as const, leads: waiting, goesOnAt: heldAt - 1 } : view.hold,
      startsAt: mayStart ? view.startsAt : null,
    })),
    chatApps,
    reads,
    strangers,
    chatAppOrder: settings.chatAppOrder,
    moveAtScore: settings.moveAtScore,
    everythingPaused: paused.at !== null,
    everythingPausedUntil: paused.until,
    phones,
    filters: { maxDistanceKm: settings.maxDistanceKm, ageMin: settings.ageMin, ageMax: settings.ageMax },
    filledIn: { lookingFor: settings.lookingFor.trim() !== "", aboutMe: settings.aboutMe.trim() !== "" },
    usualPlaces: settings.usualPlaces,
    daysOff: settings.daysOff,
    spend: { ...spend, capDollars: settings.spendCapDollars, pace: capPace(spend.dollars, settings.spendCapDollars, now) },
    matchCost,
    learningFrom: overruled.length,
    bands: addBands(bandsByApp),
    likeLines: likeLineHints(accounts, accounts.map((account) => rulesOf(account.id)), bandsByApp),
    chatEnds,
    passReasons,
    hours,
    afterMove,
    leads,
    drafts,
    openers,
    openerLean: openerLean(openers),
    own: own ? await ownProfileView(own, db, now) : null,
    tally,
    compare,
    calendarConnected: calendar.connected,
  }
}

/**
 * Which cards are on Second Look (part 14, Tyler's "You decide"): passed by
 * the AI under Facebook Dating's like line by 5 points or fewer in the last two
 * weeks, never one the member passed or already took back, and never one a
 * rule passes whatever the score (a dealbreaker, People I know, 3 or more
 * mutual friends, passed on another app) or the AI would not read. The
 * leads under Waiting on you and the Like button both ask this, so they
 * never disagree.
 */
export function onSecondLook(accountId: string, likeAbove: number, now: Date) {
  const neverLiked = sql.join(
    [...ALWAYS_PASS, "ai_declined"].map((flag) => sql`${flag}`),
    sql`, `
  )
  return and(
    eq(dateProfiles.accountId, accountId),
    eq(dateProfiles.swipe, "pass"),
    eq(dateProfiles.swipedBy, "ai"),
    isNull(dateProfiles.secondLookAt),
    isNull(dateProfiles.photosForgottenAt),
    gte(dateProfiles.aiScore, likeAbove - SECOND_LOOK_POINTS),
    lt(dateProfiles.aiScore, likeAbove),
    gte(dateProfiles.swipedAt, new Date(now.getTime() - SECOND_LOOK_DAYS * 86_400_000)),
    sql`not (${dateProfiles.aiFlags} ?| array[${neverLiked}]::text[])`
  )
}

/** At most this many Second Look cards wait on the member at once. */
const SECOND_LOOK_CARDS = 20

/** Second Look's cards, the best when there are more than wait at once. Nothing is liked until the member clicks Like. */
export async function secondLookCards(accountId: string, likeAbove: number, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<CardRow[]> {
  return db
    .select()
    .from(dateProfiles)
    .where(onSecondLook(accountId, likeAbove, now))
    .orderBy(desc(dateProfiles.aiScore), desc(dateProfiles.swipedAt))
    .limit(SECOND_LOOK_CARDS)
}

/**
 * What's working (part 9 of "features/02-swiping-and-scoring"): every liked
 * card the AI scored, by band of 10 points, with how many became a match,
 * how many of those matches sent a message, and how many dates with them the
 * member said went well. Likes by the member and by the AI
 * both count. A match is tied to its card when the like came back "It's a
 * Match!", or later by name on the chat list. Sample cards are left out.
 */
export async function scoreBands(accountIds: string[], db: CustomShellDb = defaultDb): Promise<ScoreBand[]> {
  // Counted in the database, because the dashboard asks every few seconds and the likes only grow. A score of 100 joins the 90s.
  const band = sql<number>`(least(${dateProfiles.aiScore}, 99) / 10) * 10`
  const rows = await db
    .select({
      from: band,
      likes: sql<number>`count(distinct ${dateProfiles.id})::int`,
      matches: sql<number>`count(distinct ${dateMatches.profileId})::int`,
      replied: sql<number>`(count(distinct ${dateMatches.profileId}) filter (where ${dateMatches.messagesFromThem} > 0))::int`,
      datesWell: sql<number>`coalesce(sum(${dateMatches.earlierDatesWell} + case when ${dateMatches.dateOutcome} = 'well' then 1 else 0 end), 0)::int`,
    })
    .from(dateProfiles)
    .leftJoin(dateMatches, and(eq(dateMatches.profileId, dateProfiles.id), eq(dateMatches.sample, false)))
    .where(
      and(
        inArray(dateProfiles.accountId, accountIds),
        eq(dateProfiles.sample, false),
        inArray(dateProfiles.swipe, ["like", "super"]),
        isNotNull(dateProfiles.aiScore),
        // Liked again for the like before it, not for a score of its own.
        sql`not (${dateProfiles.aiFlags} ? 'liked_here')`
      )
    )
    .groupBy(band)
    .orderBy(desc(band))
  return rows.map((row) => ({ from: row.from, to: row.from === 90 ? 100 : row.from + 9, likes: row.likes, matches: row.matches, replied: row.replied, datesWell: row.datesWell }))
}

/** Where the app's own distance and ages stand on the phone. */
async function discoveryView(account: DatingAccount, db: CustomShellDb): Promise<DiscoveryView> {
  const [last] = await db
    .select()
    .from(dateWalks)
    .where(and(eq(dateWalks.accountId, account.id), eq(dateWalks.kind, "set-discovery")))
    .orderBy(desc(dateWalks.createdAt))
    .limit(1)
  if (last?.status === "waiting" || last?.status === "running") return { state: "setting" }
  if (account.discoveryOwed) return { state: "owed" }
  if (!last || last.status === "cancelled") return { state: "never" }
  if (last.status === "failed") return { state: "failed", error: last.error, at: last.finishedAt }
  const result = last.result ?? {}
  return {
    state: "set",
    distance: typeof result.distance === "string" ? result.distance : "",
    ageMin: Number(result.ageMin ?? 0),
    ageMax: Number(result.ageMax ?? 0),
    at: last.finishedAt,
  }
}

/** Each chat's warming or cooling, from its messages. One query for all of them. */
async function trendsFor(matchIds: string[], db: CustomShellDb = defaultDb): Promise<Map<string, TrendRead>> {
  if (!matchIds.length) return new Map()
  const rows = await db
    .select({
      matchId: dateMessages.matchId,
      chatId: dateMessages.chatId,
      position: dateMessages.position,
      direction: dateMessages.direction,
      status: dateMessages.status,
      length: sql<number>`length(${dateMessages.text})`,
      sentAt: dateMessages.sentAt,
      createdAt: dateMessages.createdAt,
    })
    .from(dateMessages)
    .where(inArray(dateMessages.matchId, matchIds))
  const byMatch = new Map<string, TrendMessage[]>()
  // Across a lead's chats, since a chat that moved to WhatsApp goes on there.
  for (const row of inTimeOrder(rows)) {
    if (row.direction === "out" && row.status !== "sent") continue
    const list = byMatch.get(row.matchId) ?? []
    list.push({ direction: row.direction, length: Number(row.length), at: row.createdAt })
    byMatch.set(row.matchId, list)
  }
  return new Map(matchIds.map((id) => [id, chatTrend(byMatch.get(id) ?? [])]))
}

/** How many of the member's last sends, of the ones that began as the AI's draft, went exactly as drafted. */
const READY_TO_AUTOMATE_OF = 20

export async function draftsSentUnchanged(accountIds: string[], db: CustomShellDb = defaultDb): Promise<{ unchanged: number; of: number }> {
  const rows = await db
    .select({ text: dateMessages.text, draftText: dateMessages.draftText })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .where(
      and(
        inArray(dateMatches.accountId, accountIds),
        eq(dateMessages.direction, "out"),
        eq(dateMessages.sentBy, "member"),
        eq(dateMessages.status, "sent"),
        isNotNull(dateMessages.draftText),
        eq(dateMatches.sample, false)
      )
    )
    .orderBy(desc(dateMessages.sentAt))
    .limit(READY_TO_AUTOMATE_OF)
  return { unchanged: rows.filter((row) => row.text.trim() === row.draftText?.trim()).length, of: rows.length }
}

/**
 * Today and the six days before it, on the phone's own calendar: swipes,
 * likes, matches, messages sent and dates proposed. Sample records are left out.
 */
export async function dailyTally(
  accountIds: string[],
  timeZone: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<DayTally[]> {
  const since = new Date(now.getTime() - 8 * 86_400_000)
  const days: DayTally[] = []
  for (let back = 0; back < 7; back += 1) {
    days.push({ day: dayOf(new Date(now.getTime() - back * 86_400_000), timeZone), swipes: 0, likes: 0, matches: 0, messages: 0, datesProposed: 0 })
  }
  const byDay = new Map(days.map((day) => [day.day, day]))

  const [swipes, matches, sent] = await Promise.all([
    db
      .select({ at: dateProfiles.swipedAt, swipe: dateProfiles.swipe })
      .from(dateProfiles)
      .where(and(inArray(dateProfiles.accountId, accountIds), eq(dateProfiles.sample, false), gte(dateProfiles.swipedAt, since))),
    db
      .select({ matchedAt: dateMatches.matchedAt, proposedAt: dateMatches.dateProposedAt, fromApp: dateMatches.fromApp, app: dateAccounts.app })
      .from(dateMatches)
      .innerJoin(dateAccounts, eq(dateAccounts.id, dateMatches.accountId))
      .where(and(inArray(dateMatches.accountId, accountIds), eq(dateMatches.sample, false))),
    db
      .select({ at: dateMessages.sentAt })
      .from(dateMessages)
      .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
      .where(
        and(
          inArray(dateMatches.accountId, accountIds),
          eq(dateMatches.sample, false),
          eq(dateMessages.direction, "out"),
          eq(dateMessages.status, "sent"),
          isNotNull(dateMessages.sentAt),
          gte(dateMessages.sentAt, since)
        )
      ),
  ])
  for (const row of swipes) {
    const day = row.at ? byDay.get(dayOf(row.at, timeZone)) : undefined
    if (!day) continue
    day.swipes += 1
    if (isLike(row.swipe)) day.likes += 1
  }
  for (const row of matches) {
    const matched = byDay.get(dayOf(row.matchedAt, timeZone))
    if (matched && matchedOnApp(row)) matched.matches += 1
    const proposed = row.proposedAt ? byDay.get(dayOf(row.proposedAt, timeZone)) : undefined
    if (proposed) proposed.datesProposed += 1
  }
  for (const row of sent) {
    const day = row.at ? byDay.get(dayOf(row.at, timeZone)) : undefined
    if (day) day.messages += 1
  }
  return days
}

/** The app an account is for. */
async function appOf(accountId: string, db: CustomShellDb): Promise<AnyApp> {
  const [account] = await db.select({ app: dateAccounts.app }).from(dateAccounts).where(eq(dateAccounts.id, accountId)).limit(1)
  return account.app
}

export type ProfileDetail = {
  id: string
  /** Where they came from, also once that app was deleted here. A lead added by hand has only their chat app. */
  app: AnyApp
  /** Where the card came from: the cards in front, Facebook's Likes you list, or its weekly match. */
  source: CardSource
  /** What they wrote with their like, and what it was on (part 16). */
  theirComment: string
  theirCommentOn: string
  /** The comment the AI wrote for our like and what it is about (part 10). Empty when none. */
  likeComment: string
  likeCommentOn: string
  /** Facebook's mutual friends and the groups both are in (part 11). */
  mutualFriends: number | null
  mutualNames: string[]
  sharedGroups: string[]
  instagramPhotoIds: string[]
  /** Liked from Second Look after the AI passed it. */
  secondLookAt: Date | null
  /** Someone who looks the same on another of the member's apps, and what happened there (part 15 of "facebook/01"). */
  seenOn: { app: AnyApp; outcome: SeenOutcome } | null
  name: string
  age: number | null
  distance: string
  verified: boolean
  bio: string
  job: string
  school: string
  livesIn: string
  sections: ProfileSection[]
  handles: ProfileHandles
  photoIds: string[]
  readAt: Date
  swipe: SwipeDecision
  swipedBy: "member" | "ai" | null
  swipedAt: Date | null
  score: number | null
  read: string[]
  flags: CardFlag[]
  dealbreakers: string[]
  aiError: string
  aiBusy: boolean
  sample: boolean
  /** A like, Super Like or pass on this card waiting for the phone, or on it now. */
  pendingSwipe: "like" | "super" | "pass" | null
  /** This pass's photos were deleted 30 days after it. */
  photosForgotten: boolean
  /** Opus scored it again after Sonnet's first look, and its score counts. */
  checkedTwice: boolean
  /** The AI liked or passed it by its score, so the member may say that was a wrong call; and whether they did. */
  canBeWrongCall: boolean
  wrongCall: boolean
  /** What came of this person here the last time, and when; null for somebody new. */
  before: { outcome: SeenOutcome; at: Date } | null
}

export async function loadProfileDetail(member: DatingMember, profileId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<ProfileDetail> {
  const row = await ownCard(member, profileId, db)
  const pending = row.phoneId
    ? await db
        .select({ kind: dateWalks.kind, input: dateWalks.input })
        .from(dateWalks)
        .where(and(eq(dateWalks.phoneId, row.phoneId), inArray(dateWalks.status, ["waiting", "running"]), inArray(dateWalks.kind, [...SWIPES])))
    : []
  const swipeWalk = pending.find((walk) => walk.input.profileId === row.id)
  const [app, seenOn] = await Promise.all([appOf(row.accountId, db), row.seenOnAccountId ? appOf(row.seenOnAccountId, db) : null])
  return {
    id: row.id,
    app: row.fromApp ?? app,
    source: row.source,
    theirComment: row.theirComment,
    theirCommentOn: row.theirCommentOn,
    likeComment: row.likeComment,
    likeCommentOn: row.likeCommentOn === NO_LIKE_COMMENT ? "" : row.likeCommentOn,
    mutualFriends: row.mutualFriends,
    mutualNames: row.mutualNames,
    sharedGroups: row.sharedGroups,
    instagramPhotoIds: row.instagramPhotoIds,
    secondLookAt: row.secondLookAt,
    seenOn: row.seenOnOutcome && seenOn ? { app: seenOn, outcome: row.seenOnOutcome } : null,
    name: row.name,
    age: row.age,
    distance: row.distance,
    verified: row.verified,
    bio: row.bio,
    job: row.job,
    school: row.school,
    livesIn: row.livesIn,
    sections: row.sections,
    handles: row.handles,
    photoIds: row.photoIds,
    readAt: row.readAt,
    swipe: row.swipe,
    swipedBy: row.swipedBy ?? null,
    swipedAt: row.swipedAt,
    score: row.aiScore,
    read: row.aiRead,
    flags: row.aiFlags,
    dealbreakers: row.aiDealbreakers,
    aiError: row.aiError,
    aiBusy: Boolean(row.aiStartedAt && !row.aiReadAt && now.getTime() - row.aiStartedAt.getTime() < 5 * 60_000),
    sample: row.sample,
    pendingSwipe: swipeWalk ? (swipeWalk.kind === "super-like" ? "super" : (swipeWalk.kind as "like" | "pass")) : null,
    photosForgotten: row.photosForgottenAt !== null,
    canBeWrongCall: canBeWrongCall(row),
    wrongCall: row.wrongCallAt !== null,
    before: row.swipedBefore && row.swipedBeforeAt ? { outcome: row.swipedBefore, at: row.swipedBeforeAt } : null,
    checkedTwice: row.aiModel === DATING_MODEL && row.aiScore !== null && !row.aiFlags.includes("ai_declined"),
  }
}

type NewestMessage = Awaited<ReturnType<typeof newestPerChat>>[number]

/**
 * A lead's last line, whose it is, and why it has not gone when it is ours
 * and still waits or failed (part 11 of "features/13"). One in the ten
 * seconds after Send is going, so it says nothing.
 */
function lastLineOf(message: NewestMessage | undefined, preview: string, now: Date): Pick<LeadChat, "lastLine" | "lastLineOurs" | "lastLineUnsent"> {
  if (!message) return { lastLine: preview, lastLineOurs: false, lastLineUnsent: null }
  const { status, sendAt } = message
  // Held for the member, or its time came and the phone could not take it.
  const stuck = message.heldAt !== null || (message.error !== "" && sendAt !== null && sendAt <= now)
  const waits = status === "later" && (stuck || !goesNow(message))
  const unsent = status === "failed" || waits
  return {
    lastLine: unsent && message.kind === "photo" ? "A photo" : message.text,
    lastLineOurs: message.direction === "out",
    lastLineUnsent: unsent ? { why: waits ? "waiting" : "failed", at: waits && !stuck ? sendAt : null } : null,
  }
}

/** The newest message of each of these leads, across their chats. */
export async function newestMessages(matchIds: string[], db: CustomShellDb = defaultDb) {
  return [...newestOfLeads(await newestPerChat(matchIds, db)).values()]
}
