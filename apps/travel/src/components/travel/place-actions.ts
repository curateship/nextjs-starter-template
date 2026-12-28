import { addGoAgain, addSavedPlace, type LandsOn } from "@/lib/api/travel/saved-places"
import type { PlaceRow } from "@/lib/travel/trips-lists"

/**
 * How a place in Places goes on a trip, or null when it can't (Travel polish
 * 7, part 23): any saved place out of the Bin, and a place from a trip once a
 * visit is ticked Would go again. The right panel's foot and the row's
 * right-click menu both ask it, so they never differ.
 */
export function adderOf(row: PlaceRow): ((tripId: string, on: LandsOn) => Promise<{ id: string }>) | null {
  if (row.kind === "saved") return row.saved.deletedAt ? null : (tripId, on) => addSavedPlace(tripId, row.saved.id, on)
  const again = row.visits.find((visit) => visit.goAgain)
  return again ? (tripId, on) => addGoAgain(tripId, again.id, on) : null
}
