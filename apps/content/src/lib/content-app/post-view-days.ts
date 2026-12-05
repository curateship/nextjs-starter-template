import type { PhoneAppNetwork } from "@/lib/social/networks"

/**
 * A post's views, one reading a day (`workspace/docs/post-views-over-time.md`).
 * Only the networks whose own posts have their views read keep them.
 */
export type ViewDayNetwork = "youtube" | "x" | PhoneAppNetwork

/** One day's views, the day written "2026-12-04" in UTC. */
export type ViewDay = { day: string; views: number }
