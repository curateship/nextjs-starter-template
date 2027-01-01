import { useNavigate, useRouter } from "@tanstack/react-router"

import { NewListingPick } from "@/components/directory/new-listing-pick"
import { NewType } from "@/components/directory/type-choices"
import { forgetRealEstateLists } from "@/components/real-estate/real-estate-dashboard/load-section"
import { NewChoice, NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { Input } from "@/components/ui/input"
import type { ListingChoice } from "@/lib/api/posts/posts"
import type { RealEstateKind } from "@/lib/api/real-estate/kinds"
import { getRealEstateErrorMessage, saveNewRealEstate } from "@/lib/api/real-estate/real-estate"
import {
  DEAL_LABELS,
  DEALS,
  REAL_ESTATE_LISTER_NAME_MAX,
  REAL_ESTATE_TITLE_MAX,
  type Deal,
} from "@/lib/real-estate/real-estate-fields"

const EMPTY = { title: "", deal: "sale" as Deal, listerName: "", listing: null as ListingChoice | null, kindId: "" }
const FOR = DEALS.map((deal) => ({ value: deal, label: DEAL_LABELS[deal] }))

/**
 * New property: what it is called, for sale or for rent, and who listed it, one
 * of the site's listings or a name typed by hand. It is a draft, and opens on
 * the right for the rest.
 */
export function NewRealEstateDropdown({ left, kinds = [], filtered }: { left?: boolean; kinds?: RealEstateKind[]; /** What the list is filtered to. */ filtered?: { kind?: string; deal?: Deal } }) {
  const router = useRouter()
  const navigate = useNavigate()
  return (
    <NewRecord
      noun="property"
      left={left}
      empty={EMPTY}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the property a title." })}
      describeError={getRealEstateErrorMessage}
      onOpen={({ set }) => set({ kindId: filtered?.kind ?? "", ...(filtered?.deal ? { deal: filtered.deal } : null) })}
      create={({ title, deal, listerName, listing, kindId }) =>
        saveNewRealEstate({ title: title.trim(), deal, listingId: listing?.id ?? null, listerName: listerName.trim(), kindId: kindId || null })
      }
      onCreated={async (made) => {
        await router.invalidate()
        forgetRealEstateLists(router)
        // A new property is a draft, so it opens under Draft.
        await navigate({ to: "/admin/real-estate", search: { tab: "draft", open: made.id } })
      }}
    >
      {(form) => (
        <>
          <NewText
            form={form}
            name="title"
            label="Title"
            hint="It starts as a draft, so nothing is public yet."
            max={REAL_ESTATE_TITLE_MAX}
            example="Two bedroom condo by the lake"
            autoFocus
          />
          <NewChoice form={form} name="deal" label="For" options={FOR} />
          <NewQuestion
            form={form}
            name="listerName"
            label="Listed by"
            hint="Who is selling or renting it out: one of this site's listings, or a name for somebody who isn't listed."
          >
            <NewListingPick form={form} instead="Type a name instead">
              <Input
                {...form.box("listerName")}
                maxLength={REAL_ESTATE_LISTER_NAME_MAX}
                placeholder="Harbour Realty"
                value={form.values.listerName}
                onChange={(event) => form.set({ listerName: event.target.value })}
              />
            </NewListingPick>
          </NewQuestion>
          <NewType form={form} kinds={kinds} filtered={filtered?.kind} />
        </>
      )}
    </NewRecord>
  )
}
