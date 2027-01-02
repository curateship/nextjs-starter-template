import { addDays } from "@/lib/promotions/deal-times"
import { CODE_ENDING_DAYS, codeToUse, confirmAgainOf, type MemberNeed } from "@/lib/my-dashboard/needs-you"
import type { MySignUp } from "@/server/events/sign-ups"
import type { MyClaim, SentIn } from "@/server/my-dashboard/sent-in"
import type { MyDealCode } from "@/server/promotions/claims"

/**
 * What a member has to do something about, the nearest deadline first (task
 * directory/52, Part 31): a seat held for them, a code about to run out, then
 * every confirm link nobody clicked. It reads what the dashboard's own pages
 * read, so a row here is always on its page too.
 */
export function memberNeeds(
  found: { signUps: MySignUp[]; codes: MyDealCode[]; sentIn: SentIn[]; claims: MyClaim[] },
  /** The site's own day, "2027-01-02". */
  today: string
): MemberNeed[] {
  const seats = found.signUps
    .filter((row) => row.status === "offered" && row.offerEndsAt)
    .sort((a, b) => a.offerEndsAt!.getTime() - b.offerEndsAt!.getTime())
    .map((row): MemberNeed => ({
      id: `seat:${row.id}`,
      title: row.title,
      do: "take-seat",
      signUpId: row.id,
      href: `/events/${row.slug}`,
      endsAt: row.offerEndsAt!,
    }))
  const lastDay = addDays(today, CODE_ENDING_DAYS - 1)
  const codes = found.codes
    .filter((row) => codeToUse(row) && row.endDate !== null && row.endDate <= lastDay)
    .sort((a, b) => a.endDate!.localeCompare(b.endDate!))
    .map((row): MemberNeed => ({
      id: `code:${row.id}`,
      title: row.dealTitle,
      do: "show-code",
      code: row.code,
      endDate: row.endDate!,
    }))
  // A listing's link is sent again by email alone, to the newest one waiting. So only that one has a row.
  let listingAsked = false
  const links = [...found.claims, ...found.sentIn].flatMap((row): MemberNeed[] => {
    const again = confirmAgainOf(row)
    if (!again) return []
    if (again.kind === "submission") {
      if (listingAsked) return []
      listingAsked = true
    }
    return [{ id: `confirm:${row.id}`, title: row.name, do: "confirm", again }]
  })
  return [...seats, ...codes, ...links]
}
