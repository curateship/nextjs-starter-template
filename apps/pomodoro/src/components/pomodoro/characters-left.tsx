import { isNearlyFull } from "@/components/shared/character-count"
import { cn } from "@/lib/utils"

/** "12 characters left" under a capped box, shown only for the last twenty. */
export function CharactersLeft({ value, max, className }: { value: string; max: number; className?: string }) {
  const left = max - value.length
  return (
    <p aria-live="polite" className={cn("text-xs text-muted-foreground empty:hidden", className)}>
      {isNearlyFull(value, max) ? `${left} ${left === 1 ? "character" : "characters"} left` : null}
    </p>
  )
}
