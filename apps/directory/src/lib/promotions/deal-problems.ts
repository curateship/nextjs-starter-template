import { halfFilledDay, LISTING_WEEKDAY_LABELS, type ListingWeekday } from "@/lib/directory/listing-details"
import { readClaimLimit } from "@/lib/promotions/claim-fields"
import type { DealContentFields } from "@/lib/promotions/deal-content"
import { headlineIsBuilt, isDealType, readDealAmount } from "@/lib/promotions/deal-headline"

/**
 * What is wrong with each of a deal's boxes, in the order the windows show
 * them. The server holds a deal to the same rules; these say it by the box,
 * in an owner's window on the business dashboard and on the admin's record alike.
 */
export type DealProblems = {
  title?: string
  dealType?: string
  amount?: string
  headline?: string
  startDate?: string
  endDate?: string
  times?: { day: ListingWeekday; words: string }
  claimLimit?: string
}

/** What is wrong with its days and times alone. */
export function dealDayProblems(fields: Pick<DealContentFields, "startDate" | "endDate" | "times">): Pick<DealProblems, "startDate" | "endDate" | "times"> {
  const problems: DealProblems = {}
  if (!fields.startDate) problems.startDate = "Pick the first day of the deal."
  if (fields.startDate && fields.endDate && fields.endDate < fields.startDate) {
    problems.endDate = "The deal ends before it starts. Pick a later end day."
  }
  const day = halfFilledDay(fields.times)
  if (day) problems.times = { day, words: `${LISTING_WEEKDAY_LABELS[day]} needs both a start and an end time.` }
  return problems
}

export function dealProblems(fields: DealContentFields): DealProblems {
  const problems: DealProblems = {}
  if (!fields.title.trim()) problems.title = "Give the deal a title."
  if (!isDealType(fields.dealType)) problems.dealType = "Pick the type of deal."
  else if (headlineIsBuilt(fields.dealType)) {
    const type = fields.dealType as "money_off" | "percent_off"
    problems.amount = refusal(() => readDealAmount(type, fields.amount))
  } else if (!fields.headline.trim()) problems.headline = "Type the few words a card shows in big type."
  Object.assign(problems, dealDayProblems(fields))
  if (fields.takesClaims) problems.claimLimit = refusal(() => readClaimLimit(fields.claimLimit))
  return problems
}

/** The first wrong box's id, from the top of the window down, for the cursor. */
export function firstDealProblem(idPrefix: string, problems: DealProblems, times: DealContentFields["times"]): string | null {
  const { times: hours } = problems
  const inOrder: [unknown, string][] = [
    [problems.title, "title"],
    [problems.dealType, "type"],
    [problems.amount, "amount"],
    [problems.headline, "headline"],
    [problems.startDate, "start"],
    [problems.endDate, "end"],
    [hours, hours ? `times-${hours.day}-${times[hours.day]?.open ? "close" : "open"}` : ""],
    [problems.claimLimit, "claim-limit"],
  ]
  const first = inOrder.find(([wrong]) => wrong)
  return first ? `${idPrefix}-${first[1]}` : null
}

/** A reader's own words when it refuses what was typed. */
function refusal(read: () => unknown): string | undefined {
  try {
    read()
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : undefined
  }
}
