const folded = (tag: string) => tag.toLowerCase()

/** One of each tag, capital letters aside, the first spelling staying: "Beach, beach" is one tag. */
export function onePerTag(tags: readonly string[]) {
  const seen = new Set<string>()
  return tags.filter((tag) => (seen.has(folded(tag)) ? false : seen.add(folded(tag))))
}

/** Whether a list holds this tag, capital letters aside. */
export function hasTag(tags: readonly string[], tag: string) {
  return tags.some((each) => folded(each) === folded(tag))
}

/**
 * A trip's tags as they're saved (Travel polish 5, part 27): a tag typed in
 * other capitals takes the spelling on the person's other trips, so "beach"
 * and "Beach" never become two tags. A spelling another trip has already is
 * kept, otherwise the one on the most trips wins. A tag already on this trip
 * stays as it is, and one on no other trip is spelled as typed.
 */
export function spellTags(typed: readonly string[], onThisTrip: readonly string[], onOtherTrips: readonly (readonly string[])[]) {
  const uses = new Map<string, number>()
  for (const tags of onOtherTrips) for (const tag of new Set(tags)) uses.set(tag, (uses.get(tag) ?? 0) + 1)
  const spellings = [...uses.entries()].sort(([a, inA], [b, inB]) => inB - inA || a.localeCompare(b)).map(([tag]) => tag)
  return onePerTag(
    typed.map((tag) =>
      onThisTrip.includes(tag) || uses.has(tag) ? tag : (spellings.find((each) => folded(each) === folded(tag)) ?? tag)
    )
  )
}

/**
 * What a tag renamed on every trip will be called, and whether that joins it
 * with a tag already there (Travel features 8, part 9). A name another tag has
 * in other capitals takes that tag's spelling, as `spellTags` does, and
 * changing only a tag's own capitals joins nothing. `trips` is every trip's
 * tags, the ones in the Bin included.
 */
export function renamedTag(from: string, to: string, trips: readonly (readonly string[])[]) {
  const others = trips.map((tags) => tags.filter((tag) => !hasTag([tag], from)))
  const [tag] = spellTags([to], [], others)
  return { tag, joins: others.some((tags) => hasTag(tags, tag)) }
}

/** One trip's tags with a tag renamed, or gone when `to` is null. A trip that had both keeps one. */
export function replaceTag(tags: readonly string[], from: string, to: string | null) {
  return onePerTag(tags.flatMap((tag) => (hasTag([tag], from) ? (to === null ? [] : [to]) : [tag])))
}
