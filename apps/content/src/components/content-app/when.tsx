import { Hint } from "@/components/social/hint"
import { listTimeText } from "@/lib/content-app/list-time"
import { formatDateTime } from "@/lib/format/format-time"

/** A time in a list, with its full date and clock time on hover (Polish/22 Part 2). `never` is said when it hasn't happened. */
export function When({ at, never = "Never" }: { at: string | Date | null; never?: string }) {
  if (!at) return <span className="text-muted-foreground">{never}</span>
  return (
    <Hint label={formatDateTime(at)}>
      <span className="whitespace-nowrap">{listTimeText(at)}</span>
    </Hint>
  )
}
