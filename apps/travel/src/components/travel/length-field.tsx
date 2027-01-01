import * as React from "react"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatMinutes } from "@/lib/travel/board"
import { LENGTHS, parseLength } from "@/lib/travel/lengths"
import { showErrorToast } from "@/lib/toast/error-toast"

const NONE = "none"
const OTHER = "other"
const UNTIL = "until"

/**
 * How long it takes, in New activity and on an open one: from the list, or typed (Travel features 9, part 35). None counts as an hour. The
 * first row runs it until the next activity (part 37), and stays so as the start time changes.
 */
export function LengthField({
  id,
  value,
  until = null,
  untilNext = false,
  onChange,
  onCommit,
}: {
  id: string
  value: number | null
  /** The time the next activity starts, such as "1:00 PM". Null with nothing after it. */
  until?: string | null
  /** The length is up to that time. */
  untilNext?: boolean
  onChange: (minutes: number | null, untilNext: boolean) => void
  /** One picked from the list, or left in the box, for a field that saves by itself. */
  onCommit?: (minutes: number | null) => void
}) {
  const [typing, setTyping] = React.useState(false)
  const [text, setText] = React.useState("")
  const toNext = untilNext && until !== null
  const typed = !toNext && (typing || (value !== null && !LENGTHS.includes(value)))
  function leave() {
    if (!text.trim()) return
    const minutes = parseLength(text)
    if (minutes === null) showErrorToast("Type the length as hours and minutes, such as 1h 45m.")
    else onCommit?.(minutes)
  }
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>Length</Label>
      <Select
        value={toNext ? UNTIL : typed ? OTHER : value === null ? NONE : String(value)}
        onValueChange={(next) => {
          setTyping(next === OTHER)
          setText("")
          if (next === UNTIL) onChange(null, true)
          else if (next !== OTHER) {
            const minutes = next === NONE ? null : Number(next)
            onChange(minutes, false)
            onCommit?.(minutes)
          }
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {until === null ? null : <SelectItem value={UNTIL}>Until {until}</SelectItem>}
          <SelectItem value={NONE}>
            <span className="text-muted-foreground">No length</span>
          </SelectItem>
          {LENGTHS.map((minutes) => (
            <SelectItem key={minutes} value={String(minutes)}>
              {formatMinutes(minutes)}
            </SelectItem>
          ))}
          <SelectItem value={OTHER}>Other</SelectItem>
        </SelectContent>
      </Select>
      {typed ? (
        <Input
          aria-label="Length, such as 1h 45m"
          placeholder="1h 45m"
          autoFocus={typing}
          value={text || (value === null || typing ? text : formatMinutes(value))}
          onChange={(event) => {
            setText(event.target.value)
            const minutes = parseLength(event.target.value)
            if (minutes !== null || !event.target.value.trim()) onChange(minutes, false)
          }}
          onKeyDown={(event) => {
            // A form sends itself on Enter. One that saves by itself has only this.
            if (event.key !== "Enter" || !onCommit) return
            event.preventDefault()
            leave()
          }}
          onBlur={leave}
        />
      ) : null}
    </div>
  )
}
