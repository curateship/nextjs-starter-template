import { and, eq, inArray } from "drizzle-orm"

import type { NewsletterPlace, PlaceBlock, UsedName } from "@/lib/newsletters/block-types"
import { findWords } from "@/lib/newsletters/word-pieces"
import { categories } from "@/server/directory/schema"
import { openBlocks, PLACE_SOURCES } from "@/server/newsletters/sources"
import type { SourceContext } from "@/server/newsletters/sources/shared"

/**
 * The names the AI used, each matched to something real (Part 42).
 *
 * - **A place in the draft** wins, then a place anywhere on the site. Both link
 *   to their page.
 * - **A name the site's own facts already say,** such as an event's venue or a
 *   neighbourhood, is fine without a link.
 * - **Anything else is marked,** and Review and send stays shut until somebody
 *   says what to do with it. Two places on the site with one name count as
 *   nothing found, because the wrong link is worse than a mark.
 */

const same = (a: string, b: string) => plain(a) === plain(b)
const plain = (name: string) => name.trim().toLowerCase().replace(/[‘’]/g, "'").replace(/^the\s+/, "").replace(/\s+/g, " ")

/** Whether the site's own words about the draft's places say this name. */
const isSaid = (name: string, said: string) => findWords(said, name).length > 0

export type NameMatcher = (text: string, names: readonly string[], about?: string) => Promise<UsedName[]>

/** Ready to match any number of texts of one draft. `known` holds names that need no link, such as the city's. */
export async function nameMatcher(places: NewsletterPlace[], known: string[], context: SourceContext): Promise<NameMatcher> {
  const { site, database, neighbourhoodCategoryId } = context
  const areas = neighbourhoodCategoryId
    ? await database.select({ name: categories.name }).from(categories).where(and(eq(categories.workspaceId, site.id), inArray(categories.parentId, [neighbourhoodCategoryId])))
    : []
  const said = [site.name, ...known, ...areas.map((area) => area.name), ...places.flatMap((place) => [place.name, place.own, place.when, ...place.facts, ...place.more.map((more) => more.text)])].join("\n")
  let open: PlaceBlock[] | null = null
  const looked = new Map<string, Promise<string>>()

  /** The page of the one place on the site with this name, or "" for none or several. */
  const onSite = async (name: string) => {
    open ??= [...(await openBlocks(site.id, database))].filter((block) => block !== "voting" && block !== "winners" && block !== "festival")
    const found = await Promise.all(open.map((block) => PLACE_SOURCES[block].find({ narrow: {}, window: null, limit: 10, words: name }, context)))
    const pages = new Map(found.flat().filter((place) => same(place.name, name)).map((place) => [place.same.at(-1), place.href]))
    return pages.size === 1 ? [...pages.values()][0] : ""
  }

  /** `about` is the key of the place the text is under, whose own name needs no link there. */
  return async (text, names, about) => {
    const used = [...new Set(names.map((name) => name.trim()).filter((name) => name && findWords(text, name).length))]
    return Promise.all(
      used.map(async (name): Promise<UsedName> => {
        const mine = places.filter((place) => same(place.name, name))
        if (mine.some((place) => place.key === about)) return { name, href: "", ok: true }
        if (mine[0]) return { name, href: mine[0].href, ok: true }
        if (!looked.has(name)) looked.set(name, onSite(name))
        const href = await looked.get(name)!
        return { name, href, ok: Boolean(href) || isSaid(name, said) }
      })
    )
  }
}
