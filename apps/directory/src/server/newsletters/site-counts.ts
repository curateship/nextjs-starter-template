import { hasPassed } from "@/lib/city-tracker/tracker-date"
import { countNews } from "@/lib/city-tracker/tracker-numbers"
import type { NumberKey, SendUsKey } from "@/lib/newsletters/block-types"
import { blockWindow, type IssueDates } from "@/lib/newsletters/windows"
import { siteDay } from "@/lib/posts/site-day"
import { readTrackerHistory } from "@/server/city-tracker/history"
import { readPageVisibility } from "@/server/content/pages"
import { PLACE_SOURCES } from "@/server/newsletters/sources"
import { wholeAddress, type SourceContext } from "@/server/newsletters/sources/shared"
import type { PlaceBlock } from "@/lib/newsletters/block-types"

/** More than any site publishes in a month. A count this high says so by stopping here. */
const COUNT_LIMIT = 1_000

/**
 * The Numbers block's counts (Part 21). A new listing, property and job is
 * counted by the same reader that fills their blocks, and openings and closings
 * by City tracker's own counter, so the email and the site never disagree. A
 * page that is switched off counts nothing.
 */
export async function readSiteCounts(
  dates: IssueDates,
  open: ReadonlySet<PlaceBlock>,
  context: SourceContext
): Promise<Partial<Record<NumberKey, number>>> {
  const since = blockWindow("since", dates)
  const count = async (block: PlaceBlock, window = since) =>
    open.has(block) ? (await PLACE_SOURCES[block].find({ narrow: {}, window, limit: COUNT_LIMIT }, context)).length : 0
  const tracker = async () => {
    if (!open.has("tracker") || since.ahead) return { opened: 0, closed: 0 }
    const [from, to] = [siteDay(context.timeZone, since.from), siteDay(context.timeZone, since.to)]
    const { news } = await readTrackerHistory(context.site.id, context.today, context.database)
    // Only an exact day can be inside a few days. "Fall 2026" is not news of this week.
    const { opened, closed } = countNews(news.filter(({ date }) => date.exact === "day" && !hasPassed(date, from) && date.start <= to))
    return { opened, closed }
  }
  const [places, listings, events, realEstate, jobs] = await Promise.all([
    tracker(),
    count("listings"),
    count("events", blockWindow("next7", dates)),
    count("real-estate"),
    count("jobs"),
  ])
  return { ...places, listings, events, realEstate, jobs }
}

/** The site's own forms (Part 22): each one's page and the page it is about both have to be open to everyone. */
const FORMS: Record<SendUsKey, { path: string; about: string }> = {
  event: { path: "/add-event", about: "/events" },
  tip: { path: "/send-a-tip", about: "/city-tracker" },
  listing: { path: "/add-listing", about: "/directory" },
  person: { path: "/add-person", about: "/people" },
}

export async function openForms({ site, database }: SourceContext): Promise<{ key: SendUsKey; href: string }[]> {
  const forms = await Promise.all(
    (Object.keys(FORMS) as SendUsKey[]).map(async (key) => {
      const { path, about } = FORMS[key]
      const [form, page] = await Promise.all([readPageVisibility(site.id, path, database), readPageVisibility(site.id, about, database)])
      return form === "everyone" && page === "everyone" ? [{ key, href: wholeAddress(path, site.url) }] : []
    })
  )
  return forms.flat()
}
