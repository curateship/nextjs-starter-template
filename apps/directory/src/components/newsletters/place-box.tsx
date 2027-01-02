import * as React from "react"
import { ArrowLeftRightIcon, ChevronRightIcon, Trash2Icon } from "lucide-react"

import type { DraftEditor } from "@/components/newsletters/newsletter-editor"
import { PlaceSearch } from "@/components/newsletters/place-search"
import { DropdownView } from "@/components/shared/dropdown-view"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { ChangeAppEmailBlock } from "@/lib/app-options"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { HOVER_ARROW } from "@/lib/layout/hover-arrow"
import { asContent, BLOCK_LIMITS, PLACE_BLOCK_SETUP, readPlacesContent, type NewsletterPlace, type PlaceBlock } from "@/lib/newsletters/block-types"
import { cn } from "@/lib/utils"

/** What a click on a place in a draft opens (task newsletters/01, Part 49): its words, Swap and Remove. */
export function PlaceBox({
  kind,
  blockId,
  place,
  editor,
  onChange,
  onClose,
}: {
  kind: PlaceBlock
  blockId: string
  place: NewsletterPlace
  editor: DraftEditor
  onChange: ChangeAppEmailBlock
  onClose: () => void
}) {
  const [swapping, setSwapping] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const id = React.useId()

  if (swapping) {
    return (
      <DropdownView
        key="swap"
        title={`Swap ${place.name}`}
        tip="The new place gets its line from the AI, about 1 cent."
        busy={busy}
        onLeave={() => setSwapping(false)}
      >
        <PlaceSearch
          label={`Find ${PLACE_BLOCK_SETUP[kind].one}`}
          empty="Everything that fits this block is in the newsletter already."
          busy={busy}
          search={(words) => editor.search(kind, words)}
          onPick={(picked) => {
            setBusy(true)
            void editor.putPlace(blockId, picked.id, place.key).then((done) => {
              setBusy(false)
              if (done) onClose()
            })
          }}
        />
      </DropdownView>
    )
  }

  const type = (words: string) =>
    onChange((content) => {
      const now = readPlacesContent(kind, content)
      return asContent({ ...now, changed: true, places: now.places.map((each) => (each.key === place.key ? { ...each, words, typed: true } : each)) })
    })

  return (
    <DropdownView key="place" back={false} title={place.name} onLeave={onClose}>
      <div className="grid gap-1.5">
        <Label htmlFor={id}>The words under it</Label>
        <Textarea id={id} rows={1} value={place.words} maxLength={BLOCK_LIMITS.words} onChange={(event) => type(event.target.value)} />
      </div>
      <div className="-mx-1 grid gap-0.5">
        <BoxAction icon={<ArrowLeftRightIcon />} opens onClick={() => setSwapping(true)}>
          Swap for another
        </BoxAction>
        <BoxAction
          icon={<Trash2Icon />}
          destructive
          onClick={() => {
            editor.removePlace(place.key)
            onClose()
          }}
        >
          Remove
        </BoxAction>
      </div>
    </DropdownView>
  )
}

/** A line of a block's or a place's box that does something, or opens another view in the same box. */
export function BoxAction({
  icon,
  value,
  opens = false,
  destructive = false,
  disabled = false,
  autoFocus = false,
  onClick,
  children,
}: {
  icon?: React.ReactNode
  /** How it is set now, at the right. */
  value?: string
  opens?: boolean
  destructive?: boolean
  /** What it opens is being written right now. */
  disabled?: boolean
  /** The view this row opened was just left. */
  autoFocus?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      autoFocus={autoFocus}
      className={cn(
        "group/arrow flex min-h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        destructive ? "text-destructive" : "[&_svg]:text-muted-foreground",
        focusRingInset
      )}
      onClick={onClick}
    >
      {icon}
      <span className="shrink-0">{children}</span>
      {value ? <span className="ml-auto min-w-0 truncate text-muted-foreground">{value}</span> : null}
      {opens ? <ChevronRightIcon className={cn(HOVER_ARROW, !value && "ml-auto")} aria-hidden /> : null}
    </button>
  )
}
