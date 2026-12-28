import type { Activity } from "@/lib/api/travel/trips"
import { minutesOf } from "@/lib/travel/board"
import { splitTicks } from "@/lib/travel/line-marks"
import { newRule, type OwnTime } from "@/lib/travel/repeat-rules"
import type { Repeat, RepeatDayRow } from "@/lib/travel/repeats"
import { DAY_PART_LABEL, formatMoney, MAX_CARD_PHOTOS } from "@/lib/travel/rules"

/**
 * Copies of one activity made into one repeat (Travel features 9, part 109),
 * on exactly their days. Worked out here for both the question, which says what
 * can't be kept, and the save.
 */

type Photo = Repeat["photos"][number]
export type JoinCard = Pick<
  Activity,
  | "id" | "day" | "position" | "title" | "typeId" | "startTime" | "durationMinutes" | "dayPart" | "nights" | "place" | "openingHours" | "website"
  | "menuUrl" | "phone" | "notes" | "costCents" | "rating" | "goAgain" | "done" | "mustDo" | "locked" | "photoUrl" | "photoCredit"
>

/** What only one of can be kept: the one that is, or null when a repeat has no such thing, and the ones that go. */
export type Dropped = { what: string; kept: string | null; dropped: string[] }

const nameKey = (title: string) => title.trim().toLowerCase()

/** Whether these are copies to join: two or more of the same name, each on a day and none a stay. */
export const canJoin = (cards: readonly Pick<JoinCard, "title" | "day" | "nights">[]) =>
  cards.length > 1 && cards.every((card) => card.day !== null && !card.nights && nameKey(card.title) === nameKey(cards[0].title))

/** What most of them have, the earliest of a draw. */
function mostOften<T>(values: readonly T[], key: (value: T) => string): T {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(key(value), (counts.get(key(value)) ?? 0) + 1)
  return values.reduce((most, value) => (counts.get(key(value))! > counts.get(key(most))! ? value : most))
}

const timeKey = ({ startTime, durationMinutes }: OwnTime) => `${startTime} ${durationMinutes}`

export function joinCards(given: readonly JoinCard[], photosOf: (id: string) => readonly Photo[], words: { currency: string; typeName: (id: string) => string }) {
  const cards = [...given].sort(
    (a, b) => a.day! - b.day! || (a.startTime ? minutesOf(a.startTime) : -1) - (b.startTime ? minutesOf(b.startTime) : -1) || a.position - b.position
  )
  const dropped: Dropped[] = []
  /** The first one there is, naming the others that differ. What says where the place is comes from the card whose place is kept. */
  function keep<T>(what: string, values: readonly (T | null)[], name: (value: T, card: JoinCard) => string, same: (value: T) => string = JSON.stringify): T | null {
    const all = values.flatMap((value, index) => (value === null ? [] : [{ value, words: name(value, order[index]), key: same(value) }]))
    const others = all.filter((each, index) => each.key !== all[0].key && all.findIndex((one) => one.key === each.key) === index)
    if (others.length) dropped.push({ what, kept: all[0].words, dropped: others.map((each) => each.words) })
    return all[0]?.value ?? null
  }
  let order: readonly JoinCard[] = cards
  const typeId = keep("Type", cards.map((card) => card.typeId), words.typeName)
  const costCents = keep("Cost", cards.map((card) => card.costCents), (cents) => formatMoney(cents, words.currency))
  const rating = keep("Stars", cards.map((card) => card.rating), (stars) => `${stars} of 5`)
  const placed = cards.find((card) => card.place)
  if (placed) order = [placed, ...cards.filter((card) => card !== placed)]
  const place = keep("Place", order.map((card) => card.place), (each) => each.name || each.address || "A pin on the map", (each) => each.placeId ?? JSON.stringify(each))
  const openingHours = keep("Opening hours", order.map((card) => card.openingHours), (_, card) => `Day ${card.day}'s`)
  const website = keep("Website", order.map((card) => card.website), String)
  const menuUrl = keep("Menu", order.map((card) => card.menuUrl), String)
  const phone = keep("Phone", order.map((card) => card.phone), String)

  const gone = (what: string, on: readonly JoinCard[]) =>
    on.length ? dropped.push({ what, kept: null, dropped: on.map((card) => `Day ${card.day}`) }) : undefined
  gone("Must do", cards.filter((card) => card.mustDo))
  gone("Part of the day", cards.filter((card) => !card.startTime && card.dayPart && DAY_PART_LABEL[card.dayPart]))

  const all = cards.flatMap((card) => (card.photoUrl ? [{ url: card.photoUrl, credit: card.photoCredit }, ...photosOf(card.id)] : photosOf(card.id)))
  const photos = all.filter((photo, index) => all.findIndex((other) => other.url === photo.url) === index)
  if (photos.length > MAX_CARD_PHOTOS) dropped.push({ what: "Photos", kept: `the first ${MAX_CARD_PHOTOS}`, dropped: [`${photos.length - MAX_CARD_PHOTOS} more`] })
  const [first, ...rest] = photos.slice(0, MAX_CARD_PHOTOS)

  const time = mostOften(cards, timeKey)
  const written = cards.map((card) => splitTicks(card.notes))
  const { notes } = mostOften(written, (each) => each.notes)
  const slots = new Map<number, number>()
  const days: RepeatDayRow[] = cards.map((card, index) => {
    const slot = slots.get(card.day!) ?? 0
    slots.set(card.day!, slot + 1)
    return {
      day: card.day!,
      slot,
      added: true,
      shown: false,
      skip: null,
      rain: null,
      ownTime: timeKey(card) === timeKey(time) ? null : { startTime: card.startTime, durationMinutes: card.durationMinutes },
      done: card.done,
      // A day with another note keeps it as that day's own, ticks and all.
      notes: written[index].notes === notes ? "" : card.notes,
      ticks: written[index].notes === notes ? written[index].ticks : null,
      overlapOk: null,
    }
  })
  return {
    repeat: {
      title: cards[0].title,
      typeId,
      rule: newRule({ startTime: time.startTime, durationMinutes: time.durationMinutes }, { kind: "days" }),
      place,
      openingHours,
      website,
      menuUrl,
      phone,
      notes,
      costCents,
      rating,
      goAgain: cards.some((card) => card.goAgain),
      locked: cards.every((card) => card.locked),
      photoUrl: first?.url ?? null,
      photoCredit: first?.credit ?? null,
      photos: rest,
    } satisfies Partial<Repeat>,
    days,
    dropped,
    /** The one whose id the repeat takes. */
    first: cards[0].id,
  }
}
