import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { placesIn, type NewsletterPlace, type PlaceBlock } from "@/lib/newsletters/block-types"
import { openBlocks, PLACE_SOURCES } from "@/server/newsletters/sources"
import type { Found, SourceContext } from "@/server/newsletters/sources/shared"

/** Something on the site that is not what an open draft says any more (Part 47). */
export type PlaceChange = {
  key: string
  /** Finishes "Winter Night Market …": "was cancelled". */
  what: string
  /** It can't be shown any more, so it is no use to a reader. A new time or price is only worth a look. */
  gone: boolean
}

function difference(was: NewsletterPlace, is: Found): string {
  if (is.stamp === was.stamp) return ""
  if (is.name !== was.name) return `is called "${is.name}" now`
  return `says "${[is.when, ...is.facts].filter(Boolean).join(", ")}" on the site now`
}

async function changesOf(block: PlaceBlock, places: NewsletterPlace[], open: boolean, context: SourceContext): Promise<PlaceChange[]> {
  if (!open) return places.map(({ key }) => ({ key, what: "is on a page that is not open to everyone now", gone: true }))
  const ids = places.map((place) => place.id)
  const now = new Map((await PLACE_SOURCES[block].find({ narrow: {}, window: null, limit: ids.length, only: ids }, context)).map((each) => [each.key, each]))
  const missing = places.filter((place) => !now.has(place.key)).map((place) => place.id)
  const why = missing.length ? await PLACE_SOURCES[block].gone(missing, context) : new Map<string, string>()
  return places.flatMap((place): PlaceChange[] => {
    const is = now.get(place.key)
    if (!is) return [{ key: place.key, what: why.get(place.id) ?? "was taken down", gone: true }]
    const what = difference(place, is)
    return what ? [{ key: place.key, what, gone: false }] : []
  })
}

/** Each place of a draft compared with its own record, through the reader that filled it. */
export async function placeChanges(blocks: BroadcastBlock[], context: SourceContext): Promise<PlaceChange[]> {
  const byBlock = new Map<PlaceBlock, NewsletterPlace[]>()
  for (const { block, place } of placesIn(blocks)) byBlock.set(block, [...(byBlock.get(block) ?? []), place])
  if (!byBlock.size) return []
  const open = await openBlocks(context.site.id, context.database)
  return (await Promise.all([...byBlock].map(([block, places]) => changesOf(block, places, open.has(block), context)))).flat()
}
