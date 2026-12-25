/**
 * The fixed lists and numbers Date's phone link and Tinder walks are built
 * from, kept where both the browser and the server can read them. Nothing here
 * reaches the database; `src/server/phone/` and `src/server/tinder/` do that.
 */

import { dayWords } from "./phone-clock"

/** How often the phone checks in, in seconds. The phone is told this on every answer. */
export const PHONE_CHECK_IN_SECONDS = 15

/**
 * A phone not heard from for this long reads as away. Three missed check-ins,
 * so one slow network moment does not flip the dashboard.
 */
export const PHONE_AWAY_MS = 45_000

/** A pairing code works once, for this many minutes. */
export const PAIR_CODE_MINUTES = 10

/** After Send, the message waits this long on the server with Undo (Tyler, 24 Dec 2026: "Ten seconds to change your mind"). */
export const UNDO_SECONDS = 10

/** The one reaction the AI may suggest, and the one the phone puts on a message (part 40 of "features/12"). */
export const HEART = "❤️"

/** Kept as the reaction on their message while the phone is putting it there. */
export const REACTION_ON_ITS_WAY = "sending"

/** A signed message whose clock is further than this from the server's is refused. */
export const PHONE_CLOCK_WINDOW_SECONDS = 300

/**
 * An action still waiting for the phone after this long is cancelled with the
 * reason "phone away". Tyler, 17 Oct 2026: a phone in a pocket sleeps and
 * loses signal, which is normal and not an error.
 */
export const ACTION_WAIT_LIMIT_MS = 60 * 60_000

/** How long a phone may keep a single action before the server stops waiting, on top of the action's own limit. */
export const ACTION_ANSWER_GRACE_MS = 60_000

/** The package Tinder's Android app is installed as. */
export const TINDER_PACKAGE = "com.tinder"

/** The package Facebook's Android app is installed as. Facebook Dating lives inside it (task "facebook/01"). */
export const FACEBOOK_PACKAGE = "com.facebook.katana"

/**
 * The plain things a phone knows how to do. Everything that knows what Tinder
 * looks like is a walk on the server, built from these.
 */
export const PHONE_ACTION_KINDS = [
  "open-app",
  "read-screen",
  "tap",
  "swipe",
  "type",
  "back",
  "home",
  "screenshot",
  "close-app",
  "open-link",
  "save-contact",
  "delete-contact",
  "share-photo",
] as const
export type PhoneActionKind = (typeof PHONE_ACTION_KINDS)[number]

/**
 * What the Date app on the phone learned to do for the chat apps (task
 * "features/12", part 4). The phone says at each check-in which it can do now,
 * so an older app, or a permission not given, is told apart from a failure.
 */
export const PHONE_SKILLS = ["open-link", "notifications", "contacts", "share-photo"] as const
export type PhoneSkill = (typeof PHONE_SKILLS)[number]

/** What to do on a phone that can't do this now, in words, or null. A Date app from before the chat apps names no skills at all. */
export function skillMissing(can: readonly PhoneSkill[], skill: PhoneSkill): string | null {
  if (can.includes(skill)) return null
  return skill === "contacts" && can.length ? "In the Date app on the phone, tap Allow beside Contacts first." : "Update the Date app on the phone."
}

export const PHONE_ACTION_STATUSES = ["waiting", "running", "done", "failed", "cancelled"] as const
export type PhoneActionStatus = (typeof PHONE_ACTION_STATUSES)[number]

export const ACTION_WORDS: Record<PhoneActionKind, string> = {
  "open-app": "Open an app",
  "read-screen": "Read the screen",
  tap: "Tap",
  swipe: "Swipe",
  type: "Type",
  back: "Press back",
  home: "Go home",
  screenshot: "Take a picture",
  "close-app": "Close an app",
  "open-link": "Open a chat from its link",
  "save-contact": "Save a contact",
  "delete-contact": "Delete a contact Date made",
  "share-photo": "Share a photo to an app",
}

export const ACTION_STATUS_WORDS: Record<PhoneActionStatus, string> = {
  waiting: "Waiting for the phone",
  running: "On the phone now",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
}

/** The walks, each a list of plain actions run on the server's side. Each app has the ones it can do (`src/server/tinder/jobs.ts`). */
export const WALK_KINDS = [
  "who-is-signed-in",
  "read-card",
  "like",
  "super-like",
  "pass",
  "read-matches",
  "read-conversation",
  "send-message",
  "unmatch",
  "read-own-profile",
  "set-discovery",
  "reorder-photos",
  "set-bio",
  "set-prompt",
  "check-labels",
  "report",
  "set-break",
  "read-match-profile",
  "test-chat",
  "save-contact",
  "delete-contact",
  "block",
  "take-back",
  "react",
  "send-photo",
] as const
export type WalkKind = (typeof WALK_KINDS)[number]

export const WALK_WORDS: Record<WalkKind, string> = {
  "who-is-signed-in": "Checking who is signed in",
  "read-card": "Reading the card in front",
  like: "Liking",
  "super-like": "Super Liking",
  pass: "Passing",
  "read-matches": "Reading the matches",
  "read-conversation": "Reading a conversation",
  "send-message": "Sending a message",
  unmatch: "Unmatching",
  "read-own-profile": "Reading your profile",
  "set-discovery": "Setting the app's distance and ages",
  "reorder-photos": "Putting your photos in order",
  "set-bio": "Changing your bio",
  "set-prompt": "Changing a prompt's answer",
  "check-labels": "Checking the app's buttons after an update",
  report: "Reporting a scam and unmatching",
  "set-break": "Turning Facebook Dating's break on or off",
  "read-match-profile": "Reading a match's profile from the chat",
  "test-chat": "Sending yourself a test message",
  "save-contact": "Saving a contact",
  "delete-contact": "Deleting a contact Date made",
  block: "Blocking someone",
  "take-back": "Taking a message back",
  react: "Reacting to a message",
  "send-photo": "Sending a photo",
}

export const WALK_STATUSES = ["waiting", "running", "done", "failed", "cancelled"] as const
export type WalkStatus = (typeof WALK_STATUSES)[number]

/**
 * Screens that stop an app until the member clicks Resume in the Phone panel.
 * The words are what the dashboard says about each, with the app named.
 * `tinder_missing` is stored as it was first named and means the app is not
 * installed, whichever app that is.
 */
export const STOP_REASONS = [
  "out_of_likes",
  "verification",
  "under_review",
  "banned",
  "update_required",
  "not_signed_in",
  "tinder_missing",
  "left_dating",
  "restricted",
  "dating_unavailable",
  "app_changed",
] as const
export type StopReason = (typeof STOP_REASONS)[number]

const STOP_REASON_TEMPLATES: Record<StopReason, (app: string) => string> = {
  out_of_likes: (app) => `${app} says you are out of likes`,
  verification: (app) => `${app} is asking you to confirm it's you`,
  under_review: (app) => `${app} says the account is under review`,
  banned: (app) => `${app} says the account is banned or disabled`,
  update_required: (app) => `${app} needs updating on the phone`,
  not_signed_in: (app) => `${app} is not signed in on the phone`,
  tinder_missing: (app) => `${app} is not installed on the phone`,
  left_dating: () => "Left Facebook Dating: a step landed somewhere else in Facebook",
  restricted: (app) => `${app} says the account is restricted`,
  dating_unavailable: () => "Facebook says your Dating profile is not available",
  app_changed: (app) => `${app} changed after an update, and some of its buttons can't be found`,
}

/** What the dashboard says about a stop, with the app named. */
export function stopReasonWords(reason: StopReason, app: AnyApp): string {
  return STOP_REASON_TEMPLATES[reason](appName(app))
}

/**
 * What happened to a card. "super" is a Super Like, which is a like in every
 * count. Tyler, 18 Oct 2026: a card scoring 95 or more, at most one a day.
 */
export const SWIPE_DECISIONS = ["none", "like", "pass", "super"] as const
export type SwipeDecision = (typeof SWIPE_DECISIONS)[number]

/** A like or a Super Like. */
export function isLike(swipe: SwipeDecision): boolean {
  return swipe === "like" || swipe === "super"
}

/** "liked", "Super Liked" or "passed", for the middle of a sentence. */
export function swipedWord(swipe: Exclude<SwipeDecision, "none">): string {
  return swipe === "super" ? "Super Liked" : swipe === "like" ? "liked" : "passed"
}

/** Who wrote a message: them, or from our side the member or the AI. */
export const MESSAGE_SENDERS = ["them", "member", "ai"] as const
export type MessageSender = (typeof MESSAGE_SENDERS)[number]

/** "later" waits on the server for its time: Send later, or the ten seconds with Undo. The phone has not been told of it. */
export const MESSAGE_STATUSES = ["sending", "sent", "unsure", "failed", "later"] as const
export type MessageStatus = (typeof MESSAGE_STATUSES)[number]

export const MESSAGE_STATUS_WORDS: Record<MessageStatus, string> = {
  sending: "Sending from the phone",
  sent: "Sent",
  unsure: "Typed on the phone, not yet confirmed as sent",
  failed: "Not sent",
  later: "Waiting for its time",
}

/**
 * Why the AI wrote no draft for a match. Tyler's rules, 17 Oct 2026: it never
 * says it is an AI and never denies it, and it sends nothing sexual. A missing
 * fact about Tyler is a question for him instead of a guess.
 */
export const MATCH_FLAGS = ["asked_if_bot", "sexual", "missing_fact", "scam", "asked_for_call"] as const
export type MatchFlag = (typeof MATCH_FLAGS)[number]

export const MATCH_FLAG_WORDS: Record<MatchFlag, string> = {
  asked_if_bot: "They asked whether this is a bot or an AI. Reply yourself; the AI will not draft here until you let it again.",
  sexual: "The chat turned sexual. The AI will not draft here until you let it again.",
  missing_fact: "The AI needs a fact about you to answer. Answer the question below and it drafts again.",
  scam: "This looks like a scam: money, gift cards, crypto, a quick move to another app, or a link. The AI will not draft here until you let it again.",
  asked_for_call: "They asked for a video or voice call. Answer it yourself; the AI drafts again once you send a message.",
}

/**
 * The flags that stop the AI drafting until the member lets it again. A
 * missing fact clears itself once answered, and a call request once the
 * member sends a message of their own (Tyler, 22 Oct 2026: "Flag, no draft").
 */
export const STOPPING_FLAGS: readonly MatchFlag[] = ["asked_if_bot", "sexual", "scam", "asked_for_call"]

/**
 * What a waiting draft is: an answer to their message, a first message to a new
 * match, the one follow-up on a quiet chat, the date's confirmation, the first
 * message to their number in a chat app, a reaction in place of words, a light
 * note before a date, "how did it go" the day after something of theirs, a
 * note after a date that went well, or a second date suggested.
 */
export const DRAFT_KINDS = ["reply", "opener", "nudge", "confirm", "first", "react", "warm", "event", "after", "second"] as const
export type DraftKind = (typeof DRAFT_KINDS)[number]

/**
 * How a date went, as the member says three hours after its time (Tyler,
 * 24 Dec 2026). Well keeps the chat going under Dated, no spark is over, and
 * a date that didn't happen goes back to Chatting.
 */
export const DATE_OUTCOMES = ["well", "no_spark", "missed"] as const
export type DateOutcome = (typeof DATE_OUTCOMES)[number]

export const DATE_OUTCOME_WORDS: Record<DateOutcome, string> = {
  well: "Went well",
  no_spark: "No spark",
  missed: "Didn't happen",
}

/** The lead asks how a date went this long after its time. */
export const ASK_AFTER_DATE_MS = 3 * 3_600_000

/** The kinds of first message the AI writes, so Date can count which get replies. */
export const OPENER_STYLES = ["prompt_question", "photo_comment", "joke", "simple_hello", "other"] as const
export type OpenerStyle = (typeof OPENER_STYLES)[number]

export const OPENER_STYLE_WORDS: Record<OpenerStyle, string> = {
  prompt_question: "A question about their profile",
  photo_comment: "A comment on a photo",
  joke: "A joke",
  simple_hello: "A simple hello",
  other: "Something else",
}

/** The tone buttons beside Regenerate. */
export const DRAFT_TONES = ["shorter", "funnier", "warmer"] as const
export type DraftTone = (typeof DRAFT_TONES)[number]

/** The three buttons under the AI's draft. */
export const DRAFT_TONE_WORDS: Record<DraftTone, string> = { shorter: "Shorter", funnier: "Funnier", warmer: "Warmer" }

/** Where a chat is heading, from how fast they answer and how long their messages are. */
export type ChatTrend = "warming" | "steady" | "cooling" | "too_early"

/**
 * The red flags a card can carry. Three are worked out from the card itself;
 * the rest are the AI's call from the photos and the words.
 */
export const CARD_FLAGS = [
  "no_bio",
  "one_photo",
  "outside_age_range",
  "photos_generated",
  "photos_filtered",
  "far_away",
  "dealbreaker",
  "ai_declined",
  "known_person",
  "mutual_friends",
  "passed_elsewhere",
  "passed_here",
  "liked_here",
] as const
export type CardFlag = (typeof CARD_FLAGS)[number]

export const CARD_FLAG_WORDS: Record<CardFlag, string> = {
  no_bio: "No bio",
  one_photo: "One photo",
  outside_age_range: "Outside your age range",
  photos_generated: "Photos look generated",
  photos_filtered: "Photos look heavily filtered",
  far_away: "Further than you want",
  dealbreaker: "Hits a dealbreaker",
  ai_declined: "The AI would not read this card",
  known_person: "On your People I know list",
  mutual_friends: "3 or more mutual friends",
  passed_elsewhere: "You passed them on another app",
  passed_here: "Passed here before",
  liked_here: "Liked here before",
}

/**
 * A card passed because its age is outside the member's youngest and oldest
 * (Tyler, 24 Dec 2026), told by its score of 0. A card read before that rule
 * has the same flag with the AI's own score, and keeps it.
 */
export function passedForAge(card: { aiScore: number | null; aiFlags: CardFlag[] }): boolean {
  return card.aiScore === 0 && card.aiFlags.includes("outside_age_range")
}

/** A card swiped as the one before it was, with no AI call (part 5 of "features/14"). */
export function isRepeat(card: { aiFlags: CardFlag[] }): boolean {
  return card.aiFlags.includes("passed_here") || card.aiFlags.includes("liked_here")
}

/** A name as it is compared: no accents, no capitals, no spaces round it. */
export function plainName(name: string): string {
  return name.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase()
}

/** On What's working, a band of scores with fewer likes than this says "not enough yet" instead of its numbers. */
export const BAND_NEEDS_LIKES = 20

/**
 * The three panels' remembered widths. Not in the shell's `panelLayoutKey`,
 * which is a shell file. Bumped to 3 for the Admin 3 panel design (task
 * "features/07-three-panel-design"), so side panels open at their narrowest.
 */
export const DATING_PANEL_LAYOUT_KEY = "date-dating-panels-3"

/** Overview's two panels, the left page and the widgets, kept apart from the three. */
export const DATING_TWO_PANEL_LAYOUT_KEY = "date-dating-panels-two-1"

/** Where the Dating dashboard was, for the shell's `useDashboardPlace`, kept beside the layout for the same reason. */
export const DATING_PLACE_KEY = "date-dating-place"

/** How coming back from Google's screen went, as the address says it (`?google=`), and what the dashboard then says. */
export const GOOGLE_RETURN_WORDS = {
  connected: { ok: true, words: "Google Calendar is connected. Each date with a time goes there too." },
  denied: { ok: false, words: "Google Calendar was not connected: access was not allowed on Google's screen." },
  failed: { ok: false, words: "Google Calendar could not be connected. Try Connect again." },
  "not-set-up": { ok: false, words: "Google is not set up on this server, so the calendar cannot be connected yet." },
} as const
export type GoogleReturn = keyof typeof GOOGLE_RETURN_WORDS
export const GOOGLE_RETURNS = Object.keys(GOOGLE_RETURN_WORDS) as GoogleReturn[]

/**
 * The dating apps, in the order the dashboard's tabs show them. A member sets
 * each one up at most once (Tyler, 23 Dec 2026: "One account per app"). Hinge
 * can be named but not set up until its walks are built (task "features/04").
 */
export const DATING_APPS = ["tinder", "hinge", "facebook"] as const
export type DatingApp = (typeof DATING_APPS)[number]
export const DATING_APP_WORDS: Record<DatingApp, { name: string; ready: boolean }> = {
  tinder: { name: "Tinder", ready: true },
  hinge: { name: "Hinge", ready: false },
  facebook: { name: "Facebook Dating", ready: true },
}

/**
 * The chat apps a lead's chat can move to (task "features/12"; Tyler, 24 Dec
 * 2026), in the order they start in. Nobody swipes on one, so they are never
 * dating apps: no cards, no matches and no chat list. `by` is what a chat is
 * opened with there.
 */
export const CHAT_APPS = ["whatsapp", "zalo", "viber", "text", "instagram", "telegram"] as const
export type ChatApp = (typeof CHAT_APPS)[number]
export const CHAT_APP_WORDS: Record<ChatApp, { name: string; by: "number" | "username" }> = {
  whatsapp: { name: "WhatsApp", by: "number" },
  zalo: { name: "Zalo", by: "number" },
  viber: { name: "Viber", by: "number" },
  text: { name: "Text", by: "number" },
  instagram: { name: "Instagram", by: "username" },
  telegram: { name: "Telegram", by: "username" },
}

/** Any app Date works on the phone. */
export type AnyApp = DatingApp | ChatApp

/** Every app Date runs, for what a pause, a stop, a phone and Rules work the same way on. */
export const ANY_APPS = [...DATING_APPS, ...CHAT_APPS] as const

export function isChatApp(app: string): app is ChatApp {
  return (CHAT_APPS as readonly string[]).includes(app)
}

/** An app's name on screen, such as "Facebook Dating" or "WhatsApp". */
export function appName(app: AnyApp): string {
  return isChatApp(app) ? CHAT_APP_WORDS[app].name : DATING_APP_WORDS[app].name
}

/**
 * Facebook Dating's pace, Tyler's choice of 22 Oct 2026 ("50 a day"): a ban
 * there loses the whole Facebook account, so it is a third of Tinder's. Its
 * Rules can only go lower.
 */
export const FACEBOOK_PACE = { swipesPerDay: 50, swipesPerHour: 20, gapMs: { min: 8_000, max: 20_000 } } as const

/** A Facebook like carries a comment the AI wrote only this many points or more over the like line ("High scores only"). */
export const LIKE_COMMENT_OVER = 10

/** This many mutual friends or more on a card means the AI passes, like People I know ("Pass at 3 or more"). */
export const MUTUAL_FRIENDS_PASS = 3

/** Second Look holds cards the AI passed this many points or fewer under the like line ("You decide"). */
export const SECOND_LOOK_POINTS = 5

/** Where a card came from: the cards in front, Facebook's Likes you list, Facebook's weekly surprise match, or the profile opened from a chat. */
export const CARD_SOURCES = ["card", "likes_you", "weekly", "chat"] as const
export type CardSource = (typeof CARD_SOURCES)[number]

/** The sources whose card is a match already, so nobody swipes it: Facebook's weekly match, and a match's profile read from the chat. */
export const MATCHED_SOURCES: readonly CardSource[] = ["weekly", "chat"]

/** What a message is. Anything but text is shown, and given to the AI, as what it was, such as "a photo". */
export const MESSAGE_KINDS = ["text", "photo", "voice", "sticker", "video", "gif"] as const
export type MessageKind = (typeof MESSAGE_KINDS)[number]

export const MESSAGE_KIND_WORDS: Record<Exclude<MessageKind, "text">, string> = {
  photo: "Sent a photo",
  voice: "Sent a voice note",
  sticker: "Sent a sticker",
  video: "Sent a video",
  gif: "Sent a GIF",
}

/**
 * The buttons and places a walk looks for by their labels, which the check
 * after an app update proves one by one (part 7 of "facebook/01"). When one
 * can't be found the member shows Date where it is on a picture of the screen
 * (part 32 of "features/10").
 */
export const APP_BUTTONS = ["like", "pass", "open_profile", "chat_tab", "chat_list", "message_box", "send", "chat_menu", "suggested_tab", "likes_tab"] as const
export type AppButton = (typeof APP_BUTTONS)[number]

/** One box on the phone's screen as it was read: its words, its label for screen readers, its name inside the app, and where it is. */
export type ScreenBox = { text: string; label: string; name: string; bounds: [number, number, number, number] }

/** A screen's boxes, in the phone's own pixels. */
export type ScreenBoxes = { width: number; height: number; boxes: ScreenBox[] }

/** What a taught button goes by: the same words, label and name it had when the member clicked it. An empty one is not looked at. */
export type ButtonLabel = { text: string; label: string; name: string }

/** What a box is called when Date asks about it: its words, its label, or its name inside the app. Empty for one that could not be found again. */
export function boxWords(box: ButtonLabel): string {
  return box.text || box.label || box.name.split("/").pop() || ""
}

/** An app paused by itself, or every app by Pause everything. */
export type PauseOf = AnyApp | "everything"

/** "Tinder is paused.", "Everything is paused.", or with the day it ends, "Tinder is paused until Mon 5 Jan." */
export function pausedWords(paused: PauseOf, until = ""): string {
  const what = paused === "everything" ? "Everything" : appName(paused)
  return `${what} is paused${until ? ` until ${dayWords(until)}` : ""}.`
}

/** Why a paused app refuses to swipe, walk or call the AI, and where to resume it. */
export function pausedRefusal(paused: PauseOf): string {
  return paused === "everything"
    ? `${pausedWords(paused)} Click Resume everything in the Dating settings first.`
    : `${pausedWords(paused)} Click Resume on its row in the Dating settings first.`
}

/** An app the member has not set up, or no longer has. */
export function appGoneWords(app?: AnyApp): string {
  return `${app ? appName(app) : "That app"} is not set up any more.`
}

/** An app with no phone to run on. */
export function noPhoneWords(app: AnyApp): string {
  return `No phone is paired for ${appName(app)} yet. Pair one in the dashboard's Phone panel first.`
}
