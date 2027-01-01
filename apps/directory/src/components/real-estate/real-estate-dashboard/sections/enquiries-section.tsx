import { CalendarCheckIcon, CalendarIcon, MessageSquareIcon } from "lucide-react"

import { VisitorsSection } from "@/components/directory/visitors-section"
import type { RealEstateLoaded } from "@/components/real-estate/real-estate-dashboard/load-section"
import {
  type MessagesProps,
  MessagesTabs,
  onlyProperty,
  PropertyCell,
  PropertyRow,
} from "@/components/real-estate/real-estate-dashboard/sections/message-parts"
import { PropertyDate, PropertyFact, PropertyLong } from "@/components/shared/property-rows"
import { EmailRow, KeptUntilRow } from "@/components/shared/three-panel/visitor-record"
import { removeEnquiries, saveEnquiriesStage } from "@/lib/api/real-estate/people"
import { getRealEstateErrorMessage } from "@/lib/api/real-estate/real-estate"
import { formatDate } from "@/lib/format/format-time"
import {
  askedAboutText,
  ENQUIRY_KEEP_DAYS,
  ENQUIRY_STAGE_LABELS,
  ENQUIRY_STAGES,
  enquiryDeletedOn,
} from "@/lib/real-estate/enquiry-fields"

type Data = Extract<RealEstateLoaded, { section: "enquiries" }>

/** Messages' Enquiries tab (task real-estate/01, Part 32): everybody who asked about a property on the site, newest first. */
export function EnquiriesSection({ data: { page }, search, counts, frame, onChanged }: MessagesProps<Data>) {
  return (
    <VisitorsSection
      name="property-enquiries"
      kind="property-enquiry"
      noun={{ one: "enquiry", many: "enquiries" }}
      title="Enquiry"
      icon={MessageSquareIcon}
      tabs={<MessagesTabs value="enquiries" counts={counts} search={search} />}
      search={search}
      searchLabel="Search enquiries by name, email or property"
      rows={page.enquiries}
      page={page}
      about={askedAboutText}
      subject={(row) => row.propertyTitle}
      columns={[
        {
          key: "about",
          label: "Property",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <PropertyCell about={row}>{askedAboutText(row)}</PropertyCell>,
        },
        { key: "when", label: "Asked", className: "hidden md:hidden @2xl:table-cell", cell: (row) => formatDate(row.createdAt) },
      ]}
      stages={{
        all: ENQUIRY_STAGES,
        labels: ENQUIRY_STAGE_LABELS,
        of: (row) => row.stage,
        good: "viewing_booked",
        // A stage of the other list left in the address is read as no stage.
        filter: ENQUIRY_STAGES.find((each) => each === search.stage),
        change: saveEnquiriesStage,
      }}
      narrowed={onlyProperty(search, page.property, (title) => `Only people who asked about ${title}.`)}
      remove={{ run: removeEnquiries, withIt: () => "" }}
      details={(row, stage) => (
        <>
          {stage}
          <PropertyRow about={row}>{askedAboutText(row)}</PropertyRow>
          <PropertyFact icon={<CalendarIcon />} label="Asked" value={<PropertyDate value={row.createdAt} time />} />
          <EmailRow email={row.email} subject={row.propertyTitle} />
          {row.wantsViewing ? <PropertyFact icon={<CalendarCheckIcon />} label="Viewing" value="Would like one" /> : null}
          <KeptUntilRow
            day={row.propertyEndedAt ? enquiryDeletedOn(row.propertyEndedAt) : null}
            otherwise={`${ENQUIRY_KEEP_DAYS} days after it ends`}
            tip={`An enquiry is deleted ${ENQUIRY_KEEP_DAYS} days after its property ends.`}
          />
          <PropertyLong icon={<MessageSquareIcon />} label="Message">
            {row.message}
          </PropertyLong>
        </>
      )}
      empty="Nobody has asked about a property yet. People ask on a property's own page."
      describeError={getRealEstateErrorMessage}
      frame={frame}
      onChanged={onChanged}
    />
  )
}
