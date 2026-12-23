import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * In Draft a plan and Suggest Ideas on a trip with no destination: a box to
 * type one, in place of an error that sent you to Trip settings (Travel polish
 * 5, part 21). Saving it saves the trip's destination, then the AI is asked.
 */
export function MissingDestination({ onSaved }: { onSaved: () => void }) {
  const save = useSaveTrip()
  const id = React.useId()
  const [text, setText] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    const destination = text.trim()
    if (!destination) {
      setInvalid(true)
      showErrorToast("Type where the trip is going first.")
      return
    }
    setSaving(true)
    const ok = await save({ destination })
    setSaving(false)
    if (ok) onSaved()
  }

  return (
    <form className="grid gap-2 py-2" onSubmit={(event) => void submit(event)}>
      <Label htmlFor={id}>Destination</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          autoFocus
          value={text}
          maxLength={120}
          placeholder="Kyoto, Japan"
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-why`}
          onChange={(event) => {
            setText(event.target.value)
            setInvalid(false)
          }}
        />
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2Icon className="size-4 animate-spin" /> : null}
          Save
        </Button>
      </div>
      <p id={`${id}-why`} className="text-xs text-muted-foreground">
        The AI needs to know where the trip is going. It starts once this is saved.
      </p>
    </form>
  )
}
