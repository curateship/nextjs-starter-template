import { useNavigate } from "@tanstack/react-router"
import { BriefcaseBusinessIcon, CalendarIcon, ConstructionIcon, HouseIcon, type LucideIcon, StoreIcon, TagIcon, UserRoundIcon } from "lucide-react"

import type { RecordAction } from "@/components/shared/record-footer"
import { pageAction } from "@/components/shared/three-panel/record-actions"
import type { ListingRequest } from "@/lib/api/directory/listing-requests"
import type { ReportKind } from "@/lib/directory/report-reasons"

/** What a report can be about: its word, its icon and its public page. */
export const REPORTED: Record<ReportKind, { word: string; icon: LucideIcon; page: string }> = {
  listing: { word: "listing", icon: StoreIcon, page: "/directory/" },
  event: { word: "event", icon: CalendarIcon, page: "/events/" },
  promotion: { word: "deal", icon: TagIcon, page: "/deals/" },
  job: { word: "job", icon: BriefcaseBusinessIcon, page: "/jobs/" },
  property: { word: "property", icon: HouseIcon, page: "/real-estate/" },
  person: { word: "person", icon: UserRoundIcon, page: "/people/" },
  tracker: { word: "place", icon: ConstructionIcon, page: "/city-tracker/" },
}

/** What can always be done from a request, waiting or answered: go to what it is about. The same on its row and its record. */
export function useRequestLinks() {
  const navigate = useNavigate()
  const open: Record<ReportKind, (id: string) => Promise<void>> = {
    listing: (id) => navigate({ to: "/admin/listings", search: { open: id } }),
    event: (id) => navigate({ to: "/admin/events", search: { open: id } }),
    promotion: (id) => navigate({ to: "/admin/listings", search: { section: "promotions", open: id } }),
    job: (id) => navigate({ to: "/admin/jobs", search: { open: id } }),
    property: (id) => navigate({ to: "/admin/real-estate", search: { open: id } }),
    person: (id) => navigate({ to: "/admin/people", search: { open: id } }),
    tracker: (id) => navigate({ to: "/admin/city-tracker", search: { open: id } }),
  }
  const link = (kind: ReportKind, id: string): RecordAction => {
    const { word, icon } = REPORTED[kind]
    // A deal has two of these side by side, so the short word names which.
    return { tick: `open-${kind}`, label: `Open the ${word}`, short: word[0].toUpperCase() + word.slice(1), icon, act: () => void open[kind](id) }
  }
  return ({ kind, row }: ListingRequest): RecordAction[] => {
    switch (kind) {
      case "submissions":
        return row.listing ? [link("listing", row.listing.id)] : []
      case "claims":
      case "changes":
      case "questions":
        return [link("listing", row.listingId)]
      case "dealRequests":
        return [
          link("listing", row.listingId),
          ...(row.promotionId && (row.kind === "change" || row.status === "approved") ? [link("promotion", row.promotionId)] : []),
        ]
      case "reports":
        return [
          link(row.kind, row.subjectId),
          pageAction({ word: REPORTED[row.kind].word, path: `${REPORTED[row.kind].page}${row.subjectSlug}`, published: true }),
        ]
    }
  }
}
