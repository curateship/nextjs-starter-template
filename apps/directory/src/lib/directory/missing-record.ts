import { directoryTitle } from "@/lib/directory/public-seo"

/** The seven kinds of page with an "isn't here" page of their own, by the name `forwardOldAddress` uses. */
const MISSING = {
  event: { title: "That event isn't here", list: "/events", link: "See all events" },
  job: { title: "That job isn't here", list: "/jobs", link: "See all jobs" },
  promotion: { title: "That deal isn't here", list: "/deals", link: "See all deals" },
  property: { title: "That property isn't here", list: "/real-estate", link: "See all properties" },
  listing: { title: "That listing isn't here", list: "/directory", link: "See all listings" },
  person: { title: "That person isn't here", list: "/people", link: "See all people" },
  "tracker-place": { title: "That place isn't here", list: "/city-tracker", link: "See City tracker" },
} as const

/** The words for what a not-found answer says is missing, or null when it names nothing. */
export function missingWords(data: unknown) {
  const missing = (data as { missing?: unknown } | undefined)?.missing
  return typeof missing === "string" && Object.hasOwn(MISSING, missing) ? MISSING[missing as keyof typeof MISSING] : null
}

/**
 * The browser tab for one of those pages. A page that failed for another
 * reason keeps the app's own title. The site's name comes with the answer: a
 * miss is worked out before the root route has read the name.
 */
export function missingHead(match: { status: string; error?: unknown }) {
  if (match.status !== "notFound") return {}
  const data = (match.error as { data?: { site?: string } } | undefined)?.data
  const words = missingWords(data)
  return words ? { meta: [{ title: directoryTitle(words.title, data?.site ?? "") }] } : {}
}
