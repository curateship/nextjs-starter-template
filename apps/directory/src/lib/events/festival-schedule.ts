import { slugProblem } from "@/lib/directory/slugs"

/**
 * The two filters over a festival's schedule (task events/38, Part 5), and
 * the days it is drawn in. The page holds the whole schedule, 200 events at
 * most, so a filter is worked out in the browser and never asks the server.
 */

export type FestivalScheduleSearch = {
  /** A category's address, like "live-music". */
  category?: string
  /** A place's, like "the-rex". */
  place?: string
}

function readSlug(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 160 && !slugProblem(value) ? value : undefined
}

/** The address's two filters. Anything that could not be one is dropped. */
export function readFestivalScheduleSearch(search: Record<string, unknown>): FestivalScheduleSearch {
  return { category: readSlug(search.category), place: readSlug(search.place) }
}

/** What the filters read of an event. */
type Filed = {
  startDate: string
  categories: { name: string; slug: string }[]
  placeSlug: string
  placeName: string
}

export type ScheduleChoice = { slug: string; name: string; count: number }

const inCategory = (event: Filed, slug: string | undefined) =>
  !slug || event.categories.some((category) => category.slug === slug)
const atPlace = (event: Filed, slug: string | undefined) => !slug || event.placeSlug === slug

/** One choice for each name on the schedule, A to Z. */
function namesIn(events: Filed[], of: (event: Filed) => { slug: string; name: string }[]) {
  const names = new Map<string, string>()
  for (const { slug, name } of events.flatMap(of)) {
    if (slug && !names.has(slug)) names.set(slug, name)
  }
  return [...names]
    .map(([slug, name]) => ({ slug, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
}

/**
 * The schedule as the address narrows it, in days, and what each dropdown
 * offers.
 *
 * - A filter naming something this festival does not have is ignored, the way
 *   the Events page ignores a category it does not offer.
 * - A choice's number is what picking it would show, so it counts under the
 *   other filter. A choice that would show nothing is left out, unless it is
 *   the one picked.
 * - A dropdown with one choice or none comes back empty and is not drawn.
 */
export function festivalSchedule<Event extends Filed>(events: Event[], search: FestivalScheduleSearch) {
  const categories = namesIn(events, (event) => event.categories)
  const places = namesIn(events, (event) => [{ slug: event.placeSlug, name: event.placeName }])
  // One choice changes nothing, so an address naming it narrows nothing.
  const offered = (list: { slug: string }[], slug: string | undefined) =>
    list.length > 1 && list.some((each) => each.slug === slug) ? slug : undefined
  const category = offered(categories, search.category)
  const place = offered(places, search.place)

  const choices = (
    list: { slug: string; name: string }[],
    picked: string | undefined,
    countOf: (slug: string) => number
  ): ScheduleChoice[] =>
    list.length > 1
      ? list
          .map((each) => ({ ...each, count: countOf(each.slug) }))
          .filter((each) => each.count > 0 || each.slug === picked)
      : []

  const days: { date: string; events: Event[] }[] = []
  for (const event of events) {
    if (!inCategory(event, category) || !atPlace(event, place)) continue
    const last = days.at(-1)
    if (last?.date === event.startDate) last.events.push(event)
    else days.push({ date: event.startDate, events: [event] })
  }

  return {
    days,
    category,
    place,
    categories: choices(
      categories,
      category,
      (slug) => events.filter((event) => inCategory(event, slug) && atPlace(event, place)).length
    ),
    places: choices(
      places,
      place,
      (slug) => events.filter((event) => inCategory(event, category) && atPlace(event, slug)).length
    ),
    /** What "All categories" and "All places" would each show. */
    allCategories: events.filter((event) => atPlace(event, place)).length,
    allPlaces: events.filter((event) => inCategory(event, category)).length,
  }
}
