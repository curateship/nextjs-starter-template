import {
  BanknoteIcon,
  CalendarIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  HistoryIcon,
  MailIcon,
  PaperclipIcon,
  PhoneIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react"

import { ContactLink } from "@/components/directory/contact-link"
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
import { removeRentalApplications, saveNotGoingAhead, saveRentalApplicationsStage } from "@/lib/api/real-estate/people"
import { getRealEstateErrorMessage } from "@/lib/api/real-estate/real-estate"
import { formatEventShortDay } from "@/lib/events/event-time"
import { formatDate } from "@/lib/format/format-time"
import {
  notGoingAheadWords,
  RENTAL_APPLICATION_KEEP_DAYS,
  RENTAL_STAGE_LABELS,
  RENTAL_STAGES,
  rentalApplicationDeletedOn,
  rentalFileHref,
} from "@/lib/real-estate/rental-application-fields"

type Data = Extract<RealEstateLoaded, { section: "applications" }>

/** Messages' Rental applications tab (task real-estate/01, Part 37): everybody who applied to rent on the site, newest first. */
export function RentalApplicationsSection({ data: { page }, search, counts, frame, onChanged }: MessagesProps<Data>) {
  return (
    <VisitorsSection
      name="rental-applications"
      kind="rental-application"
      noun={{ one: "rental application", many: "rental applications" }}
      title="Rental application"
      icon={ClipboardListIcon}
      tabs={<MessagesTabs value="applications" counts={counts} search={search} />}
      search={search}
      searchLabel="Search rental applications by name, email or property"
      rows={page.applications}
      page={page}
      about={(row) => row.propertyTitle}
      subject={(row) => row.propertyTitle}
      columns={[
        {
          key: "about",
          label: "Property",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <PropertyCell about={row}>{row.propertyTitle}</PropertyCell>,
        },
        { key: "when", label: "Applied", className: "hidden md:hidden @2xl:table-cell", cell: (row) => formatDate(row.createdAt) },
      ]}
      stages={{
        all: RENTAL_STAGES,
        labels: RENTAL_STAGE_LABELS,
        of: (row) => row.stage,
        good: "accepted",
        // A stage of the other list left in the address is read as no stage.
        filter: RENTAL_STAGES.find((each) => each === search.stage),
        change: saveRentalApplicationsStage,
        refusal: {
          stage: "not_going_ahead",
          words: (row) => notGoingAheadWords({ title: row.propertyTitle }),
          emailedAt: (row) => row.refusalSentAt,
          send: saveNotGoingAhead,
        },
      }}
      narrowed={onlyProperty(search, page.property, (title) => `Only people who applied to rent ${title}.`)}
      remove={{
        run: removeRentalApplications,
        withIt: (many) => (many ? "Their files are deleted too." : "Its files are deleted too."),
      }}
      details={(row, stage) => (
        <>
          {stage}
          {row.stage === "not_going_ahead" ? (
            <PropertyFact
              icon={<MailIcon />}
              label="Told"
              value={row.refusalSentAt ? `Emailed ${formatDate(row.refusalSentAt)}` : "Not emailed"}
            />
          ) : null}
          <PropertyRow about={row}>{row.propertyTitle}</PropertyRow>
          <PropertyFact icon={<CalendarIcon />} label="Applied" value={<PropertyDate value={row.createdAt} time />} />
          <EmailRow email={row.email} subject={row.propertyTitle} />
          <PropertyFact icon={<PhoneIcon />} label="Phone" value={<ContactLink value={row.phone} />} />
          <PropertyFact icon={<DoorOpenIcon />} label="Move in" value={formatEventShortDay(row.moveIn)} />
          <PropertyFact icon={<UsersIcon />} label="People" value={String(row.people)} />
          <PropertyFact icon={<ShieldCheckIcon />} label="Credit check" value={row.creditCheckOk ? "Agreed to one" : "Did not agree to one"} />
          <PropertyFact icon={<BanknoteIcon />} label="Income" value={row.income || "Not said"} tone={row.income ? "plain" : "empty"} />
          <KeptUntilRow
            day={row.propertyEndedAt ? rentalApplicationDeletedOn(row.propertyEndedAt) : null}
            otherwise={`${RENTAL_APPLICATION_KEEP_DAYS} days after it ends`}
            tip={`An application is deleted ${RENTAL_APPLICATION_KEEP_DAYS} days after its property ends, with its files.`}
          />
          <PropertyLong icon={<HistoryIcon />} label="Rented before">
            {row.rentedBefore}
          </PropertyLong>
          <PropertyLong icon={<UserCheckIcon />} label="References">
            {row.references}
          </PropertyLong>
          {row.files.length ? (
            <PropertyLong icon={<PaperclipIcon />} label="Files">
              {row.files.map((file) => (
                <a key={file.id} href={rentalFileHref(file.id)} className="w-fit max-w-full truncate underline underline-offset-2">
                  {file.name}
                </a>
              ))}
              <span className="mt-1 text-xs text-muted-foreground">Nothing checks these files for viruses, so open them with care.</span>
            </PropertyLong>
          ) : null}
        </>
      )}
      empty="Nobody has applied to rent yet. People apply on a rental's page once it takes applications."
      describeError={getRealEstateErrorMessage}
      frame={frame}
      onChanged={onChanged}
    />
  )
}
