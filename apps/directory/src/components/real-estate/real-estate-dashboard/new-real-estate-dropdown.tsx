import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { ListingPicker } from "@/components/directory/listing-picker"
import { forgetRealEstateLists } from "@/components/real-estate/real-estate-dashboard/load-section"
import { BoxProblem } from "@/components/shared/box-problem"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { getRealEstateErrorMessage, saveNewRealEstate } from "@/lib/api/real-estate/real-estate"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import {
  DEAL_LABELS,
  DEALS,
  readDeal,
  REAL_ESTATE_LISTER_NAME_MAX,
  REAL_ESTATE_TITLE_MAX,
  type Deal,
} from "@/lib/real-estate/real-estate-fields"

/**
 * New property, as a dropdown form under its button, as New job is. It asks
 * what the property is called, whether it is for sale or for rent, and who
 * listed it: one of the site's listings, or a name typed by hand. The new
 * property is a draft, and opens on the right, where the rest is filled in.
 *
 * Two buttons open it: the Properties row's New property, and the + in the
 * left page's header (`left`).
 */
export function NewRealEstateDropdown({ left = false }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [deal, setDeal] = React.useState<Deal>("sale")
  const [listerName, setListerName] = React.useState("")
  const [listing, setListing] = React.useState<ListingChoice | null>(null)
  const [run, saving] = useAsyncAction(getRealEstateErrorMessage)
  const id = left ? "new-property-left" : "new-property"

  const needed = useNeededBoxes({ [`${id}-title`]: title.trim() ? undefined : "Give the property a title." })

  const submit = () => {
    if (needed.refused()) return
    void run(async () => {
      const made = await saveNewRealEstate({
        title: title.trim(),
        deal,
        listingId: listing?.id ?? null,
        listerName: listerName.trim(),
      })
      setTitle("")
      setDeal("sale")
      setListerName("")
      setListing(null)
      needed.startAgain()
      setOpen(false)
      await router.invalidate()
      forgetRealEstateLists(router)
      // A new property is a draft, so it opens under Draft.
      await navigate({ to: "/admin/real-estate", search: { tab: "draft", open: made.id } })
    })
  }

  return (
    <NewRecordDropdown
      label="New property"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create property"
      busy={saving}
      onSubmit={submit}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="New property" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="New property">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New property</span>
          </DashboardToolbarButton>
        )
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-title`} hint="It starts as a draft, so nothing is public yet.">
          Title
        </FieldLabel>
        <Input
          id={`${id}-title`}
          autoFocus
          maxLength={REAL_ESTATE_TITLE_MAX}
          placeholder="Two bedroom condo by the lake"
          value={title}
          disabled={saving}
          {...needed.mark(`${id}-title`)}
          onChange={(event) => setTitle(event.target.value)}
        />
        <BoxProblem id={`${id}-title`} words={needed.words(`${id}-title`)} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-deal`}>For</FieldLabel>
        <Select value={deal} disabled={saving} onValueChange={(value) => setDeal(readDeal(value))}>
          <SelectTrigger id={`${id}-deal`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DEALS.map((each) => (
              <SelectItem key={each} value={each}>
                {DEAL_LABELS[each]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor={`${id}-lister`}
          hint="Who is selling or renting it out: one of this site's listings, or a name for somebody who isn't listed."
        >
          Listed by
        </FieldLabel>
        {listing ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{listing.title}</span>
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setListing(null)}>
              Type a name instead
            </Button>
          </div>
        ) : (
          <>
            <Input
              id={`${id}-lister`}
              maxLength={REAL_ESTATE_LISTER_NAME_MAX}
              placeholder="Harbour Realty"
              value={listerName}
              disabled={saving}
              onChange={(event) => setListerName(event.target.value)}
            />
            <ListingPicker label="Pick a listing" inputId={`${id}-listing`} disabled={saving} onPick={setListing} />
          </>
        )}
      </div>
    </NewRecordDropdown>
  )
}
