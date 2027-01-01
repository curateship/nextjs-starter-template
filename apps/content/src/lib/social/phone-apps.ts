import { handleWords, NETWORK_NAMES, type PhoneAppNetwork } from "./networks"

/**
 * Instagram and TikTok, the two networks that run on phones only (phone farm
 * file 06), and the direct messages every phone account reads, Reddit's
 * included. The fixed lists and limits both halves of the app need: the
 * server checks against them, and the screens draw the same numbers.
 *
 * Nothing posts, replies or changes a profile by itself. Each is a job a
 * person pressed for, tried once and never again.
 */

/**
 * A post's photo or video, read off the media library file's own type, or a
 * carousel: several pictures in one Instagram post, one TikTok photo post or
 * one Threads post (Video's task promo/01, part 40). On Threads a post may
 * also be words only (`text`) or a thread of several posts, each a reply to
 * the one before (`thread`; Features task Part 10).
 */
export type PhoneAppMediaKind = "photo" | "video" | "carousel" | "text" | "thread"

/** The kinds made of words alone, Threads' only. */
export const WORDS_ONLY_KINDS: readonly PhoneAppMediaKind[] = ["text", "thread"]

/** How many posts a thread from the phones holds. */
export const THREAD_POSTS = { min: 2, max: 10 } as const

/**
 * The most characters a whole thread holds. The phone types every key at a
 * person's pace (about 3.5 minutes of waits between keys for this much), and
 * each key is its own command to the phone, which can take as long again.
 * This keeps the step inside its 18 minutes even on a slow phone.
 */
export const THREAD_TOTAL_MAX = 1_500

/** What Write with AI is asked to write: the post's file kind, words only, or a thread. */
export type CaptionKind = "photo" | "video" | "text" | "thread"

/** The posts of a drafted thread, which the AI writes with a line of three dashes between each. */
export function splitThread(text: string): string[] {
  return text
    .split(/^\s*-{3,}\s*$/m)
    .map((post) => post.trim())
    .filter(Boolean)
    .slice(0, THREAD_POSTS.max)
}

/**
 * How many pictures a carousel from the phones holds. Instagram takes up to
 * 20 in one post; TikTok takes more, and 20 is kept for both so one list fits
 * either.
 */
export const CAROUSEL_SLIDES = { min: 2, max: 20 } as const

/** Where a post Promo sent has got to. */
export type PhoneAppPostStatus = "waiting" | "posted" | "failed"

/** Where a profile change has got to. */
export type ProfileEditStatus = "waiting" | "done" | "failed"

/**
 * Something somebody wrote to a phone account: a direct message, or a
 * comment under one of its own posts.
 */
export type InboxKind = "message" | "comment"

/**
 * Where a message or a comment stands. `open` waits for a person; `sending`
 * has a reply on its way; `answered` and `skipped` are done with. A failed
 * reply goes back to `open` with its reason, and is never sent again by
 * itself.
 */
export type InboxStatus = "open" | "sending" | "answered" | "skipped"

/** One line of a conversation as the phone read it, oldest first. */
export type InboxLine = {
  /** Who wrote it, as the app showed the name; empty for the account itself. */
  from: string
  text: string
  /** True when the account itself wrote it. */
  mine: boolean
}

/**
 * The longest a caption may be. Instagram cuts a caption at 2,200
 * characters; TikTok allows 4,000; a Threads post is 500.
 */
export const CAPTION_MAX: Record<PhoneAppNetwork, number> = {
  instagram: 2_200,
  tiktok: 4_000,
  threads: 500,
}

/** Instagram refuses a caption with more than 30 hashtags. TikTok sets no number. Threads takes one topic tag. */
export const HASHTAG_MAX: Record<PhoneAppNetwork, number | null> = {
  instagram: 30,
  tiktok: null,
  threads: 1,
}

/** The profile's bio: 150 characters on Instagram and Threads, 80 on TikTok. */
export const BIO_MAX: Record<PhoneAppNetwork, number> = {
  instagram: 150,
  tiktok: 80,
  threads: 150,
}

/** The name shown above the bio: 30 characters on both. */
export const DISPLAY_NAME_MAX = 30

/** A link on the profile. */
export const LINK_MAX = 300

/**
 * A reply under a comment. TikTok cuts a comment at 150 characters;
 * Instagram at 2,200.
 */
const COMMENT_REPLY_MAX: Record<PhoneAppNetwork, number> = {
  instagram: 2_200,
  tiktok: 150,
  threads: 500,
}

/** A reply to a direct message, on any of the three. */
const MESSAGE_REPLY_MAX = 1_000

/** The most an answer may be: a message's, or a comment's on its network. */
export function replyMax(kind: InboxKind, platform: string): number {
  if (kind === "message") return MESSAGE_REPLY_MAX
  return platform === "instagram" || platform === "tiktok" ? COMMENT_REPLY_MAX[platform] : MESSAGE_REPLY_MAX
}

/** What the post is about, as Tyler tells the AI before Draft. */
export const ABOUT_MAX = 1_000

/**
 * A profile is not changed in the account's first day after it signed in on
 * the phone: a new sign-in followed at once by a new name, bio and picture is
 * what a taken-over account looks like, and it can bring on a "confirm it's
 * you" check.
 */
export const PROFILE_EDIT_WAIT_HOURS = 24

/** How many lines of a conversation are kept and shown, newest last. */
export const INBOX_LINES_KEPT = 20

/**
 * How many of an account's newest posts the daily health visit reads the
 * numbers of. Older posts keep their last numbers.
 */
export const POST_NUMBERS_PER_VISIT = 12

/** Hashtags in a caption, as the app counts them: a # and the word after it. */
export function hashtagCount(caption: string): number {
  return caption.match(/(^|\s)#[\p{L}\p{N}_]+/gu)?.length ?? 0
}

/**
 * Why a caption cannot go, in words, or null when it can. Said when Post is
 * pressed and again on the server.
 */
export function captionProblem(network: PhoneAppNetwork, caption: string): string | null {
  if (caption.length > CAPTION_MAX[network]) {
    return `The caption is ${caption.length.toLocaleString("en-US")} characters, and ${NETWORK_NAMES[network]} allows ${CAPTION_MAX[network].toLocaleString("en-US")}. Shorten it first.`
  }
  const most = HASHTAG_MAX[network]
  const tags = hashtagCount(caption)
  if (most !== null && tags > most) {
    return most === 1
      ? `The caption has ${tags} hashtags, and ${NETWORK_NAMES[network]} takes one topic tag. Take the others out first.`
      : `The caption has ${tags} hashtags, and ${NETWORK_NAMES[network]} allows ${most}. Take some out first.`
  }
  return null
}

/**
 * What stops a thread of posts going out, or null (Features task Part 10):
 * 2 to 10 posts, none empty, each within the network's length, and one topic
 * tag in the whole thread.
 */
export function threadProblem(network: PhoneAppNetwork, posts: string[]): string | null {
  if (posts.length < THREAD_POSTS.min || posts.length > THREAD_POSTS.max) {
    return `A thread holds ${THREAD_POSTS.min} to ${THREAD_POSTS.max} posts. This one has ${posts.length}.`
  }
  const empty = posts.findIndex((post) => !post.trim())
  if (empty >= 0) return `Post ${empty + 1} of the thread is empty. Write it or take it out.`
  const long = posts.findIndex((post) => post.length > CAPTION_MAX[network])
  if (long >= 0) {
    return `Post ${long + 1} of the thread is ${posts[long].length.toLocaleString("en-US")} characters, and ${NETWORK_NAMES[network]} allows ${CAPTION_MAX[network].toLocaleString("en-US")}. Shorten it first.`
  }
  const total = posts.reduce((sum, post) => sum + post.length, 0)
  if (total > THREAD_TOTAL_MAX) {
    return `The thread is ${total.toLocaleString("en-US")} characters in all, and a phone types at most ${THREAD_TOTAL_MAX.toLocaleString("en-US")} in one thread. Shorten it or split it in two.`
  }
  const tags = posts.reduce((sum, post) => sum + hashtagCount(post), 0)
  const most = HASHTAG_MAX[network]
  if (most !== null && tags > most) return `The thread has ${tags} hashtags, and ${NETWORK_NAMES[network]} takes one topic tag. Take the others out first.`
  return null
}

export const INBOX_STATUS_WORDS: Record<InboxStatus, string> = {
  open: "Waiting for you",
  sending: "Reply on its way",
  answered: "Answered",
  skipped: "Skipped",
}

export const POST_STATUS_WORDS: Record<PhoneAppPostStatus, string> = {
  waiting: "On its way",
  posted: "Posted",
  failed: "Failed",
}

/** A count as people write it: 1,234, 12.3K or 1.2M. Null is one nobody has. */
export function countWords(value: number | null): string {
  if (value === null) return "None"
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
  if (value >= 10_000) return `${(value / 1_000).toFixed(value >= 100_000 ? 0 : 1).replace(/\.0$/, "")}K`
  return value.toLocaleString("en-US")
}

/** An Instagram or TikTok account's name as the module shows it, @name, or that it has none yet. */
export function appAccountName(network: PhoneAppNetwork, handle: string): string {
  return handle ? handleWords(network, handle) : "An account not signed in"
}
