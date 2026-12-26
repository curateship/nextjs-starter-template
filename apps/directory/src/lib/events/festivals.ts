import { formatEventMonthDay } from "@/lib/events/event-time"

/**
 * What a festival is allowed to hold, and the words written about one (task
 * events/38). Browser-safe, so the open festival and the server read the same
 * limits. A festival is one page that gathers many events, and its dates are
 * always worked out from them.
 */

export const MAX_FESTIVAL_TITLE = 200
export const MAX_FESTIVAL_SUMMARY = 300
export const MAX_FESTIVAL_BODY = 10_000
/** More than any festival on one site, and a stop on a runaway list. */
export const MAX_FESTIVAL_EVENTS = 200
/** How many events "Add an event" lists at once. It says so when it stops there. */
export const FESTIVAL_EVENT_CHOICES = 20

export const FESTIVAL_STATUSES = ["draft", "published"] as const
export type FestivalStatus = (typeof FESTIVAL_STATUSES)[number]
export const FESTIVAL_STATUS_LABELS: Record<FestivalStatus, string> = {
  draft: "Draft",
  published: "Published",
}

/**
 * What stops a draft festival from being published, or null. A festival
 * already public stays up when its last event leaves, as a guide does.
 */
export function festivalPublishProblem(shownEvents: number): string | null {
  return shownEvents
    ? null
    : "Add an event that is published and public first. The festival takes its dates from its events."
}

/** Why the festival's page leaves an event out, or null when it shows it. */
export function festivalLeavesOut(event: {
  status: "draft" | "published"
  visibility: "public" | "private"
}): string | null {
  if (event.status === "draft") return "Draft, so the page leaves it out"
  if (event.visibility === "private") return "Private, so the page leaves it out"
  return null
}

/** The first and last day of a festival, from its events. */
export type FestivalSpan = { startDate: string; endDate: string }

/**
 * "Jul 3", "Jul 3 to 5" or "Jul 30 to Aug 2". The year follows when the
 * festival does not end in the site's current one, so last July's festival
 * reads "Jul 3 to 5, 2025".
 */
export function festivalDatesText(
  { startDate, endDate }: FestivalSpan,
  today: string
): string {
  const first = formatEventMonthDay(startDate)
  const days =
    startDate === endDate
      ? first
      : startDate.slice(0, 7) === endDate.slice(0, 7)
        ? `${first} to ${Number(endDate.slice(8, 10))}`
        : `${first} to ${formatEventMonthDay(endDate)}`
  const year = endDate.slice(0, 4)
  return year === today.slice(0, 4) ? days : `${days}, ${year}`
}

/** "12 events". */
export function festivalEventsText(count: number): string {
  return count === 1 ? "1 event" : `${count} events`
}

/**
 * The number on a festival's line in the Events page's list: "12 events", or
 * "2 of 12 events" once the page is narrowed to fewer.
 */
export function festivalMatchesText(
  matched: number,
  total: number,
  narrowed: boolean
): string {
  return narrowed
    ? `${matched} of ${festivalEventsText(total)}`
    : festivalEventsText(total)
}

/** On the Admin list, "12", or "10 of 12 shown" when the page leaves some out. */
export function festivalShownText(shown: number, total: number): string {
  return shown === total ? String(total) : `${shown} of ${total} shown`
}

/** The three groups of the Festivals page, in the order it draws them. */
export const FESTIVAL_GROUPS = ["on", "coming", "past"] as const
export type FestivalGroup = (typeof FESTIVAL_GROUPS)[number]
export const FESTIVAL_GROUP_LABELS: Record<FestivalGroup, string> = {
  on: "On now",
  coming: "Coming up",
  past: "Past",
}

/** A published festival as a card, on the Festivals page and in a home page row. */
export type PublicFestivalCard = {
  id: string
  title: string
  slug: string
  summary: string
  coverImage: string
  /** "Jul 3 to 5", written by the server from the site's own today. */
  dates: string
  /** The events a visitor finds on its page. */
  events: number
  group: FestivalGroup
}

/** The Festivals row's sortable columns, in the order the table draws them. */
export const FESTIVAL_SORT_COLUMNS = ["title", "dates", "events", "status"] as const
export type FestivalSortColumn = (typeof FESTIVAL_SORT_COLUMNS)[number]

/** Words read A to Z; the newest dates and the biggest numbers come first. */
export function festivalSortDirection(column: FestivalSortColumn): "asc" | "desc" {
  return column === "title" || column === "status" ? "asc" : "desc"
}

/** Paragraphs of the write-up: an empty line starts a new one. */
export function festivalParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

export function festivalShareImagePath(slug: string, version: string): string {
  return `/festivals/share-image/${encodeURIComponent(slug)}?v=${encodeURIComponent(version)}`
}

export function festivalShareImageUrl(
  siteUrl: string,
  slug: string,
  version: string
): string {
  return new URL(festivalShareImagePath(slug, version), siteUrl).toString()
}

/** "a", "a and b", "a, b and c". */
function listed(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/** What the window asks before events join a festival. */
export type FestivalQuestion = {
  title: string
  /** One paragraph each. */
  words: string[]
  confirm: string
}

/**
 * The question when an event would leave another festival, or a repeating one
 * is left out (task events/38, Part 2). It names both festivals.
 */
export function festivalQuestion(asked: {
  festival: { title: string }
  joining: { title: string }[]
  moving: { title: string; from: string }[]
  repeats: { title: string }[]
}): FestivalQuestion {
  const { festival, joining, moving, repeats } = asked
  const leaving = [...new Set(moving.map((each) => each.from))].map((from) => {
    const names = moving.filter((each) => each.from === from).map((each) => each.title)
    return names.length === 1
      ? `${names[0]} is in ${from} now. An event is in one festival at a time, so it leaves that one.`
      : `${listed(names)} are in ${from} now. An event is in one festival at a time, so they leave that one.`
  })
  const leftOut = repeats.map(
    ({ title }) =>
      `${title} repeats, so it is left out. Each of its dates joins by itself: open the festival and use Add an event.`
  )
  const words = [...leaving, ...leftOut]
  // Nothing can join, so the button opens the festival rather than adding.
  if (!joining.length) return { title: "Nothing was added", words, confirm: "Open the festival" }
  const only = joining.length === 1 ? joining[0]!.title : null
  return {
    title: only
      ? `${moving.length ? "Move" : "Add"} ${only} to ${festival.title}?`
      : `Add ${festivalEventsText(joining.length)} to ${festival.title}?`,
    words,
    confirm: only && moving.length ? "Move it" : `Add ${festivalEventsText(joining.length)}`,
  }
}

/** What the delete window says goes and what stays. `events` is how many the festivals hold together. */
export function festivalDeleteWords(festivals: { title: string; events: number }[]): string {
  const one = festivals.length === 1 ? festivals[0]! : null
  const goes = one
    ? `${one.title} goes for good, and its page stops existing.`
    : `${festivals.length} festivals go for good, and their pages stop existing.`
  const events = festivals.reduce((sum, each) => sum + each.events, 0)
  if (!events) return goes
  return events === 1
    ? `${goes} The event in ${one ? "it" : "them"} stays, and goes back to being listed on its own.`
    : `${goes} The ${events} events in ${one ? "it" : "them"} stay, and go back to being listed on their own.`
}
