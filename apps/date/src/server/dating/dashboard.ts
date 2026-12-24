import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm"

import { chatTrend, TREND_NEEDS_FROM_THEM, type TrendMessage, type TrendRead } from "@/lib/dating/chat-trend"
import { capPace, type ChatEnds, type HourNumbers, type LikeLineHint, type PassReasons } from "@/lib/dating/insights"
import { buildLeads, type LeadListItem } from "@/lib/dating/leads"
import { openerLean } from "@/lib/dating/opener-lean"
import {
  DATING_APPS,
  isLike,
  SECOND_LOOK_POINTS,
  type CardFlag,
  type CardSource,
  type DateOutcome,
  type DatingApp,
  type DraftKind,
  type MatchFlag,
  type MessageKind,
  type MessageSender,
  type MessageStatus,
  type OpenerStyle,
  type StopReason,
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
  type MatchFact,
  type ProfileHandles,
  type ProfileSection,
  type SeenOutcome,
} from "@/server/tinder/schema"

import { listAccounts, type DatingAccount } from "./accounts"
import { ALWAYS_PASS, NO_LIKE_COMMENT, overruledCards } from "./ai"
import { compareApps, type Comparison } from "./compare"
import { eveningsAnswered } from "./dates"
import { calendarConnection } from "./google-calendar"
import { addBands, hourNumbers, likeLineHints, whereChatsEnd, whyPassed } from "./insights"
import { canBeWrongCall } from "./lead-marks"
import { openerTally, type OpenerTally } from "./openers"
import { everythingPaused, memberIsOwner, type DatingMember } from "./members"
import { DATING_MODEL } from "./model"
import { ownCard, ownMatch } from "./owned"
import { ownProfileView, type OwnProfileView } from "./own-profile"
import { samePairs, samePersonCards } from "./same-people"
import { dateAccounts } from "./schema"
import { readMemberSettings, rulesByAccount } from "./settings"
import { monthMatchCost, monthSpend, type MatchCost, type MonthSpend } from "./spend"

/**
 * What the Dating dashboard draws: every app of the member's on one list
 * (Tyler, 23 Dec 2026, on one dashboard for all apps). The leads, the tally
 * and the spend are the member's; the loop, the limits and the phone come per
 * app (`apps`). Also one card or one conversation in full. Reads only.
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
  stopped: { reason: StopReason; at: Date | null; words: string; pictureId: string | null; lookAgainAt: Date | null } | null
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
  /** Pause everything is on, and the day it ends by itself, or "" for until Resume. */
  everythingPaused: boolean
  everythingPausedUntil: string
  /** Every phone the member's apps run on, each once. */
  phones: PhoneView[]
  /** Who the member looks for, on every app. */
  filters: Pick<DatingMemberSettings, "maxDistanceKm" | "ageMin" | "ageMax">
  /** Looking for, which swiping needs, and About me, which it can start without (part 17 of "features/10"). */
  filledIn: { lookingFor: boolean; aboutMe: boolean }
  /** The member's usual places, as picks in the window that sets a date's time. */
  usualPlaces: string[]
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
      stopped: account.stoppedReason ? { reason: account.stoppedReason, at: account.stoppedAt, words: account.stoppedWords, pictureId: account.stoppedPictureId, lookAgainAt: account.lookAgainAt } : null,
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

export async function loadDashboard(member: DatingMember, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<DatingDashboard> {
  const [accounts, rules, settings, paused, pairs, spend, calendar] = await Promise.all([
    listAccounts(member, db).then((rows) => [...rows].sort((a, b) => DATING_APPS.indexOf(a.app) - DATING_APPS.indexOf(b.app))),
    rulesByAccount(member, db),
    readMemberSettings(member, db),
    everythingPaused(member, db),
    samePairs(member, db),
    monthSpend(member, db, now),
    calendarConnection(member, db),
  ])
  const ids = accounts.map((account) => account.id)
  const phoneIds = [...new Set(accounts.flatMap((account) => (account.phoneId ? [account.phoneId] : [])))]
  const phoneRows = phoneIds.length ? await db.select().from(datePhones).where(inArray(datePhones.id, phoneIds)).orderBy(asc(datePhones.createdAt), asc(datePhones.id)) : []
  const phones = phoneRows.map((row) => phoneView(row, now))
  const rulesOf = (accountId: string) => rules.get(accountId) ?? DEFAULT_DATING_RULES

  const loaded = await Promise.all(accounts.map((account) => loadApp(account, rulesOf(account.id), phones.find((phone) => phone.id === account.phoneId), db, now)))
  const { cards: listed, chats } = await joinedRows(
    pairs,
    loaded.flatMap((app) => app.cards),
    loaded.flatMap((app) => app.chats),
    db
  )
  const facebook = accounts.find((account) => account.app === "facebook")
  const tinder = accounts.find((account) => account.app === "tinder")

  const [newest, answered, trends, drafts, openers, overruled, bandsByApp, chatEnds, passReasons, hours, tally, matchCost, compare, nearMisses, [own]] = await Promise.all([
    newestMessages(chats.map((chat) => chat.id), db),
    eveningsAnswered(chats.filter((chat) => chat.eveningsOfferedAt && !chat.dateAt && !chat.dateOutcome).map((chat) => chat.id), db),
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
  ])
  // A near miss outside the newest cards read above is a lead all the same.
  const secondLook = new Set(nearMisses.map((card) => card.id))
  const cards = [...listed, ...nearMisses.filter((card) => !listed.some((row) => row.id === card.id))]
  // Each chat's last line: the newest message kept, or what the chat list showed.
  const lastLines = new Map(newest.map((message) => [message.matchId, message]))
  const appOf = new Map(accounts.map((account) => [account.id, account.app]))

  return {
    siteId: member.workspaceId,
    apps: loaded.map((app) => app.view),
    everythingPaused: paused.at !== null,
    everythingPausedUntil: paused.until,
    phones,
    filters: { maxDistanceKm: settings.maxDistanceKm, ageMin: settings.ageMin, ageMax: settings.ageMax },
    filledIn: { lookingFor: settings.lookingFor.trim() !== "", aboutMe: settings.aboutMe.trim() !== "" },
    usualPlaces: settings.usualPlaces,
    spend: { ...spend, capDollars: settings.spendCapDollars, pace: capPace(spend.dollars, settings.spendCapDollars, now) },
    matchCost,
    learningFrom: overruled.length,
    bands: addBands(bandsByApp),
    likeLines: likeLineHints(accounts, accounts.map((account) => rulesOf(account.id)), bandsByApp),
    chatEnds,
    passReasons,
    hours,
    leads: buildLeads(
      cards.map((row) => ({
        id: row.id,
        app: appOf.get(row.accountId) as DatingApp,
        name: row.name,
        age: row.age,
        photoId: row.photoIds[0] ?? null,
        score: row.aiScore,
        swipe: row.swipe,
        swipedBy: row.swipedBy ?? null,
        swipedAt: row.swipedAt,
        readAt: row.readAt,
        sample: row.sample,
        source: row.source,
        yourCall: row.swipe === "none" && (row.seenOnOutcome === "matched" || row.seenOnOutcome === "chatted"),
        secondLook: secondLook.has(row.id),
        laterUntil: row.laterUntil,
        starred: row.starredAt !== null,
      })),
      chats.map((row) => ({
        id: row.id,
        app: appOf.get(row.accountId) as DatingApp,
        profileId: row.profileId,
        theirName: row.theirName,
        photoId: row.photoId,
        lastLine: lastLines.get(row.id)?.text ?? row.lastPreview,
        // The chat list never says who wrote its line, so only a kept message can be the member's.
        lastLineOurs: lastLines.get(row.id)?.direction === "out",
        lastMessageAt: row.lastMessageAt,
        matchedAt: row.matchedAt,
        unreadCount: row.unreadCount,
        draft: row.draft,
        draftSendsItself: rulesOf(row.accountId).automate && row.draftSendAt !== null && !row.draftNamesDay,
        flagged: row.flaggedReason,
        messagesFromThem: row.messagesFromThem,
        messagesFromUs: row.messagesFromUs,
        unmatchedBy: row.unmatchedAt ? (row.unmatchedBy ?? "member") : null,
        ended: row.endedAt !== null,
        movedToText: row.movedToTextAt !== null,
        aiOff: row.aiOff,
        dateAccepted: row.dateAcceptedAt !== null,
        dateAt: row.dateAt,
        datePlace: row.datePlace,
        dateOutcome: row.dateOutcome,
        eveningsAnswered: answered.has(row.id),
        laterUntil: row.laterUntil,
        starred: row.starredAt !== null,
        trend: trends.get(row.id)?.trend ?? "too_early",
        sample: row.sample,
      })),
      pairs,
      now
    ),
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
        isNotNull(dateProfiles.aiScore)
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
      direction: dateMessages.direction,
      status: dateMessages.status,
      length: sql<number>`length(${dateMessages.text})`,
      at: dateMessages.createdAt,
    })
    .from(dateMessages)
    .where(inArray(dateMessages.matchId, matchIds))
    .orderBy(dateMessages.matchId, asc(dateMessages.position))
  const byMatch = new Map<string, TrendMessage[]>()
  for (const row of rows) {
    if (row.direction === "out" && row.status !== "sent") continue
    const list = byMatch.get(row.matchId) ?? []
    list.push({ direction: row.direction, length: Number(row.length), at: row.at })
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
      .select({ matchedAt: dateMatches.matchedAt, proposedAt: dateMatches.dateProposedAt })
      .from(dateMatches)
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
    if (matched) matched.matches += 1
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
async function appOf(accountId: string, db: CustomShellDb): Promise<DatingApp> {
  const [account] = await db.select({ app: dateAccounts.app }).from(dateAccounts).where(eq(dateAccounts.id, accountId)).limit(1)
  return account.app
}

export type ProfileDetail = {
  id: string
  app: DatingApp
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
  seenOn: { app: DatingApp; outcome: SeenOutcome } | null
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
}

export async function loadProfileDetail(member: DatingMember, profileId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<ProfileDetail> {
  const row = await ownCard(member, profileId, db)
  const pending = row.phoneId
    ? await db
        .select({ kind: dateWalks.kind, input: dateWalks.input })
        .from(dateWalks)
        .where(and(eq(dateWalks.phoneId, row.phoneId), inArray(dateWalks.status, ["waiting", "running"]), inArray(dateWalks.kind, ["like", "super-like", "pass"])))
    : []
  const swipeWalk = pending.find((walk) => walk.input.profileId === row.id)
  const [app, seenOn] = await Promise.all([appOf(row.accountId, db), row.seenOnAccountId ? appOf(row.seenOnAccountId, db) : null])
  return {
    id: row.id,
    app,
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
    checkedTwice: row.aiModel === DATING_MODEL && row.aiScore !== null && !row.aiFlags.includes("ai_declined"),
  }
}

export type MessageView = {
  id: string
  direction: "in" | "out"
  sentBy: MessageSender
  /** A photo, voice note and the like shows as what it was (part 17). */
  kind: MessageKind
  text: string
  status: MessageStatus
  error: string
  sentAt: Date | null
  createdAt: Date
}

export type MatchDetail = {
  id: string
  app: DatingApp
  theirName: string
  photoId: string | null
  matchedAt: Date
  messages: MessageView[]
  draft: string
  draftMadeAt: Date | null
  draftSendAt: Date | null
  draftProposesDate: boolean
  /** The draft names a day or a place, so automate leaves it for the member's Send. */
  draftHeld: boolean
  /** The member brought this draft back with Undo, so automate leaves it for their Send. */
  draftWaits: boolean
  /** The draft before this one, or the one dismissed, can still come back: nothing newer is in the chat. */
  canUndoDraft: boolean
  flagged: MatchFlag | null
  askQuestion: string
  aiError: string
  aiBusy: boolean
  dateProposedAt: Date | null
  unmatchedAt: Date | null
  messagesFromThem: number
  messagesFromUs: number
  draftKind: DraftKind
  /** Two more drafts from "Show 3", to pick from. */
  draftChoices: string[]
  /** What they told the member. Deleted ones are left out. */
  facts: MatchFact[]
  /** What the same person said in their chats on the member's other apps, once joined. */
  otherFacts: Array<{ matchId: string; app: DatingApp; facts: MatchFact[] }>
  memberNote: string
  aiOff: boolean
  endedAt: Date | null
  endedLine: string
  movedToTextAt: Date | null
  unmatchedBy: "member" | "them" | null
  nudgedAt: Date | null
  dateAcceptedAt: Date | null
  dateAcceptedLine: string
  theirNumber: string
  dateAt: Date | null
  datePlace: string
  /** The date has an event in the member's Google Calendar, and clearing the time takes it out. */
  inGoogleCalendar: boolean
  briefLines: string[]
  briefMadeAt: Date | null
  /** Why the brief could not be written the last time, in words, or empty. */
  briefError: string
  /** How the date went, once the member said. */
  dateOutcome: DateOutcome | null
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

/** What a joined person said in their other chats, one entry per chat that has any. */
async function factsElsewhere(match: ChatRow, db: CustomShellDb): Promise<MatchDetail["otherFacts"]> {
  const cards = match.profileId ? await samePersonCards(match.profileId, db) : []
  if (!cards.length) return []
  const rows = await db
    .select({ matchId: dateMatches.id, facts: dateMatches.facts, app: dateAccounts.app })
    .from(dateMatches)
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateMatches.accountId))
    .where(inArray(dateMatches.profileId, cards))
  return rows.map((row) => ({ ...row, facts: row.facts.filter((fact) => !fact.deleted) })).filter((row) => row.facts.length > 0)
}

export async function loadMatchDetail(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<MatchDetail> {
  const row = await ownMatch(member, matchId, db)
  const [messages, profile, pending, app, otherFacts, calendar] = await Promise.all([
    db.select().from(dateMessages).where(eq(dateMessages.matchId, row.id)).orderBy(asc(dateMessages.position)),
    row.profileId ? db.select().from(dateProfiles).where(eq(dateProfiles.id, row.profileId)).limit(1) : Promise.resolve([]),
    row.phoneId
      ? db
          .select({ kind: dateWalks.kind, input: dateWalks.input })
          .from(dateWalks)
          .where(and(eq(dateWalks.phoneId, row.phoneId), inArray(dateWalks.status, ["waiting", "running"])))
      : Promise.resolve([]),
    appOf(row.accountId, db),
    factsElsewhere(row, db),
    calendarConnection(member, db),
  ])
  const card = profile[0]
  return {
    id: row.id,
    app,
    theirName: row.theirName,
    photoId: row.photoId,
    matchedAt: row.matchedAt,
    messages: messages.map((message) => ({
      id: message.id,
      direction: message.direction,
      sentBy: message.sentBy,
      kind: message.kind,
      text: message.text,
      status: message.status,
      error: message.error,
      sentAt: message.sentAt,
      createdAt: message.createdAt,
    })),
    draft: row.draft,
    draftMadeAt: row.draftMadeAt,
    draftSendAt: row.draftSendAt,
    draftProposesDate: row.draftProposesDate,
    draftHeld: row.draftNamesDay,
    draftWaits: row.draftWaits,
    canUndoDraft: row.draftBefore !== null && !row.unmatchedAt && row.draftBefore.newestId === (messages[messages.length - 1]?.id ?? null),
    flagged: row.flaggedReason,
    askQuestion: row.askQuestion,
    aiError: row.aiError,
    aiBusy: Boolean(row.aiStartedAt && now.getTime() - row.aiStartedAt.getTime() < 5 * 60_000 && !row.aiError),
    dateProposedAt: row.dateProposedAt,
    unmatchedAt: row.unmatchedAt,
    messagesFromThem: row.messagesFromThem,
    messagesFromUs: row.messagesFromUs,
    draftKind: row.draftKind,
    draftChoices: row.draftChoices,
    facts: row.facts.filter((fact) => !fact.deleted),
    otherFacts,
    memberNote: row.memberNote,
    aiOff: row.aiOff,
    endedAt: row.endedAt,
    endedLine: row.endedLine,
    movedToTextAt: row.movedToTextAt,
    unmatchedBy: row.unmatchedAt ? (row.unmatchedBy ?? "member") : null,
    nudgedAt: row.nudgedAt,
    dateAcceptedAt: row.dateAcceptedAt,
    dateAcceptedLine: row.dateAcceptedLine,
    theirNumber: row.theirNumber,
    dateAt: row.dateAt,
    datePlace: row.datePlace,
    inGoogleCalendar: row.googleEventId !== "" && calendar.connected,
    briefLines: row.briefLines,
    briefMadeAt: row.briefMadeAt,
    briefError: row.briefError,
    dateOutcome: row.dateOutcome,
    trend: chatTrend(
      messages
        .filter((message) => message.direction === "in" || message.status === "sent")
        .map((message) => ({ direction: message.direction, length: message.text.length, at: message.createdAt }))
    ),
    sample: row.sample,
    profile: card ? { id: card.id, age: card.age, score: card.aiScore, read: card.aiRead, flags: card.aiFlags, photoIds: card.photoIds } : null,
    pending: pending.filter((walk) => walk.input.matchId === row.id).map((walk) => walk.kind),
    reportedAt: row.reportedAt,
    canReport: row.flaggedReason === "scam" && !row.reportedAt && !row.unmatchedAt && app === "facebook",
  }
}

/** The newest message of each of these matches, one query for all of them. */
export async function newestMessages(matchIds: string[], db: CustomShellDb = defaultDb) {
  if (!matchIds.length) return []
  return db
    .selectDistinctOn([dateMessages.matchId], {
      matchId: dateMessages.matchId,
      id: dateMessages.id,
      direction: dateMessages.direction,
      status: dateMessages.status,
      text: dateMessages.text,
      position: dateMessages.position,
      sentAt: dateMessages.sentAt,
      createdAt: dateMessages.createdAt,
    })
    .from(dateMessages)
    .where(inArray(dateMessages.matchId, matchIds))
    .orderBy(dateMessages.matchId, desc(dateMessages.position))
}

/** Opening a conversation on the dashboard is reading it: its unread count goes back to none. */
export async function markMatchSeen(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(dateMatches).set({ unreadCount: 0 }).where(and(eq(dateMatches.id, matchId), memberIsOwner(dateMatches, member)))
}
