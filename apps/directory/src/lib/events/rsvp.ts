import type { ScheduleStatus } from "@/lib/events/schedule-status"

/**
 * What a list or a card shows where RSVP goes, or null for nothing at all.
 *
 * An event that is over, cancelled or postponed shows nothing: its label says
 * why. Closed comes before full, as in the sign-up box on the event's page,
 * because a waiting list closes with the sign-ups.
 */
export function rsvpState(event: {
  takesSignUps: boolean
  scheduleStatus: ScheduleStatus
  ended: boolean
  signUpsClosed: boolean
  full: boolean
}): "open" | "full" | "closed" | null {
  if (!event.takesSignUps || event.ended || event.scheduleStatus !== "scheduled") return null
  if (event.signUpsClosed) return "closed"
  return event.full ? "full" : "open"
}

/** The words in place of the button. */
export const RSVP_STATE_LABELS = { full: "Full", closed: "Sign-ups closed" }
