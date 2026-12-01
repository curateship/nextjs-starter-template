/**
 * The shapes Write a post for Promo shares between the server and the
 * screens (`workspace/docs/promo-connection.md`). Promo reading X, LinkedIn
 * and Reddit for Research went on 30 Nov 2026, when Research read Instagram
 * alone (`workspace/docs/ig-research.md`).
 */

/**
 * The networks Write a post for Promo writes for, Tyler's four picks. A
 * Threads post is written for Copy only, because Promo has no Threads.
 */
export const PROMO_POST_NETWORKS = ["x", "threads", "linkedin", "reddit"] as const
export type PromoPostNetwork = (typeof PROMO_POST_NETWORKS)[number]

export const PROMO_POST_NETWORK_NAMES: Record<PromoPostNetwork, string> = {
  x: "X",
  threads: "Threads",
  linkedin: "LinkedIn",
  reddit: "Reddit",
}

/** Whether a post for that network can go to Promo, or is for Copy only. */
export function sendsToPromo(network: PromoPostNetwork): network is Exclude<PromoPostNetwork, "threads"> {
  return network !== "threads"
}

/** The most characters each network takes in one piece, as Promo checks them. */
export const PROMO_POST_LIMITS: Record<PromoPostNetwork, number> = {
  x: 280,
  threads: 500,
  linkedin: 3_000,
  reddit: 10_000,
}

/** A Reddit title stops at 300 characters. */
export const REDDIT_TITLE_LIMIT = 300

/** The most pieces an X thread is written in. */
export const X_THREAD_MAX = 8

export type PromoSendStatus = "written" | "sent" | "failed"

/** A post written for Promo from a vault idea. */
export type PromoPostSend = {
  id: string
  network: PromoPostNetwork
  title: string
  pieces: string[]
  status: PromoSendStatus
  promoProjectId: string | null
  /** Where the draft opens in Promo, only on the Promo address saved in Settings. */
  draftUrl: string | null
  error: string
  createdAt: string
  sentAt: string | null
}

/** Your own post of a vault idea, as Promo reported it. */
export type VaultPost = {
  id: string
  network: string
  url: string
  views: number | null
  likes: number | null
  comments: number | null
  postedAt: string | null
  figuresAt: string
}
