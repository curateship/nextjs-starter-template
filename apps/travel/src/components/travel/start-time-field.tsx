import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * The start time of an activity: in its ⋮, New activity and Paste a booking.
 * An Ideas card has no day, so it can't have a time either, and the field
 * says why it is off (Travel polish 3, part 20).
 */
export function StartTimeField({
  id,
  value,
  inIdeas,
  onChange,
  onBlur,
}: {
  id: string
  value: string
  /** The card is in Ideas rather than on a day. */
  inIdeas: boolean
  onChange: (next: string) => void
  onBlur?: () => void
}) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>Start time</Label>
      <Input
        id={id}
        type="time"
        value={value}
        disabled={inIdeas}
        aria-describedby={inIdeas ? `${id}-why` : undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      {inIdeas ? (
        <p id={`${id}-why`} className="text-xs text-muted-foreground">
          Pick a day first.
        </p>
      ) : null}
    </div>
  )
}
