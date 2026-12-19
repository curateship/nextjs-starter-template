import { Button } from "@/components/ui/button"

/**
 * What a search or filter that hides everything says, with Clear filters
 * beside it: on a trip's Board and List, the Trips table, and Places as a
 * list or a map (Travel polish 3, part 17).
 */
export function NoMatchLine({ children, onClear }: { children: React.ReactNode; onClear: () => void }) {
  return (
    // A table cell centres its words and keeps them on one line; here they start at the left and wrap on a phone.
    <div className="flex flex-wrap items-center justify-between gap-2 text-left whitespace-normal">
      <p className="text-sm text-muted-foreground">{children}</p>
      <Button type="button" variant="outline" size="sm" onClick={onClear}>
        Clear filters
      </Button>
    </div>
  )
}
