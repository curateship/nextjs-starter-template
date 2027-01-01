import type * as React from "react"

import { ListingPicker } from "@/components/directory/listing-picker"
import type { NewRecordForm } from "@/components/shared/three-panel/new-record"
import { Button } from "@/components/ui/button"
import type { ListingChoice } from "@/lib/api/posts/posts"

/**
 * "Pick a listing" in a New dropdown, the same button in every one of them. The
 * picked listing stands in its place, with a way back.
 */
export function NewListingPick<Values extends { listing: ListingChoice | null }>({
  form,
  instead = "Take off",
  beside,
  onPick,
  children,
}: {
  form: NewRecordForm<Values>
  /** The way back's words, such as "Type a name instead". */
  instead?: string
  /** A second way to answer, beside the button. */
  beside?: React.ReactNode
  /** Picking a listing fills in something else too. */
  onPick?: (listing: ListingChoice) => void
  /** Above the button: the box for a place that isn't listed. */
  children?: React.ReactNode
}) {
  const { listing } = form.values
  const pick = (next: ListingChoice | null) => form.set({ listing: next } as Partial<Values>)
  if (listing) {
    return (
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm">{listing.title}</span>
        <Button type="button" variant="ghost" size="sm" disabled={form.saving} onClick={() => pick(null)}>
          {instead}
        </Button>
      </div>
    )
  }
  const { disabled, ...button } = form.box("listing" as Extract<keyof Values, string>)
  return (
    <>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <ListingPicker
          label="Pick a listing"
          button={button}
          inputId={`${button.id}-search`}
          disabled={disabled}
          onPick={onPick ?? pick}
        />
        {beside}
      </div>
    </>
  )
}
