import { z } from "zod"

import { call, type CommandTarget } from "@/server/browser/command"
import type { PhoneAppNetwork } from "@/lib/social/networks"

/**
 * The steps the rack takes in the Instagram and TikTok apps, and in the
 * Reddit app's messages, each answer checked against its shape here so a
 * changed answer fails with a sentence rather than three layers later.
 *
 * The routine names are the network's own (`instagram/post`,
 * `tiktok/post`), the same steps in two apps, so one shape serves both. The
 * rack's side is `rack/promo_rack.py`, and every name is on
 * `PHONE_APP_ROUTINES` in `src/lib/phones/options.ts`.
 */

/** A check, a reading or a profile change: the app opened, a few screens, back home. */
const READ_TIMEOUT_MS = 5 * 60_000

/**
 * The health visit reads the profile, the Account status page, and the
 * numbers of up to a dozen posts, each opened by its link: about four
 * minutes. The health job's claim lasts 25 minutes (`jobs.ts`), so a reading
 * still running is never handed out a second time.
 */
const HEALTH_TIMEOUT_MS = 6 * 60_000

/**
 * A post is the file downloaded and put in the gallery, the app's own share
 * screen, the caption typed at a person's pace, the upload, and a little feed
 * afterwards. The same allowance as a Reddit comment's visit.
 */
const POST_TIMEOUT_MS = 930_000

/**
 * A carousel is up to 20 files put in the gallery, or saved one by one
 * through Safari on an iPhone, then each picked in the app's picker: 18
 * minutes. The post job's claim lasts 25 (`jobs.ts`), and the phone may wait a
 * few minutes behind its other actions, so this stays well under it.
 */
const CAROUSEL_TIMEOUT_MS = 18 * 60_000

/** A reply: the conversation or the comment found, the words typed, Send pressed once, a little feed. */
const REPLY_TIMEOUT_MS = 10 * 60_000

const handle = z.string().nullable()

const quickStateShape = z.object({
  /** False when the app could not be read, which is never written down as signed out. */
  checked: z.boolean(),
  handle,
})

const count = z.number().int().min(0).nullable().default(null)

const appHealthShape = z.object({
  handle,
  followers: count,
  following: count,
  posts: count,
  /**
   * What the app's Account status page says about being shown to people who
   * do not follow the account. `read` false when the page could not be
   * reached, which is never taken as "not shadowbanned".
   */
  shadowban: z.object({ read: z.boolean(), hidden: z.boolean(), words: z.string().default("") }),
  /** The numbers of each post asked about, by its link. */
  numbers: z
    .array(z.object({ url: z.string(), views: count, likes: count, comments: count }))
    .default([]),
  /** The app's inbox showed something unread, which a missed notification would leave waiting. */
  inboxWaiting: z.boolean().default(false),
})


const profileShape = z.object({
  /** The fields the app took, by name. */
  applied: z.array(z.enum(["displayName", "bio", "link", "picture"])),
  /** The bio read back off the profile afterwards, to prove it took. Null when unread. */
  bioAfter: z.string().nullable().default(null),
})

const postShape = z.object({
  /** The post's link, read off the app after posting, or "" when the app would not give it. */
  postUrl: z.string(),
})

const line = z.object({ from: z.string(), text: z.string(), mine: z.boolean() })

const inboxShape = z.object({
  conversations: z.array(z.object({ thread: z.string(), lines: z.array(line) })).default([]),
  comments: z.array(z.object({ thread: z.string(), author: z.string(), text: z.string() })).default([]),
})

export type AppInboxReading = z.infer<typeof inboxShape>

const replyShape = z.object({ sent: z.boolean() })

/** Who the app is signed in as, read after every job; an app that cannot be read says "not checked". */
export function appQuickState(target: CommandTarget, network: PhoneAppNetwork) {
  return call(target, `${network}/quick_state`, {}, quickStateShape, READ_TIMEOUT_MS)
}

/**
 * The daily reading: the profile's figures, the Account status page, and the
 * numbers of the posts named, opened by their links.
 */
export function appHealth(target: CommandTarget, network: PhoneAppNetwork, args: { postUrls: string[] }) {
  return call(target, `${network}/health`, { ...args }, appHealthShape, HEALTH_TIMEOUT_MS)
}

const readAccountShape = z.object({
  handle: z.string(),
  followers: count,
  following: count,
  posts: count,
  /** TikTok says there is no such account. */
  missing: z.boolean(),
  numbers: z.array(z.object({ url: z.string(), views: count, likes: count, comments: count })).default([]),
})

export type TiktokAccountReading = z.infer<typeof readAccountShape>

/**
 * TikTok Account Tracker's read on a phone, when TikTok refuses the server
 * (`workspace/docs/tiktok-account-tracker.md`): another account's figures,
 * and the numbers of its videos named, each opened by its link.
 */
export function tiktokReadAccount(target: CommandTarget, args: { handle: string; postUrls: string[] }) {
  return call(target, "tiktok/read_account", { ...args }, readAccountShape, HEALTH_TIMEOUT_MS)
}

/** Changes the fields given in the app's Edit profile. Only ever after a person pressed Apply. */
export function appProfile(
  target: CommandTarget,
  network: PhoneAppNetwork,
  args: { displayName: string | null; bio: string | null; link: string | null; pictureUrl: string | null }
) {
  return call(target, `${network}/profile`, { ...args }, profileShape, READ_TIMEOUT_MS)
}

/** Posts one photo or video with its caption. Only ever after a person pressed Post. */
export function appPost(
  target: CommandTarget,
  network: PhoneAppNetwork,
  args: { mediaUrl: string; mediaKind: "photo" | "video"; caption: string; mediaFromSafari?: true }
) {
  return call(target, `${network}/post`, { ...args }, postShape, POST_TIMEOUT_MS)
}

/**
 * Posts several pictures as one post with its caption (Video's task
 * promo/01, part 40): an Instagram carousel or a TikTok photo post, the
 * pictures in the order given. Only ever after a person pressed Post.
 */
export function appCarousel(
  target: CommandTarget,
  network: PhoneAppNetwork,
  args: { mediaUrls: string[]; caption: string; mediaFromSafari?: true }
) {
  return call(target, `${network}/post_carousel`, { ...args }, postShape, CAROUSEL_TIMEOUT_MS)
}

/**
 * A Threads post of words only, or a thread of several, each a reply to the
 * one before (Features task Part 10). Only ever after a person pressed Post.
 */
export function appWordsPost(target: CommandTarget, network: PhoneAppNetwork, args: { caption: string }) {
  return call(target, `${network}/post_text`, { ...args }, postShape, POST_TIMEOUT_MS)
}

export function appThreadPost(target: CommandTarget, network: PhoneAppNetwork, args: { posts: string[] }) {
  return call(target, `${network}/post_thread`, { ...args }, postShape, CAROUSEL_TIMEOUT_MS)
}

/**
 * Posts one picture or video as an Instagram Story (part 8 of
 * `workspace/tasks/New features/new-features-18-nov.md`). No caption: a Story
 * has none. Only ever after a person pressed Post.
 */
export function appStory(target: CommandTarget, args: { mediaUrl: string }) {
  return call(target, "instagram/post_story", { ...args }, postShape, POST_TIMEOUT_MS)
}

const warmUpShape = z.object({ liked: z.number().int().min(0).default(0) })

/**
 * A warming account's day in the app (Bans task, part 19): the feed scrolled
 * for a few minutes and `likes` posts liked, at a person's pace. Nothing is
 * posted, commented or followed.
 */
export function appWarmUp(target: CommandTarget, network: PhoneAppNetwork, args: { likes: number }) {
  return call(target, `${network}/warm_up`, { ...args }, warmUpShape, READ_TIMEOUT_MS)
}

/**
 * Reads what arrived: the conversations and, on Instagram and TikTok, the
 * comments under the account's own posts. `via` "notification" taps the
 * app's newest notification first, the way a person answers the buzz.
 * `handle` is the account's own name, so its caption is not read as a
 * comment.
 */
export function appInbox(
  target: CommandTarget,
  network: PhoneAppNetwork | "reddit" | "x" | "linkedin" | "youtube",
  args: { kind: "message" | "comment"; via: "notification" | "inbox"; handle: string }
) {
  return call(target, `${network}/inbox`, { ...args }, inboxShape, READ_TIMEOUT_MS)
}

/**
 * Answers one conversation or one comment. Only ever after a person pressed
 * Send. `quote` is the line being answered, so the phone finds the right one.
 */
export function appReply(
  target: CommandTarget,
  network: PhoneAppNetwork | "reddit" | "x" | "linkedin" | "youtube",
  args: { kind: "message" | "comment"; thread: string; author: string; quote: string; text: string }
) {
  // Reddit's, X's and LinkedIn's own steps already answer under a post, so their message answer has its own name.
  const routine = network === "reddit" || network === "x" || network === "linkedin" ? `${network}/reply_message` : `${network}/reply`
  return call(target, routine, { ...args }, replyShape, REPLY_TIMEOUT_MS)
}
