import { z } from "zod"

import { call, type CommandTarget } from "@/server/browser/command"

/**
 * The typed calls to IG Research's Instagram routines
 * (`docker/browser/routines/instagram.py`), each answer checked against its
 * shape before anything reads it. They run in a reading account's browser
 * only: a profile signed in to a throwaway Instagram account that never posts
 * (`workspace/docs/ig-research.md`).
 *
 * Every read answers how many posts it put in front of the account
 * (`viewed`), because Instagram limits how much one account may look at in a
 * day, and `limited` when Instagram said to wait.
 */

/** A page load then one data read; the launcher allows 90 seconds. */
const READ_TIMEOUT_MS = 120_000

const stateShape = z.object({
  /** False when the page was not on Instagram, so nothing can be said either way. */
  checked: z.boolean(),
  handle: z.string().nullable(),
  /** A challenge, a suspended account, or "please wait a few minutes". */
  blocked: z.boolean(),
  reason: z.string(),
})

export type IgState = z.infer<typeof stateShape>

const findShape = z.object({
  code: z.string().regex(/^[A-Za-z0-9_-]{5,20}$/),
  kind: z.enum(["reel", "carousel"]),
  position: z.number().int(),
  caption: z.string(),
  handle: z.string(),
  name: z.string(),
  followers: z.number().int().nullable(),
  plays: z.number().int().nullable(),
  likes: z.number().int().nullable(),
  comments: z.number().int().nullable(),
  postedSeconds: z.number().int().nullable(),
  durationSeconds: z.number().int(),
  thumbnail: z.string().nullable(),
  slides: z.array(z.string()),
  soundId: z.string().nullable(),
  soundName: z.string().nullable(),
  soundArtist: z.string().nullable(),
  soundOriginal: z.boolean(),
})

export type IgFind = z.infer<typeof findShape>

const searchShape = z.object({
  finds: z.array(findShape),
  viewed: z.number().int(),
  limited: z.boolean(),
  /** A creator Instagram has no account for. */
  missing: z.boolean(),
})

export type IgSearchAnswer = z.infer<typeof searchShape>

const commentShape = z.object({
  id: z.string(),
  handle: z.string(),
  text: z.string(),
  likes: z.number().int(),
  postedSeconds: z.number().int().nullable(),
})

const commentsShape = z.object({
  comments: z.array(commentShape),
  /** The poster switched comments off. */
  off: z.boolean(),
  viewed: z.number().int(),
  limited: z.boolean(),
})

export type IgCommentsAnswer = z.infer<typeof commentsShape>

/** Who the reading account is signed in as, and whether Instagram is in the way. Never moves the page. */
export function igQuickState(target: CommandTarget) {
  return call(target, "instagram/quick_state", {}, stateShape)
}

/** One keyword's posts: a word, a hashtag's top posts, or a creator's newest. */
export function igSearch(target: CommandTarget, args: { kind: "word" | "hashtag" | "creator"; value: string; max: number }) {
  return call(target, "instagram/search", { ...args }, searchShape, READ_TIMEOUT_MS)
}

/** One post's most-liked comments. */
export function igComments(target: CommandTarget, args: { code: string; max: number }) {
  return call(target, "instagram/comments", { ...args }, commentsShape, READ_TIMEOUT_MS)
}

/** A first read pages through about nine pages of posts, each its own data read. */
const ACCOUNT_TIMEOUT_MS = 240_000

const accountPostShape = z.object({
  code: z.string().regex(/^[A-Za-z0-9_-]{5,20}$/),
  kind: z.enum(["reel", "carousel", "photo"]),
  caption: z.string(),
  plays: z.number().int().nullable(),
  likes: z.number().int().nullable(),
  comments: z.number().int().nullable(),
  postedSeconds: z.number().int().nullable(),
  durationSeconds: z.number().int(),
  thumbnail: z.string().nullable(),
  slides: z.array(z.string()),
  pinned: z.boolean(),
  paid: z.boolean(),
  sponsors: z.array(z.string()),
  coauthors: z.array(z.string()),
  soundId: z.string().nullable(),
  soundName: z.string().nullable(),
  soundArtist: z.string().nullable(),
  soundOriginal: z.boolean(),
})

export type IgAccountPost = z.infer<typeof accountPostShape>

const accountProfileShape = z.object({
  userPk: z.string().nullable(),
  handle: z.string(),
  name: z.string(),
  bio: z.string(),
  link: z.string(),
  category: z.string(),
  avatar: z.string().nullable(),
  followers: z.number().int().nullable(),
  following: z.number().int().nullable(),
  mediaCount: z.number().int().nullable(),
  private: z.boolean(),
})

export type IgAccountProfile = z.infer<typeof accountProfileShape>

const accountShape = z.object({
  profile: accountProfileShape.nullable(),
  posts: z.array(accountPostShape),
  /** Instagram's key for the next page, where a later read of older posts starts. */
  cursor: z.string().nullable(),
  more: z.boolean(),
  viewed: z.number().int(),
  limited: z.boolean(),
  /** Instagram has no account at that handle. */
  missing: z.boolean(),
  /** Private, and not followed by the reading account. */
  private: z.boolean(),
})

export type IgAccountAnswer = z.infer<typeof accountShape>

/**
 * One account for IG Account Tracker (`workspace/docs/ig-account-tracker.md`):
 * its profile when asked, then its posts, the newest down to `max` (stopping
 * at a known post once `min` are in), or older ones from a saved page key.
 */
export function igAccount(
  target: CommandTarget,
  args: { handle: string; userPk: string | null; withProfile: boolean; mode: "newest" | "older"; max: number; min: number; known: string[]; cursor: string | null }
) {
  return call(target, "instagram/account", { ...args }, accountShape, ACCOUNT_TIMEOUT_MS)
}
