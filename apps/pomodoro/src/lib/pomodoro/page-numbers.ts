/**
 * The page numbers a pager shows, counted from 0, with null where some are
 * left out: 1 2 3 … 40. The first and last always show, and three in a row
 * around the page you are on. Up to seven pages all show.
 */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index)
  const from = Math.min(Math.max(page - 1, 0), pages - 3)
  const shown = [...new Set([0, from, from + 1, from + 2, pages - 1])]
  return shown.flatMap((number, index) => {
    const skipped = index ? number - shown[index - 1] - 1 : 0
    // A gap of one page is that page: "1 … 3" would hide no more than it shows.
    return skipped === 1 ? [number - 1, number] : skipped ? [null, number] : [number]
  })
}
