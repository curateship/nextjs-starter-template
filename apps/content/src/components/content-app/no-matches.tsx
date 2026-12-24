import { Button } from "@/components/ui/button"

/** A list with nothing to show for its words or filters: what was asked, and Clear filters. */
export function NoMatches({ words, noun, onClear }: { words: string; noun: string; onClear: () => void }) {
  return (
    <span className="grid justify-items-center gap-2">
      {words.trim() ? `No ${noun} match "${words.trim()}".` : `No ${noun} match those filters.`}
      <Button type="button" variant="outline" size="sm" onClick={onClear}>
        Clear filters
      </Button>
    </span>
  )
}
