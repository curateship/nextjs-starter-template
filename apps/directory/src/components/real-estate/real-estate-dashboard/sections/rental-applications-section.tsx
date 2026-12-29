import * as React from "react"
import {
  BanknoteIcon,
  CalendarIcon,
  CircleDotIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  MailIcon,
  PaperclipIcon,
  PhoneIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"
import { toast } from "sonner"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { Chip } from "@/components/crm/crm-table"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { RecordMenu } from "@/components/directory/listings-dashboard/section-parts"
import { PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/directory/property-rows"
import { NotGoingAheadDialog } from "@/components/real-estate/not-going-ahead-dialog"
import type { RealEstateLoaded, RealEstateSectionProps } from "@/components/real-estate/real-estate-dashboard/load-section"
import {
  PeopleSection,
  PersonPropertyButton,
  type PeopleTools,
} from "@/components/real-estate/real-estate-dashboard/sections/people-section"
import { SelectedMenuRow } from "@/components/shared/mass-select"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  removeRentalApplications,
  saveNotGoingAhead,
  saveRentalApplicationsStage,
  type RentalApplication,
} from "@/lib/api/real-estate/people"
import { initialsFor } from "@/lib/crm/inbox-time"
import { formatEventShortDay } from "@/lib/events/event-time"
import { formatDate } from "@/lib/format/format-time"
import { SPARE_WIDTH_CELL } from "@/lib/layout/spare-width-cell"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import {
  readRentalStage,
  RENTAL_APPLICATION_KEEP_DAYS,
  RENTAL_STAGE_LABELS,
  RENTAL_STAGES,
  rentalApplicationDeletedOn,
  rentalFileHref,
  type RentalStage,
} from "@/lib/real-estate/rental-application-fields"

type Data = Extract<RealEstateLoaded, { section: "applications" }>

const ANY_STAGE = "any"
/** Not going ahead is one person at a time, because it asks about the email. */
const BULK_STAGES = RENTAL_STAGES.filter((stage) => stage !== "not_going_ahead")

/**
 * The Rental applications row (task real-estate/01, Part 37): everybody who
 * applied to rent on the site, newest first. Filter narrows it to one stage,
 * and an open rental's Applications line narrows it to that rental.
 */
export function RentalApplicationsSection({ data, search, frame, onChanged }: RealEstateSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page } = data
  // A stage of the other row left in the address is read as no stage.
  const stage = RENTAL_STAGES.find((each) => each === search.stage)
  const [refusing, setRefusing] = React.useState<RentalApplication | null>(null)

  const setStage = (ids: string[], next: RentalStage, tools: PeopleTools) =>
    void tools.run(async () => {
      await saveRentalApplicationsStage(ids, next)
      tools.clearTicks()
      await onChanged()
    })

  return (
    <PeopleSection
      frame={frame}
      search={search}
      onChanged={onChanged}
      rows={page.applications}
      page={page}
      property={page.property}
      icon={ClipboardListIcon}
      label="Rental applications"
      noun="rental applications"
      recordLabel="Rental application"
      searchLabel="Search rental applications by name, email or property"
      empty="Nobody has applied to rent yet. People apply on a rental's page once it takes applications."
      emptyRecord="Rental applications show here once somebody applies."
      narrowedWords={(title) => `Only people who applied to rent ${title}.`}
      columns={[
        { key: "property", label: "Property", className: "hidden w-auto md:hidden @lg:table-cell" },
        { key: "stage", label: "Stage", className: "hidden md:hidden @xl:table-cell" },
        { key: "applied", label: "Applied", className: "hidden md:hidden @2xl:table-cell" },
      ]}
      cells={(row) => (
        <>
          <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
            <span className={SPARE_WIDTH_CELL}>{row.propertyTitle}</span>
          </TableCell>
          <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
            <Chip muted={row.stage !== "new"}>{RENTAL_STAGE_LABELS[row.stage]}</Chip>
          </TableCell>
          <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
            {formatDate(row.createdAt)}
          </TableCell>
        </>
      )}
      filterCount={stage ? 1 : 0}
      clearedFilter={{ stage: undefined }}
      filter={
        <FilterRow id="rental-applications-stage" label="Stage">
          <Select
            value={stage ?? ANY_STAGE}
            onValueChange={(value) => setListSearch({ stage: value === ANY_STAGE ? undefined : value, page: undefined })}
          >
            <SelectTrigger id="rental-applications-stage" className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY_STAGE}>Any stage</SelectItem>
              {RENTAL_STAGES.map((each) => (
                <SelectItem key={each} value={each}>
                  {RENTAL_STAGE_LABELS[each]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterRow>
      }
      bulk={(ticked, close, tools) =>
        BULK_STAGES.map((each) => (
          <SelectedMenuRow
            key={each}
            onClick={() => {
              close()
              setStage(ticked, each, tools)
            }}
          >
            Mark {RENTAL_STAGE_LABELS[each]}
          </SelectedMenuRow>
        ))
      }
      remove={{
        run: removeRentalApplications,
        one: "rental application",
        many: "rental applications",
        description: (count) =>
          count > 1 ? "Their files are deleted too. This can't be undone." : "Its files are deleted too. This can't be undone.",
      }}
      record={(row, tools) => (
        <RentalApplicationRecord
          application={row}
          busy={tools.busy}
          onStage={(next) => {
            if (next === row.stage) return
            if (next === "not_going_ahead") setRefusing(row)
            else setStage([row.id], next, tools)
          }}
          onDelete={() => tools.askDelete([row.id])}
        />
      )}
      windows={(tools) => (
        <NotGoingAheadDialog
          application={refusing}
          busy={tools.busy}
          onCancel={() => setRefusing(null)}
          onConfirm={(emailThem) =>
            void tools.run(async () => {
              if (!refusing) return
              const { emailed } = await saveNotGoingAhead({ id: refusing.id, emailThem })
              setRefusing(null)
              await onChanged()
              // Amber, not red: the stage held, only the email did not go.
              if (emailThem && !emailed) toast.warning("Marked as Not going ahead, but the email could not be sent.")
            })
          }
        />
      )}
    />
  )
}

/** One application on the right. Nothing here is typed, so only its stage saves. */
function RentalApplicationRecord({
  application,
  busy,
  onStage,
  onDelete,
}: {
  application: RentalApplication
  busy: boolean
  onStage: (stage: RentalStage) => void
  onDelete: () => void
}) {
  return (
    <RecordFrame
      avatar={initialsFor(application.name, application.email)}
      title={application.name}
      line={application.email}
      hideLabel="Hide the rental application"
      actions={
        <RecordMenu
          label="Rental application menu"
          actions={[
            {
              label: "Delete rental application",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: onDelete,
              disabled: busy,
            },
          ]}
        />
      }
      bodyClassName="gap-4 pt-2"
      body={
        <>
          <PropertyRows>
            <PropertyMenuRow
              icon={<CircleDotIcon />}
              label="Stage"
              value={RENTAL_STAGE_LABELS[application.stage]}
              options={RENTAL_STAGES.map((each) => ({ value: each, label: RENTAL_STAGE_LABELS[each] }))}
              selected={application.stage}
              onPick={(next) => onStage(readRentalStage(next))}
            />
            <PersonPropertyButton
              id={application.propertyId}
              title={application.propertyTitle}
              ended={application.propertyEnded}
            />
            <PropertyFact icon={<CalendarIcon />} label="Applied" value={formatDate(application.createdAt)} />
            <PropertyFact
              icon={<MailIcon />}
              label="Email"
              value={
                <a href={`mailto:${application.email}`} className="underline underline-offset-2">
                  {application.email}
                </a>
              }
            />
            <PropertyFact
              icon={<PhoneIcon />}
              label="Phone"
              value={
                <a href={`tel:${application.phone}`} className="underline underline-offset-2">
                  {application.phone}
                </a>
              }
            />
            <PropertyFact icon={<DoorOpenIcon />} label="Move in" value={formatEventShortDay(application.moveIn)} />
            <PropertyFact icon={<UsersIcon />} label="People" value={String(application.people)} />
            <PropertyFact
              icon={<ShieldCheckIcon />}
              label="Credit check"
              value={application.creditCheckOk ? "Agreed to one" : "Did not agree to one"}
            />
            <PropertyFact
              icon={<BanknoteIcon />}
              label="Income"
              value={application.income || "Not said"}
              tone={application.income ? "plain" : "empty"}
            />
            {application.stage === "not_going_ahead" ? (
              <PropertyFact
                icon={<MailIcon />}
                label="Told"
                value={application.refusalSentAt ? `Emailed ${formatDate(application.refusalSentAt)}` : "Not emailed"}
              />
            ) : null}
          </PropertyRows>
          <section className="grid gap-1 text-sm">
            <h3 className="text-muted-foreground">Rented before</h3>
            <p className="[overflow-wrap:anywhere] whitespace-pre-line">{application.rentedBefore}</p>
          </section>
          <section className="grid gap-1 text-sm">
            <h3 className="text-muted-foreground">References</h3>
            <p className="[overflow-wrap:anywhere] whitespace-pre-line">{application.references}</p>
          </section>
          {application.files.length ? (
            <section className="grid gap-2 text-sm">
              <h3 className="text-muted-foreground">Files</h3>
              <div className="flex flex-wrap gap-2">
                {application.files.map((file) => (
                  <Button key={file.id} asChild variant="outline" size="sm" className="max-w-full">
                    <a href={rentalFileHref(file.id)}>
                      <PaperclipIcon aria-hidden="true" />
                      <span className="truncate">{file.name}</span>
                    </a>
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Nothing checks these files for viruses, so open them with care.</p>
            </section>
          ) : null}
        </>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {application.propertyEndedAt
                ? `Deleted on ${formatDate(rentalApplicationDeletedOn(application.propertyEndedAt))}, with its files.`
                : `Deleted ${RENTAL_APPLICATION_KEEP_DAYS} days after the property ends, with its files.`}
            </span>
          </FooterState>
          <Button asChild variant="outline">
            <a href={`mailto:${application.email}?subject=${encodeURIComponent(application.propertyTitle)}`}>Email them</a>
          </Button>
        </>
      }
    />
  )
}
