import { hasNoHours, hasNoPhoto } from "@/lib/directory/needs-work"
import { formatDate } from "@/lib/format/format-time"

import type { BusinessData } from "./business"
import type { InboxItem, OwnerReportReason } from "./desk"
import type { BusinessEntry, BusinessSearch } from "./entries"

/**
 * Needs you on the owner's Overview (task directory/52, Parts 1, 3, 22, 42 and
 * 55): everything waiting on them, across every listing they look after, worked
 * out from what the dashboard has read already.
 *
 * **Only what an owner can put right from here** (Tyler, 24 Nov 2026: "Only
 * gaps they can fix"). A listing with no write-up or no category is the
 * admin's to fill, so neither is here.
 */
export type OwnerNeed = {
  id: string
  /** The listing it is about. Null for a message about somebody's own page. */
  listingId: string | null
  /** The page of the dashboard it is put right on. */
  entry: BusinessEntry
  title: string
  line: string
  /** The button, and what the address carries so the record opens. */
  button: string
  search: BusinessSearch
  /** A visitor's report, which also has "The page is right". */
  reportId?: string
}

/** A refusal stops asking after this long. The row it is about still says what the admin said. */
const REFUSED_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

const REPORT_TITLES: Record<OwnerReportReason, string> = {
  wrong_hours: "A visitor says your opening hours are wrong",
  wrong_contact: "A visitor says your contact details are wrong",
}

/** The admin's note as a sentence, or what to do where they left none. */
const said = (note: string, otherwise: string) => (note.trim() ? `The admin said: ${note.trim()}` : otherwise)

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export function ownerNeeds(
  { listings, deals, events, jobs, properties, desk }: Pick<BusinessData, "listings" | "deals" | "events" | "jobs" | "properties" | "desk">,
  now: number
): OwnerNeed[] {
  const recently = (at: Date | null) => at !== null && now - at.getTime() < REFUSED_DAYS * DAY_MS
  const needs: OwnerNeed[] = []

  const waiting = desk.inbox.filter((item) => item.open)
  // Every message is one list with one button, so a listing's messages are one row.
  for (const [listingId, messages] of grouped(waiting.filter((item) => item.kind === "message"), (item) => item.listingId)) {
    needs.push({
      id: `messages:${listingId}`,
      listingId,
      entry: "messages",
      title: counted(messages.length, "message to answer", "messages to answer"),
      line: `${messages.length === 1 ? "From" : "The newest is from"} ${messages[0]!.name}.`,
      button: "See messages",
      search: {},
    })
  }

  for (const report of desk.reports) {
    // Put right already: a change to those boxes, sent after the report, waits or is made.
    const box = report.reason === "wrong_hours" ? "hours" : "contactLinks"
    if (desk.changes.some((change) => change.listingId === report.listingId && change.status !== "rejected" && change.sentAt > report.at && change.fields.includes(box))) continue
    needs.push({
      id: `report:${report.id}`,
      listingId: report.listingId,
      entry: "listing",
      title: REPORT_TITLES[report.reason],
      line: report.note.trim() ? `They wrote: ${report.note.trim()}` : `Sent ${formatDate(report.at)}, with no more words.`,
      button: "Fix it",
      search: {},
      reportId: report.id,
    })
  }

  for (const listing of listings) {
    const { listingId } = listing
    const refused = (id: string, entry: BusinessEntry, title: string, note: string) =>
      needs.push({ id: `refused:${id}`, listingId, entry, title, line: said(note, "The admin left no note."), button: "Fix it", search: { fix: id } })

    const lastChange = desk.changes.find((change) => change.listingId === listingId)
    if (listing.changeRefused !== null && lastChange?.status === "rejected" && recently(lastChange.answeredAt)) {
      needs.push({
        id: `change:${lastChange.id}`,
        listingId,
        entry: "listing",
        title: "Your last change was not made",
        line: said(listing.changeRefused, "The admin left no note."),
        button: "Fix it",
        search: {},
      })
    }

    for (const deal of deals.deals[listingId] ?? []) {
      if (deals.sites[listing.siteId]?.dealsOn !== true) continue
      if (recently(deal.refusedAt)) {
        if (deal.live === null) refused(deal.requestId, "deals", `${deal.title} was not approved`, deal.reviewNote)
        else if (deal.live.stage !== "ended") refused(deal.requestId, "deals", `Your change to ${deal.title} was not made`, deal.live.changeRefused ?? "")
      }
      const live = deal.live
      if (!live || live.stage === "ended" || live.changeWaiting) continue
      const gaps = [live.content.coverImage ? null : "photo", live.content.endDate ? null : "last day"].filter((gap) => gap !== null)
      if (gaps.length) needs.push(gapNeed(deal.requestId, listingId, "deals", deal.title, gaps))
    }

    for (const event of events.events[listingId] ?? []) {
      if (events.sites[listing.siteId]?.eventsOn !== true) continue
      if (recently(event.refusedAt) && !event.withdrawn && !event.ended) {
        if (event.status === "rejected") refused(event.id, "events", `${event.title} was not approved`, event.reviewNote)
        else refused(event.id, "events", `Your change to ${event.title} was not made`, event.changeRefused ?? "")
      }
      if (event.ended || event.changeWaiting || !event.missing.length) continue
      needs.push(gapNeed(event.id, listingId, "events", event.title, event.missing.map((gap) => (gap === "photo" ? "photo" : "end time"))))
    }

    for (const job of jobs.jobs[listingId] ?? []) {
      if (jobs.sites[listing.siteId]?.jobsOn !== true || !recently(job.refusedAt)) continue
      if (job.status === "refused") refused(job.id, "jobs", `${job.details.title} was not approved`, job.reviewNote)
      else if (job.status === "open") refused(job.id, "jobs", `Your change to ${job.details.title} was not made`, job.change?.note ?? "")
    }

    for (const property of properties.properties[listingId] ?? []) {
      if (properties.sites[listing.siteId]?.on !== true || !recently(property.refusedAt)) continue
      if (property.status === "refused") refused(property.id, "properties", `${property.details.title} was not approved`, property.reviewNote)
      else if (property.status === "active") refused(property.id, "properties", `Your change to ${property.details.title} was not made`, property.change?.note ?? "")
    }

    // A change already sent may hold the photo or the hours, so what it asks for counts as filled.
    const asked = { ...listing, ...listing.pendingChanges }
    const gaps = listing.status === "published" ? [hasNoPhoto(asked) ? "photo" : null, hasNoHours(asked) ? "opening hours" : null].filter((gap) => gap !== null) : []
    if (gaps.length) needs.push({ ...gapNeed(listingId, listingId, "listing", "Your listing", gaps), search: {} })
  }

  for (const [key, people] of grouped(waiting.filter((item) => item.opens !== null), (item) => `${item.opens!.search}:${item.opens!.id}`)) {
    const { listingId, about, opens } = people[0]!
    const words = PEOPLE_WORDS[opens!.search]
    if (!words) continue
    needs.push({
      id: key,
      listingId,
      entry: words.entry,
      title: counted(people.length, words.one, words.many),
      line: `For ${about}.`,
      button: words.button,
      search: { [opens!.search]: opens!.id },
    })
  }

  for (const spot of desk.endingSpots) {
    needs.push({
      id: `spot:${spot.id}`,
      listingId: spot.listingId,
      entry: "promote",
      title: "Your featured spot ends soon",
      line: `Its last day is ${formatDate(spot.endsAt)}, and it does not renew by itself.`,
      button: "See spots",
      search: {},
    })
  }
  return needs
}

const PEOPLE_WORDS: Record<NonNullable<InboxItem["opens"]>["search"], { entry: BusinessEntry; one: string; many: string; button: string } | null> = {
  applicants: { entry: "jobs", one: "new applicant", many: "new applicants", button: "See applicants" },
  enquiries: { entry: "properties", one: "new enquiry", many: "new enquiries", button: "See enquiries" },
  applications: { entry: "properties", one: "new rental application", many: "new rental applications", button: "See applications" },
  // A booked viewing asks for nothing until its day.
  viewings: null,
}

/** One row for a record, however much it is missing. */
function gapNeed(id: string, listingId: string, entry: BusinessEntry, title: string, gaps: string[]): OwnerNeed {
  const several = gaps.length > 1 || gaps[0] === "opening hours"
  const button = several ? (gaps.length > 1 ? "Add them" : "Add opening hours") : `Add ${gaps[0] === "end time" ? "an" : "a"} ${gaps[0]}`
  return {
    id: `gap:${id}`,
    listingId,
    entry,
    title: `${title} has no ${gaps.join(" and no ")}`,
    line: several ? "Add them, and they go to the admin to approve." : "Add it, and it goes to the admin to approve.",
    button,
    search: { fix: id },
  }
}

/** In the order their newest came. */
function grouped<Key>(items: InboxItem[], keyOf: (item: InboxItem) => Key): Map<Key, InboxItem[]> {
  const groups = new Map<Key, InboxItem[]>()
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item])
  return groups
}
