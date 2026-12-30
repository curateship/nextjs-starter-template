import type { TrackerFace, TrackerStanding } from "@/lib/city-tracker/tracker-fields"

/** What waits for an admin on the Needs you tab (task city-tracker/01, Part 1), most pressing first. Browser-safe. */

export const TRACKER_NEED_KINDS = ["report", "late", "disagree", "tip"] as const
export type TrackerNeedKind = (typeof TRACKER_NEED_KINDS)[number]

export type TrackerNeed = {
  kind: TrackerNeedKind
  /** What `?open=` holds: the tip for a tip, and the place for the rest. */
  id: string
  name: string
  /** What the small picture is drawn from. */
  face: TrackerFace
  /** The line under the name: why it is here. */
  why: string
  waitingSince: Date
}

/** In the order of `TRACKER_NEED_KINDS`, and inside each whoever has waited longest first. */
export function byTrackerUrgency(a: TrackerNeed, b: TrackerNeed): number {
  return (
    TRACKER_NEED_KINDS.indexOf(a.kind) - TRACKER_NEED_KINDS.indexOf(b.kind) ||
    a.waitingSince.getTime() - b.waitingSince.getTime() ||
    a.id.localeCompare(b.id)
  )
}

/** One row for each place, however many reasons it has: the most pressing one decides where, and it says them all. */
export function oneRowEach(needs: TrackerNeed[]): TrackerNeed[] {
  const rows = new Map<string, TrackerNeed>()
  for (const need of [...needs].sort(byTrackerUrgency)) {
    const held = rows.get(need.id)
    rows.set(need.id, held ? { ...held, why: `${held.why}. ${need.why}` } : need)
  }
  return [...rows.values()]
}

/** Which way a place and its listing disagree (Part 3), or null when they don't. */
export function listingDisagreement(
  place: Pick<TrackerStanding, "status">,
  listing: { status: string } | null
): "listing-open" | "listing-closed" | null {
  if (place.status === "closed" && listing?.status === "published") return "listing-open"
  return place.status === "open" && listing?.status === "closed" ? "listing-closed" : null
}

export const DISAGREEMENT_WORDS = {
  "listing-open": "Marked closed, and its listing is still published",
  "listing-closed": "Marked open, and its listing is closed",
} as const
