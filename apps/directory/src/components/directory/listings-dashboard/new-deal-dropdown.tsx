import { NewListingPick } from "@/components/directory/new-listing-pick"
import { NewChoice, NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { getPromotionErrorMessage, saveNewPromotion } from "@/lib/api/promotions/promotions"
import { blankDealContent, type DealContentFields, dealContentInput } from "@/lib/promotions/deal-content"
import { DEAL_TYPE_LABELS, DEAL_TYPES, type DealType, MAX_DEAL_HEADLINE } from "@/lib/promotions/deal-headline"
import { MAX_PROMOTION_TITLE } from "@/lib/promotions/deal-limits"
import { dealProblems } from "@/lib/promotions/deal-problems"

/** Today on this computer's calendar, "2026-11-18", the day a new deal starts on until it is changed. */
function today() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const EMPTY = { title: "", listing: null as ListingChoice | null, dealType: "" as DealType | "", words: "" }
const TYPES = DEAL_TYPES.map((type) => ({ value: type, label: DEAL_TYPE_LABELS[type] }))

const isNumber = (dealType: DealType | "") => dealType === "money_off" || dealType === "percent_off"

function dealFields({ title, dealType, words }: typeof EMPTY): DealContentFields {
  return {
    ...blankDealContent(),
    title: title.trim(),
    startDate: today(),
    dealType,
    amount: isNumber(dealType) ? words : "",
    headline: isNumber(dealType) ? "" : words,
  }
}

/**
 * New deal: what the server needs before a deal can exist, which is a title,
 * its listing, its type and the number or words of its headline. It starts
 * today, as a draft, and opens on the right for the rest.
 */
export function NewDealDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  return (
    <NewRecord
      noun="deal"
      empty={EMPTY}
      missing={(typed) => {
        const wrong = dealProblems(dealFields(typed))
        return {
          title: wrong.title,
          listing: typed.listing ? undefined : "Pick the listing the deal is at.",
          dealType: wrong.dealType,
          words: wrong.amount ?? wrong.headline,
        }
      }}
      describeError={getPromotionErrorMessage}
      create={(typed) => {
        const fields = dealFields(typed)
        return saveNewPromotion({ ...fields, ...dealContentInput(fields), listingId: typed.listing!.id, status: "draft" })
      }}
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) => {
        const { dealType } = form.values
        return (
          <>
            <NewText
              form={form}
              name="title"
              label="Title"
              hint="It starts today as a draft."
              max={MAX_PROMOTION_TITLE}
              example="Two-for-one pasta Tuesdays"
              autoFocus
            />
            <NewQuestion form={form} name="listing" label="Listing">
              <NewListingPick form={form} />
            </NewQuestion>
            <NewChoice form={form} name="dealType" label="Type" options={TYPES} placeholder="Pick a type" />
            {dealType ? (
              <NewText
                form={form}
                name="words"
                label={dealType === "money_off" ? "Dollars off" : dealType === "percent_off" ? "Percent off" : "Headline"}
                // A number of dollars or percent fits in ten; the headline itself is capped.
                max={isNumber(dealType) ? 10 : MAX_DEAL_HEADLINE}
                example={dealType === "money_off" ? "5" : dealType === "percent_off" ? "20" : "Free dessert"}
                inputMode={isNumber(dealType) ? "decimal" : undefined}
              />
            ) : null}
          </>
        )
      }}
    </NewRecord>
  )
}
