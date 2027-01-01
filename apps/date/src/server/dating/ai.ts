import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import {
  CHAT_APP_WORDS,
  CHAT_APPS,
  HEART,
  isLike,
  isRepeat,
  MATCHED_SOURCES,
  MUTUAL_FRIENDS_PASS,
  passedForAge,
  plainName,
  STOPPING_FLAGS,
  type CardFlag,
  type ChatApp,
  type DraftTone,
  type MatchFlag,
  type SwipeDecision,
} from "@/lib/dating/options"
import { usualAnswerMs } from "@/lib/dating/chat-trend"
import { plainUsername } from "@/lib/dating/chat-address"
import { burstsOf, mapLink, strayAddress } from "@/lib/dating/chat-words"
import { hasFreeTimes, needsATime, otherDayState, slotsInWords, slotWords, wantsOtherDay } from "@/lib/dating/date-slots"
import { namesADay } from "@/lib/dating/date-talk"
import { neverWordIn } from "@/lib/dating/never-words"
import { awaitsOutcome, isBusy, outcomeWords } from "@/lib/dating/send-gate"
import { isZone } from "@/lib/dating/their-zone"
import { openerLean } from "@/lib/dating/opener-lean"
import { dayAfter, phoneDay, weekdayOf } from "@/lib/dating/phone-clock"
import { WEEKDAY_WORDS, type DatingRules, type DatingSettings, type KnownPerson } from "@/lib/dating/settings"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateChats, dateMatches, dateMessages, dateOwnProfiles, dateProfiles, type ComingUp, type OwnProfileReview, type SharedJoke } from "@/server/tinder/schema"
import { appHasWalk } from "@/server/tinder/jobs"
import { phoneHour } from "@/server/tinder/limits"
import { draftToBringBack, inChat, NO_DRAFT, offerWent } from "@/server/tinder/store"
import { promptsOf } from "@/server/tinder/walks/parse"

import { appNameOf, metered, photosForAi, wordsOf, type AiDeps, type AiOutcome } from "./ai-call"
import { conversationFor, linesOf, LONG_CHAT, shortened, type Conversation } from "./conversation"
import { helloFor, lastOffer, moveToOffer, photosSinceOurs, pickFrom, placesToOffer, slotsToOffer, waysToWrite, weekIsFull } from "./draft-plan"
import { DATING_MODEL, FIRST_LOOK_MODEL, SECOND_LOOK_WITHIN, type DatingModel } from "./model"
import { askMatchesAnswer, askMatchesJsonSchema, ASK_MATCHES_SYSTEM, askMatchesText } from "./prompts/ask-matches"
import { chatNotesAnswer, chatNotesJsonSchema, CHAT_NOTES_SYSTEM, chatNotesText, numberTheySent, saidIn } from "./prompts/chat-notes"
import { dateBriefAnswer, dateBriefJsonSchema, DATE_BRIEF_SYSTEM, dateBriefText } from "./prompts/date-brief"
import {
  draftAnswer,
  draftJsonSchema,
  draftSystem,
  draftText,
  DRAFT_MAX_CHARS,
  LIKE_COMMENT_MAX_CHARS,
  UNASKED,
  usesEmoji,
  withoutEmoji,
  type ConversationForAi,
  type DateForAi,
  type DraftAnswer,
  type DraftLearning,
  type DraftMode,
} from "./prompts/draft-reply"
import { readCardAnswer, readCardJsonSchema, readCardSystem, readCardText, type OverruledCard } from "./prompts/read-card"
import { reviewAnswer, reviewJsonSchema, REVIEW_SYSTEM, reviewText } from "./prompts/review-profile"
import { memberIsOwner, type DatingMember } from "./members"
import { memberOpenerTally } from "./openers"
import { leadIsOpen } from "./places"
import { readDatingSettings, readMemberSettings, rulesByAccount } from "./settings"
import { aiSpendStopped, memberSpendStopped } from "./spend"
import { changedDrafts, learnedSends } from "./voice"
import { appZone } from "./zone"

/**
 * Date's AI jobs: reading a card, deciding the swipe, drafting a reply, an
 * opener or a follow-up, tidying the member's own words, reading a chat for
 * notes, the brief before a date, answering a question about the matches, and
 * reviewing the member's own profile. Each is one call to Claude through the
 * shell's usage meter, checked against the member's monthly spend cap first.
 *
 * Each job claims its record before it calls, so two passes, or a pass and a
 * button press, never pay for the same card twice. A claim older than five
 * minutes belonged to a call that never finished, and can be taken again.
 */

const CLAIM_MS = 5 * 60_000
const DAY_MS = 86_400_000

/** A second date is suggested this long after one that went well (part 49 of "features/12"). */
const SECOND_DATE_AFTER_MS = 3 * DAY_MS

export type { AiAsk, AiDeps, AiOutcome } from "./ai-call"

/**
 * The flags a card shows by itself, without the AI. On Facebook Dating, 3 or
 * more mutual friends (part 11, "Pass at 3 or more"), and anyone the member
 * passed on another app (part 15, "Passed there means pass here").
 */
export function cardOwnFlags(
  card: { bio: string; photoIds: string[]; age: number | null; mutualFriends?: number | null; seenOnOutcome?: string | null },
  settings: Pick<DatingSettings, "ageMin" | "ageMax">
): CardFlag[] {
  const flags: CardFlag[] = []
  if (!card.bio.trim()) flags.push("no_bio")
  if (card.photoIds.length === 1) flags.push("one_photo")
  if (card.age !== null && (card.age < settings.ageMin || card.age > settings.ageMax)) flags.push("outside_age_range")
  if ((card.mutualFriends ?? 0) >= MUTUAL_FRIENDS_PASS) flags.push("mutual_friends")
  if (card.seenOnOutcome === "passed") flags.push("passed_elsewhere")
  return flags
}

/** The flags that always mean pass, whatever the score. */
export const ALWAYS_PASS: readonly CardFlag[] = ["dealbreaker", "known_person", "mutual_friends", "passed_elsewhere", "passed_here"]

/** Whether the member matched with them before, on another app or on this one: the member decides, and the loop waits. */
export function membersCall(card: Pick<typeof dateProfiles.$inferSelect, "seenOnOutcome" | "swipedBefore">): boolean {
  return [card.seenOnOutcome, card.swipedBefore].some((outcome) => outcome === "matched" || outcome === "chatted")
}

/** Whether a card has the name and age of someone on the member's People I know list. */
export function isKnownPerson(card: { name: string; age: number | null }, people: KnownPerson[]): boolean {
  if (card.age === null) return false
  const name = plainName(card.name)
  return people.some((person) => person.age === card.age && plainName(person.name) === name)
}

/** What a card outside the member's ages reads as. It is passed with no AI call. */
const OUTSIDE_AGES_READ = "Outside your age range."

/**
 * Whether the score is what decided a card, rather than a rule that passes it
 * whatever the score, or an AI that would not read it. Only such a card can
 * be overruled or marked as a wrong call, because only there is something to
 * learn. A dealbreaker counts: the AI is the one that says it was hit. A
 * repeat does not: the swipe it repeats is the one to learn from.
 */
export function judgedByAi(card: { aiScore: number | null; aiFlags: CardFlag[] }): boolean {
  return card.aiScore !== null && !isRepeat(card) && !card.aiFlags.includes("ai_declined") && !passedForAge(card) && !card.aiFlags.some((flag) => ALWAYS_PASS.includes(flag) && flag !== "dealbreaker")
}

/** The member's overruled cards the AI is shown each time it scores one. Tyler's choice, 18 Oct 2026. */
export const OVERRULED_EXAMPLES = 10

/**
 * The member's last cards where they swiped against the AI, on every app,
 * since the taste is one person's (Tyler, 23 Dec 2026): liked a card the rule
 * would pass, or passed one it would like, judged by the like line its own
 * app has now. A card the AI swiped counts once the member marks it as a
 * wrong call, as the opposite of what the AI did (part 19 of "features/10").
 * Cards a rule passed, cards the AI would not read and sample cards are left
 * out. Newest first.
 */
export async function overruledCards(
  rules: ReadonlyMap<string, Pick<DatingRules, "likeAbove">>,
  db: CustomShellDb,
  exceptId: string | null = null
): Promise<Array<OverruledCard & { id: string }>> {
  if (!rules.size) return []
  const rows = await db
    .select({
      id: dateProfiles.id,
      accountId: dateProfiles.accountId,
      swipe: dateProfiles.swipe,
      wrongCallAt: dateProfiles.wrongCallAt,
      aiScore: dateProfiles.aiScore,
      aiFlags: dateProfiles.aiFlags,
      aiRead: dateProfiles.aiRead,
    })
    .from(dateProfiles)
    .where(
      and(
        inArray(dateProfiles.accountId, [...rules.keys()]),
        or(eq(dateProfiles.swipedBy, "member"), isNotNull(dateProfiles.wrongCallAt)),
        eq(dateProfiles.sample, false),
        isNotNull(dateProfiles.aiScore),
        isNotNull(dateProfiles.swipedAt)
      )
    )
    .orderBy(desc(sql`coalesce(${dateProfiles.wrongCallAt}, ${dateProfiles.swipedAt})`))
    .limit(OVERRULED_EXAMPLES * 20)
  const examples: Array<OverruledCard & { id: string }> = []
  for (const row of rows) {
    if (row.id === exceptId || row.swipe === "none" || !judgedByAi(row)) continue
    if (row.wrongCallAt) {
      examples.push({ id: row.id, score: row.aiScore as number, read: row.aiRead, liked: !isLike(row.swipe), wrongCall: true })
      if (examples.length === OVERRULED_EXAMPLES) break
      continue
    }
    const liked = isLike(row.swipe)
    const line = rules.get(row.accountId)
    if (!line || (decideSwipe(row, line) === "like") === liked) continue
    examples.push({ id: row.id, score: row.aiScore as number, read: row.aiRead, liked })
    if (examples.length === OVERRULED_EXAMPLES) break
  }
  return examples
}

/**
 * The AI reads one card: score, three lines and flags, saved on the card.
 * `force` reads a card again that was already read, for Read again.
 *
 * Someone on the People I know list, or outside the member's ages, is passed
 * without a call. Someone passed or liked here before gets that swipe again,
 * without a call and with the score they had. A card of a match is read whatever its age, because there is
 * nothing left to pass and its chat needs the read. Otherwise
 * Sonnet takes the first look, and Opus looks again when Sonnet's score is
 * within 10 of the like line; Opus's answer then counts. Both calls count
 * toward the cap. Both are shown the member's last 10 overruled cards.
 */
export async function scoreCard(
  profileId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  deps: AiDeps = {},
  force = false
): Promise<AiOutcome> {
  const [card] = await db
    .update(dateProfiles)
    .set({ aiStartedAt: now })
    .where(
      and(
        eq(dateProfiles.id, profileId),
        eq(dateProfiles.sample, false),
        or(isNull(dateProfiles.aiStartedAt), lt(dateProfiles.aiStartedAt, new Date(now.getTime() - CLAIM_MS))),
        ...(force ? [] : [isNull(dateProfiles.aiReadAt)])
      )
    )
    .returning()
  if (!card) return { status: "busy", words: "The AI is already reading this card, or has." }

  const settings = await readDatingSettings(card.accountId, db)
  const release = (words: string, retryAfterClaim: boolean) =>
    db
      .update(dateProfiles)
      .set({ aiError: words, aiStartedAt: retryAfterClaim ? now : null })
      .where(eq(dateProfiles.id, card.id))

  const own = cardOwnFlags(card, settings)
  const known = isKnownPerson(card, settings.knownPeople)
  if (known || (own.includes("outside_age_range") && !MATCHED_SOURCES.includes(card.source))) {
    const read = known ? "Someone on your People I know list." : OUTSIDE_AGES_READ
    await db
      .update(dateProfiles)
      .set({
        aiScore: 0,
        aiRead: [read],
        aiFlags: known ? [...own, "known_person"] : own,
        aiDealbreakers: [],
        aiReadAt: now,
        aiModel: null,
        aiError: "",
        aiStartedAt: null,
      })
      .where(eq(dateProfiles.id, card.id))
    return { status: "done", words: read }
  }

  if (!force && (card.swipedBefore === "passed" || card.swipedBefore === "liked")) {
    const [first] = card.swipedBeforeId ? await db.select().from(dateProfiles).where(eq(dateProfiles.id, card.swipedBeforeId)).limit(1) : []
    // A like never gets past a rule that passes them.
    const again = card.swipedBefore === "passed" ? (["passed_here"] as const) : own.some((flag) => ALWAYS_PASS.includes(flag)) ? [] : (["liked_here"] as const)
    await db
      .update(dateProfiles)
      .set({
        aiScore: first?.aiScore ?? null,
        aiRead: first?.aiRead ?? [],
        aiFlags: [...own, ...again],
        aiDealbreakers: [],
        aiReadAt: now,
        aiModel: null,
        aiError: "",
        aiStartedAt: null,
      })
      .where(eq(dateProfiles.id, card.id))
    return { status: "done", words: "" }
  }

  // The cap is a pause, not a failure of this card: it is released without an
  // error, so it is read once the month turns over or the cap is raised.
  const cap = await aiSpendStopped(card, settings.spendCapDollars, db, now)
  if (cap) {
    await release("", false)
    return { status: "cap", words: cap }
  }

  try {
    const photos = await photosForAi(card.userId, card.photoIds, db)
    const instagram = await photosForAi(card.userId, card.instagramPhotoIds, db)
    const overruled = await overruledCards(await rulesByAccount(card, db), db, card.id)
    const question = {
      system: readCardSystem(settings, await appNameOf(card.accountId, db)),
      text: readCardText({ ...card, photos: photos.length, instagramPhotos: instagram.length }, overruled),
      images: [...photos, ...instagram].map((jpeg) => ({ jpeg })),
      jsonSchema: readCardJsonSchema,
      schema: readCardAnswer,
      effort: "low" as const,
      label: `Reading ${card.name}'s card`,
    }
    let model: DatingModel = FIRST_LOOK_MODEL
    let answer = await metered(card, "read-card", { profileId: card.id, look: "first" }, { ...question, model }, deps, db)
    if (!answer.refused && Math.abs(answer.value.score - settings.likeAbove) <= SECOND_LOOK_WITHIN) {
      // The first look is paid for and is not saved: on a close card only Opus's score counts.
      const capNow = await aiSpendStopped(card, settings.spendCapDollars, db, now)
      if (capNow) {
        await release("", false)
        return { status: "cap", words: capNow }
      }
      model = DATING_MODEL
      answer = await metered(card, "read-card", { profileId: card.id, look: "second" }, { ...question, model }, deps, db)
    }
    if (answer.refused) {
      await db
        .update(dateProfiles)
        .set({
          aiScore: 0,
          aiRead: ["The AI would not read this card."],
          aiFlags: [...own, "ai_declined"],
          aiDealbreakers: [],
          aiReadAt: now,
          aiModel: model,
          aiError: "",
          aiStartedAt: null,
        })
        .where(eq(dateProfiles.id, card.id))
      return { status: "done", words: "The AI would not read this card." }
    }
    const dealbreakers = answer.value.dealbreakers.map((line) => line.trim()).filter(Boolean)
    await db
      .update(dateProfiles)
      .set({
        aiScore: answer.value.score,
        aiRead: answer.value.read.slice(0, 3),
        aiFlags: [...own, ...answer.value.flags, ...(dealbreakers.length ? (["dealbreaker"] as const) : [])],
        aiDealbreakers: dealbreakers,
        aiReadAt: now,
        aiModel: model,
        aiError: "",
        aiStartedAt: null,
      })
      .where(eq(dateProfiles.id, card.id))
    return { status: "done", words: "" }
  } catch (error) {
    const words = wordsOf(error)
    await release(words, true)
    return { status: "failed", words }
  }
}

/** A card scoring this or more is Super Liked instead of liked, at most once a day. Tyler's choice, 18 Oct 2026. */
export const SUPER_LIKE_SCORE = 95

/**
 * Like or pass, from the score and the member's rule. No AI call: a score
 * at or above the member's number is a like, below is a pass, and a card
 * that hits a dealbreaker, is someone on the People I know list, has 3 or
 * more mutual friends, was passed on another app or here before, or is outside
 * the member's ages is always a pass. Somebody liked here before is liked
 * again, whatever the line is now. A card the AI has not read has no decision yet.
 * Whether a like is a Super Like is the loop's call, because it depends on
 * the day.
 */
export function decideSwipe(
  card: { aiScore: number | null; aiFlags: CardFlag[] },
  settings: Pick<DatingSettings, "likeAbove">
): Exclude<SwipeDecision, "none" | "super"> | null {
  if (passedForAge(card) || card.aiFlags.some((flag) => ALWAYS_PASS.includes(flag))) return "pass"
  if (card.aiFlags.includes("liked_here")) return "like"
  if (card.aiScore === null) return null
  return card.aiScore >= settings.likeAbove ? "like" : "pass"
}

/**
 * How long an automated reply waits, always between the two numbers in Rules:
 * at random, or with "About as long as they take" picked, their usual answer
 * time in this chat. A pace not known yet is a random wait.
 */
export function replyDelayMs(settings: Pick<DatingSettings, "replyDelayMin" | "replyDelayMax" | "replyPace">, theirPaceMs: number | null): number {
  const [soonest, latest] = [settings.replyDelayMin * 60_000, settings.replyDelayMax * 60_000]
  if (settings.replyPace === "theirs" && theirPaceMs !== null) return Math.round(Math.min(latest, Math.max(soonest, theirPaceMs)))
  return Math.round(soonest + Math.random() * (latest - soonest))
}

/** Their usual answer time in one chat, or null while it is not known (`usualAnswerMs`). */
export async function theirPace(matchId: string, db: CustomShellDb, chatId: string | null = null): Promise<number | null> {
  const messages = await db
    .select({ direction: dateMessages.direction, status: dateMessages.status, sentAt: dateMessages.sentAt, createdAt: dateMessages.createdAt })
    .from(dateMessages)
    .where(and(eq(dateMessages.matchId, matchId), inChat(chatId)))
    .orderBy(asc(dateMessages.position))
  return usualAnswerMs(
    messages
      .filter((message) => message.direction === "in" || message.status === "sent")
      .map((message) => ({ direction: message.direction, at: message.direction === "out" ? (message.sentAt ?? message.createdAt) : message.createdAt }))
  )
}

/** What this app's drafts learn from: nothing with the switch under You off, except the opener that works. */
export async function learningFor(owner: DatingMember, exceptMatchId: string | null, settings: DatingSettings, mode: DraftMode, db: CustomShellDb): Promise<DraftLearning> {
  const [sends, changed, lean] = await Promise.all([
    settings.learnFromSends ? learnedSends(owner, exceptMatchId, db) : [],
    settings.learnFromSends ? changedDrafts(owner, db) : [],
    mode === "opener" ? memberOpenerTally(owner, db).then(openerLean) : null,
  ])
  return { sends, changed, openerLean: lean }
}

/** What a card said, one line each, for a first message. Mutual friends and shared groups are common ground (part 11). */
function cardLines(card: typeof dateProfiles.$inferSelect): string[] {
  return [
    card.mutualNames.length ? `Mutual friends with the member: ${card.mutualNames.slice(0, 2).join(" and ")}` : "",
    card.sharedGroups.length ? `Groups both are in: ${card.sharedGroups.slice(0, 2).join(", ")}` : "",
    card.bio ? `Bio: ${card.bio}` : "",
    card.job ? `Job: ${card.job}` : "",
    card.school ? `School: ${card.school}` : "",
    card.livesIn ? `Lives in: ${card.livesIn}` : "",
    ...card.sections.map((section) => `${section.heading}: ${section.items.join("; ")}`),
    card.handles.anthem ? `Their anthem on Spotify: ${card.handles.anthem}` : "",
    card.handles.spotifyArtists?.length ? `Top Spotify artists: ${card.handles.spotifyArtists.join(", ")}` : "",
  ].filter(Boolean)
}

export type DraftOptions = {
  /** A draft the member asked to replace. */
  notThis?: string
  /** The member asked for it, with Regenerate or Draft with AI: written even when the newest message is theirs. */
  anyTurn?: boolean
  /** What to write. Left out, a chat with no messages gets an opener and any other a reply. */
  mode?: Exclude<DraftMode, "tidy" | "like_comment">
  tone?: DraftTone | null
  /** Three drafts: the message and two alternatives, for "Show 3". */
  three?: boolean
  /** The thing of theirs an `event` draft asks about. */
  event?: ComingUp
}

type MatchRow = typeof dateMatches.$inferSelect

/** Why the AI does not write in this chat at all, or null when it may. */
function draftBlockedWords(match: MatchRow, inChatApp: boolean, now: Date): string | null {
  if (match.unmatchedAt && !inChatApp) return `${match.theirName} is unmatched, so the AI does not write here.`
  if (match.aiOff) return "You took this chat over, so the AI does not write here. Switch AI drafts back on to let it."
  if (match.movedToTextAt) return "You moved this chat to text, so the AI does not write here."
  if (match.endedAt) return `${match.endedBy === "member" ? "You marked this as over" : "The AI read this chat as over"}. Click Not over to let it write here again.`
  if (match.dateOutcome === "no_spark") return "You said there was no spark, so the AI does not write here. Change how the date went to let it."
  if (match.flaggedReason && STOPPING_FLAGS.includes(match.flaggedReason)) {
    return "This conversation is flagged for you, so the AI does not draft in it."
  }
  if (awaitsOutcome(match, now)) return outcomeWords(match.theirName)
  if (match.wantsMoveAt) return `${match.theirName} wants to move. Pick Move to, or let the AI answer here with Stay.`
  return null
}

/** Whether a message of ours is still on its way in any chat, so nothing is written before it settled. One unsure for a day never will be, and holds nothing up. */
function oneIsOnItsWay(messages: Conversation["all"], now: Date): boolean {
  return messages.some(
    (message) => message.direction === "out" && (message.status === "sending" || message.status === "later" || (message.status === "unsure" && now.getTime() - message.createdAt.getTime() < DAY_MS))
  )
}

/**
 * Whether a date counts as suggested already. After one that went well the
 * AI may suggest the next, three days later and not before (part 49 of
 * "features/12").
 */
function dateSuggested(match: MatchRow, mode: DraftMode, now: Date): boolean {
  if (match.dateOutcome !== "well" || !match.dateOutcomeAt) return match.dateProposedAt !== null
  if (match.dateProposedAt && match.dateProposedAt > match.dateOutcomeAt) return true
  return mode !== "second" && now.getTime() - match.dateOutcomeAt.getTime() < SECOND_DATE_AFTER_MS
}

type ForDraft = Pick<ConversationForAi, "mode" | "notThis" | "tone" | "three" | "roughText"> & Partial<ConversationForAi>

function chatForAi(match: MatchRow, conversation: Conversation, recent: { messages: Conversation["messages"]; summary: string }, extra: ForDraft, now: Date): ConversationForAi {
  const { messages, card, appName, facts, appOfMessage } = conversation
  return {
    appName,
    theirName: match.theirName,
    theirRead: card?.aiRead ?? [],
    theirCard: card ? cardLines(card) : [],
    facts,
    memberNote: match.memberNote,
    theirLikeComment: card?.theirComment ?? "",
    memberLikeComment: card?.likeComment ?? "",
    messages: recent.messages.map((message) => ({ from: message.direction === "in" ? ("them" as const) : ("me" as const), text: message.text, app: appOfMessage(message) })),
    summary: recent.summary,
    fromThem: messages.filter((message) => message.direction === "in").length,
    fromMe: messages.filter((message) => message.direction === "out").length,
    dateProposed: dateSuggested(match, extra.mode, now),
    date: null,
    ...waysToWrite(match, messages, now),
    ...extra,
  }
}

/** A date's moment as it would be said on the phone's clock today: "today at 7:30 PM". */
function dateWhen(at: Date, timeZone: string, now: Date): string {
  const write = (options: Intl.DateTimeFormatOptions, zone: string) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: zone }).format(at)
  const inZone = (options: Intl.DateTimeFormatOptions) => {
    try {
      return write(options, timeZone || "UTC")
    } catch {
      return write(options, "UTC")
    }
  }
  const time = inZone({ hour: "numeric", minute: "2-digit" })
  const [today, day] = [phoneDay(timeZone, now), phoneDay(timeZone, at)]
  if (day === today) return `today at ${time}`
  return `${day === dayAfter(today) ? "tomorrow" : `on ${inZone({ weekday: "long" })}`} at ${time}`
}

/** The drafts that may offer the member's free times: an answer, the follow-up, and the first message in a chat app. */
const OFFERS_TIMES: readonly DraftMode[] = ["reply", "nudge", "first"]

/**
 * Where the date with them stands, for a draft. Once they said yes and no
 * time is set, one message offers the member's next free times and their
 * usual places (Tyler, 24 Dec 2026: "Only after a yes"). Nothing is offered
 * with every row empty, with a free time ticked and none left this week, or a
 * second time for the same yes. When they can't make the day, two others are
 * offered, and two more if they can't make those (Tyler, 25 Dec 2026: "Offer
 * once more").
 */
async function dateForAi(match: MatchRow, mode: DraftMode, settings: DatingSettings, timeZone: string, db: CustomShellDb, now: Date): Promise<DateForAi | null> {
  if (!match.dateAcceptedAt) return null
  const on = !match.dateOutcome
  const otherDay = otherDayState(match)
  const mayOffer = on && OFFERS_TIMES.includes(mode) && (otherDay === "asks" || (otherDay === "none" && !match.dateAt && !match.eveningsOfferedAt))
  const slots = mayOffer ? await slotsToOffer(match, settings, timeZone, db, now) : []
  // A place alone would use up the one offer, so it goes only with a time, or for a member who ticked none.
  const places = mayOffer && (slots.length || (otherDay === "none" && !hasFreeTimes(settings))) ? placesToOffer(settings) : []
  return {
    outcome: match.dateOutcome,
    on,
    offer: slots.length || places.length ? { slots, places } : null,
    offered: on && (otherDay === "offered" || (otherDay === "none" && !match.dateAt && match.eveningsOfferedAt !== null)),
    confirm: mode === "confirm" && match.dateAt ? { when: dateWhen(match.dateAt, timeZone, now), place: match.datePlace } : null,
    ahead: mode === "warm" && match.dateAt ? { when: dateWhen(match.dateAt, timeZone, now) } : null,
    note: match.dateNote,
    otherDay: wantsOtherDay(match),
  }
}

/**
 * A drafted line as it may go out: emoji taken out when the member's examples
 * use none, short messages kept apart in a chat app, and empty when too long.
 */
function cleanDraft(text: string, emojiAllowed: boolean, inChatApp: boolean): string {
  const clean = burstsOf(text, inChatApp)
    .map((part) => (emojiAllowed ? part : withoutEmoji(part)))
    .filter(Boolean)
    .join("\n\n")
  return clean.length <= DRAFT_MAX_CHARS ? clean : ""
}

/**
 * Asks for a draft, and asks once more when the message came back over the
 * length, with a word the member never uses, or with a number or username it
 * was not given to offer. A refusal, a flag, a question or "the chat is over"
 * comes back as it is. A draft in another language is checked in English too.
 */
export async function askForDraft(
  /** Whose chat it is, and the app whose voice and spend it is on. One tried under You has no lead behind it. */
  match: DatingMember & Pick<MatchRow, "id" | "theirName" | "accountId">,
  chat: ConversationForAi,
  settings: DatingSettings,
  learned: DraftLearning,
  deps: AiDeps,
  db: CustomShellDb,
  { inChatApp = false, suggests = true, photos = [] }: { inChatApp?: boolean; suggests?: boolean; photos?: Buffer[] } = {}
): Promise<{ refused: true } | { refused: false; answer: DraftAnswer }> {
  const emojiAllowed = settings.examples.some(usesEmoji)
  const mayGive = chat.move && "address" in chat.move ? chat.move.address : ""
  let fault = ""
  for (let tries = 0; tries < 2; tries += 1) {
    const asked = await metered(
      match,
      "draft-reply",
      { matchId: match.id, mode: chat.mode },
      {
        system: draftSystem(settings, learned, chat.appName, { mode: chat.mode, offers: Boolean(chat.date?.offer), bursts: inChatApp && chat.mode !== "tidy", suggests }),
        text: draftText(chat),
        ...(photos.length ? { images: photos.map((jpeg) => ({ jpeg })) } : {}),
        jsonSchema: draftJsonSchema,
        schema: draftAnswer,
        effort: "medium",
        label: chat.mode === "tidy" ? `Tidying your reply to ${match.theirName}` : `Drafting a reply to ${match.theirName}`,
      },
      deps,
      db
    )
    if (asked.refused) return { refused: true }
    const value = asked.value
    if (value.kind !== "draft") return { refused: false, answer: value }
    const text = cleanDraft(value.text, emojiAllowed, inChatApp)
    const never = neverWordIn(text, settings.neverWords) ?? neverWordIn(value.english, settings.neverWords)
    // The member's own words may hold any number they like: Tidy keeps what they meant.
    const stray = chat.mode === "tidy" ? null : strayAddress(text, mayGive)
    if (text && !never && !stray) {
      const alternatives = value.alternatives
        .map((line) => cleanDraft(line, emojiAllowed, inChatApp))
        .filter((line) => line && line !== text && !neverWordIn(line, settings.neverWords) && !strayAddress(line, mayGive))
      return { refused: false, answer: { ...value, text, alternatives } }
    }
    if (never) {
      chat.notThis = `${text} (That uses "${never}", which the member never says. Leave it out.)`
      fault = `The AI's draft for ${match.theirName} used "${never}" again, which is on your list of words it never uses.`
      continue
    }
    if (stray) {
      chat.notThis = `${text} (That gives out "${stray}", which nobody gave you to send. Write no number and no username.)`
      fault = `The AI's draft for ${match.theirName} held a number or username that is not in your settings, twice. Nothing was sent.`
      continue
    }
    const long = emojiAllowed ? value.text.trim() : withoutEmoji(value.text)
    chat.notThis = `${long} (That was ${long.length} characters. Keep it under ${DRAFT_MAX_CHARS}.)`
    fault = `The AI's draft for ${match.theirName} was longer than ${DRAFT_MAX_CHARS} characters twice.`
  }
  throw new Error(fault)
}

/** Whether words are likely in another language: two letters or more that English does not write. */
function looksForeign(text: string): boolean {
  return (text.match(/(?![A-Za-z])\p{L}/gu) ?? []).length >= 2
}

/** What a draft the AI starts by itself writes down, so it is written once: one at most between two messages of theirs (part 31 of "features/12"). */
function startedByItself(match: MatchRow, mode: DraftMode, event: ComingUp | null, timeZone: string, now: Date): Partial<typeof dateMatches.$inferInsert> {
  if (!UNASKED.includes(mode)) return {}
  return {
    unaskedAt: now,
    ...(mode === "nudge" ? { nudgedAt: now } : {}),
    ...(mode === "warm" && match.dateAt ? { warmDay: phoneDay(timeZone, match.dateAt) } : {}),
    ...(mode === "event" && event ? { comingUp: match.comingUp.map((each) => (each.id === event.id ? { ...each, asked: true } : each)) } : {}),
    ...(mode === "after" ? { afterDateAt: now } : {}),
    ...(mode === "second" ? { secondDateAt: now } : {}),
  }
}

/**
 * The AI drafts the next message in one conversation. A chat it must not
 * answer is flagged instead, a fact it does not have becomes a question for
 * the member, and a chat the other person ended is marked over. With the
 * automate switch on, the draft is given a time to go out, by the Rules of
 * the app it goes out on, and `automaticGate` has the last word on it.
 *
 * It answers where they wrote last (`places.ts`), and a lead just moved to a
 * chat app gets the first message there. A draft that offers a time or a
 * move, confirms a date, or names a day in a chat with a date on is held: it
 * waits for the member's Send whatever automate says.
 *
 * Regenerate passes the draft it replaces as `notThis`, and asks for a
 * message even when the newest one is the member's (`anyTurn`).
 */
export async function draftReply(
  matchId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  deps: AiDeps = {},
  options: DraftOptions = {}
): Promise<AiOutcome> {
  const notThis = options.notThis?.trim() ?? ""
  const [match] = await db
    .update(dateMatches)
    .set({ aiStartedAt: now })
    .where(
      and(
        eq(dateMatches.id, matchId),
        eq(dateMatches.sample, false),
        or(isNull(dateMatches.aiStartedAt), lt(dateMatches.aiStartedAt, new Date(now.getTime() - CLAIM_MS)))
      )
    )
    .returning()
  if (!match) return { status: "busy", words: "The AI is already writing for this conversation." }
  // Written only while the claim is still this call's. A new message, a move, Dismiss or a Send of the member's takes it away, so words written for an older chat are never kept, let alone sent.
  const mine = and(eq(dateMatches.id, match.id), eq(dateMatches.aiStartedAt, now))
  const release = async (values: Partial<typeof dateMatches.$inferInsert>) => (await db.update(dateMatches).set({ aiStartedAt: null, ...values }).where(mine).returning({ id: dateMatches.id })).length > 0
  const keep = async (values: Partial<typeof dateMatches.$inferInsert>): Promise<AiOutcome> =>
    (await release(values)) ? { status: "done", words: "" } : { status: "busy", words: `${match.theirName}'s chat moved on while the AI was writing, so that draft was dropped.` }
  const skip = async (words: string): Promise<AiOutcome> => {
    await release({})
    return { status: "skipped", words }
  }
  // Not now, and the next pass may ask again.
  const later = async (words: string): Promise<AiOutcome> => {
    await release({})
    return { status: "busy", words }
  }

  const conversation = await conversationFor(match, db)
  const { messages, all, place, lead } = conversation
  const inChatApp = place.chat !== null
  const blocked = draftBlockedWords(match, inChatApp, now)
  if (blocked) return skip(blocked)
  const newest = messages[messages.length - 1]
  // For Undo: the newest message of any kind, also one of ours that never went.
  const latest = all[all.length - 1]
  const justMoved = place.chat !== null && place.chat.messagesFromThem + place.chat.messagesFromUs === 0
  const mode = options.mode ?? (justMoved ? "first" : messages.length ? "reply" : "opener")
  if (!options.anyTurn) {
    const quietUntil = place.chat ? place.chat.aiQuietUntil : match.aiQuietUntil
    if (quietUntil && quietUntil > now) return later("You answered on your own phone, so the AI writes nothing here until tomorrow.")
    if (oneIsOnItsWay(all, now)) return later("A message of yours is still on its way.")
  }
  if (mode === "first" && !justMoved) return skip("This chat has started, so it needs a reply, not a first message.")
  if (mode === "reply" && !options.anyTurn && (!newest || newest.direction !== "in" || newest.reaction)) return skip("Their move: the newest message is yours.")
  if (mode === "opener" && messages.length) return skip("This chat has started, so it needs a reply, not a first message.")
  // Regenerate on a follow-up rewrites the one there is; it is never a second.
  if (mode === "nudge" && ((match.nudgedAt && !options.anyTurn) || !newest || newest.direction !== "out")) {
    return skip(match.nudgedAt ? "This chat already had its one follow-up." : "Their move is not waiting on yours.")
  }
  if (UNASKED.includes(mode) && !options.anyTurn) {
    if (mode !== "after" && newest?.direction !== "out") return skip("Their message is waiting for an answer first.")
    const theirs = Math.max(0, ...messages.filter((message) => message.direction === "in").map((message) => message.createdAt.getTime()))
    if (match.unaskedAt && match.unaskedAt.getTime() >= theirs) return skip("The AI already wrote once since their last message.")
  }
  if ((mode === "confirm" || mode === "warm") && (!match.dateAcceptedAt || match.dateOutcome || !match.dateAt || match.dateAt <= now)) return skip("There is no date ahead to write about.")
  const event = mode === "event" ? (options.event ?? match.comingUp.filter((each) => each.asked).at(-1) ?? null) : null
  if (mode === "event" && !event) return skip("There is nothing of theirs to ask about.")

  // The app the answer goes out on, whose Rules, pause and spend count.
  const settings = await readDatingSettings(lead.accountId, db)
  const cap = await aiSpendStopped(lead, settings.spendCapDollars, db, now)
  if (cap) {
    await release({})
    return { status: "cap", words: cap }
  }
  const full = await weekIsFull(match, settings, db, now)
  if (mode === "second" && full !== null) return skip(weekWords(full))
  const timeZone = await appZone(match, db)

  try {
    const learned = await learningFor(match, match.id, settings, mode, db)
    const date = await dateForAi(match, mode, settings, timeZone, db, now)
    const move = mode === "reply" ? await moveToOffer(match, conversation, settings, db) : null
    const photos = settings.lookAtPhotos ? await photosForAi(match.userId, photosSinceOurs(messages), db) : []
    const mayReact = mode === "reply" && place.chat !== null && !options.anyTurn && newest?.kind === "text" && appHasWalk(place.chat.app, "react")
    const chat = chatForAi(
      match,
      conversation,
      await shortened(match, conversation, deps, db),
      {
        mode,
        notThis,
        tone: options.tone ?? null,
        three: Boolean(options.three),
        roughText: "",
        date,
        move,
        hello: mode === "first" ? await helloFor(match, db) : null,
        event: event?.what,
        mayReact,
        photos: photos.length,
        askedOut: match.askedOutAt !== null,
      },
      now
    )
    const asked = await askForDraft(lead, chat, settings, learned, deps, db, { inChatApp, suggests: full === null, photos })
    if (asked.refused) {
      await release({ aiError: "The AI would not write a reply to this conversation. Write it yourself." })
      return { status: "failed", words: "The AI would not write a reply to this conversation." }
    }
    const answer = asked.answer
    const wrote = startedByItself(match, mode, event, timeZone, now)

    if (answer.kind === "flag") {
      const flag: MatchFlag = answer.flag === "sexual" ? "sexual" : answer.flag === "scam" ? "scam" : "asked_if_bot"
      return await keep({ ...NO_DRAFT, ...wrote, flaggedReason: flag, askQuestion: "", aiError: "", updatedAt: now })
    }
    if (answer.kind === "ended") {
      const line = answer.endedLine.trim() || [...messages].reverse().find((message) => message.direction === "in")?.text || ""
      return await keep({ ...NO_DRAFT, ...wrote, endedAt: now, endedLine: line.slice(0, 1_000), endedBy: null, askQuestion: "", aiError: "", updatedAt: now })
    }
    if (answer.kind === "confirmed") {
      // An answer only a confirm may give. From any other draft it is a failure, kept so the pass does not ask again every time.
      if (mode !== "confirm") throw new Error(`The AI wrote nothing for ${match.theirName}'s chat. Draft it again, or write it yourself.`)
      await release({})
      return { status: "skipped", words: `${match.theirName} already confirmed the date.` }
    }
    if (answer.kind === "ask") {
      return await keep({ ...NO_DRAFT, ...wrote, flaggedReason: "missing_fact", askQuestion: answer.question.trim(), aiError: "", updatedAt: now })
    }
    const hearts = answer.kind === "react"
    if (hearts && !mayReact) throw new Error(`The AI wrote nothing for ${match.theirName}'s chat. Draft it again, or write it yourself.`)
    // A link to the place, so nobody ends up at the wrong one. Only in a chat app: on Tinder a link can look like spam.
    const map = mode === "confirm" && inChatApp && match.datePlace ? match.dateMap || mapLink(match.datePlace) : ""
    const text = hearts ? HEART : map ? `${answer.text}\n${map}` : answer.text
    const english = hearts || answer.english.trim() === answer.text ? "" : answer.english.trim()

    const after = mode === "opener" ? match.matchedAt : mode === "reply" ? (newest?.sentAt ?? newest?.createdAt ?? now) : now
    const pace = mode === "reply" && settings.replyPace === "theirs" ? await theirPace(match.id, db, place.chat?.id ?? null) : null
    const wait = replyDelayMs(settings, pace) * (isBusy(settings.busyTimes, weekdayOf(phoneDay(timeZone, now)), phoneHour(timeZone, now)) ? 2 : 1)
    const sendAt = new Date(Math.max(now.getTime(), after.getTime() + wait))
    // With a date on, a draft that names a day waits. One in another language is read in English, and one with no English to read waits too.
    const saysADay = [answer.text, english, ...answer.alternatives].some(namesADay) || (looksForeign(answer.text) && !english)
    const held = Boolean(date?.confirm || date?.offer) || (Boolean(date?.on) && saysADay)
    return await keep({
      draft: text,
      draftEnglish: english.slice(0, 2_000),
      draftWhy: [full !== null && !dateSuggested(match, mode, now) ? weekWords(full) : "", answer.why.trim()].filter(Boolean).join(" ").slice(0, 300),
      draftChoices: options.three && !hearts ? answer.alternatives.slice(0, 2) : [],
      draftKind: hearts ? "react" : mode,
      draftOpenerStyle: mode === "opener" ? (answer.openerStyle === "none" ? "other" : answer.openerStyle) : null,
      draftMadeAt: now,
      draftForMessageId: newest?.id ?? null,
      draftChatId: place.chat?.id ?? null,
      draftProposesDate: answer.proposesDate,
      draftNamesDay: held,
      draftSlots: date?.offer?.slots.length ? date.offer.slots : null,
      // A move is offered by the member's Send, never by itself.
      draftWaits: move !== null && !held,
      draftBefore: draftToBringBack(match, latest?.id ?? null),
      draftSendAt: settings.automate && !held && !move ? sendAt : null,
      ...wrote,
      ...(answer.usedJoke.trim() ? { jokes: match.jokes.map((joke) => (joke.text.trim().toLowerCase() === answer.usedJoke.trim().toLowerCase() ? { ...joke, usedAt: now.toISOString() } : joke)) } : {}),
      flaggedReason: null,
      askQuestion: "",
      aiError: "",
      updatedAt: now,
    })
  } catch (error) {
    const words = wordsOf(error)
    await db.update(dateMatches).set({ aiError: words }).where(mine)
    return { status: "failed", words }
  }
}

/** What the waiting draft is written again as: a first message or a follow-up stays one, and a heart becomes a reply. */
export function sameKindAgain(match: Pick<MatchRow, "draft" | "draftKind">): DraftOptions["mode"] {
  return match.draft && match.draftKind !== "reply" && match.draftKind !== "react" ? match.draftKind : undefined
}

/** Why no new date is suggested, on the draft (part 50 of "features/12"). */
function weekWords(dates: number): string {
  return `${dates} ${dates === 1 ? "date" : "dates"} in the next 7 days, the most you set, so it suggests no new one.`
}

/** Kept as what a like's comment was about when the AI wrote none: the like goes plain, and the AI is not asked again. */
export const NO_LIKE_COMMENT = "-"

/**
 * The comment a Facebook Dating like carries (part 10 of "facebook/01"),
 * written only for a card that scored 10 or more over the like line. It is
 * written from the opener prompt, under the same never-rules, and kept on
 * the card with the answer or photo it is about, so the like walk sends it
 * and the opener after a match knows what was said. A refusal, a flag, an
 * answer that is not a comment or one too long leaves the like plain.
 */
export async function writeLikeComment(profileId: string, db: CustomShellDb = defaultDb, now: Date = new Date(), deps: AiDeps = {}): Promise<AiOutcome> {
  const [card] = await db
    .update(dateProfiles)
    .set({ aiStartedAt: now })
    .where(
      and(
        eq(dateProfiles.id, profileId),
        eq(dateProfiles.sample, false),
        eq(dateProfiles.likeComment, ""),
        eq(dateProfiles.likeCommentOn, ""),
        or(isNull(dateProfiles.aiStartedAt), lt(dateProfiles.aiStartedAt, new Date(now.getTime() - CLAIM_MS)))
      )
    )
    .returning()
  if (!card) return { status: "busy", words: "The AI is already writing this like's comment, or has." }
  const done = (values: Partial<typeof dateProfiles.$inferInsert>) => db.update(dateProfiles).set({ aiStartedAt: null, ...values }).where(eq(dateProfiles.id, card.id))
  const settings = await readDatingSettings(card.accountId, db)
  const cap = await aiSpendStopped(card, settings.spendCapDollars, db, now)
  if (cap) {
    await done({})
    return { status: "cap", words: cap }
  }
  const appName = await appNameOf(card.accountId, db)
  const learned = await learningFor(card, null, settings, "like_comment", db)
  const chat: ConversationForAi = {
    appName,
    theirName: card.name,
    theirRead: card.aiRead,
    theirCard: cardLines(card),
    facts: [],
    memberNote: "",
    theirLikeComment: card.theirComment,
    memberLikeComment: "",
    messages: [],
    fromThem: 0,
    fromMe: 0,
    dateProposed: false,
    date: null,
    notThis: "",
    mode: "like_comment",
    roughText: "",
    tone: null,
    three: false,
  }
  const askOnce = () =>
    metered(
      card,
      "like-comment",
      { profileId: card.id },
      {
        system: draftSystem(settings, learned, appName, { mode: "like_comment", offers: false }),
        text: draftText(chat),
        jsonSchema: draftJsonSchema,
        schema: draftAnswer,
        effort: "medium",
        label: `Writing the comment for ${card.name}'s like`,
      },
      deps,
      db
    )
  const textOf = (answered: Awaited<ReturnType<typeof askOnce>>) =>
    !answered.refused && answered.value.kind === "draft" ? cleanDraft(answered.value.text, settings.examples.some(usesEmoji), false) : ""
  try {
    let asked = await askOnce()
    let text = textOf(asked)
    const never = neverWordIn(text, settings.neverWords)
    if (never) {
      // Asked once more without the word; a second one with it leaves the like plain.
      chat.notThis = `${text} (That uses "${never}", which the member never says. Leave it out.)`
      asked = await askOnce()
      text = textOf(asked)
      if (neverWordIn(text, settings.neverWords)) text = ""
    }
    if (!text || text.length > LIKE_COMMENT_MAX_CHARS || asked.refused) {
      await done({ likeCommentOn: NO_LIKE_COMMENT })
      return { status: "skipped", words: "The AI wrote no comment, so the like goes without one." }
    }
    await done({ likeComment: text, likeCommentOn: asked.value.about.trim().slice(0, 1_000) || "photo" })
    return { status: "done", words: "" }
  } catch (error) {
    // A failed call is not tried again for this card: the like goes plain.
    await done({ likeCommentOn: NO_LIKE_COMMENT })
    return { status: "failed", words: wordsOf(error) }
  }
}

/**
 * Tidy: the member's own rough words, put in their voice with the meaning
 * kept, in the language the other person writes in, with the English beside
 * it. Nothing is saved; the tidied words go back into the reply box for the
 * member to read before Send.
 */
export async function tidyReply(
  matchId: string,
  rough: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  deps: AiDeps = {}
): Promise<{ status: AiOutcome["status"]; words: string; text: string; english: string }> {
  const words = rough.trim()
  if (!words) return { status: "skipped", words: "Write something first, then Tidy puts it in your voice.", text: "", english: "" }
  const [match] = await db.select().from(dateMatches).where(eq(dateMatches.id, matchId)).limit(1)
  if (!match || match.sample) return { status: "skipped", words: "This is a sample conversation, so the AI does not write for it.", text: "", english: "" }
  const conversation = await conversationFor(match, db)
  const { lead } = conversation
  const settings = await readDatingSettings(lead.accountId, db)
  const cap = await aiSpendStopped(lead, settings.spendCapDollars, db, now)
  if (cap) return { status: "cap", words: cap, text: "", english: "" }
  const learned = await learningFor(match, match.id, settings, "tidy", db)
  try {
    const chat = chatForAi(match, conversation, await shortened(match, conversation, deps, db), { mode: "tidy", notThis: "", tone: null, three: false, roughText: words }, now)
    const asked = await askForDraft(lead, chat, settings, learned, deps, db)
    if (asked.refused || asked.answer.kind !== "draft") return { status: "failed", words: "The AI would not tidy this. Send it as you wrote it, or change it yourself.", text: "", english: "" }
    const english = asked.answer.english.trim()
    return { status: "done", words: "", text: asked.answer.text, english: english === asked.answer.text ? "" : english }
  } catch (error) {
    return { status: "failed", words: wordsOf(error), text: "", english: "" }
  }
}

/** A number or an app suggested this early is a push to leave the dating app: a scam's first step, not a wish to move (Tyler's scam rule, 18 Oct 2026). */
const FIRST_FEW_MESSAGES = 6

/** At most this many jokes, and this many things of theirs coming up, are kept for a lead. */
const MOST_JOKES = 10
const MOST_COMING_UP = 10

/** The new jokes on the list, ten at most. One the member deleted never comes back. */
function withJokes(match: MatchRow, found: string[]): SharedJoke[] {
  const known = new Set(match.jokes.map((joke) => joke.text.trim().toLowerCase()))
  const kept = [...match.jokes]
  for (const text of found.map((line) => line.trim()).filter(Boolean)) {
    if (known.has(text.toLowerCase()) || kept.filter((joke) => !joke.deleted).length >= MOST_JOKES) continue
    known.add(text.toLowerCase())
    kept.push({ id: uuid(), text: text.slice(0, 200), edited: false })
  }
  return kept
}

/** What they have coming up, with a real day in the next two months, each once. */
function withComingUp(match: MatchRow, found: Array<{ what: string; day: string }>, today: string): ComingUp[] {
  const last = dayAfter(today, 60)
  const fresh = found.flatMap(({ what, day }) => {
    const words = what.trim().slice(0, 120)
    const real = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && day >= today && day <= last
    return words && real && !match.comingUp.some((each) => each.day === day) ? [{ id: uuid(), what: words, day }] : []
  })
  return [...match.comingUp, ...fresh].slice(-MOST_COMING_UP)
}

/** The usernames they gave, each only when it is in their own words. */
function usernamesTheySent(found: Array<{ app: string; username: string }>, theirMessages: string[]): Partial<Record<ChatApp, string>> {
  const said: Partial<Record<ChatApp, string>> = {}
  for (const { app: named, username } of found) {
    const app = CHAT_APPS.find((each) => each === named)
    const name = plainUsername(username)
    if (app && name && CHAT_APP_WORDS[app].by === "username" && theirMessages.some((text) => text.toLowerCase().includes(name.toLowerCase()))) said[app] = name
  }
  return said
}

/**
 * After new messages from them, the AI reads the chat for what they told the
 * member and, once a date was offered, whether they said yes and sent a
 * number. A fact the member edited is never touched; a deleted one is gone.
 *
 * Once the member said how a date went, only a yes in a message after that
 * is a new one. It makes the date set again and drops what belonged to the
 * last one: its time, its place, its brief and its confirming draft.
 *
 * Since "features/12" the same call notices more. A number or another app
 * before a yes goes to the member ("Ask me", Tyler, 24 Dec 2026), and in the
 * first few messages it is a scam's first step. An invitation of theirs, a
 * date they want on another day, which offered time they picked, jokes, what they have coming up, where they
 * live, and the English of messages in another language are kept too. A yes the
 * member sends to their invitation counts as the yes.
 */
export async function readChatNotes(
  matchId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  deps: AiDeps = {}
): Promise<AiOutcome> {
  const [match] = await db
    .update(dateMatches)
    .set({ notesStartedAt: now })
    .where(
      and(
        eq(dateMatches.id, matchId),
        eq(dateMatches.sample, false),
        or(isNull(dateMatches.notesStartedAt), lt(dateMatches.notesStartedAt, new Date(now.getTime() - CLAIM_MS)))
      )
    )
    .returning()
  if (!match) return { status: "busy", words: "The AI is already reading this chat." }
  const release = (values: Partial<typeof dateMatches.$inferInsert>) =>
    db.update(dateMatches).set({ notesStartedAt: null, ...values }).where(eq(dateMatches.id, match.id))

  const { messages, all, chats, lead, place, card } = await conversationFor(match, db)
  // Each chat is marked through its newest message kept, sent or not, so one that never went does not bring the lead back every pass.
  const throughOf = (chatId: string | null) => all.reduce((most, message) => (message.chatId === chatId ? Math.max(most, message.position) : most), 0)
  const through = throughOf(null)
  const markChats = async () => {
    for (const chat of chats) await db.update(dateChats).set({ notesReadThrough: throughOf(chat.id) }).where(eq(dateChats.id, chat.id))
  }
  const notesThrough = (message: { chatId: string | null }) => (message.chatId === null ? match.notesReadThrough : (chats.find((chat) => chat.id === message.chatId)?.notesReadThrough ?? 0))
  const oldYesThrough = (message: { chatId: string | null }) => (message.chatId === null ? match.yesAfter : (chats.find((chat) => chat.id === message.chatId)?.yesAfter ?? 0))
  const unread = messages.filter((message) => message.position > notesThrough(message))
  // They asked the member out, and the member wrote back in their own words: that may be the yes.
  const answeredThem = match.askedOutAt !== null && unread.some((message) => message.direction === "out" && message.sentBy === "member")
  if (!answeredThem && !unread.some((message) => message.direction === "in")) {
    await markChats()
    await release({ notesReadThrough: through })
    return { status: "skipped", words: "Nothing new from them to read." }
  }
  const settings = await readDatingSettings(lead.accountId, db)
  const cap = await aiSpendStopped(lead, settings.spendCapDollars, db, now)
  if (cap) {
    await release({})
    return { status: "cap", words: cap }
  }
  // Went well or didn't happen, so another yes may come. No spark ended it.
  const again = match.dateOutcome === "well" || match.dateOutcome === "missed" ? match.dateOutcome : null
  // A long chat goes from where the last notes ended, with some of what came before to read it by.
  const firstUnread = messages.findIndex((message) => unread.includes(message))
  const sent = messages.length > LONG_CHAT ? messages.slice(Math.max(0, Math.min(firstUnread, messages.length - LONG_CHAT))) : messages
  const timeZone = await appZone(match, db)
  const today = phoneDay(timeZone, now)
  // The times they may be answering: only while the date has none that stands.
  const offer = !match.dateOutcome && needsATime(match) ? lastOffer(match, messages, timeZone) : null
  try {
    const asked = await metered(
      lead,
      "chat-notes",
      { matchId: match.id },
      {
        system: CHAT_NOTES_SYSTEM,
        text: chatNotesText({
          theirName: match.theirName,
          facts: match.facts.map((fact) => fact.text),
          messages: sent.map((message, index) => ({
            from: message.direction === "in" ? ("them" as const) : ("me" as const),
            text: message.text,
            ...(unread.includes(message) && !message.english ? { number: index + 1 } : {}),
          })),
          dateProposed: match.dateProposedAt !== null,
          lastDate: again ? { went: again, messages: sent.filter((message) => message.position <= oldYesThrough(message)).length } : null,
          today: `${today}, a ${WEEKDAY_WORDS[weekdayOf(today)]}`,
          jokes: match.jokes.map((joke) => joke.text),
          dateSet: match.dateAt !== null && (match.dateAt > now || match.otherDayAt !== null) && !match.dateOutcome,
          offered: offer?.slots.map((slot) => `${slotWords(slot)} (${slot.day})`),
        }),
        jsonSchema: chatNotesJsonSchema,
        schema: chatNotesAnswer,
        effort: "low",
        label: `Reading ${match.theirName}'s chat for notes`,
      },
      deps,
      db
    )
    await markChats()
    if (asked.refused) {
      // Nothing to note is not a failure of the chat: it is marked read so it is not asked again.
      await release({ notesReadThrough: through })
      return { status: "done", words: "" }
    }
    const value = asked.value
    const known = new Set(match.facts.map((fact) => fact.text.trim().toLowerCase()))
    const added = value.newFacts
      .map((text) => text.trim())
      .filter((text) => text && !known.has(text.toLowerCase()))
      .map((text) => ({ id: uuid(), text: text.slice(0, 200), edited: false }))
    const theirs = messages.filter((message) => message.direction === "in").map((message) => message.text)
    const theirNew = unread.filter((message) => message.direction === "in")
    /** Their line, when it is one of the new ones. The AI's word alone moves nothing. */
    const lineOf = (line: string) => theirNew.find((message) => saidIn(line, [message.text])) ?? null
    const number = match.theirNumber || numberTheySent(value.phoneNumber, theirs)
    const usernames = { ...usernamesTheySent(value.usernames, theirs), ...match.theirUsernames }

    // A date the member offered in their own words counts too, not only the AI's.
    const offered = match.dateProposedAt !== null || value.memberOffered
    const newer = messages.filter((message) => message.direction === "in" && message.position > oldYesThrough(message)).map((message) => message.text)
    const saidYes = offered && value.dateAccepted && (!match.dateAcceptedAt || (again !== null && saidIn(value.acceptedLine, newer)))
    const mayAskOut = !match.dateAcceptedAt || again !== null
    const invitation = value.suggestedMeeting && !offered && mayAskOut ? lineOf(value.suggestedMeetingLine) : null
    // Their invitation and the member's own yes to it. The AI's messages agree to nothing, so only the member's own words count.
    const askedAt = match.askedOutAt ?? (invitation ? invitation.createdAt : null)
    const memberSaidYes = value.memberSaidYes && askedAt !== null && mayAskOut && messages.some((message) => message.direction === "out" && message.sentBy === "member" && (message.sentAt ?? message.createdAt) >= askedAt)
    const accepted = saidYes || memberSaidYes
    const acceptedLine = saidYes ? value.acceptedLine.trim() : match.askedOutLine || invitation?.text || ""

    // A number, a username or another app, on the dating app. After a yes the move is the AI's to offer, unless the score is too low for it.
    const agreed = accepted || (match.dateAcceptedAt !== null && again === null)
    const wish = value.wantsToMove && !place.chat && !match.stayHereAt ? lineOf(value.wantsToMoveLine) : null
    const early = wish !== null && !agreed && messages.indexOf(wish) < FIRST_FEW_MESSAGES
    const heardYes = match.yesByHand && offered && value.dateAccepted && lineOf(value.acceptedLine) !== null
    // No move is offered on a yes the member set by hand, so there the wish goes to them.
    const handled = agreed && (!match.yesByHand || accepted || heardYes) && (number !== "" || Object.keys(usernames).length > 0 || (card?.aiScore ?? -1) >= settings.moveAtScore)
    const wantsMove = wish !== null && !early && !handled

    // They can't make the date that is set, or none of the times that were offered.
    const mayMiss = match.dateAcceptedAt !== null && !match.dateOutcome && (needsATime(match) ? match.eveningsOfferedAt !== null || match.otherDayAt !== null : match.dateAt !== null && match.dateAt > now)
    const otherDay = value.wantsOtherDay && mayMiss && !offer?.slots[value.pickedNumber - 1] ? lineOf(value.wantsOtherDayLine) : null
    // The member may have answered that with another day already, on their own phone.
    const ours = otherDay ? messages.slice(messages.indexOf(otherDay) + 1).filter((message) => message.direction === "out" && slotsInWords(message.text, today, [], false).length > 0).at(-1) : undefined
    const mayPick = accepted || (match.dateAcceptedAt !== null && !match.dateOutcome && (needsATime(match) || otherDay !== null))
    const pickLine = mayPick ? lineOf(value.pickedLine) : null
    const pick = pickLine ? pickFrom(value, pickLine, offer, settings.usualPlaces, timeZone) : null
    // A call ask goes to the member with no draft, unless the chat already waits on the member for something else.
    const callAsk = value.askedForCall && !match.flaggedReason
    const flagged = early && !match.flaggedReason ? ("scam" as const) : callAsk ? ("asked_for_call" as const) : null
    await release({
      facts: [...match.facts, ...added].slice(0, 40),
      jokes: withJokes(match, value.jokes),
      comingUp: withComingUp(match, value.comingUp, today),
      notesReadThrough: through,
      theirNumber: number,
      theirUsernames: usernames,
      ...(isZone(value.livesInZone) ? { zoneSaid: value.livesInZone } : {}),
      ...(value.memberOffered && !match.dateProposedAt ? { dateProposedAt: now } : {}),
      ...(accepted ? { dateAcceptedAt: now, dateAcceptedLine: acceptedLine.slice(0, 1_000), askedOutAt: null, wantsMoveAt: null, ...(again ? NEXT_DATE : {}) } : {}),
      // The member set this yes by hand, and now they said it themselves: the date stays as it was set.
      ...(accepted || heardYes ? { yesByHand: false } : {}),
      ...(accepted && again === "well" ? { earlierDatesWell: match.earlierDatesWell + 1 } : {}),
      ...(invitation && !accepted ? { askedOutAt: now, askedOutLine: invitation.text.slice(0, 1_000) } : {}),
      ...(wantsMove && wish ? { ...NO_DRAFT, wantsMoveAt: now, wantsMoveLine: wish.text.slice(0, 1_000) } : {}),
      // What waits, or is being written, is for a day they can't make.
      ...(otherDay ? { ...NO_DRAFT, otherDayAt: now, otherDayLine: otherDay.text.slice(0, 1_000), otherDayOfferedAt: null, datePick: null } : {}),
      ...(ours ? offerWent({ ...match, otherDayAt: now, otherDayOfferedAt: null }, now) : {}),
      ...(pick ? { datePick: pick } : {}),
      ...(flagged ? { ...NO_DRAFT, flaggedReason: flagged, askQuestion: "" } : {}),
      updatedAt: now,
    })
    if (ours) await db.update(dateMessages).set({ namesDay: true, slots: slotsInWords(ours.text, today, [], false) }).where(eq(dateMessages.id, ours.id))
    for (const { number: at, text } of value.english) {
      const message = sent[at - 1]
      if (message && unread.includes(message) && !message.english && text.trim() && text.trim() !== message.text) await db.update(dateMessages).set({ english: text.trim() }).where(eq(dateMessages.id, message.id))
    }
    return { status: "done", words: "" }
  } catch (error) {
    // Given up for these messages: the next message from them tries again. A
    // call that failed, perhaps after it was paid for, is never repeated on a loop.
    await markChats()
    await release({ notesReadThrough: through })
    return { status: "failed", words: wordsOf(error) }
  }
}

/** A new yes after a date: everything that belonged to the last one goes, so the next is asked, briefed and confirmed afresh. What the member noted in person stays. */
export const NEXT_DATE = {
  dateOutcome: null,
  dateOutcomeAt: null,
  dateAt: null,
  datePlace: "",
  dateMap: "",
  googleEventId: "",
  briefMadeAt: null,
  briefLines: [],
  briefQuestions: [],
  briefDay: "",
  briefError: "",
  confirmDay: "",
  warmDay: "",
  eveningsOfferedAt: null,
  otherDayAt: null,
  otherDayLine: "",
  otherDayOfferedAt: null,
  otherDayRounds: 0,
  datePick: null,
  afterDateAt: null,
  secondDateAt: null,
} satisfies Partial<typeof dateMatches.$inferInsert>

/**
 * The brief before a date: three lines from the chat and three questions to
 * ask in person, picked once the date is agreed. `again` writes it over
 * from the whole chat, on the date's day or when the member clicks Write it
 * again; one that fails keeps the lines there are and says why on the card.
 */
export async function makeDateBrief(
  matchId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  deps: AiDeps = {},
  again = false
): Promise<AiOutcome> {
  const [before] = await db.select({ madeAt: dateMatches.briefMadeAt }).from(dateMatches).where(eq(dateMatches.id, matchId)).limit(1)
  const madeAt = again ? (before?.madeAt ?? null) : null
  // Claimed by the time it was made: a second click, or a pass at the same moment, finds it moved.
  const [match] = await db
    .update(dateMatches)
    .set({ briefMadeAt: now })
    .where(
      and(
        eq(dateMatches.id, matchId),
        eq(dateMatches.sample, false),
        isNotNull(dateMatches.dateAcceptedAt),
        madeAt ? eq(dateMatches.briefMadeAt, madeAt) : isNull(dateMatches.briefMadeAt)
      )
    )
    .returning()
  if (!match) return { status: "busy", words: again ? "The AI is already writing this brief." : "The brief is already made." }
  const { messages, lead } = await conversationFor(match, db)
  const settings = await readDatingSettings(lead.accountId, db)
  const cap = await aiSpendStopped(lead, settings.spendCapDollars, db, now)
  if (cap) {
    await db.update(dateMatches).set({ briefMadeAt: madeAt }).where(eq(dateMatches.id, match.id))
    return { status: "cap", words: cap }
  }
  try {
    const asked = await metered(
      lead,
      "date-brief",
      { matchId: match.id },
      {
        system: DATE_BRIEF_SYSTEM,
        text: dateBriefText({ theirName: match.theirName, messages: linesOf(messages) }),
        jsonSchema: dateBriefJsonSchema,
        schema: dateBriefAnswer,
        effort: "low",
        label: `Making the brief for your date with ${match.theirName}`,
      },
      deps,
      db
    )
    if (asked.refused) throw new Error("The AI would not write a brief for this chat.")
    const three = (found: string[]) => found.map((line) => line.trim()).filter(Boolean).slice(0, 3)
    await db.update(dateMatches).set({ briefLines: three(asked.value.lines), briefQuestions: three(asked.value.questions), briefError: "", updatedAt: now }).where(eq(dateMatches.id, match.id))
    return { status: "done", words: "" }
  } catch (error) {
    // Left made: one try each time, never one per pass. The lines there were stay, with why no new ones came.
    const words = wordsOf(error)
    await db.update(dateMatches).set({ briefMadeAt: madeAt ?? now, briefError: words }).where(eq(dateMatches.id, match.id))
    return { status: "failed", words }
  }
}

export type MatchAnswer = { matchId: string; theirName: string; why: string }

/** Ask Date: a question about the member's matches on every app, answered from the facts each told them. */
export async function askAboutMatches(
  member: DatingMember,
  question: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  deps: AiDeps = {}
): Promise<MatchAnswer[]> {
  const words = question.trim()
  if (!words) throw new Error("Ask something first, such as who said they like hiking.")
  const { spendCapDollars } = await readMemberSettings(member, db)
  const cap = await memberSpendStopped(member, spendCapDollars, db, now)
  if (cap) throw new Error(cap)
  const matches = (
    await db
      .select({ id: dateMatches.id, theirName: dateMatches.theirName, facts: dateMatches.facts })
      .from(dateMatches)
      .where(and(memberIsOwner(dateMatches, member), eq(dateMatches.sample, false), leadIsOpen))
      .orderBy(desc(dateMatches.lastMessageAt))
      .limit(200)
  )
    .map((match) => ({ ...match, facts: match.facts.filter((fact) => !fact.deleted) }))
    .filter((match) => match.facts.length)
  if (!matches.length) throw new Error("None of your matches has told you anything Date has noted yet, so there is nothing to search.")
  const asked = await metered(
    member,
    "ask-matches",
    { matches: matches.length },
    {
      system: ASK_MATCHES_SYSTEM,
      text: askMatchesText(words, matches.map((match) => ({ name: match.theirName, facts: match.facts.map((fact) => fact.text) }))),
      jsonSchema: askMatchesJsonSchema,
      schema: askMatchesAnswer,
      effort: "low",
      label: "Asking about your matches",
    },
    deps,
    db
  )
  if (asked.refused) throw new Error("The AI would not answer that question.")
  const seen = new Set<string>()
  const answers: MatchAnswer[] = []
  for (const answer of asked.value.answers) {
    const match = matches[answer.match - 1]
    if (!match || seen.has(match.id)) continue
    seen.add(match.id)
    answers.push({ matchId: match.id, theirName: match.theirName, why: answer.why.trim() })
  }
  return answers
}

/** The AI's suggestions for the member's own profile, saved with it. Nothing changes on the phone until an Apply. */
export async function reviewOwnProfile(
  accountId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  deps: AiDeps = {}
): Promise<AiOutcome> {
  const [own] = await db
    .update(dateOwnProfiles)
    .set({ aiStartedAt: now })
    .where(
      and(
        eq(dateOwnProfiles.accountId, accountId),
        or(isNull(dateOwnProfiles.aiStartedAt), lt(dateOwnProfiles.aiStartedAt, new Date(now.getTime() - CLAIM_MS)))
      )
    )
    .returning()
  if (!own) return { status: "busy", words: "The AI is already looking at your profile." }
  const settings = await readDatingSettings(own.accountId, db)
  const cap = await aiSpendStopped(own, settings.spendCapDollars, db, now)
  if (cap) {
    await db.update(dateOwnProfiles).set({ aiStartedAt: null }).where(eq(dateOwnProfiles.accountId, accountId))
    return { status: "cap", words: cap }
  }
  try {
    const photos = await photosForAi(own.userId, own.photoIds, db)
    // The suggested order numbers the photos, so every one must be shown.
    if (photos.length !== own.photoIds.length) throw new Error("A photo Date kept of your profile is gone. Read your profile again.")
    const prompts = promptsOf(own.sections)
    const answer = await metered(
      own,
      "review-profile",
      { phoneId: own.phoneId },
      {
        system: REVIEW_SYSTEM,
        text: reviewText({ ...own, photos: photos.length, prompts, aboutMe: settings.aboutMe }),
        images: photos.map((jpeg) => ({ jpeg })),
        jsonSchema: reviewJsonSchema,
        schema: reviewAnswer,
        effort: "medium",
        label: "Reviewing your profile",
      },
      deps,
      db
    )
    if (answer.refused) throw new Error("The AI would not review this profile.")
    const { photoOrder, bio, notes } = answer.value
    const review: OwnProfileReview = {
      photoIds: own.photoIds,
      photoOrder,
      bio,
      // One per prompt, in the profile's order. A prompt the AI left out, or answered with the same words, is kept.
      prompts: prompts.map((prompt, index) => {
        const suggested = answer.value.prompts.find((item) => item.prompt === index + 1)
        const keep = !suggested || suggested.keep || !suggested.answer.trim() || suggested.answer.trim() === prompt.answer.trim()
        return { question: prompt.question, answer: keep ? "" : suggested.answer.trim(), keep }
      }),
      notes,
    }
    await db
      .update(dateOwnProfiles)
      .set({ review, reviewMadeAt: now, aiError: "", aiStartedAt: null })
      .where(eq(dateOwnProfiles.accountId, accountId))
    return { status: "done", words: "" }
  } catch (error) {
    const words = wordsOf(error)
    await db.update(dateOwnProfiles).set({ aiError: words, aiStartedAt: now }).where(eq(dateOwnProfiles.accountId, accountId))
    return { status: "failed", words }
  }
}
