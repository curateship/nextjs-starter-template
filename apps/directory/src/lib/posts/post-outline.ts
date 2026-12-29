/**
 * Moving a whole section of a post from its Outline (task posts/01, Part 8).
 * A section is a heading and everything under it, down to the next heading of
 * the same or a higher level, so its listing cards, photos and tables go with
 * it. Positions count the post's top-level blocks.
 */

export type OutlineHeading = {
  /** Which top-level block it is. */
  index: number
  /** 2 is the biggest. */
  level: number
}

export type SectionMove = {
  /** The first block of the section, and the one after its last. */
  start: number
  end: number
  /** The block it goes in front of, counted before anything moved. */
  before: number
}

function sectionEnd(headings: readonly OutlineHeading[], at: number, blocks: number): number {
  const heading = headings[at]!
  return headings.slice(at + 1).find((next) => next.level <= heading.level)?.index ?? blocks
}

/**
 * Where a section goes when its heading is dropped on another: before it when
 * moving up, after that heading's own section when moving down. Null when it
 * was dropped on itself or inside itself, which moves nothing.
 */
export function sectionMove(
  headings: readonly OutlineHeading[],
  from: number,
  to: number,
  blocks: number
): SectionMove | null {
  const heading = headings[from]
  const target = headings[to]
  if (!heading || !target || from === to) return null
  const start = heading.index
  const end = sectionEnd(headings, from, blocks)
  const before = to < from ? target.index : sectionEnd(headings, to, blocks)
  return before >= start && before <= end ? null : { start, end, before }
}
