import { CalendarCheckIcon, CalendarIcon, CircleDotIcon, MailIcon, MessageSquareIcon, Trash2Icon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { Chip } from "@/components/crm/crm-table"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { RecordMenu } from "@/components/directory/listings-dashboard/section-parts"
import { PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/directory/property-rows"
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
import { removeEnquiries, saveEnquiriesStage, type RealEstateEnquiry } from "@/lib/api/real-estate/people"
import { initialsFor } from "@/lib/crm/inbox-time"
import { formatDate } from "@/lib/format/format-time"
import { SPARE_WIDTH_CELL } from "@/lib/layout/spare-width-cell"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import {
  askedAboutText,
  ENQUIRY_KEEP_DAYS,
  ENQUIRY_STAGE_LABELS,
  ENQUIRY_STAGES,
  enquiryDeletedOn,
  readEnquiryStage,
  type EnquiryStage,
} from "@/lib/real-estate/enquiry-fields"

type Data = Extract<RealEstateLoaded, { section: "enquiries" }>

const ANY_STAGE = "any"

/**
 * The Enquiries row (task real-estate/01, Part 32): everybody who asked about
 * a property on the site, newest first. Filter narrows it to one stage, and an
 * open property's Enquiries line narrows it to that property.
 */
export function EnquiriesSection({ data, search, frame, onChanged }: RealEstateSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page } = data
  // A stage of the other row left in the address is read as no stage.
  const stage = ENQUIRY_STAGES.find((each) => each === search.stage)

  const setStage = (ids: string[], next: EnquiryStage, tools: PeopleTools) =>
    void tools.run(async () => {
      await saveEnquiriesStage(ids, next)
      tools.clearTicks()
      await onChanged()
    })

  return (
    <PeopleSection
      frame={frame}
      search={search}
      onChanged={onChanged}
      rows={page.enquiries}
      page={page}
      property={page.property}
      icon={MessageSquareIcon}
      label="Enquiries"
      noun="enquiries"
      recordLabel="Enquiry"
      searchLabel="Search enquiries by name, email or property"
      empty="Nobody has asked about a property yet. People ask on a property's own page."
      emptyRecord="Enquiries show here once somebody asks about a property."
      narrowedWords={(title) => `Only people who asked about ${title}.`}
      columns={[
        { key: "property", label: "Property", className: "hidden w-auto md:hidden @lg:table-cell" },
        { key: "stage", label: "Stage", className: "hidden md:hidden @xl:table-cell" },
        { key: "asked", label: "Asked", className: "hidden md:hidden @2xl:table-cell" },
      ]}
      cells={(row) => (
        <>
          <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
            <span className={SPARE_WIDTH_CELL}>{askedAboutText(row)}</span>
          </TableCell>
          <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
            <Chip muted={row.stage !== "new"}>{ENQUIRY_STAGE_LABELS[row.stage]}</Chip>
          </TableCell>
          <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
            {formatDate(row.createdAt)}
          </TableCell>
        </>
      )}
      filterCount={stage ? 1 : 0}
      clearedFilter={{ stage: undefined }}
      filter={
        <FilterRow id="enquiries-stage" label="Stage">
          <Select
            value={stage ?? ANY_STAGE}
            onValueChange={(value) => setListSearch({ stage: value === ANY_STAGE ? undefined : value, page: undefined })}
          >
            <SelectTrigger id="enquiries-stage" className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY_STAGE}>Any stage</SelectItem>
              {ENQUIRY_STAGES.map((each) => (
                <SelectItem key={each} value={each}>
                  {ENQUIRY_STAGE_LABELS[each]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterRow>
      }
      bulk={(ticked, close, tools) =>
        ENQUIRY_STAGES.map((each) => (
          <SelectedMenuRow
            key={each}
            onClick={() => {
              close()
              setStage(ticked, each, tools)
            }}
          >
            Mark {ENQUIRY_STAGE_LABELS[each]}
          </SelectedMenuRow>
        ))
      }
      remove={{
        run: removeEnquiries,
        one: "enquiry",
        many: "enquiries",
        description: () => "The person who asked is not told. This can't be undone.",
      }}
      record={(row, tools) => (
        <EnquiryRecord
          enquiry={row}
          busy={tools.busy}
          onStage={(next) => next !== row.stage && setStage([row.id], next, tools)}
          onDelete={() => tools.askDelete([row.id])}
        />
      )}
    />
  )
}

/** One enquiry on the right. Nothing here is typed, so only its stage saves. */
function EnquiryRecord({
  enquiry,
  busy,
  onStage,
  onDelete,
}: {
  enquiry: RealEstateEnquiry
  busy: boolean
  onStage: (stage: EnquiryStage) => void
  onDelete: () => void
}) {
  return (
    <RecordFrame
      avatar={initialsFor(enquiry.name, enquiry.email)}
      title={enquiry.name}
      line={enquiry.email}
      hideLabel="Hide the enquiry"
      actions={
        <RecordMenu
          label="Enquiry menu"
          actions={[
            {
              label: "Delete enquiry",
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
              value={ENQUIRY_STAGE_LABELS[enquiry.stage]}
              options={ENQUIRY_STAGES.map((each) => ({ value: each, label: ENQUIRY_STAGE_LABELS[each] }))}
              selected={enquiry.stage}
              onPick={(next) => onStage(readEnquiryStage(next))}
            />
            <PersonPropertyButton id={enquiry.propertyId} title={askedAboutText(enquiry)} ended={enquiry.propertyEnded} />
            <PropertyFact icon={<CalendarIcon />} label="Asked" value={formatDate(enquiry.createdAt)} />
            <PropertyFact
              icon={<MailIcon />}
              label="Email"
              value={
                <a href={`mailto:${enquiry.email}`} className="underline underline-offset-2">
                  {enquiry.email}
                </a>
              }
            />
            {enquiry.wantsViewing ? (
              <PropertyFact icon={<CalendarCheckIcon />} label="Viewing" value="Would like one" />
            ) : null}
          </PropertyRows>
          <section className="grid gap-1 text-sm">
            <h3 className="text-muted-foreground">Message</h3>
            <p className="[overflow-wrap:anywhere] whitespace-pre-line">{enquiry.message}</p>
          </section>
        </>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {enquiry.propertyEndedAt
                ? `Deleted on ${formatDate(enquiryDeletedOn(enquiry.propertyEndedAt))}.`
                : `Deleted ${ENQUIRY_KEEP_DAYS} days after the property ends.`}
            </span>
          </FooterState>
          <Button asChild variant="outline">
            <a href={`mailto:${enquiry.email}?subject=${encodeURIComponent(enquiry.propertyTitle)}`}>Email them</a>
          </Button>
        </>
      }
    />
  )
}
