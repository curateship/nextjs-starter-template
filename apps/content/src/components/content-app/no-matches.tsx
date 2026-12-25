import { Button } from "@/components/ui/button"

/** A list with nothing to show for its words or filters: what was asked, and a button that brings the list back. */
export function NoMatches({
  words,
  noun,
  clearLabel = "Clear filters",
  onClear,
}: {
  words: string
  noun: string
  /** "Clear search" for a list with a search and no filters. */
  clearLabel?: string
  onClear: () => void
}) {
  return (
    <span className="grid justify-items-center gap-2">
      {words.trim() ? `No ${noun} match "${words.trim()}".` : `No ${noun} match those filters.`}
      <Button type="button" variant="outline" size="sm" onClick={onClear}>
        {clearLabel}
      </Button>
    </span>
  )
}
