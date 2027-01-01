import { useNavigate } from "@tanstack/react-router"
import { Building2Icon } from "lucide-react"

import type { RealEstateSectionProps } from "@/components/real-estate/real-estate-dashboard/load-section"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PropertyButton } from "@/components/shared/property-rows"
import { LinkCell } from "@/components/shared/table-cells"
import {
  MESSAGE_SECTIONS,
  type MessageSection,
  REAL_ESTATE_SECTION_LABELS,
  type RealEstateSearch,
  realEstateSectionSearch,
} from "@/lib/real-estate/real-estate-dashboard-search"

/** How many of each there are, on its tab. */
type MessageCounts = Partial<Record<MessageSection, number>>

/** What each list of messages is handed. */
export type MessagesProps<Data> = RealEstateSectionProps<Data> & { counts: MessageCounts | undefined }

/** Messages' tabs, one for each thing visitors send. The search and the property go along. */
export function MessagesTabs({ value, counts, search }: { value: MessageSection; counts: MessageCounts | undefined; search: RealEstateSearch }) {
  const navigate = useNavigate()
  return (
    <DashboardTabs
      value={value}
      onValueChange={(next) =>
        void navigate({
          to: "/admin/real-estate",
          search: realEstateSectionSearch(next as MessageSection, { q: search.q, property: search.property }),
        })
      }
      tabs={MESSAGE_SECTIONS.map((section) => ({ value: section, label: REAL_ESTATE_SECTION_LABELS[section], count: counts?.[section] }))}
    />
  )
}

type AboutProperty = { propertyId: string; propertyEnded: boolean }

/** An ended property is under Ended, not in Active's list. */
export const propertySearch = ({ propertyId, propertyEnded }: AboutProperty): RealEstateSearch => ({
  ...(propertyEnded ? { tab: "ended" } : {}),
  open: propertyId,
})

/** The property somebody wrote about, in a table. A click opens it. */
export function PropertyCell({ about, children }: { about: AboutProperty; children: string }) {
  return (
    <LinkCell to="/admin/real-estate" search={propertySearch(about)}>
      {children}
    </LinkCell>
  )
}

/** The same as a line of Details. */
export function PropertyRow({ about, children }: { about: AboutProperty; children: string }) {
  const navigate = useNavigate()
  return (
    <PropertyButton
      icon={<Building2Icon />}
      label="Property"
      value={children}
      onClick={() => void navigate({ to: "/admin/real-estate", search: propertySearch(about) })}
    />
  )
}

/** Only one property's, opened from its record. `words` says so in Filter. */
export const onlyProperty = (search: RealEstateSearch, property: { title: string } | null, words: (title: string) => string) =>
  search.property ? { words: words(property?.title ?? "a property that is gone"), clear: { property: undefined } } : null
