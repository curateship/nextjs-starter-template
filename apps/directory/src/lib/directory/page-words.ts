/**
 * The title and the line under it of the public pages whose words were fixed in
 * the code until polish/41 (Part 22, 1 Jan 2027). Saved in `page_words`, and an
 * empty answer means the starting words, so nothing changes on a site until its
 * admin types something. The Directory and Posts pages keep theirs with the
 * rest of their settings. Browser-safe: the ⋮, the server and the pages read it.
 */

export const WORDED_PAGES = ["events", "festivals", "jobs", "deals", "awards", "real-estate", "people", "city-tracker", "my", "my-business"] as const
export type WordedPage = (typeof WORDED_PAGES)[number]

export type PageWords = { title: string; intro: string }

export const PAGE_TITLE_MAX = 60
export const PAGE_INTRO_MAX = 200

/** What each page is called until its admin types something. */
const STARTING_TITLES: Record<WordedPage, string> = {
  events: "Events",
  festivals: "Festivals",
  jobs: "Jobs",
  deals: "Deals",
  awards: "Awards",
  "real-estate": "Real estate",
  people: "People",
  "city-tracker": "City tracker",
  my: "Hi {name}",
  // The business's own name is always there, so nothing stands over it until it is typed.
  "my-business": "",
}

/** The line each page starts with. Events' own line about the time zone always stays, so it starts with no other. */
function startingIntro(page: WordedPage, siteName: string): string {
  switch (page) {
    case "jobs":
      return `Open jobs at places on ${siteName}.`
    case "deals":
      return `Current offers from places on ${siteName}.`
    case "real-estate":
      return `Places for sale and for rent on ${siteName}.`
    case "people":
      return `The people behind the places on ${siteName}.`
    case "city-tracker":
      return "What is opening, closing and under construction."
    case "my":
      return `Your account on ${siteName}.`
    case "my-business":
      return `Your business on ${siteName}.`
    default:
      return ""
  }
}

export const startingPageWords = (page: WordedPage, siteName: string): PageWords => ({
  title: STARTING_TITLES[page],
  intro: startingIntro(page, siteName),
})

const words = (typed: unknown, max: number) => (typeof typed === "string" ? typed.replace(/\s+/g, " ").trim().slice(0, max) : "")

/** What was typed for every page, an empty answer where nothing was. */
export function cleanPageWords(value: unknown): Record<WordedPage, PageWords> {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  return Object.fromEntries(
    WORDED_PAGES.map((page) => {
      const typed = raw[page] && typeof raw[page] === "object" ? (raw[page] as Record<string, unknown>) : {}
      return [page, { title: words(typed.title, PAGE_TITLE_MAX), intro: words(typed.intro, PAGE_INTRO_MAX) }]
    })
  ) as Record<WordedPage, PageWords>
}

/** What a visitor reads: the typed words, and the starting ones where there are none. */
export function shownPageWords(page: WordedPage, typed: PageWords, siteName: string): PageWords {
  const start = startingPageWords(page, siteName)
  return { title: typed.title || start.title, intro: typed.intro || start.intro }
}

/** "Hi {name}" with the reader's first name in it, and without one where the account has no name. */
export const withFirstName = (title: string, name: string) => title.replace(/\s*\{name\}/g, (found) => found.replace("{name}", name.trim().split(/\s+/)[0] ?? "").trimEnd())

/** The public pages with a dashboard of their own. Each can be switched off in Admin, Pages, and in that dashboard's ⋮. */
export const DASHBOARD_PAGES = ["/directory", "/events", "/jobs", "/posts", "/real-estate", "/people", "/city-tracker"] as const
export type DashboardPagePath = (typeof DASHBOARD_PAGES)[number]
