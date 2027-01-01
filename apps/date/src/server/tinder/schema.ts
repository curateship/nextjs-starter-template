import { sql } from "drizzle-orm"
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, varchar, type AnyPgColumn } from "drizzle-orm/pg-core"

import type {
  AnyApp,
  CardFlag,
  CardSource,
  ChatApp,
  DateOutcome,
  DatingApp,
  DraftKind,
  MatchFlag,
  OpenerStyle,
  MessageKind,
  MessageSender,
  MessageStatus,
  SwipeDecision,
  WalkKind,
  WalkStatus,
} from "@/lib/dating/options"
import type { DatePick, DateSlot } from "@/lib/dating/date-slots"
import type { ShownThere } from "@/lib/dating/move-check"
import { dateAccounts } from "@/server/dating/schema"
import { datePhones } from "@/server/phone/schema"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * What Date reads off Tinder and does there: the cards it read, the matches
 * and their messages, the member's own profile, and the job list of walks.
 * The SQL is `drizzle/0097_date_tinder.sql`, `drizzle/0100_date_chats.sql`,
 * `drizzle/0103_date_first_look_model.sql` and
 * `drizzle/0104_date_forget_passed_photos.sql`, and the own profile's Apply
 * and Undo `drizzle/0109_date_profile_apply.sql`. Every record belongs to one
 * app's account (`accountId`, `drizzle/0108_date_profiles.sql`), and goes with it.
 * Facebook Dating's additions (task "facebook/01") are `drizzle/0115` to
 * `drizzle/0122`, and what task "features/10" added `drizzle/0155` to
 * `drizzle/0168`, named beside each field, as is `drizzle/0170` of "features/11".
 * A lead's chats outside the dating app are `drizzle/0171` on (task
 * "features/12"), and the times offered, what they picked and a person swiped
 * before are `drizzle/0174` ("features/14"). Stored fields are never renamed.
 */

/** One section of a profile as Tinder lays it out, such as "About me" or "Interests". */
export type ProfileSection = { heading: string; items: string[] }

/** Accounts a card links to. Empty when the card shows none. */
export type ProfileHandles = { instagram?: string; spotifyArtists?: string[]; anthem?: string }

/**
 * One thing a match told the member, read from the chat. `edited` means the
 * member wrote or changed it, so the AI leaves it alone. A fact the member
 * deleted is kept as `deleted`, hidden, so the AI does not add it back.
 */
export type MatchFact = { id: string; text: string; edited: boolean; deleted?: boolean }

/** A joke the two share (part 36 of "features/12"). `usedAt` is when a message of ours last brought it back, so the same one is not used twice in a week. */
export type SharedJoke = { id: string; text: string; edited: boolean; deleted?: boolean; usedAt?: string }

/** Something they said is coming up, with its day, such as an interview on "2099-01-06" (part 38). `asked` once the AI asked how it went. */
export type ComingUp = { id: string; what: string; day: string; asked?: boolean }

/** The last draft that went, with its other choices, for Undo. `newestId` is the chat's newest message when it went, null in a chat with none. */
export type DraftBefore = {
  draft: string
  choices: string[]
  kind: DraftKind
  openerStyle: OpenerStyle | null
  proposesDate: boolean
  namesDay: boolean
  madeAt: string | null
  forMessageId: string | null
  /** The chat it answered. Not there in one kept before leads had more than one. */
  chatId?: string | null
  english?: string
  why?: string
  /** The times it offers. Not there in one kept before 0174. */
  slots?: DateSlot[] | null
  newestId: string | null
}

/** One of the member's Tinder prompts: the question Tinder asks and their answer. */
export type ProfilePrompt = { question: string; answer: string }

/**
 * The AI's suggestions for the member's own profile. Nothing changes on the
 * phone until the member presses Apply on one of them.
 */
export type OwnProfileReview = {
  /** The photos as they stood when the AI looked, which `photoOrder` numbers from 1. */
  photoIds: string[]
  photoOrder: Array<{ photo: number; why: string }>
  bio: string
  /** A new answer for each prompt, or `keep` when the old one is better or About me is too thin to answer from. */
  prompts: Array<{ question: string; answer: string; keep: boolean }>
  notes: string[]
}

/**
 * One change the phone can make to the member's own profile: the photo
 * order (as picture ids), the bio, or one prompt's answer. The same shape
 * holds what was there before an Apply, for Undo.
 */
export type OwnProfileChange =
  | { kind: "photos"; photoIds: string[] }
  | { kind: "bio"; bio: string }
  | { kind: "prompt"; question: string; answer: string }

/** What happened to the same person on another of the member's apps (part 15 of "facebook/01"). */
export type SeenOutcome = "passed" | "liked" | "matched" | "chatted"

/** One card read off the app's cards, Facebook's Likes you list or its weekly match. */
export const dateProfiles = pgTable(
  "date_profiles",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** Null for sample cards, which no phone read. */
    phoneId: varchar("phone_id", { length: 36 }).references(() => datePhones.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    age: integer("age"),
    /** As Tinder words it, such as "3 kilometres away". */
    distance: varchar("distance", { length: 60 }).notNull().default(""),
    verified: boolean("verified").notNull().default(false),
    bio: text("bio").notNull().default(""),
    job: text("job").notNull().default(""),
    school: text("school").notNull().default(""),
    livesIn: text("lives_in").notNull().default(""),
    sections: jsonb("sections").$type<ProfileSection[]>().notNull().default([]),
    handles: jsonb("handles").$type<ProfileHandles>().notNull().default({}),
    /** Every line read off the card and its profile, in order, so the AI sees all of it. */
    texts: jsonb("texts").$type<string[]>().notNull().default([]),
    photoIds: jsonb("photo_ids").$type<string[]>().notNull().default([]),
    /** A pass's photos were deleted 30 days after it, and `photoIds` emptied. The name, age, score and read stay. */
    photosForgottenAt: timestamp("photos_forgotten_at", { withTimezone: true }),
    /** The same person read twice before a swipe is one card, told by name, age and first photo. */
    fingerprint: varchar("fingerprint", { length: 64 }).notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
    swipe: varchar("swipe", { length: 10 }).$type<SwipeDecision>().notNull().default("none"),
    swipedBy: varchar("swiped_by", { length: 10 }).$type<"member" | "ai">(),
    swipedAt: timestamp("swiped_at", { withTimezone: true }),
    aiScore: integer("ai_score"),
    aiRead: jsonb("ai_read").$type<string[]>().notNull().default([]),
    aiFlags: jsonb("ai_flags").$type<CardFlag[]>().notNull().default([]),
    /** The member's own dealbreakers this card hits, in the AI's words. */
    aiDealbreakers: jsonb("ai_dealbreakers").$type<string[]>().notNull().default([]),
    aiReadAt: timestamp("ai_read_at", { withTimezone: true }),
    /** The model whose score counts: the first look's, or Opus's when it looked again. Null when no AI read the card. */
    aiModel: varchar("ai_model", { length: 40 }),
    /** When an AI read was started, so two passes never pay for the same card twice. */
    aiStartedAt: timestamp("ai_started_at", { withTimezone: true }),
    /** Why the AI's last try at this card failed, in words, or empty. */
    aiError: text("ai_error").notNull().default(""),
    sample: boolean("sample").notNull().default(false),
    /** Where the card came from: the cards in front, Facebook's Likes you list, or its weekly surprise match (0115). */
    source: varchar("source", { length: 12 }).$type<CardSource>().notNull().default("card"),
    /** The comment they sent with their like, and the photo or answer it was on (0115, part 16). */
    theirComment: text("their_comment").notNull().default(""),
    theirCommentOn: text("their_comment_on").notNull().default(""),
    /** The comment the AI wrote and sent with our like, and what it was about (0116, part 10). */
    likeComment: text("like_comment").notNull().default(""),
    likeCommentOn: text("like_comment_on").notNull().default(""),
    /** Mutual friends Facebook shows, null when it shows none; their names when shown, and the groups you share (0117, part 11). */
    mutualFriends: integer("mutual_friends"),
    mutualNames: jsonb("mutual_names").$type<string[]>().notNull().default([]),
    sharedGroups: jsonb("shared_groups").$type<string[]>().notNull().default([]),
    /** The Instagram pictures the card shows, given to the AI as extra photos (0118, part 12). */
    instagramPhotoIds: jsonb("instagram_photo_ids").$type<string[]>().notNull().default([]),
    /** The member liked this card from Second Look after the AI passed it (0119, part 14). */
    secondLookAt: timestamp("second_look_at", { withTimezone: true }),
    /** The first photo's look, to find the same person on the member's other apps (0120, part 15). */
    faceHash: varchar("face_hash", { length: 16 }).notNull().default(""),
    /** Who this card looks like on another app: that app's account and card, and what happened there. Never a join by itself; the member decides (`dateSamePeople`). */
    seenOnAccountId: varchar("seen_on_account_id", { length: 36 }),
    seenOnProfileId: varchar("seen_on_profile_id", { length: 36 }).references((): AnyPgColumn => dateProfiles.id, { onDelete: "set null" }),
    seenOnOutcome: varchar("seen_on_outcome", { length: 10 }).$type<SeenOutcome>(),
    /** This person was swiped on this app before: the card it was, what came of it, and when (0174, part 5 of "features/14"). */
    swipedBeforeId: varchar("swiped_before_id", { length: 36 }).references((): AnyPgColumn => dateProfiles.id, { onDelete: "set null" }),
    swipedBefore: varchar("swiped_before", { length: 10 }).$type<SeenOutcome>(),
    swipedBeforeAt: timestamp("swiped_before_at", { withTimezone: true }),
    /** The dating app the card came from, once that app was deleted here and its chat went on in a chat app (0171). */
    fromApp: varchar("from_app", { length: 10 }).$type<DatingApp>(),
    /** The member said the AI's swipe on this card was the wrong call (0168). The swipe on the app stays as it was. */
    wrongCallAt: timestamp("wrong_call_at", { withTimezone: true }),
    /** Later: the lead waits on nobody until this moment (0163). */
    laterUntil: timestamp("later_until", { withTimezone: true }),
    /** The member's star on the lead (0164). */
    starredAt: timestamp("starred_at", { withTimezone: true }),
    /** What the member calls them, and the score they gave, for the dashboard alone (0176). The phone and the AI go by `name` and `aiScore`. */
    ownName: varchar("own_name", { length: 120 }).notNull().default(""),
    ownScore: integer("own_score"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ix_date_profiles_user_read").on(table.userId, table.workspaceId, table.readAt.desc()),
    index("ix_date_profiles_account_read").on(table.accountId, table.readAt.desc()),
  ]
)

/**
 * What the member said about two cards of two apps: the same person, or not
 * (Tyler, 23 Dec 2026: "One row after you confirm"). No row is not asked yet.
 * Same shows the two as one lead; not the same is never asked again. The pair
 * is kept once, the smaller id first, and goes with either card. The SQL is
 * `drizzle/0154_date_same_people.sql`.
 */
export const dateSamePeople = pgTable(
  "date_same_people",
  {
    profileA: varchar("profile_a", { length: 36 })
      .notNull()
      .references(() => dateProfiles.id, { onDelete: "cascade" }),
    profileB: varchar("profile_b", { length: 36 })
      .notNull()
      .references(() => dateProfiles.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    same: boolean("same").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.profileA, table.profileB] }),
    index("ix_date_same_people_b").on(table.profileB),
    index("ix_date_same_people_member").on(table.userId, table.workspaceId),
  ]
)

/** One match: a person who liked back, and the conversation with them. */
export const dateMatches = pgTable(
  "date_matches",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    phoneId: varchar("phone_id", { length: 36 }).references(() => datePhones.id, { onDelete: "set null" }),
    /** The card this match came from, when Date read and swiped it. */
    profileId: varchar("profile_id", { length: 36 }).references(() => dateProfiles.id, { onDelete: "set null" }),
    theirName: varchar("their_name", { length: 120 }).notNull(),
    photoId: varchar("photo_id", { length: 36 }),
    /** A fingerprint of their picture in the chat list, telling two people of one name apart. */
    avatarHash: varchar("avatar_hash", { length: 16 }).notNull().default(""),
    matchedAt: timestamp("matched_at", { withTimezone: true }).notNull().defaultNow(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    /** The last line the chat list showed, to notice a new message without opening the chat. */
    lastPreview: text("last_preview").notNull().default(""),
    /** The chat list showed something new; the conversation is read on the next pass. */
    needsRead: boolean("needs_read").notNull().default(false),
    unreadCount: integer("unread_count").notNull().default(0),
    messagesFromThem: integer("messages_from_them").notNull().default(0),
    messagesFromUs: integer("messages_from_us").notNull().default(0),
    draft: text("draft").notNull().default(""),
    draftMadeAt: timestamp("draft_made_at", { withTimezone: true }),
    /** The message the draft answers. A newer message from them means a new draft. */
    draftForMessageId: varchar("draft_for_message_id", { length: 36 }),
    draftProposesDate: boolean("draft_proposes_date").notNull().default(false),
    /** The draft names a day, so it waits for the member's Send whatever automate says (0156). */
    draftNamesDay: boolean("draft_names_day").notNull().default(false),
    /** The times the AI was given to offer in the draft (0174). */
    draftSlots: jsonb("draft_slots").$type<DateSlot[]>(),
    /** The member brought this draft back with Undo, so it waits for their Send whatever automate says (0170). */
    draftWaits: boolean("draft_waits").notNull().default(false),
    /** What Dismiss, Draft or a tone took away last, for Undo (0170). */
    draftBefore: jsonb("draft_before").$type<DraftBefore>(),
    /** When a message offering the member's free times last went out. They are offered once for a yes (0156), and again when they can't make the day. */
    eveningsOfferedAt: timestamp("evenings_offered_at", { withTimezone: true }),
    /** With the automate switch on: when the AI's draft goes out, 10 to 90 minutes after theirs. */
    draftSendAt: timestamp("draft_send_at", { withTimezone: true }),
    aiStartedAt: timestamp("ai_started_at", { withTimezone: true }),
    /** Why the AI's last draft failed, in words, or empty. */
    aiError: text("ai_error").notNull().default(""),
    flaggedReason: varchar("flagged_reason", { length: 20 }).$type<MatchFlag>(),
    /** The fact about the member the AI needs before it can answer. */
    askQuestion: text("ask_question").notNull().default(""),
    dateProposedAt: timestamp("date_proposed_at", { withTimezone: true }),
    unmatchedAt: timestamp("unmatched_at", { withTimezone: true }),
    /** Who unmatched: the member, through the dashboard, or them, seen as gone from Tinder's chat list. */
    unmatchedBy: varchar("unmatched_by", { length: 10 }).$type<"member" | "them">(),
    /** Complete reads of the chat list in a row that did not show this match. Two mean they unmatched. */
    missingReads: integer("missing_reads").notNull().default(0),
    /** What they told you, read from the chat by the AI. The member may edit or delete each one. */
    facts: jsonb("facts").$type<MatchFact[]>().notNull().default([]),
    /** The chat's messages up to this place have been read for facts and a yes to a date. */
    notesReadThrough: integer("notes_read_through").notNull().default(0),
    notesStartedAt: timestamp("notes_started_at", { withTimezone: true }),
    /** What the waiting draft is: an answer, a first message, the one follow-up on a quiet chat, or the date's confirmation. */
    draftKind: varchar("draft_kind", { length: 10 }).$type<DraftKind>().notNull().default("reply"),
    /** An opener's kind, so Date can count which kinds get replies. */
    draftOpenerStyle: varchar("draft_opener_style", { length: 20 }).$type<OpenerStyle>(),
    /** Two more drafts "Show 3" wrote. Automate never sends these; it sends `draft`. */
    draftChoices: jsonb("draft_choices").$type<string[]>().notNull().default([]),
    /**
     * The message the member dismissed the AI's draft for, or "opener" for a
     * first message. The background pass writes no new draft until a newer
     * message moves the chat on.
     */
    draftDismissedFor: varchar("draft_dismissed_for", { length: 36 }),
    /** The one follow-up on a quiet chat was drafted. There is never a second. */
    nudgedAt: timestamp("nudged_at", { withTimezone: true }),
    /** The AI read the chat as over, and the line of theirs that says so. */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedLine: text("ended_line").notNull().default(""),
    /** The member marked it as over, not the AI (0176). Empty again wherever `endedAt` is. */
    endedBy: varchar("ended_by", { length: 10 }).$type<"member">(),
    /** They said yes to the drink or coffee the member offered, and the number they sent, if any. */
    dateAcceptedAt: timestamp("date_accepted_at", { withTimezone: true }),
    dateAcceptedLine: text("date_accepted_line").notNull().default(""),
    /** The yes is the member's word, with none read in the chat, so it opens no chat in another app and offers no move (0176). */
    yesByHand: boolean("yes_by_hand").notNull().default(false),
    theirNumber: varchar("their_number", { length: 40 }).notNull().default(""),
    movedToTextAt: timestamp("moved_to_text_at", { withTimezone: true }),
    /** The chat's messages up to this place can't hold a new yes: the last date was answered for after them (0155). */
    yesAfter: integer("yes_after").notNull().default(0),
    /** The brief before a date: three lines from the chat, picked when they said yes and again on the day. */
    briefLines: jsonb("brief_lines").$type<string[]>().notNull().default([]),
    briefMadeAt: timestamp("brief_made_at", { withTimezone: true }),
    /** The date's day the brief was written again for, and why the last try failed, in words (0158). */
    briefDay: varchar("brief_day", { length: 10 }).notNull().default(""),
    briefError: text("brief_error").notNull().default(""),
    /** The date's time and place, typed by the member. The AI never sets these. */
    dateAt: timestamp("date_at", { withTimezone: true }),
    datePlace: text("date_place").notNull().default(""),
    /** The date's day the confirming draft was written for, so there is one per date (0157). */
    confirmDay: varchar("confirm_day", { length: 10 }).notNull().default(""),
    /** How the date went, in the member's word, and when they said. A new yes after it clears both (0155). */
    dateOutcome: varchar("date_outcome", { length: 10 }).$type<DateOutcome>(),
    dateOutcomeAt: timestamp("date_outcome_at", { withTimezone: true }),
    /** Dates with them before the one now that went well (0155). */
    earlierDatesWell: integer("earlier_dates_well").notNull().default(0),
    /** The event Date made in the member's Google Calendar for this date. */
    googleEventId: varchar("google_event_id", { length: 200 }).notNull().default(""),
    /** The member took this chat over: the AI writes nothing here. */
    aiOff: boolean("ai_off").notNull().default(false),
    /** The member's note to the AI about this chat only. */
    memberNote: text("member_note").notNull().default(""),
    /** Later: the lead waits on nobody until this moment, or their next message (0163). */
    laterUntil: timestamp("later_until", { withTimezone: true }),
    /** The member's star on the lead (0164). */
    starredAt: timestamp("starred_at", { withTimezone: true }),
    /** What the member calls them, and the score they gave, for the dashboard alone (0176). The phone finds the chat by `theirName`. */
    ownName: varchar("own_name", { length: 120 }).notNull().default(""),
    ownScore: integer("own_score"),
    /** The phone reported them to Facebook as a scam and unmatched (0122, part 20). */
    reportedAt: timestamp("reported_at", { withTimezone: true }),
    sample: boolean("sample").notNull().default(false),
    /** The chat the draft answers, one of the lead's in a chat app. Null is the dating app's own (0171). */
    draftChatId: varchar("draft_chat_id", { length: 36 }).references((): AnyPgColumn => dateChats.id),
    /** The dating app the lead came from, once that app was deleted here. The lead is its chat app's account's since (0171). */
    fromApp: varchar("from_app", { length: 10 }).$type<DatingApp>(),
    /**
     * Everything below came with chats outside the dating app (0172). The AI
     * suggested the move once; or they wanted it before a yes, with the line
     * that says so; or the member chose Stay on Tinder.
     */
    moveSuggestedAt: timestamp("move_suggested_at", { withTimezone: true }),
    wantsMoveAt: timestamp("wants_move_at", { withTimezone: true }),
    wantsMoveLine: text("wants_move_line").notNull().default(""),
    stayHereAt: timestamp("stay_here_at", { withTimezone: true }),
    /** Their username in each app that goes by one, as they wrote it. Their number is `theirNumber`. */
    theirUsernames: jsonb("their_usernames").$type<Partial<Record<ChatApp, string>>>().notNull().default({}),
    /** The member answered on their own phone, so the AI writes nothing in the dating app's chat until then. A chat app's own is on its chat. */
    aiQuietUntil: timestamp("ai_quiet_until", { withTimezone: true }),
    /** Their time zone, from where they said they live, and the member's own pick over it. */
    zoneSaid: varchar("zone_said", { length: 64 }).notNull().default(""),
    zonePicked: varchar("zone_picked", { length: 64 }).notNull().default(""),
    /** The draft in English when it is in another language, and why the AI wrote it. */
    draftEnglish: text("draft_english").notNull().default(""),
    draftWhy: varchar("draft_why", { length: 300 }).notNull().default(""),
    jokes: jsonb("jokes").$type<SharedJoke[]>().notNull().default([]),
    comingUp: jsonb("coming_up").$type<ComingUp[]>().notNull().default([]),
    /** What a long chat's older messages said, and how many of them it covers. */
    chatSummary: text("chat_summary").notNull().default(""),
    summaryCovers: integer("summary_covers").notNull().default(0),
    /** They suggested meeting, or can't make the day agreed, with the line that says so. */
    askedOutAt: timestamp("asked_out_at", { withTimezone: true }),
    askedOutLine: text("asked_out_line").notNull().default(""),
    otherDayAt: timestamp("other_day_at", { withTimezone: true }),
    otherDayLine: text("other_day_line").notNull().default(""),
    /** Another day was offered since they last said so, and how many times one was for this yes (0174). Read through `otherDayState`. */
    otherDayOfferedAt: timestamp("other_day_offered_at", { withTimezone: true }),
    otherDayRounds: integer("other_day_rounds").notNull().default(0),
    /** The time they picked, read off their own line, for the window where the member sets it (0174). */
    datePick: jsonb("date_pick").$type<DatePick>(),
    /** When the AI last started a message nobody asked for. There is one at most between two of theirs. */
    unaskedAt: timestamp("unasked_at", { withTimezone: true }),
    /** The date's day the one warm note before it was written for, and what was written after a date that went well. */
    warmDay: varchar("warm_day", { length: 10 }).notNull().default(""),
    afterDateAt: timestamp("after_date_at", { withTimezone: true }),
    secondDateAt: timestamp("second_date_at", { withTimezone: true }),
    /** The date's map link as the member checked it, three questions to ask in person, and what the member noted after it. */
    dateMap: text("date_map").notNull().default(""),
    briefQuestions: jsonb("brief_questions").$type<string[]>().notNull().default([]),
    dateNote: text("date_note").notNull().default(""),
    /** Catch me up's three lines, and the newest message when they were written. */
    catchUp: jsonb("catch_up").$type<string[]>().notNull().default([]),
    catchUpFor: varchar("catch_up_for", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ix_date_matches_user").on(table.userId, table.workspaceId, table.lastMessageAt.desc()),
    index("ix_date_matches_account").on(table.accountId, table.lastMessageAt.desc()),
  ]
)

/**
 * A lead's chat in one chat app, such as WhatsApp (task "features/12", part
 * 1). The dating app's own chat has no row: its messages have no chat, and its
 * unread and reading are on the match. A place in the conversation, what is
 * unread, and what the notes were read through are each one chat's own; the
 * draft, the facts, the date and the star are the lead's.
 */
export const dateChats = pgTable(
  "date_chats",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    matchId: varchar("match_id", { length: 36 })
      .notNull()
      .references((): AnyPgColumn => dateMatches.id, { onDelete: "cascade" }),
    /** The chat app's own row, for its phone, its Rules and its stop. */
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    app: varchar("app", { length: 10 }).$type<ChatApp>().notNull(),
    /** Their number with its country, such as "+14165550134", or their username. */
    address: varchar("address", { length: 80 }).notNull(),
    /** What the phone saved them as, such as "Noor (Tinder)", or empty while no contact was made. */
    contactName: varchar("contact_name", { length: 160 }).notNull().default(""),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    /** The member went back to the dating app. A message from them here after it opens the chat again. */
    leftAt: timestamp("left_at", { withTimezone: true }),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    /** They wrote, and the phone has not read it yet. */
    needsRead: boolean("needs_read").notNull().default(false),
    unreadCount: integer("unread_count").notNull().default(0),
    messagesFromThem: integer("messages_from_them").notNull().default(0),
    messagesFromUs: integer("messages_from_us").notNull().default(0),
    notesReadThrough: integer("notes_read_through").notNull().default(0),
    yesAfter: integer("yes_after").notNull().default(0),
    /** When the phone saved them as a contact (0172, with the rest below). */
    contactSavedAt: timestamp("contact_saved_at", { withTimezone: true }),
    /** When their number was first looked up here, and when it turned out not to be on the app. */
    lookedUpAt: timestamp("looked_up_at", { withTimezone: true }),
    unreachableAt: timestamp("unreachable_at", { withTimezone: true }),
    /** Their name and picture as this app shows them, for the check after the move. */
    shownName: varchar("shown_name", { length: 160 }).notNull().default(""),
    shownPhotoId: varchar("shown_photo_id", { length: 36 }),
    /** That picture is the same one as a photo of their card (`looksSame`). Null while there is nothing to hold it against. */
    shownPhotoSame: boolean("shown_photo_same"),
    /** What was shown when the member said "It's them" (0173). A different number, name or picture warns again. */
    itsThem: jsonb("its_them").$type<ShownThere>(),
    blockedAt: timestamp("blocked_at", { withTimezone: true }),
    /** The member answered on their own phone, so the AI writes nothing here until then. */
    aiQuietUntil: timestamp("ai_quiet_until", { withTimezone: true }),
    /** Our first message sits under Requests until they accept it (Instagram). */
    waitsForAccept: boolean("waits_for_accept").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_date_chats_match_app").on(table.matchId, table.app), index("ix_date_chats_account").on(table.accountId, table.lastMessageAt.desc())]
)

/** One message in a lead's conversation, theirs or ours, in the order its app shows them. */
export const dateMessages = pgTable(
  "date_messages",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    matchId: varchar("match_id", { length: 36 })
      .notNull()
      .references(() => dateMatches.id, { onDelete: "cascade" }),
    /** Its chat in a chat app. Null is the dating app's own (0171). Read through `inChat` in `store.ts`. */
    chatId: varchar("chat_id", { length: 36 }).references(() => dateChats.id, { onDelete: "cascade" }),
    direction: varchar("direction", { length: 3 }).$type<"in" | "out">().notNull(),
    sentBy: varchar("sent_by", { length: 10 }).$type<MessageSender>().notNull(),
    /** A photo, voice note, sticker, video or GIF is kept as what it was, with words saying so in `text` (0121, part 17). */
    kind: varchar("kind", { length: 10 }).$type<MessageKind>().notNull().default("text"),
    text: text("text").notNull(),
    /** The words' hash, so the same message is never sent twice. */
    hash: varchar("hash", { length: 64 }).notNull(),
    status: varchar("status", { length: 10 }).$type<MessageStatus>().notNull().default("sent"),
    /** Why it was not sent, in words. */
    error: text("error").notNull().default(""),
    proposesDate: boolean("proposes_date").notNull().default(false),
    /** It offers the member's free evenings (0156). */
    namesDay: boolean("names_day").notNull().default(false),
    /** The times it offers. An answer in short messages has all of them on the one with the mark (0174). */
    slots: jsonb("slots").$type<DateSlot[]>(),
    /** The member's × on Learned from: never an example of their voice (0159). */
    voiceDropped: boolean("voice_dropped").notNull().default(false),
    /** Its place in its own chat; larger is later. Two chats of one lead are put together by time, never by this. */
    position: integer("position").notNull(),
    /** The AI's draft as it stood when the member pressed Send. Equal to `text` means sent unchanged. */
    draftText: text("draft_text"),
    /** An opener's kind, carried from the draft it was sent from. */
    openerStyle: varchar("opener_style", { length: 20 }).$type<OpenerStyle>(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** A message with the status "later" goes to the phone at this time; `heldAt` once they wrote first, so it waits for the member (0172, with the rest below). */
    sendAt: timestamp("send_at", { withTimezone: true }),
    heldAt: timestamp("held_at", { withTimezone: true }),
    /** Messages sent together: one Send drafts, or the short messages of one answer. */
    batchId: varchar("batch_id", { length: 36 }),
    /** The draft it was sent from, for the ten seconds with Undo. Gone once it goes. */
    undo: jsonb("undo").$type<DraftBefore>(),
    /** The message in English when it is in another language, and what "What did they mean?" said. */
    english: text("english").notNull().default(""),
    meaning: text("meaning").notNull().default(""),
    /** The photo in it: theirs, opened by the phone, or one the member sends. */
    photoId: varchar("photo_id", { length: 36 }),
    takenBackAt: timestamp("taken_back_at", { withTimezone: true }),
    /** Our reaction to a message of theirs. */
    reaction: varchar("reaction", { length: 16 }).notNull().default(""),
    /** "Seen 9:16 PM", as the app said it under our message. */
    seenWords: varchar("seen_words", { length: 60 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ix_date_messages_match").on(table.matchId, table.position), index("ix_date_messages_chat").on(table.chatId, table.position).where(sql`${table.chatId} is not null`)]
)

/**
 * An unknown sender in a chat app who may be a lead (part 14 of
 * "features/12"). Kept only while a lead was given that app's number and has
 * not written. Not a lead deletes the name and the words; the scrambled mark
 * stays, so that sender is never asked about again.
 */
export const dateStrangers = pgTable(
  "date_strangers",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    senderMark: varchar("sender_mark", { length: 64 }).notNull(),
    sender: varchar("sender", { length: 160 }).notNull().default(""),
    words: text("words").notNull().default(""),
    notALeadAt: timestamp("not_a_lead_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_date_strangers_sender").on(table.accountId, table.senderMark), index("ix_date_strangers_member").on(table.userId, table.workspaceId)]
)

/**
 * Somebody the member had Date forget (part 61 of "features/12"): their name
 * scrambled with the server's key and their picture's fingerprint, so the next
 * read of the app's chat list does not bring them back. Nothing here is readable.
 */
export const dateForgotten = pgTable(
  "date_forgotten",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    app: varchar("app", { length: 10 }).$type<AnyApp>().notNull(),
    nameMark: varchar("name_mark", { length: 64 }).notNull(),
    pictureMark: varchar("picture_mark", { length: 16 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ix_date_forgotten_member").on(table.userId, table.workspaceId, table.nameMark)]
)

/** The member's own profile on the app as last read, and the AI's suggestions for it. One per app. */
export const dateOwnProfiles = pgTable("date_own_profile", {
  accountId: varchar("account_id", { length: 36 })
    .primaryKey()
    .references(() => dateAccounts.id, { onDelete: "cascade" }),
  phoneId: varchar("phone_id", { length: 36 })
    .notNull()
    .references(() => datePhones.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  workspaceId: varchar("workspace_id", { length: 36 })
    .notNull()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull().default(""),
  photoIds: jsonb("photo_ids").$type<string[]>().notNull().default([]),
  bio: text("bio").notNull().default(""),
  sections: jsonb("sections").$type<ProfileSection[]>().notNull().default([]),
  texts: jsonb("texts").$type<string[]>().notNull().default([]),
  readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  review: jsonb("review").$type<OwnProfileReview | null>(),
  reviewMadeAt: timestamp("review_made_at", { withTimezone: true }),
  aiStartedAt: timestamp("ai_started_at", { withTimezone: true }),
  aiError: text("ai_error").notNull().default(""),
  /** What the last Apply replaced, for Undo. Cleared once Undo has put it back. */
  before: jsonb("before").$type<OwnProfileChange | null>(),
  /** When each change was last applied by the phone, by `changeKey`, as ISO times. */
  appliedAt: jsonb("applied_at").$type<Record<string, string>>().notNull().default({}),
})

/**
 * The first-photo test, one row per week: each of the member's top 3 photos
 * is put first for a week, and the likes and matches of that week are
 * counted. The rows of one test share `testId`. `drizzle/0111_date_photo_tests.sql`.
 */
export const datePhotoTests = pgTable(
  "date_photo_tests",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    testId: varchar("test_id", { length: 36 }).notNull(),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** 1, 2 or 3: the photo's place in the order when the test started, and the week it is first. */
    place: integer("place").notNull(),
    photoId: varchar("photo_id", { length: 36 }).notNull(),
    /** The whole order when the test started, as picture ids. The same on every row of one test. */
    originalOrder: jsonb("original_order").$type<string[]>().notNull().default([]),
    /** The phone read the photo back first, and its week began. */
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    likes: integer("likes").notNull().default(0),
    matches: integer("matches").notNull().default(0),
    /** The week with the most matches per 100 likes, put first when the test ends. */
    winner: boolean("winner").notNull().default(false),
    /** The phone read the winner back first. Only on the winner's row. */
    putFirstAt: timestamp("put_first_at", { withTimezone: true }),
    /** The member stopped the test. Set on every row of the test. */
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    /** After a stop, the phone read the original order back. Set on every row of the test. */
    restoredAt: timestamp("restored_at", { withTimezone: true }),
    /** When the phone was last asked to move a photo for this row, so a failed move is tried again an hour later, not every pass. */
    askedAt: timestamp("asked_at", { withTimezone: true }),
    /** Why the last move could not be put on the phone's list, in words, or empty. */
    moveError: text("move_error").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ix_date_photo_tests_account").on(table.accountId, table.createdAt.desc()),
    uniqueIndex("ux_date_photo_tests_week").on(table.testId, table.place),
  ]
)

/**
 * The job list: one Tinder walk for one phone. The dashboard and the AI ask
 * for walks here and nowhere else, and a phone runs one walk at a time.
 * `leaseUntil` is how long the process running it may keep it; a walk past
 * its lease was dropped by a restart and is marked stopped part-way.
 */
export const dateWalks = pgTable(
  "date_walks",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    phoneId: varchar("phone_id", { length: 36 })
      .notNull()
      .references(() => datePhones.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 30 }).$type<WalkKind>().notNull(),
    input: jsonb("input").$type<Record<string, unknown>>().notNull().default({}),
    status: varchar("status", { length: 20 }).$type<WalkStatus>().notNull().default("waiting"),
    result: jsonb("result").$type<Record<string, unknown> | null>(),
    error: text("error").notNull().default(""),
    askedBy: varchar("asked_by", { length: 10 }).$type<"member" | "ai">().notNull(),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [index("ix_date_walks_phone").on(table.phoneId, table.status, table.createdAt)]
)
