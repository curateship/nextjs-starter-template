import { CalendarClockIcon, CalendarIcon, ClockIcon } from "lucide-react"

import { VisitorsSection } from "@/components/directory/visitors-section"
import type { RealEstateLoaded } from "@/components/real-estate/real-estate-dashboard/load-section"
import {
  type MessagesProps,
  MessagesTabs,
  onlyProperty,
  PropertyCell,
  PropertyRow,
} from "@/components/real-estate/real-estate-dashboard/sections/message-parts"
import { FilterChoice } from "@/components/shared/filter-choice"
import { PropertyDate, PropertyFact } from "@/components/shared/property-rows"
import { EmailRow, KeptUntilRow } from "@/components/shared/three-panel/visitor-record"
import { getRealEstateErrorMessage } from "@/lib/api/real-estate/real-estate"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { ENQUIRY_KEEP_DAYS, enquiryDeletedOn } from "@/lib/real-estate/enquiry-fields"

type Data = Extract<RealEstateLoaded, { section: "viewings" }>

/**
 * Messages' Viewings tab (task real-estate/01, Part 36): everybody who booked
 * a viewing time, soonest first. Filter shows the ones that have passed in
 * place of the ones to come.
 *
 * Nothing is deleted from here. A booking goes when its visitor cancels it,
 * or when its time is taken off the property, which emails them.
 */
export function ViewingsSection({ data: { page }, search, counts, frame, onChanged }: MessagesProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const passed = search.when === "passed"
  return (
    <VisitorsSection
      name="property-viewings"
      kind="property-viewing"
      noun={{ one: "viewing", many: "viewings" }}
      title="Viewing"
      icon={CalendarClockIcon}
      tabs={<MessagesTabs value="viewings" counts={counts} search={search} />}
      search={search}
      searchLabel="Search viewings by name, email or property"
      soonestFirst={!passed}
      rows={page.viewings}
      page={page}
      about={(row) => row.when}
      subject={(row) => `Viewing of ${row.propertyTitle}`}
      columns={[
        { key: "when", label: "When", className: "hidden md:hidden @lg:table-cell", cell: (row) => row.when },
        {
          key: "about",
          label: "Property",
          className: "hidden md:hidden @xl:table-cell",
          cell: (row) => <PropertyCell about={row}>{row.propertyTitle}</PropertyCell>,
        },
        { key: "booked", label: "Booked", className: "hidden md:hidden @2xl:table-cell", cell: (row) => formatDate(row.bookedAt) },
      ]}
      filter={{
        on: passed,
        clear: { when: undefined },
        control: (
          <FilterChoice
            id="viewings-when"
            label="When"
            value={passed ? "passed" : undefined}
            all="To come"
            options={[{ value: "passed", label: "Passed" }]}
            onPick={(when) => setListSearch({ when, page: undefined })}
          />
        ),
      }}
      narrowed={onlyProperty(search, page.property, (title) => `Only viewings of ${title}.`)}
      details={(row) => (
        <>
          <PropertyFact icon={<CalendarClockIcon />} label="When" value={row.passed ? `${row.when}, passed` : row.when} />
          <PropertyFact icon={<ClockIcon />} label="Runs for" value={`${row.minutes} minutes`} />
          <PropertyRow about={row}>{row.propertyTitle}</PropertyRow>
          <PropertyFact icon={<CalendarIcon />} label="Booked" value={<PropertyDate value={row.bookedAt} time />} />
          <EmailRow email={row.email} subject={`Viewing of ${row.propertyTitle}`} />
          <KeptUntilRow
            day={row.propertyEndedAt ? enquiryDeletedOn(row.propertyEndedAt) : null}
            otherwise={`${ENQUIRY_KEEP_DAYS} days after it ends`}
            tip={`A booking is deleted ${ENQUIRY_KEEP_DAYS} days after its property ends. Take the time off the property to cancel it sooner, which emails them.`}
          />
        </>
      )}
      empty={
        passed
          ? "No viewing has passed yet."
          : "Nobody has a viewing booked. Add viewing times to a property and visitors book them on its page."
      }
      describeError={getRealEstateErrorMessage}
      frame={frame}
      onChanged={onChanged}
    />
  )
}
