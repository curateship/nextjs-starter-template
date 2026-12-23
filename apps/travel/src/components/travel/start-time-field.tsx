import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * The start time of an activity: in its ⋮, New activity and Paste a booking.
 * An Ideas card has no day, so it can't have a time either, and the field
 * says why it is off (Travel polish 3, part 20). Clear shows while a time is
 * set (Travel polish 5, part 16).
 */
export function StartTimeField({
  id,
  value,
  inIdeas,
  onChange,
  onClear = () => onChange(""),
  onBlur,
}: {
  id: string
  value: string
  /** The card is in Ideas rather than on a day. */
  inIdeas: boolean
  onChange: (next: string) => void
  /** Clear, where emptying the box has to save too. */
  onClear?: () => void
  onBlur?: () => void
}) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>Start time</Label>
      <div className="flex items-center gap-1">
        <Input
          id={id}
          type="time"
          className="min-w-0 flex-1"
          value={value}
          disabled={inIdeas}
          aria-describedby={inIdeas ? `${id}-why` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
        {value && !inIdeas ? (
          <Button
            type="button"
            variant="ghost"
            className="shrink-0 px-2"
            aria-label="Clear the start time"
            // The box keeps the cursor, so leaving it doesn't save the old time just before Clear takes it off.
            onMouseDown={(event) => event.preventDefault()}
            onClick={onClear}
          >
            Clear
          </Button>
        ) : null}
      </div>
      {inIdeas ? (
        <p id={`${id}-why`} className="text-xs text-muted-foreground">
          Pick a day first.
        </p>
      ) : null}
    </div>
  )
}
