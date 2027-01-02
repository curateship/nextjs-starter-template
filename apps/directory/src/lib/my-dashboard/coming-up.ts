import type { MyViewing } from "@/lib/api/my-dashboard/member"
import { addDays } from "@/lib/events/event-repeat"
import { eventRowText, formatEventMonthDay, wallClockAt } from "@/lib/events/event-time"
import type { MyDealCode } from "@/server/promotions/claims"
import type { MySignUp } from "@/server/events/sign-ups"

import type { BusinessData } from "./business"
import { codeToUse, type MemberNeed } from "./needs-you"

/**
 * Coming up, on both Overviews (task directory/52, Part 33): what has a day in
 * the next 30, soonest first. **A date shows in Needs you or here, never in
 * both**, so what Needs you already asks about is left out.
 */
export type ComingUp = {
  id: string
  /** "2027-01-09", to sort by. */
  day: string
  name: string
  /** The day, in words. */
  when: string
  /** What happens on it: "Viewing", "Voting closes". */
  what: string
  href: string
  /** An owner's, for the listing's name while several are shown at once. */
  listingId?: string
}

const COMING_DAYS = 30

const soonest = (rows: ComingUp[], today: string) =>
  rows.filter((row) => row.day >= today && row.day <= addDays(today, COMING_DAYS)).sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name))

export function memberComingUp(
  found: { signUps: MySignUp[]; codes: MyDealCode[]; viewings: MyViewing[] },
  needs: MemberNeed[],
  today: string
): ComingUp[] {
  const asked = new Set(needs.map((need) => need.id))
  return soonest(
    [
      ...found.signUps
        // Waiting in line is no seat, so there is nothing to turn up to yet.
        .filter((row) => row.status === "confirmed" && row.scheduleStatus !== "cancelled")
        .map((row) => ({ id: `seat:${row.id}`, day: row.startDate, name: row.title, when: eventRowText(row), what: "You have a seat", href: `/events/${row.slug}` })),
      ...found.viewings.map((row) => ({ id: `viewing:${row.id}`, day: row.day, name: row.propertyTitle, when: row.when, what: "Viewing", href: `/real-estate/${row.propertySlug}` })),
      ...found.codes
        .filter((row) => codeToUse(row) && row.endDate !== null && !asked.has(`code:${row.id}`))
        .map((row) => ({ id: `code:${row.id}`, day: row.endDate!, name: row.dealTitle, when: formatEventMonthDay(row.endDate!), what: "Last day to use your code", href: `/deals/code/${row.code}` })),
    ],
    today
  )
}

export function ownerComingUp({ listings, events, desk }: Pick<BusinessData, "listings" | "events" | "desk">, listingId: string | null, now: number): ComingUp[] {
  const asked = new Set(desk.endingSpots.map((spot) => spot.listingId))
  return listings
    .filter((listing) => listingId === null || listing.listingId === listingId)
    .flatMap((listing) => {
      const { listingId: id, siteId } = listing
      const site = events.sites[siteId]
      const today = site?.today ?? new Date(now).toISOString().slice(0, 10)
      const at = { listingId: id }
      const rows: ComingUp[] = (site?.eventsOn ? (events.events[id] ?? []) : [])
        // A repeat keeps its first day here, so only that one is counted down to.
        .filter((event) => event.eventSlug && !event.ended)
        .map((event) => ({ ...at, id: `event:${event.id}`, day: event.startDate, name: event.title, when: eventRowText({ ...event, endDate: null }), what: "Your event", href: `/events/${event.eventSlug}` }))
      const { active, endsAt, monthly } = listing.featured
      // One that renews has no end, and one in its last week is in Needs you.
      if (active && endsAt && monthly?.renewal !== "on" && !asked.has(id)) {
        const day = wallClockAt(desk.timeZone, new Date(endsAt)).slice(0, 10)
        rows.push({ ...at, id: `spot:${id}`, day, name: listing.title, when: formatEventMonthDay(day), what: "Its featured spot ends", href: `/my/business/promote?listing=${id}` })
      }
      for (const vote of listing.awards.open) {
        rows.push({ ...at, id: `award:${id}:${vote.voteUrl}`, day: vote.closesDay, name: vote.awardTitle, when: vote.closesText, what: "Voting closes", href: vote.voteUrl })
      }
      return soonest(rows, today)
    })
    .sort((a, b) => a.day.localeCompare(b.day))
}
