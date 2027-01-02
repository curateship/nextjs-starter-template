import { NumbersCard } from "@/components/my-dashboard/numbers-card"
import type { ListingNumbers } from "@/lib/my-dashboard/desk"
import { againstBefore } from "@/lib/my-dashboard/site-summary"

/** What the site counts for one listing, beside its views (task directory/52, Parts 15 and 19). Counts only, never who. */
export function OwnerNumbers({
  numbers,
  deals,
  events,
}: {
  numbers: ListingNumbers
  /** One of its deals gives out codes, and one of its events takes sign-ups. */
  deals: boolean
  events: boolean
}) {
  const { saved, followers, codes, signUps } = numbers
  return (
    <NumbersCard
      numbers={[
        { label: "Saved by", value: people(saved), line: "On their saved lists now" },
        { label: "Followed by", value: people(followers), line: "Told about your new deals" },
        ...(deals || codes.now || codes.before ? [{ label: "Deal codes claimed", value: codes.now.toLocaleString(), line: againstBefore(codes) }] : []),
        ...(events || signUps.now || signUps.before ? [{ label: "Event sign-ups", value: signUps.now.toLocaleString(), line: againstBefore(signUps) }] : []),
      ]}
    />
  )
}

const people = (count: number) => `${count.toLocaleString()} ${count === 1 ? "person" : "people"}`
