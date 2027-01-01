import type { AppEmailBlockContent, BroadcastBlock } from "@/lib/broadcasts/blocks"

/**
 * Newsletters' own email blocks (task newsletters/01, Parts 12 to 22), and what
 * each one keeps. Browser-safe: the editor, its settings boxes, the email's
 * HTML and the server all read a block through this file.
 *
 * **Adding a content type's block** is one key in `PLACE_BLOCKS`, its line in
 * `PLACE_BLOCK_SETUP`, its icon in `block-kinds.ts` and its filler in
 * `server/newsletters/sources/index.ts`. A missing one fails the type check.
 *
 * A template's block holds its settings and no places. A draft's block holds
 * the settings and a copy of every place as it was when the draft was written,
 * because what is reviewed is what goes out.
 */

/** What Newsletters writes in `app_area`, so the CRM's lists leave its emails out. */
export const NEWSLETTER_AREA = "newsletters"

/** The content types a record can be put in or kept out of (Part 33). */
export const PLACE_KINDS = ["listings", "events", "deals", "posts", "real-estate", "jobs", "people", "tracker"] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

/** Every block that shows places. The last three read a content type of their own. */
export const PLACE_BLOCKS = [...PLACE_KINDS, "voting", "winners", "festival"] as const
export type PlaceBlock = (typeof PLACE_BLOCKS)[number]

export const NEWSLETTER_BLOCKS = [...PLACE_BLOCKS, "intro", "numbers", "send-us"] as const
export type NewsletterBlock = (typeof NEWSLETTER_BLOCKS)[number]

export const isPlaceKind = (value: unknown): value is PlaceKind => (PLACE_KINDS as readonly unknown[]).includes(value)
export const isPlaceBlock = (value: unknown): value is PlaceBlock => (PLACE_BLOCKS as readonly unknown[]).includes(value)
export const isNewsletterBlock = (value: unknown): value is NewsletterBlock => (NEWSLETTER_BLOCKS as readonly unknown[]).includes(value)

/** "Photo on top", "Small photo beside the words" and "Words only" (Part 16). */
const CARD_LOOKS = ["top", "side", "words"] as const
export type CardLook = (typeof CARD_LOOKS)[number]
export const CARD_LOOK_LABELS: Record<CardLook, string> = {
  top: "Photo on top",
  side: "Small photo beside the words",
  words: "Words only",
}

/** Which days a block looks at. The first four look back and the last three look ahead. */
const LOOK_BACK = ["since", "7", "14", "30"] as const
export const LOOK_AHEAD = ["next7", "weekend", "next14"] as const
export type BlockFrom = (typeof LOOK_BACK)[number] | (typeof LOOK_AHEAD)[number]
export const BLOCK_FROM_LABELS: Record<BlockFrom, string> = {
  since: "Since the last sent newsletter",
  "7": "The last 7 days",
  "14": "The last 14 days",
  "30": "The last 30 days",
  next7: "The next 7 days",
  weekend: "This weekend",
  next14: "The next 14 days",
}

/** What a block can be limited to (Part 15). Which ones a block has is in its setup. */
export type NarrowKey = "category" | "neighbourhood" | "type" | "deal" | "kind" | "role" | "status"
export type Narrowing = Partial<Record<NarrowKey, string>>
export const NARROW_LABELS: Record<NarrowKey, string> = {
  category: "Category",
  neighbourhood: "Neighbourhood",
  type: "Type",
  deal: "For sale or rent",
  kind: "Type",
  role: "Role",
  status: "Status",
}

type PlaceBlockSetup = {
  label: string
  heading: string
  button: string
  seeAll: string
  /** Null for a block with no days of its own: voting shows while it is open. */
  from: BlockFrom | null
  narrow: readonly NarrowKey[]
  /** What one of its places is called, "an event". */
  one: string
}

/** How each block starts out. Every word here is one Tyler can type over in the block. */
export const PLACE_BLOCK_SETUP: Record<PlaceBlock, PlaceBlockSetup> = {
  listings: { label: "Listings", heading: "New places", button: "View listing", seeAll: "See all places", from: "since", narrow: ["category", "neighbourhood", "type"], one: "a listing" },
  events: { label: "Events", heading: "What's on", button: "See event", seeAll: "See all events", from: "next7", narrow: ["category"], one: "an event" },
  deals: { label: "Deals", heading: "New deals", button: "See deal", seeAll: "See all deals", from: "since", narrow: ["category"], one: "a deal" },
  posts: { label: "Posts", heading: "New on the site", button: "Read full post", seeAll: "See all posts", from: "since", narrow: ["category", "kind"], one: "a post" },
  "real-estate": { label: "Real estate", heading: "New places to live", button: "View property", seeAll: "See all properties", from: "since", narrow: ["deal", "kind", "neighbourhood"], one: "a property" },
  jobs: { label: "Jobs", heading: "New jobs", button: "View job", seeAll: "See all jobs", from: "since", narrow: ["kind"], one: "a job" },
  people: { label: "People", heading: "People to know", button: "Meet them", seeAll: "See everyone", from: "since", narrow: ["role", "neighbourhood"], one: "a person" },
  tracker: { label: "City tracker", heading: "What's changing", button: "See what's changing", seeAll: "See the City tracker", from: "since", narrow: ["status", "kind", "neighbourhood"], one: "a place" },
  voting: { label: "Voting is open", heading: "Voting is open", button: "Vote", seeAll: "See all awards", from: null, narrow: [], one: "an award" },
  winners: { label: "Winners", heading: "The winners", button: "See the results", seeAll: "See all awards", from: "since", narrow: [], one: "a winner" },
  festival: { label: "Festival coming up", heading: "Festival coming up", button: "See the festival", seeAll: "See all festivals", from: "next14", narrow: [], one: "a festival" },
}

/** The choices From when offers on a block: ahead for things with dates, back for everything else. */
export function fromChoices(block: PlaceBlock): readonly BlockFrom[] {
  const start = PLACE_BLOCK_SETUP[block].from
  if (start === null) return []
  return (LOOK_AHEAD as readonly string[]).includes(start) ? LOOK_AHEAD : LOOK_BACK
}

/** A name the AI used (Part 42). Linked to its page, or marked until somebody says what to do with it. */
export type UsedName = { name: string; href: string; ok: boolean }

/** One place as it was when the block was filled. */
export type NewsletterPlace = {
  /** "events:<id>", the same record wherever it shows. */
  key: string
  id: string
  name: string
  href: string
  photo: string
  /** Its date in words: "Thu, Dec 31 · 6:00 PM to 10:00 PM". */
  when: string
  /** The same under its day's heading: "6:00 PM to 10:00 PM". */
  underDay: string
  /** The site's own facts, after the date: the place, the price, the pay. */
  facts: string[]
  /** The site's own words about it. */
  own: string
  /** What the email says: the AI's line, or the site's words. */
  words: string
  names: UsedName[]
  /** "New since Dec 26", for the editor only (Part 52). */
  why: string
  /** The site's own day it shows under while events are grouped, "2026-12-31". */
  day: string
  /** The address of its calendar file, on an event. */
  calendar: string
  /** Lines of their own under it: a festival's first events. */
  more: { text: string; href: string }[]
  /** Every key it stands for. A City tracker place is also its listing, so the two show once (Part 32). */
  same: string[]
  /** What its record said, to see a change afterwards (Part 47). */
  stamp: string
  /** Its words were typed by hand. */
  typed: boolean
}

export type PlacesContent = {
  heading: string
  count: number
  images: boolean
  look: CardLook
  from: BlockFrom
  background: string
  space: number
  button: boolean
  buttonWords: string
  buttonColor: string
  seeAll: boolean
  seeAllWords: string
  narrow: Narrowing
  /** The names of what it is limited to, kept so a deleted one can be named (Part 15). */
  narrowNames: Narrowing
  wordsBy: "ai" | "own"
  aiPicks: boolean
  prompt: string
  /** "anthropic/claude-sonnet-5", or "" for the model in Settings. */
  model: string
  /** Events only. */
  byDay: boolean
  calendar: boolean
  places: NewsletterPlace[]
  seeAllHref: string
  /** A place was taken out, swapped, added or retyped, so Fill again asks first (Part 48). */
  changed: boolean
  /** The words before Write again, for Put back (Part 51). */
  before: Record<string, { words: string; names: UsedName[]; typed: boolean }> | null
}

export type IntroPoint = { key: string; text: string; href: string }

export type IntroWords = {
  hello: string
  paragraphs: string[]
  lead: string
  points: IntroPoint[]
  names: UsedName[]
}

export type IntroContent = IntroWords & {
  weather: boolean
  count: number
  signOff: string
  prompt: string
  model: string
  background: string
  space: number
  before: IntroWords | null
}

/** The counts the Numbers block can show (Part 21). */
export const NUMBER_KEYS = ["opened", "closed", "listings", "events", "realEstate", "jobs"] as const
export type NumberKey = (typeof NUMBER_KEYS)[number]
export const NUMBER_LABELS: Record<NumberKey, { tick: string; one: string; many: string }> = {
  opened: { tick: "Openings", one: "opening", many: "openings" },
  closed: { tick: "Closings", one: "closing", many: "closings" },
  listings: { tick: "New listings", one: "new listing", many: "new listings" },
  events: { tick: "Events coming", one: "event coming", many: "events coming" },
  realEstate: { tick: "New properties", one: "new property", many: "new properties" },
  jobs: { tick: "New jobs", one: "new job", many: "new jobs" },
}

export type NumbersContent = {
  heading: string
  show: Record<NumberKey, boolean>
  /** Empty in a template. A count of zero is never kept. */
  counts: Partial<Record<NumberKey, number>>
  background: string
  space: number
}

/** The site's own forms (Part 22). */
export const SEND_US_KEYS = ["event", "tip", "listing", "person"] as const
export type SendUsKey = (typeof SEND_US_KEYS)[number]
export const SEND_US_LABELS: Record<SendUsKey, string> = {
  event: "Suggest an event",
  tip: "Send a tip",
  listing: "Add your listing",
  person: "Suggest a person",
}

export type SendUsContent = {
  heading: string
  show: Record<SendUsKey, boolean>
  /** Empty in a template. A form switched off on the site is never kept. */
  links: { key: SendUsKey; href: string }[]
  background: string
  space: number
}

export type BlockContents = { intro: IntroContent; numbers: NumbersContent; "send-us": SendUsContent } & Record<PlaceBlock, PlacesContent>

// ---------------------------------------------------------------------------
// Reading what is stored
// ---------------------------------------------------------------------------

/** How long a place's id can be. A winner's is two ids joined, 73 letters. */
export const PLACE_ID_MAX = 80

export const BLOCK_LIMITS = { heading: 160, words: 2_000, prompt: 2_000, places: 30, count: 20, highlights: 5, paragraphs: 6 } as const

const text = (value: unknown, max: number, fallback = "") => (typeof value === "string" ? value.slice(0, max) : fallback)
const tick = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback)
const whole = (value: unknown, low: number, high: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : fallback
const colour = (value: unknown, fallback: string) =>
  typeof value === "string" && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value) ? value : fallback
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
const oneOf = <Value extends string>(value: unknown, choices: readonly Value[], fallback: Value): Value =>
  (choices as readonly unknown[]).includes(value) ? (value as Value) : fallback

const readNames = (value: unknown): UsedName[] =>
  list(value)
    .map(record)
    .flatMap((each) => {
      const name = text(each.name, 200).trim()
      return name ? [{ name, href: text(each.href, 2_000), ok: tick(each.ok, false) }] : []
    })
    .slice(0, 40)

function readPlace(value: unknown): NewsletterPlace[] {
  const each = record(value)
  const key = text(each.key, 120)
  const name = text(each.name, 300)
  if (!key || !name) return []
  return [
    {
      key,
      id: text(each.id, PLACE_ID_MAX),
      name,
      href: text(each.href, 2_000),
      photo: text(each.photo, 2_000),
      when: text(each.when, 200),
      underDay: text(each.underDay, 200),
      facts: list(each.facts).flatMap((fact) => (typeof fact === "string" && fact ? [fact.slice(0, 300)] : [])).slice(0, 6),
      own: text(each.own, BLOCK_LIMITS.words),
      words: text(each.words, BLOCK_LIMITS.words),
      names: readNames(each.names),
      why: text(each.why, 300),
      day: /^\d{4}-\d{2}-\d{2}$/.test(String(each.day)) ? String(each.day) : "",
      calendar: text(each.calendar, 2_000),
      more: list(each.more)
        .map(record)
        .flatMap((line) => (typeof line.text === "string" && line.text ? [{ text: line.text.slice(0, 300), href: text(line.href, 2_000) }] : []))
        .slice(0, 6),
      same: list(each.same).flatMap((one) => (typeof one === "string" ? [one.slice(0, 120)] : [])).slice(0, 6),
      stamp: text(each.stamp, 300),
      typed: tick(each.typed, false),
    },
  ]
}

const readNarrow = (value: unknown, block: PlaceBlock): Narrowing => {
  const raw = record(value)
  return Object.fromEntries(
    PLACE_BLOCK_SETUP[block].narrow.flatMap((key) => {
      const chosen = text(raw[key], 200)
      return chosen ? [[key, chosen]] : []
    })
  )
}

/**
 * A stored block of places, read safely. It corrects and never refuses: one
 * half-typed box must not stop the rest of an email from saving.
 */
export function readPlacesContent(block: PlaceBlock, value: unknown): PlacesContent {
  const raw = record(value)
  const setup = PLACE_BLOCK_SETUP[block]
  const before = raw.before && typeof raw.before === "object" ? record(raw.before) : null
  return {
    heading: text(raw.heading, BLOCK_LIMITS.heading, setup.heading),
    count: whole(raw.count, 1, BLOCK_LIMITS.count, 5),
    images: tick(raw.images, true),
    look: oneOf(raw.look, CARD_LOOKS, "side"),
    from: oneOf(raw.from, fromChoices(block), setup.from ?? "since"),
    background: colour(raw.background, "#ffffff"),
    space: whole(raw.space, 0, 120, 20),
    button: tick(raw.button, false),
    buttonWords: text(raw.buttonWords, 80, setup.button),
    buttonColor: colour(raw.buttonColor, "#18181b"),
    seeAll: tick(raw.seeAll, false),
    seeAllWords: text(raw.seeAllWords, 80, setup.seeAll),
    narrow: readNarrow(raw.narrow, block),
    narrowNames: readNarrow(raw.narrowNames, block),
    wordsBy: oneOf(raw.wordsBy, ["ai", "own"], "ai"),
    aiPicks: tick(raw.aiPicks, false),
    prompt: text(raw.prompt, BLOCK_LIMITS.prompt),
    model: text(raw.model, 160),
    byDay: tick(raw.byDay, block === "events"),
    calendar: tick(raw.calendar, false),
    places: list(raw.places).flatMap(readPlace).slice(0, BLOCK_LIMITS.places),
    seeAllHref: text(raw.seeAllHref, 2_000),
    changed: tick(raw.changed, false),
    before: before
      ? Object.fromEntries(
          Object.entries(before)
            .slice(0, BLOCK_LIMITS.places)
            .map(([key, was]) => {
              const old = record(was)
              return [key, { words: text(old.words, BLOCK_LIMITS.words), names: readNames(old.names), typed: tick(old.typed, false) }]
            })
        )
      : null,
  }
}

/** A highlight cleared to be typed again stays as an empty one, which the email leaves out. */
function readIntroWords(raw: Record<string, unknown>): IntroWords {
  return {
    hello: text(raw.hello, 300),
    paragraphs: list(raw.paragraphs).flatMap((each) => (typeof each === "string" ? [each.slice(0, BLOCK_LIMITS.words)] : [])).slice(0, BLOCK_LIMITS.paragraphs),
    lead: text(raw.lead, 300),
    points: list(raw.points)
      .map(record)
      .flatMap((point) => (typeof point.text === "string" ? [{ key: text(point.key, 120), text: point.text.slice(0, 400), href: text(point.href, 2_000) }] : []))
      .slice(0, BLOCK_LIMITS.highlights),
    names: readNames(raw.names),
  }
}

export function readIntroContent(value: unknown): IntroContent {
  const raw = record(value)
  return {
    ...readIntroWords(raw),
    weather: tick(raw.weather, true),
    count: whole(raw.count, 0, BLOCK_LIMITS.highlights, BLOCK_LIMITS.highlights),
    signOff: text(raw.signOff, 200),
    prompt: text(raw.prompt, BLOCK_LIMITS.prompt),
    model: text(raw.model, 160),
    background: colour(raw.background, "#ffffff"),
    space: whole(raw.space, 0, 120, 20),
    before: raw.before && typeof raw.before === "object" ? readIntroWords(record(raw.before)) : null,
  }
}

export function readNumbersContent(value: unknown): NumbersContent {
  const raw = record(value)
  const show = record(raw.show)
  const counts = record(raw.counts)
  return {
    heading: text(raw.heading, BLOCK_LIMITS.heading, "Since the last newsletter"),
    show: Object.fromEntries(NUMBER_KEYS.map((key) => [key, tick(show[key], true)])) as NumbersContent["show"],
    counts: Object.fromEntries(
      NUMBER_KEYS.flatMap((key) => {
        const count = whole(counts[key], 0, 1_000_000, 0)
        return count ? [[key, count]] : []
      })
    ),
    background: colour(raw.background, "#ffffff"),
    space: whole(raw.space, 0, 120, 20),
  }
}

export function readSendUsContent(value: unknown): SendUsContent {
  const raw = record(value)
  const show = record(raw.show)
  return {
    heading: text(raw.heading, BLOCK_LIMITS.heading, "Send us something"),
    show: Object.fromEntries(SEND_US_KEYS.map((key) => [key, tick(show[key], true)])) as SendUsContent["show"],
    links: list(raw.links)
      .map(record)
      .flatMap((link) => {
        const key = SEND_US_KEYS.find((each) => each === link.key)
        const href = text(link.href, 2_000)
        return key && href ? [{ key, href }] : []
      }),
    background: colour(raw.background, "#ffffff"),
    space: whole(raw.space, 0, 120, 20),
  }
}

/** Any Newsletters block, read safely, by its kind. */
export function readBlockContent<Kind extends NewsletterBlock>(kind: Kind, value: unknown): BlockContents[Kind] {
  const read = () => {
    if (kind === "intro") return readIntroContent(value)
    if (kind === "numbers") return readNumbersContent(value)
    if (kind === "send-us") return readSendUsContent(value)
    return readPlacesContent(kind as PlaceBlock, value)
  }
  return read() as BlockContents[Kind]
}

/** A block's content in the shape the shell stores. It is plain JSON either way. */
export const asContent = (content: BlockContents[NewsletterBlock]) => content as unknown as AppEmailBlockContent

/** The content with everything a draft filled in taken out, which is what a template keeps (Part 25). */
export function emptiedContent(kind: NewsletterBlock, value: unknown): AppEmailBlockContent {
  if (kind === "intro") return asContent({ ...readIntroContent(value), ...readIntroWords({}), before: null })
  if (kind === "numbers") return asContent({ ...readNumbersContent(value), counts: {} })
  if (kind === "send-us") return asContent({ ...readSendUsContent(value), links: [] })
  return asContent({ ...readPlacesContent(kind, value), places: [], seeAllHref: "", changed: false, before: null })
}

/** The block as it is set up now, holding what the site was asked for a moment ago. What was set meanwhile stays. */
export function withFilling(kind: NewsletterBlock, now: unknown, filled: unknown): AppEmailBlockContent {
  if (kind === "numbers") return asContent({ ...readNumbersContent(now), counts: readNumbersContent(filled).counts })
  if (kind === "send-us") return asContent({ ...readSendUsContent(now), links: readSendUsContent(filled).links })
  if (!isPlaceBlock(kind)) return asContent(readBlockContent(kind, now))
  const { places, seeAllHref, changed, before } = readPlacesContent(kind, filled)
  return asContent({ ...readPlacesContent(kind, now), places, seeAllHref, changed, before })
}

/** The block as it is set up now, with the words the AI wrote for it. Its places stay as they are now. */
export function withWritten(kind: NewsletterBlock, now: unknown, written: unknown): AppEmailBlockContent {
  if (kind === "intro") {
    const { hello, paragraphs, lead, points, names, before } = readIntroContent(written)
    return asContent({ ...readIntroContent(now), hello, paragraphs, lead, points, names, before })
  }
  if (!isPlaceBlock(kind)) return asContent(readBlockContent(kind, now))
  const { places, before } = readPlacesContent(kind, written)
  const byKey = new Map(places.map((place) => [place.key, place]))
  const content = readPlacesContent(kind, now)
  return asContent({
    ...content,
    before,
    places: content.places.map((place) => {
      const again = byKey.get(place.key)
      return again ? { ...place, words: again.words, names: again.names, typed: again.typed } : place
    }),
  })
}

/** Nothing to show, so the block is left out of a draft and takes no room in the email. */
export function blockIsEmpty(kind: NewsletterBlock, value: unknown): boolean {
  if (kind === "intro") {
    const intro = readIntroContent(value)
    return !intro.hello.trim() && !intro.paragraphs.some((each) => each.trim()) && !intro.points.some((point) => point.text.trim())
  }
  if (kind === "numbers") {
    const { show, counts } = readNumbersContent(value)
    return !NUMBER_KEYS.some((key) => show[key] && counts[key])
  }
  if (kind === "send-us") {
    const { show, links } = readSendUsContent(value)
    return !links.some((link) => show[link.key])
  }
  return readPlacesContent(kind, value).places.length === 0
}

/** The newsletter blocks of an email, each with its place in it. The shell's own six are left out. */
export function newsletterBlocksOf(blocks: BroadcastBlock[]): { id: string; kind: NewsletterBlock; content: AppEmailBlockContent }[] {
  return blocks.flatMap((block) =>
    block.kind === "app" && isNewsletterBlock(block.appKind) ? [{ id: block.id, kind: block.appKind, content: block.content }] : []
  )
}

/** Every place an email holds, with the block it is in. */
export function placesIn(blocks: BroadcastBlock[]): { blockId: string; block: PlaceBlock; place: NewsletterPlace }[] {
  return newsletterBlocksOf(blocks).flatMap(({ id, kind, content }) =>
    isPlaceBlock(kind) ? readPlacesContent(kind, content).places.map((place) => ({ blockId: id, block: kind, place })) : []
  )
}
