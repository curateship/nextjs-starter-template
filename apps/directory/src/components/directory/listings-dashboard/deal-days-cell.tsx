import { DealDaysFields, DealTimesFields } from "@/components/promotions/deal-fields"
import { FormCell } from "@/components/shared/table-cells"
import {
  getPromotionErrorMessage,
  loadListingHoursForDeal,
  loadPromotionForEdit,
  type PromotionSummary,
  savePromotion,
} from "@/lib/api/promotions/promotions"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { dealContentFrom, type DealContentFields, dealContentInput } from "@/lib/promotions/deal-content"
import { dealAdminDaysText } from "@/lib/promotions/deal-days"
import { dealDayProblems } from "@/lib/promotions/deal-problems"
import { hasDealTimes } from "@/lib/promotions/deal-times"

type Days = Pick<DealContentFields, "startDate" | "endDate" | "times">

/** A deal's days and times in its row, in the same boxes its Details has. */
export function DealDaysCell({ deal, onSave }: { deal: PromotionSummary; onSave: (job: () => Promise<unknown>) => Promise<unknown> }) {
  const [copyHours, copying] = useAsyncAction(getPromotionErrorMessage)
  return (
    <FormCell<Days>
      label={`Days of ${deal.title}`}
      value={{ startDate: deal.startDate, endDate: deal.endDate ?? "", times: deal.times }}
      problem={(draft) => {
        const { startDate, endDate, times } = dealDayProblems(draft)
        return startDate ?? endDate ?? times?.words
      }}
      onSave={(days) => onSave(() => saveDealParts(deal.id, days))}
      box={(draft, update) => {
        const problems = dealDayProblems(draft)
        return (
          <>
            <DealDaysFields idPrefix="deal-cell" fields={draft} update={(key, value) => update({ [key]: value })} disabled={false} problems={problems} />
            <DealTimesFields
              idPrefix="deal-cell"
              fields={draft}
              update={(_key, times) => update({ times })}
              disabled={false}
              problems={problems}
              copying={copying}
              onCopyHours={() =>
                void copyHours(async () => {
                  const hours = await loadListingHoursForDeal(deal.listingId)
                  if (!hours) throw new Error("That listing is not on this site any more.")
                  if (!hasDealTimes(hours)) throw new Error(`${deal.listingTitle} has no opening hours to copy.`)
                  update({ times: hours })
                })
              }
            />
          </>
        )
      }}
    >
      {({ startDate, endDate }) => <span className="truncate">{dealAdminDaysText({ startDate, endDate: endDate || null })}</span>}
    </FormCell>
  )
}

/** A deal is saved whole, so the rest of it is read first and sent back as it is. */
export async function saveDealParts(id: string, parts: Partial<DealContentFields>) {
  const record = await loadPromotionForEdit(id)
  if (!record) throw new Error("That deal is not on this site any more.")
  const { listingId, status, featured } = record.promotion
  await savePromotion({ id, listingId, status, featured, ...dealContentInput({ ...dealContentFrom(record.promotion), ...parts }) })
}
