/**
 * How a site's posts look to readers, in Settings → Directory (task posts/01,
 * Parts 39, 49, 52, 53 and 62). Browser-safe: the settings card, the server
 * and the public pages all read these answers.
 */

export const POST_LOOKS = ["photo", "row", "title"] as const
export type PostLook = (typeof POST_LOOKS)[number]
export const POST_LOOK_LABELS: Record<PostLook, string> = {
  photo: "Photo cards",
  row: "Rows with a small photo",
  title: "Titles only",
}

/** The extras on a post's page, in the order the settings card lists them. */
export const POST_EXTRAS = [
  "places",
  "map",
  "contentsOnPhone",
  "readingLine",
  "biggerText",
  "share",
  "nextPrevious",
  "mostRead",
  "signUp",
] as const
export type PostExtra = (typeof POST_EXTRAS)[number]
export type PostExtras = Record<PostExtra, boolean>

export const POST_EXTRA_LABELS: Record<PostExtra, { label: string; hint: string }> = {
  places: { label: "Places at a glance", hint: "A folding list of the places in the post, when it has three or more." },
  map: { label: "Map of the places", hint: "Pins for the places in the post, when two or more are on the map. It needs the Directory page's map switched on, with its key." },
  contentsOnPhone: { label: "Contents on a phone", hint: "A button in the corner that opens the headings." },
  readingLine: { label: "Reading line", hint: "A thin line along the top that fills as the reader goes down the post." },
  biggerText: { label: "Bigger text", hint: "A button with three sizes. The reader's browser remembers it." },
  share: { label: "Share buttons", hint: "Copy link, the phone's own share list, Facebook and Email." },
  nextPrevious: { label: "Next and previous post", hint: "By published date, or the parts before and after in a series." },
  mostRead: { label: "Most read beside a post", hint: "Up to five posts from the last 7 days, on a wide screen." },
  signUp: { label: "Sign-up box at the end", hint: "It needs the site's email sending to be set up." },
}

export type PostSettings = {
  /** What the Posts page is called. Empty means Posts. */
  pageName: string
  /** One line under it. */
  pageLine: string
  /** Whether the first post on the Posts page is large. */
  lead: boolean
  look: PostLook
  /** On a category page: posts above its places, not under them. */
  abovePlaces: boolean
  extras: PostExtras
}

export const POSTS_PAGE_NAME_MAX = 60
export const POSTS_PAGE_LINE_MAX = 200
export const DEFAULT_POSTS_PAGE_NAME = "Posts"

/** What every site has until its admin changes something. */
const POST_SETTING_DEFAULTS: PostSettings = {
  pageName: "",
  pageLine: "",
  lead: true,
  look: "photo",
  abovePlaces: false,
  extras: {
    places: true,
    map: true,
    contentsOnPhone: true,
    readingLine: true,
    biggerText: true,
    share: true,
    nextPrevious: true,
    mostRead: true,
    signUp: true,
  },
}

export function postsPageName(settings: Pick<PostSettings, "pageName">): string {
  return settings.pageName || DEFAULT_POSTS_PAGE_NAME
}

/** "All posts" and "See all posts", with the site's own name for them. */
export function allPostsText(pageName: string): string {
  return `All ${pageName.charAt(0).toLowerCase()}${pageName.slice(1)}`
}
export function seeAllPostsText(pageName: string): string {
  return `See ${allPostsText(pageName).replace(/^All/, "all")}`
}

export function readPostLook(value: unknown, fallback: PostLook = "photo"): PostLook {
  return POST_LOOKS.find((look) => look === value) ?? fallback
}

/** Saved settings read safely: anything missing or unknown is the starting answer. */
export function cleanPostSettings(value: unknown): PostSettings {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const extras = raw.extras && typeof raw.extras === "object" ? (raw.extras as Record<string, unknown>) : {}
  const text = (from: unknown, max: number) => (typeof from === "string" ? from.replace(/\s+/g, " ").trim().slice(0, max) : "")
  const yes = (from: unknown, fallback: boolean) => (typeof from === "boolean" ? from : fallback)
  return {
    pageName: text(raw.pageName, POSTS_PAGE_NAME_MAX),
    pageLine: text(raw.pageLine, POSTS_PAGE_LINE_MAX),
    lead: yes(raw.lead, POST_SETTING_DEFAULTS.lead),
    look: readPostLook(raw.look),
    abovePlaces: yes(raw.abovePlaces, POST_SETTING_DEFAULTS.abovePlaces),
    extras: Object.fromEntries(
      POST_EXTRAS.map((extra) => [extra, yes(extras[extra], POST_SETTING_DEFAULTS.extras[extra])])
    ) as PostExtras,
  }
}
