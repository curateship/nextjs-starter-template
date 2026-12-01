import type { TextSocial } from "@/lib/viral/socials"

/**
 * The words each network uses for a saved post's numbers, for Vault ideas
 * saved from X, Reddit and LinkedIn before Research read Instagram alone
 * (`workspace/docs/ig-research.md`). Reddit calls likes upvotes and replies
 * comments; LinkedIn calls likes reactions. Reddit shows no views and no
 * reposts.
 */
type Figure = "views" | "likes" | "replies" | "reposts"

const WORDS: Record<TextSocial, Record<Figure, string | null>> = {
  x: { views: "Views", likes: "Likes", replies: "Replies", reposts: "Reposts" },
  reddit: { views: null, likes: "Upvotes", replies: "Comments", reposts: null },
  linkedin: { views: null, likes: "Reactions", replies: "Comments", reposts: "Reposts" },
}

/** What a figure is called on a network, or null when that network never shows it. */
export function figureName(social: TextSocial, figure: Figure): string | null {
  return WORDS[social][figure]
}
