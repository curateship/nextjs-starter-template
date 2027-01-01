import * as React from "react"
import { ExternalLinkIcon, Loader2Icon, PhoneIcon } from "lucide-react"

import { SavingInput } from "@/components/travel/saving-fields"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { missingLine } from "@/lib/travel/maps-fill"
import { phoneLink } from "@/lib/travel/phone-link"
import { webAddress } from "@/lib/travel/schemas"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * A place's web addresses, phone and Google Maps link, as an activity on a
 * trip and a saved place (Travel features 7, part 3) both show them.
 */

/** For a field whose own line already names it: its label is then for a screen reader alone (Tyler, 4 Nov 2026: "Remove all these duplicate labels"). */
type LabelHidden = { labelHidden?: boolean }

/** A web address that saves itself, with a button to open it in a new tab. */
export function LinkField({
  id,
  label,
  labelHidden = false,
  value,
  onSave,
}: {
  id: string
  label: string
  value: string | null
  onSave: (next: string | null) => Promise<boolean>
} & LabelHidden) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className={cn(labelHidden && "sr-only")}>
        {label}
      </Label>
      <div className="flex gap-2">
        <SavingInput
          id={id}
          type="url"
          inputMode="url"
          value={value ?? ""}
          maxLength={500}
          placeholder="example.com"
          onSave={async (next) => {
            const text = next.trim()
            if (!text) return onSave(null)
            // A bare "example.com" is read as https://example.com.
            const full = /^https?:\/\//i.test(text) ? text : `https://${text}`
            if (!webAddress.safeParse(full).success) {
              showErrorToast("Type a web address, such as example.com.")
              return false
            }
            return onSave(full)
          }}
        />
        {value ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button asChild type="button" variant="outline" size="icon" aria-label={`Open ${label.toLowerCase()} in a new tab`}>
                <a href={value} target="_blank" rel="noopener noreferrer">
                  <ExternalLinkIcon className="size-4" />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Open {label.toLowerCase()} in a new tab</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </div>
  )
}

/** The city a saved place is in, which its address gives by itself (Travel features 11, part 2). */
export function CityField({ id, value, onSave }: { id: string; value: string; onSave: (next: string) => Promise<boolean> }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="sr-only">
        City
      </Label>
      <SavingInput id={id} value={value} maxLength={120} placeholder="Kyoto" onSave={(next) => onSave(next.trim())} />
      <p className="text-xs text-muted-foreground">Empty it to read the city from the address again.</p>
    </div>
  )
}

/** A phone number that saves itself, with a button to call it. */
export function PhoneField({
  id,
  labelHidden = false,
  value,
  onSave,
}: {
  id: string
  value: string | null
  onSave: (next: string | null) => Promise<boolean>
} & LabelHidden) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className={cn(labelHidden && "sr-only")}>
        Phone
      </Label>
      <div className="flex gap-2">
        <SavingInput
          id={id}
          type="tel"
          value={value ?? ""}
          maxLength={40}
          placeholder="+81 3-1234-5678"
          onSave={(next) => onSave(next.trim() || null)}
        />
        {value ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button asChild type="button" variant="outline" size="icon" aria-label={`Call ${value}`}>
                <a href={phoneLink(value)}>
                  <PhoneIcon className="size-4" />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Call {value}</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Paste a Google Maps link and press Fill: the name, type, place, website,
 * phone and picture all come from Google (task "Misc"), and an activity's
 * opening hours too.
 */
export function MapsLinkField({
  id,
  labelHidden = false,
  fill,
}: {
  id: string
  /** Fills from the link, shows the result, and answers with what the link couldn't give. */
  fill: (link: string) => Promise<string[]>
} & LabelHidden) {
  const [link, setLink] = React.useState("")
  const [run, busy] = useTripAction(getTravelErrorMessage)

  async function submit() {
    if (!link.trim()) {
      showErrorToast("Paste a Google Maps link first.")
      return
    }
    let missing: string[] = []
    const ok = await run(async () => {
      missing = await fill(link)
    })
    if (!ok) return
    setLink("")
    const line = missingLine(missing)
    if (line) showErrorToast(line)
  }

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Label htmlFor={id} className={cn(labelHidden && "sr-only")}>
        Google Maps link
      </Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="url"
          inputMode="url"
          value={link}
          maxLength={2000}
          placeholder="Paste to fill everything in"
          onChange={(event) => setLink(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
          Fill
        </Button>
      </div>
    </form>
  )
}
