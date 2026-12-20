import { Button } from "@/components/ui/button"

/**
 * In place of an AI button's price when it could not be read, with Try again
 * (Tyler, 19 Dec 2026, picking "AI buttons always show their price";
 * `workspace/docs/price-before-you-press.md`). The AI button itself still works.
 */
export function PriceUnread({ onRetry }: { onRetry: () => void }) {
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
      The price could not be read.
      <Button type="button" variant="link" size="xs" className="px-0" onClick={onRetry}>
        Try again
      </Button>
    </p>
  )
}
