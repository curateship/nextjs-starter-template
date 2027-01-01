import type { XFindView } from "@/lib/api/social/x"
import { X_REACH_WORDS, type XReach } from "@/lib/social/x/options"
import { shortCount } from "@/lib/social/x/wording"

/**
 * The few words the X screens share: names, counts and states as they read
 * on screen. Kept apart from the components so each screen file holds
 * components only.
 */

/** An account's name as X writes it, or what to do when it has none yet. */
export function xAccountName(handle: string): string {
  return handle ? `@${handle}` : "Not signed in yet"
}

/** "1.2K followers", or nothing before the first reading. */
export function xFollowersText(followers: number | null): string | null {
  return followers === null ? null : `${shortCount(followers)} ${followers === 1 ? "follower" : "followers"}`
}

/** The person who posted it, as X writes them. */
export function authorWords(find: Pick<XFindView, "author">): string {
  return find.author.name ? `${find.author.name} @${find.author.handle}` : `@${find.author.handle}`
}

/** "1,204", or "?" while a figure has never been read. */
export function figure(value: number | null): string {
  return value === null ? "?" : value.toLocaleString("en-US")
}

/** The word for a count: "view" for exactly 1, "views" for anything else, unread included. */
export function countWord(value: number | null, one: string, many: string): string {
  return value === 1 ? one : many
}

/** "1 view", "1,204 views", "? views" while it has never been read. */
export function counted(value: number | null, one: string, many: string): string {
  return `${figure(value)} ${countWord(value, one, many)}`
}

/** "Posts at 14:00", with the day when it is not today. */
export function postsAtText(at: Date | string): string {
  const date = new Date(at)
  const today = new Date().toDateString() === date.toDateString()
  const time = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
  return today ? `Posts at ${time}` : `Posts ${date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} at ${time}`
}

/** What the daily look found, in a few words, and that it is a guess. */
export function xReachWords(reach: XReach | ""): string {
  return reach ? X_REACH_WORDS[reach] : "Not looked at yet"
}

/** The tooltip on the reach words: hidden and folded are Promo's guess, because X never says. */
export const X_REACH_HINT = "Content's best guess from its daily look for the account's latest reply, by search and under its post. X never says."

/** An X post has no title, so its first words name it. */
export function xPostTitle(post: { text: string; author: { handle: string } }): string {
  const words = post.text.replace(/\s+/g, " ").trim()
  if (!words) return `A post by @${post.author.handle}`
  return words.length > 140 ? `${words.slice(0, 140).trimEnd()}…` : words
}
