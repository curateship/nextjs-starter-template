import { CalendarClockIcon, CalendarIcon, ClockIcon, MailIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { PropertyFact, PropertyRows } from "@/components/directory/property-rows"
import type { RealEstateLoaded, RealEstateSectionProps } from "@/components/real-estate/real-estate-dashboard/load-section"
import { PeopleSection, PersonPropertyButton } from "@/components/real-estate/real-estate-dashboard/sections/people-section"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import type { RealEstateViewing } from "@/lib/api/real-estate/people"
import { initialsFor } from "@/lib/crm/inbox-time"
import { formatDate } from "@/lib/format/format-time"
import { SPARE_WIDTH_CELL } from "@/lib/layout/spare-width-cell"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { ENQUIRY_KEEP_DAYS, enquiryDeletedOn } from "@/lib/real-estate/enquiry-fields"

type Data = Extract<RealEstateLoaded, { section: "viewings" }>

const TO_COME = "to-come"
const PASSED = "passed"

/**
 * The Viewings row (task real-estate/01, Part 36): everybody who booked a
 * viewing time, soonest first. Filter shows the ones that have passed in
 * place of the ones to come, and an open property's Viewings line narrows the
 * list to that property.
 *
 * Nothing is deleted from here. A booking goes when its visitor cancels it,
 * or when its time is taken off the property, which emails them.
 */
export function ViewingsSection({ data, search, frame, onChanged }: RealEstateSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page } = data
  const passed = search.when === "passed"

  return (
    <PeopleSection
      frame={frame}
      search={search}
      onChanged={onChanged}
      rows={page.viewings}
      page={page}
      property={page.property}
      icon={CalendarClockIcon}
      label="Viewings"
      noun="viewings"
      recordLabel="Viewing"
      searchLabel="Search viewings by name, email or property"
      empty={
        passed
          ? "No viewing has passed yet."
          : "Nobody has a viewing booked. Add viewing times to a property and visitors book them on its page."
      }
      emptyRecord="Viewings show here once somebody books a time."
      narrowedWords={(title) => `Only viewings of ${title}.`}
      columns={[
        { key: "when", label: "When", className: "hidden md:hidden @lg:table-cell" },
        { key: "property", label: "Property", className: "hidden w-auto md:hidden @xl:table-cell" },
        { key: "booked", label: "Booked", className: "hidden md:hidden @2xl:table-cell" },
      ]}
      cells={(row) => (
        <>
          <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
            {row.when}
          </TableCell>
          <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
            <span className={SPARE_WIDTH_CELL}>{row.propertyTitle}</span>
          </TableCell>
          <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
            {formatDate(row.bookedAt)}
          </TableCell>
        </>
      )}
      filterCount={passed ? 1 : 0}
      clearedFilter={{ when: undefined }}
      filter={
        <FilterRow id="viewings-when" label="When">
          <Select
            value={passed ? PASSED : TO_COME}
            onValueChange={(value) => setListSearch({ when: value === PASSED ? PASSED : undefined, page: undefined })}
          >
            <SelectTrigger id="viewings-when" className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TO_COME}>To come</SelectItem>
              <SelectItem value={PASSED}>Passed</SelectItem>
            </SelectContent>
          </Select>
        </FilterRow>
      }
      record={(row) => <ViewingRecord viewing={row} />}
    />
  )
}

/** One booking on the right. Nothing about it is changed here. */
function ViewingRecord({ viewing }: { viewing: RealEstateViewing }) {
  return (
    <RecordFrame
      avatar={initialsFor(viewing.name, viewing.email)}
      title={viewing.name}
      line={viewing.email}
      hideLabel="Hide the viewing"
      bodyClassName="gap-4 pt-2"
      body={
        <PropertyRows>
          <PropertyFact icon={<CalendarClockIcon />} label="When" value={viewing.passed ? `${viewing.when}, passed` : viewing.when} />
          <PropertyFact icon={<ClockIcon />} label="Runs for" value={`${viewing.minutes} minutes`} />
          <PersonPropertyButton id={viewing.propertyId} title={viewing.propertyTitle} ended={viewing.propertyEnded} />
          <PropertyFact icon={<CalendarIcon />} label="Booked" value={formatDate(viewing.bookedAt)} />
          <PropertyFact
            icon={<MailIcon />}
            label="Email"
            value={
              <a href={`mailto:${viewing.email}`} className="underline underline-offset-2">
                {viewing.email}
              </a>
            }
          />
        </PropertyRows>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {viewing.propertyEndedAt
                ? `Deleted on ${formatDate(enquiryDeletedOn(viewing.propertyEndedAt))}.`
                : `Deleted ${ENQUIRY_KEEP_DAYS} days after the property ends.`}
            </span>
          </FooterState>
          <Button asChild variant="outline">
            <a href={`mailto:${viewing.email}?subject=${encodeURIComponent(`Viewing of ${viewing.propertyTitle}`)}`}>
              Email them
            </a>
          </Button>
        </>
      }
    />
  )
}
