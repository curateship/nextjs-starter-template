import { NARROW_LABELS, PLACE_BLOCK_SETUP, type NarrowKey, type Narrowing, type PlaceBlock } from "@/lib/newsletters/block-types"

/** What a block can be limited to on this site today (task newsletters/01, Part 15). */
type NarrowOption = { id: string; name: string }
export type NarrowOptions = Record<PlaceBlock, Partial<Record<NarrowKey, NarrowOption[]>>>

/** A narrowing whose category or kind was deleted: which one it was and what it was called. */
type LostNarrowing = { key: NarrowKey; name: string }

/** The narrowing with everything deleted since taken off it, and what that was. */
export function liveNarrowing(
  block: PlaceBlock,
  content: { narrow: Narrowing; narrowNames: Narrowing },
  options: NarrowOptions
): { narrow: Narrowing; lost: LostNarrowing[] } {
  const narrow: Narrowing = {}
  const lost: LostNarrowing[] = []
  for (const key of PLACE_BLOCK_SETUP[block].narrow) {
    const chosen = content.narrow[key]
    if (!chosen) continue
    if (options[block][key]?.some((option) => option.id === chosen)) narrow[key] = chosen
    else lost.push({ key, name: content.narrowNames[key] ?? "" })
  }
  return { narrow, lost }
}

/** "The category "Jazz" was deleted, so this block is not limited to it any more." */
export const lostText = ({ key, name }: LostNarrowing) =>
  `The ${NARROW_LABELS[key].toLowerCase()} ${name ? `"${name}" ` : "it was limited to "}was deleted, so this block is not limited to it any more.`
