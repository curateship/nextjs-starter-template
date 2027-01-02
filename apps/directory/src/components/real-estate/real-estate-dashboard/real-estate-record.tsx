import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BadgeCheckIcon,
  BathIcon,
  BedDoubleIcon,
  BriefcaseBusinessIcon,
  Building2Icon,
  CalendarClockIcon,
  CalendarIcon,
  CalendarXIcon,
  CircleDotIcon,
  ClipboardListIcon,
  ClockIcon,
  CreditCardIcon,
  DollarSignIcon,
  DoorOpenIcon,
  FileTextIcon,
  HouseIcon,
  ImagesIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  ListChecksIcon,
  ListIcon,
  MailIcon,
  MapIcon,
  MapPinIcon,
  MessageSquareIcon,
  MessageSquareTextIcon,
  PawPrintIcon,
  RulerIcon,
  SendIcon,
  ShapesIcon,
  SofaIcon,
  StarIcon,
  TagIcon,
  TypeIcon,
  UserIcon,
  VideoIcon,
} from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { LastDayRow } from "@/components/directory/last-day-cell"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { SavesWhenLeft } from "@/components/directory/listings-dashboard/section-parts"
import { MissingNotice } from "@/components/directory/missing-notice"
import { PostedByLines } from "@/components/directory/posted-by-line"
import { ViewsCard } from "@/components/directory/views-card"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import {
  RealEstateEnquiryEmailField,
  RealEstateFreeFromField,
  RealEstateIncludesTicks,
  RealEstateLeaseFields,
  RealEstatePriceField,
  RealEstateTextField,
  RealEstateVideoField,
  RealEstateWhereFields,
} from "@/components/real-estate/real-estate-form-fields"
import { RealEstateTimesDropdown } from "@/components/real-estate/real-estate-times-dialog"
import { RealEstateUnitsDropdown } from "@/components/real-estate/real-estate-units-dialog"
import { RealEstateWriteUpField } from "@/components/real-estate/real-estate-write-up-field"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyChange,
  PropertyFact,
  PropertyLong,
  PropertyMenuRow,
  PropertyRows,
  PropertySaveRow,
  type PropertyTone,
} from "@/components/shared/property-rows"
import { PanelHeading } from "@/components/shared/panel-card"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordNotice } from "@/components/shared/record-status"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { pageAction, type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { answerActions, type KeptNote, NoteBackCard, warnNotEmailed } from "@/components/shared/three-panel/request-answer"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { setPropertyFeatured } from "@/lib/api/real-estate/featured"
import type { RealEstateKind } from "@/lib/api/real-estate/kinds"
import { loadRealEstateTimes, saveRealEstateTimesFor } from "@/lib/api/real-estate/people"
import {
  answerRealEstate,
  getRealEstateErrorMessage,
  publishDraftRealEstate,
  type RealEstateForAdmin,
  type RealEstatePatch,
  saveRealEstate,
  saveRealEstateUnitList,
  type SiteRealEstate,
} from "@/lib/api/real-estate/real-estate"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { MAX_REAL_ESTATE_FLOOR_PLANS, MAX_REAL_ESTATE_GALLERY_IMAGES } from "@/lib/directory/listing-details"
import { NO_KIND } from "@/lib/directory/listing-types"
import { waitedText } from "@/lib/format/waiting"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import {
  changedRealEstateParts,
  readRealEstateDraft,
  realEstateDraft,
  type RealEstateDraft,
  type RealEstateDraftField,
} from "@/lib/real-estate/real-estate-draft"
import {
  AGENT_TITLE_LABELS,
  AGENT_TITLES,
  bedsText,
  copyOfDetails,
  dayText,
  DEAL_LABELS,
  DEALS,
  emptyRentalDetails,
  END_REASON_LABELS,
  fullAddressText,
  includesText,
  leaseText,
  priceText,
  publishProblem,
  readAgentTitle,
  readDeal,
  REAL_ESTATE_ADDRESS_MAX,
  REAL_ESTATE_BROKERAGE_MAX,
  REAL_ESTATE_LISTER_NAME_MAX,
  REAL_ESTATE_REVIEW_NOTE_MAX,
  REAL_ESTATE_STATUS_LABELS,
  REAL_ESTATE_TITLE_MAX,
  REAL_ESTATE_UNIT_MAX,
  sizeText,
  unitsFreeText,
  yesNoText,
} from "@/lib/real-estate/real-estate-fields"
import { realEstateDifferences } from "@/lib/real-estate/real-estate-lines"
import { feeText, UNPAID_DAYS } from "@/lib/real-estate/real-estate-settings"
import { realEstateTabOf } from "@/lib/real-estate/real-estate-sort"
import { showErrorToast } from "@/lib/toast/error-toast"

const NONE = "none"

/** What the actions need to know of a property. */
export type ActionProperty = Pick<SiteRealEstate, "id" | "title" | "slug" | "status" | "changesPropertyId" | "deal" | "source" | "showAsEnded">

type RealEstateRecordProps = {
  kinds: RealEstateKind[]
  work: RecordWork
  /** What can be done to any property, the same from its row. */
  actionsOf: (property: ActionProperty) => RecordAction[]
  /** The note being written back to whoever sent it. */
  note: KeptNote
  onSaved: () => void
  /** It was approved or rejected, so it leaves Needs you and the next opens. */
  onAnswered: () => Promise<void>
}

/**
 * One property on the right of the Real estate dashboard (task
 * real-estate/01, Parts 1 to 8).
 *
 * - **A draft, active or ended property** saves itself 700ms after the last
 *   change.
 * - **A property somebody sent** is read as it was sent, and the footer
 *   answers it.
 * - **A change to an active property** shows only the lines that differ from
 *   the property on the site, was and now, and the footer answers that.
 */
export function RealEstateRecord({
  propertyId,
  title,
  read: readProperty,
  onGone,
  ...rest
}: RealEstateRecordProps & {
  propertyId: string
  /** The row's name, for the header while the record is read. */
  title: string
  read: (id: string) => Promise<RealEstateForAdmin | null>
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so a property that is gone (an answer of null) is told apart
  // from one still being read.
  const read = useLoad(() => readProperty(propertyId).then((record) => ({ record, version })), getRealEstateErrorMessage, {
    keys: [propertyId, version],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<HouseIcon aria-hidden />}
        title={title}
        noun="property"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  const key = `${propertyId}-${read.data!.version}`
  return record.live ? (
    <ChangeRecord key={key} record={record} live={record.live} {...rest} />
  ) : (
    <RealEstateForm key={key} record={record} {...rest} />
  )
}

function Photo({ url }: { url: string }) {
  return url ? <img src={url} alt="" className="size-6 rounded-md object-cover" /> : <HouseIcon aria-hidden />
}

/** Reject and Approve, for a property or a change. Whoever sent it is emailed either way. */
function useAnswer(
  { property, live }: RealEstateForAdmin,
  { work, note, onAnswered }: Pick<RealEstateRecordProps, "work" | "note" | "onAnswered">
) {
  const send = async (approve: boolean) => {
    const { emailed } = await answerRealEstate({ id: property.id, approve, note: approve ? undefined : note.note })
    // An admin's own property has nobody to email.
    if (property.source !== "admin" && !emailed) warnNotEmailed()
    await onAnswered()
  }
  return answerActions({
    approve: {
      // One its poster pays for waits under Needs you until the payment arrives.
      label: live ? "Approve the change" : property.pays ? "Approve" : "Approve and publish",
      short: "Approve",
      act: () => void work.run(() => send(true)),
    },
    reject: {
      title: live ? `Reject the change to ${live.title}?` : `Reject ${property.title}?`,
      description: live
        ? "The property on the site stays as it was. Whoever sent the change is emailed your note."
        : "It stays off the site. Whoever sent it is emailed your note, and can fix it and send it again.",
      work: () => send(false),
    },
    busy: work.busy,
    describeError: getRealEstateErrorMessage,
  })
}

type Days = Pick<SiteRealEstate, "pays" | "paidAt">

/** Whoever posted it paid for the days it has, so they can be made more and never fewer. */
export const daysArePaid = ({ pays, paidAt }: Days) => pays && paidAt !== null

export const lastDayNote = (property: Days) =>
  daysArePaid(property)
    ? "These days were paid for, so you can add days but not take any away."
    : "Only this property's day changes. It stays up until the end of it."

function sentAgo(since: Date | string | null) {
  if (!since) return "Sent today"
  const text = waitedText(since)
  return text === "Today" ? "Sent today" : `Sent ${text} ago`
}

/** Each changed line's icon, the same one the property's own line has. A site's own field gets the list icon. */
const CHANGE_ICONS: Record<string, React.ReactNode> = {
  "For sale or for rent": <TagIcon />,
  Title: <TypeIcon />,
  Price: <DollarSignIcon />,
  Units: <Building2Icon />,
  Type: <ShapesIcon />,
  Bedrooms: <BedDoubleIcon />,
  Bathrooms: <BathIcon />,
  Size: <RulerIcon />,
  Address: <MapPinIcon />,
  "Exact address": <MapPinIcon />,
  Neighbourhood: <MapIcon />,
  "Free from": <CalendarIcon />,
  Lease: <KeyRoundIcon />,
  Furnished: <SofaIcon />,
  Pets: <PawPrintIcon />,
  "Rent includes": <ListChecksIcon />,
  "Apply form": <ClipboardListIcon />,
  Photos: <ImagesIcon />,
  "Floor plans": <LayoutGridIcon />,
  Video: <VideoIcon />,
  "Enquiries go to": <MailIcon />,
  Brokerage: <BriefcaseBusinessIcon />,
  "Agent's title": <BadgeCheckIcon />,
  Description: <FileTextIcon />,
}

/** A change to an active property: who sent it, then only the lines it would move. */
function ChangeRecord({
  record,
  live,
  ...rest
}: RealEstateRecordProps & { record: RealEstateForAdmin; live: NonNullable<RealEstateForAdmin["live"]> }) {
  const { property, sections } = record
  const { kinds, work, note, actionsOf } = rest
  const answer = useAnswer(record, rest)
  const differences = realEstateDifferences(live, property, kinds, sections, record.neighbourhoods)
  return (
    <RecordFrame
      avatar={<Photo url={live.featuredImage} />}
      title={live.title}
      line={`Change to an active property · ${DEAL_LABELS[live.deal]}`}
      hideLabel="Hide the change"
      status={{ label: REAL_ESTATE_STATUS_LABELS.waiting, dot: STATUS_DOT.waiting }}
      body={
        <>
          <RecordDetails storageId="property-change-details">
            <PropertyRows>
              <PropertyFact
                icon={<CircleDotIcon />}
                label="Status"
                value={sentAgo(property.submittedAt)}
                tip="The property on the site stays as it was until you approve, and the change adds no days."
              />
              {differences.map((line) => (
                <PropertyChange key={line.label} icon={CHANGE_ICONS[line.label] ?? <ListIcon />} label={line.label} was={line.was} now={line.now} />
              ))}
              {differences.length ? null : <PropertyFact icon={<ListIcon />} label="Changes" value="The property already says all of it" tone="empty" />}
              <PostedByLines postedBy={record.postedBy} />
            </PropertyRows>
          </RecordDetails>
          <NoteBackCard {...note} max={REAL_ESTATE_REVIEW_NOTE_MAX} onlyWithReject busy={work.busy} />
        </>
      }
      footer={
        <RecordFooter
          kind="property-change"
          defaults={[]}
          label="More for this change"
          actions={[
            ...answer,
            pageAction({ word: "property", path: `/real-estate/${live.slug}`, published: live.status !== "draft" }),
            ...actionsOf({ ...property, title: live.title }),
          ]}
        />
      }
    />
  )
}

/** Everything the open property saves by itself, as it is typed. */
type Form = RealEstateDraft & { listingId: string | null; listerName: string }

type Look = { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: PropertyTone }

/** A line another one can open: the box that stops a save, or what Publish is missing. */
type OpenRow = "title" | "address" | "page-address" | RealEstateDraftField

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: NONE, label: "None" },
]
const APPLICATIONS_ON = [
  { value: "yes", label: "On its page" },
  { value: "no", label: "Off" },
]
const FEATURED_CHOICES = [
  { value: "yes", label: "Featured" },
  { value: "no", label: "Not featured" },
]
const yesNoPicked = (value: boolean | null) => (value === null ? NONE : value ? "yes" : "no")
const readYesNo = (picked: string) => (picked === NONE ? null : picked === "yes")

function RealEstateForm({ record, work, actionsOf, note, onSaved, onAnswered, kinds }: RealEstateRecordProps & { record: RealEstateForAdmin }) {
  const { property, sections } = record
  const editable = property.status === "draft" || property.status === "active" || property.status === "ended"
  /** A building for rent: its rent, rooms and free days are its units'. */
  const building = property.units.length > 0

  const [form, setForm] = React.useState<Form>(() => ({
    ...realEstateDraft(copyOfDetails(property)),
    customValues: formCustomValues(sections, property.customValues),
    listingId: property.lister.listingId,
    listerName: record.typedListerName,
  }))
  const update = React.useCallback((patch: Partial<Form>) => setForm((current) => ({ ...current, ...patch })), [])
  /** The listing that listed it, for its name. Null for a typed name. */
  const [listing, setListing] = React.useState(property.lister.listingId ? { name: property.lister.name } : null)
  const listerName = listing?.name ?? form.listerName.trim()

  const { listingId, listerName: typedListerName, ...draft } = form
  const read = readRealEstateDraft(draft)
  const patch = React.useMemo((): RealEstatePatch | null => {
    if (!read.details) return null
    // A building's rent is written from its units, so the record never sends one.
    const { priceCents, ...rest } = read.details
    return { ...rest, ...(building ? {} : { priceCents }), listingId, listerName: typedListerName }
  }, [read.details, building, listingId, typedListerName])
  /** What the server last took. The first one is the record as it opened. */
  const saved = React.useRef(patch)

  // An active property is refused whole when something visitors need goes missing.
  const why =
    read.problem ??
    (property.status === "active" && read.details
      ? publishProblem(building ? { ...read.details, priceCents: property.priceCents } : read.details, { active: true })
      : null)
  const wrong = (field: RealEstateDraftField) => (read.problem && read.field === field ? read.problem : undefined)

  const save = async (next: RealEstatePatch) => {
    const changed = changedRealEstateParts(saved.current ?? {}, next)
    if (!Object.keys(changed).length) return
    await saveRealEstate(property.id, changed)
    saved.current = next
    onSaved()
  }
  const auto = useFormAutoSave({
    value: form,
    ready: !why,
    describeError: getRealEstateErrorMessage,
    save: async () => {
      if (patch) await save(patch)
    },
  })

  const pagePart = useAddressPart({
    id: "property-slug",
    saved: property.slug,
    save: async (slug) => {
      const now = await saveRealEstate(property.id, { slug })
      onSaved()
      return now.slug
    },
    message: getRealEstateErrorMessage,
  })
  useOpenForm(work.openForm, property.id, auto.flush)
  const answer = useAnswer(record, { work, note, onAnswered })
  const [openRow, setOpenRow] = React.useState<OpenRow | null>(null)
  const rowState = (row: OpenRow) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  const [units, setUnits] = React.useState(false)
  /** The line the times were opened from. Both open the same form. */
  const [timesOpen, setTimesOpen] = React.useState<"houses" | "viewings" | null>(null)
  const navigate = useNavigate()
  /** Opens one of the three rows of people, narrowed to this property. */
  const openPeople = (section: "enquiries" | "viewings" | "applications") =>
    void navigate({
      to: "/admin/real-estate",
      search: {
        section,
        property: property.id,
        // Once it has ended, every viewing of it has passed.
        when: section === "viewings" && property.status === "ended" ? "passed" : undefined,
      },
    })
  const rent = form.deal === "rent"

  /** The line to open for what is missing or wrong. */
  const stops: OpenRow = !form.title.trim()
    ? "title"
    : read.problem
      ? read.field
      : read.details?.priceCents === null && !building
        ? "price"
        : !form.address.trim()
          ? "address"
          : "email"

  const publish = () => {
    const problem =
      why ??
      (read.details ? publishProblem(building ? { ...read.details, priceCents: property.priceCents } : read.details) : null)
    if (problem) {
      showErrorToast(problem)
      setOpenRow(stops)
      return
    }
    work.act(property.id, () => publishDraftRealEstate(property.id))
  }

  const fields = { idPrefix: "property", draft: form, update }
  const kind = kinds.find((each) => each.id === form.kindId) ?? null
  const tone = (value: string): PropertyTone => (value ? "plain" : "empty")
  const toComeWords = (count: number) => (count ? `${count} to come` : "None")
  const words = (value: string) => value || "None"
  /** A typed line: what it reads as, or "Not finished" in red while its box holds something that cannot be saved. */
  const typed = (field: RealEstateDraftField, text: string, missing = false): Pick<Look, "value" | "tone"> =>
    wrong(field)
      ? { value: "Not finished", tone: "wrong" }
      : text
        ? { value: text, tone: "plain" }
        : missing
          ? { value: "Missing", tone: "missing" }
          : { value: "None", tone: "empty" }

  /** A line with a small box behind it, or plain words on a property that waits for an answer. */
  const box = (look: Look & { wide?: "writing" } & Partial<ReturnType<typeof rowState>>, children: React.ReactNode) => {
    if (editable) return <PropertyBoxRow {...look}>{children}</PropertyBoxRow>
    const { icon, label, value, tone } = look
    return <PropertyFact icon={icon} label={label} value={value} tone={tone} />
  }
  /** The same for a line whose choices drop at once. */
  const menu = (look: Look, choices: Pick<React.ComponentProps<typeof PropertyMenuRow>, "options" | "selected" | "onPick" | "empty">) =>
    editable ? <PropertyMenuRow {...look} {...choices} /> : <PropertyFact {...look} />

  const details = read.details
  const price = building ? priceText(property) : details ? priceText(details) : ""
  const address = fullAddressText(form)
  const fee = property.feeCents && property.feeCurrency ? feeText(property.feeCents, property.feeCurrency) : ""
  const { paid } = record.featured
  /** The admin's own switch, then a spot its agent paid for, which runs whatever the switch says. */
  const featuredWords = [
    record.featured.on ? "Featured" : paid ? "" : "Not featured",
    paid ? `${paid.plan ?? "A paid spot"}, to ${formatDate(paid.endsAt)}` : "",
  ]
    .filter(Boolean)
    .join(", and ")

  /** An active property that lacks something. It stops nothing. */
  const missing = property.status === "active" ? [form.featuredImage ? "" : "No photo", form.description.trim() ? "" : "No description"].filter(Boolean) : []
  const statusTip =
    property.status === "waiting"
      ? property.pays
        ? "Approving asks its poster to pay, and it goes up when they do."
        : "Approving publishes it."
      : property.status === "unpaid"
        ? `Approved, and waiting for its poster to pay ${fee}. After ${UNPAID_DAYS} days unpaid it goes back to them and nothing is charged.`
        : undefined

  const always = actionsOf({ ...property, title: form.title, slug: pagePart.address, deal: form.deal }).map((action) =>
    // Here it can say which line is missing, and go to it.
    action.tick === "publish" ? { ...action, act: publish } : action
  )

  // What the tabs of Details hold. Visitors with fewer than three lines today stay in General.
  const contactLines = (
    <>
      {box(
        { icon: <UserIcon />, label: "Listed by", value: words(listerName), tone: tone(listerName) },
        <ListerFields
          listing={listing}
          form={form}
          update={update}
          onListing={(next) => {
            setListing(next)
            update({ listingId: next?.id ?? null })
          }}
        />
      )}
      {/* The form is for owners and landlords, so a property from it has no agent's lines. */}
      {property.source === "form"
        ? null
        : box(
            {
              icon: <BriefcaseBusinessIcon />,
              label: "Brokerage",
              value: words(form.brokerageName.trim()),
              tone: tone(form.brokerageName.trim()),
            },
            <RealEstateTextField
              id="property-brokerage"
              label="Brokerage"
              hint="An agent's brokerage, by its registered name. Ontario asks for it on every agent's ad. Leave it empty for an owner or a landlord."
              maxLength={REAL_ESTATE_BROKERAGE_MAX}
              value={form.brokerageName}
              onChange={(brokerageName) => update({ brokerageName })}
            />
          )}
      {property.source === "form"
        ? null
        : menu(
            {
              icon: <BadgeCheckIcon />,
              label: "Agent's title",
              value: form.agentTitle ? AGENT_TITLE_LABELS[form.agentTitle] : "None",
              tone: form.agentTitle ? "plain" : "empty",
            },
            {
              options: [
                ...AGENT_TITLES.map((title) => ({ value: title, label: AGENT_TITLE_LABELS[title] })),
                { value: NONE, label: "None" },
              ],
              selected: form.agentTitle ?? NONE,
              onPick: (next) => update({ agentTitle: next === NONE ? null : readAgentTitle(next) }),
            }
          )}
      {box(
        { icon: <MailIcon />, label: "Enquiries to", ...rowState("email"), ...typed("email", form.enquiryEmail.trim(), true) },
        <RealEstateEnquiryEmailField {...fields} problem={wrong("email")} />
      )}
    </>
  )
  const contactCard = property.source !== "form"
  const visitorLines = (
    <>
      {record.counts && (property.status === "active" || property.status === "ended") ? (
        <>
          <PropertyButton
            icon={<MessageSquareIcon />}
            label="Enquiries"
            value={record.counts.enquiries.toLocaleString()}
            onClick={() => openPeople("enquiries")}
          />
          <PropertyButton
            icon={<CalendarClockIcon />}
            label="Viewings"
            value={record.counts.viewings.toLocaleString()}
            onClick={() => openPeople("viewings")}
          />
          {rent ? (
            <PropertyButton
              icon={<ClipboardListIcon />}
              label="Applications"
              value={record.counts.applications.toLocaleString()}
              onClick={() => openPeople("applications")}
            />
          ) : null}
        </>
      ) : null}
      {property.status === "draft" || property.status === "active" ? (
        <>
          <PropertyButton
            icon={<DoorOpenIcon />}
            label="Open houses"
            value={toComeWords(record.timesToCome.openHouses)}
            tone={tone(record.timesToCome.openHouses ? "some" : "")}
            aria-haspopup="dialog"
            open={timesOpen === "houses"}
            onClick={() => setTimesOpen("houses")}
          />
          <PropertyButton
            icon={<ClockIcon />}
            label="Viewing times"
            value={toComeWords(record.timesToCome.viewingTimes)}
            tone={tone(record.timesToCome.viewingTimes ? "some" : "")}
            aria-haspopup="dialog"
            open={timesOpen === "viewings"}
            onClick={() => setTimesOpen("viewings")}
          />
        </>
      ) : null}
    </>
  )
  const roomLines = (
    <>
      {box(
        { icon: <BedDoubleIcon />, label: "Beds", ...rowState("beds"), ...typed("beds", details ? bedsText(details.beds) : form.beds) },
        <RealEstateTextField
          id="property-beds"
          label="Beds"
          hint="Leave it empty for land or a shop. 0 is a studio."
          inputMode="numeric"
          maxLength={6}
          value={form.beds}
          problem={wrong("beds")}
          onChange={(beds) => update({ beds })}
        />
      )}
      {box(
        { icon: <BathIcon />, label: "Baths", ...rowState("baths"), ...typed("baths", form.baths.trim()) },
        <RealEstateTextField
          id="property-baths"
          label="Baths"
          hint="A half counts, such as 2.5."
          inputMode="decimal"
          maxLength={4}
          value={form.baths}
          problem={wrong("baths")}
          onChange={(baths) => update({ baths })}
        />
      )}
      {box(
        { icon: <RulerIcon />, label: "Size", ...rowState("size"), ...typed("size", details ? sizeText(details.sizeSqft) : form.size) },
        <RealEstateTextField
          id="property-size"
          label="Size"
          hint="In square feet."
          inputMode="numeric"
          maxLength={10}
          value={form.size}
          problem={wrong("size")}
          onChange={(size) => update({ size })}
        />
      )}
    </>
  )
  const rentingLines = (
    <>
      {building
        ? null
        : box(
            {
              icon: <CalendarIcon />,
              label: "Free from",
              value: form.freeFrom ? dayText(form.freeFrom) : "None",
              tone: tone(form.freeFrom ?? ""),
            },
            <RealEstateFreeFromField {...fields} />
          )}
      {box(
        {
          icon: <KeyRoundIcon />,
          label: "Lease",
          ...rowState("lease"),
          ...typed("lease", details ? leaseText(details) : form.leaseMonthly ? "Month to month" : form.lease),
        },
        <RealEstateLeaseFields {...fields} problem={wrong("lease")} />
      )}
      {menu(
        {
          icon: <SofaIcon />,
          label: "Furnished",
          value: yesNoText(form.furnished) || "None",
          tone: tone(yesNoText(form.furnished)),
        },
        {
          options: YES_NO,
          selected: yesNoPicked(form.furnished),
          onPick: (next) => update({ furnished: readYesNo(next) }),
        }
      )}
      {menu(
        { icon: <PawPrintIcon />, label: "Pets", value: yesNoText(form.pets) || "None", tone: tone(yesNoText(form.pets)) },
        { options: YES_NO, selected: yesNoPicked(form.pets), onPick: (next) => update({ pets: readYesNo(next) }) }
      )}
      {box(
        {
          icon: <ListChecksIcon />,
          label: "Rent includes",
          value: words(includesText(form.includes)),
          tone: tone(includesText(form.includes)),
        },
        <RealEstateIncludesTicks {...fields} />
      )}
      {menu(
        {
          icon: <ClipboardListIcon />,
          label: "Apply form",
          value: form.applicationsOn ? "On its page" : "Off",
          tone: form.applicationsOn ? "plain" : "empty",
        },
        {
          options: APPLICATIONS_ON,
          selected: form.applicationsOn ? "yes" : "no",
          onPick: (next) => update({ applicationsOn: next === "yes" }),
        }
      )}
    </>
  )
  const live = property.status === "active"
  const visitorCount =
    (record.counts && (live || property.status === "ended") ? (rent ? 3 : 2) : 0) + (live || property.status === "draft" ? 2 : 0)
  const pageLines = (
    <>
      {box(
        { icon: <VideoIcon />, label: "Video tour", ...rowState("video"), ...typed("video", form.videoUrl.trim()) },
        <RealEstateVideoField {...fields} problem={wrong("video")} />
      )}
      {editable ? (
        <PropertyBoxRow
          icon={<FileTextIcon />}
          label="Description"
          value={form.description.trim() || (property.status === "active" ? "Missing" : "None")}
          tone={form.description.trim() ? "plain" : property.status === "active" ? "missing" : "empty"}
          wide="writing"
        >
          <RealEstateWriteUpField id="property-write-up" value={form.description} rows={14} onChange={(description) => update({ description })} />
        </PropertyBoxRow>
      ) : (
        <PropertyLong icon={<FileTextIcon />} label="Description">
          {form.description.trim() || "None"}
        </PropertyLong>
      )}
      {editable ? (
        <PageAddressRow
          {...rowState("page-address")}
          part={pagePart}
          title={form.title}
          hint="The part after /real-estate/ in the property's address. Changing it changes the address. Old links forward to the new one."
        />
      ) : null}
    </>
  )

  return (
    <>
      <RecordFrame
        avatar={<Photo url={form.featuredImage} />}
        title={form.title}
        line={`${REAL_ESTATE_STATUS_LABELS[property.status]} · ${DEAL_LABELS[form.deal]}`}
        hideLabel="Hide the property"
        status={{
          label: REAL_ESTATE_STATUS_LABELS[property.status],
          dot: STATUS_DOT[property.status === "active" ? "live" : property.status === "waiting" || property.status === "unpaid" ? "waiting" : "quiet"],
        }}
        onRename={
          editable
            ? async (name) => {
                if (name.length > REAL_ESTATE_TITLE_MAX) {
                  const long = `A title can hold ${REAL_ESTATE_TITLE_MAX} letters. This one has ${name.length}.`
                  showErrorToast(long)
                  // Thrown so the header's box stays open on what was typed.
                  throw new Error(long)
                }
                update({ title: name })
              }
            : undefined
        }
        body={
          <>
            {record.same ? (
              <RecordNotice
                onClick={() =>
                  void navigate({ to: "/admin/real-estate", search: { tab: realEstateTabOf(record.same!.status), open: record.same!.id } })
                }
              >
                Another property is at this address: {record.same.title}, {REAL_ESTATE_STATUS_LABELS[record.same.status].toLowerCase()}
              </RecordNotice>
            ) : null}
            {record.waitingChangeId ? (
              <RecordNotice
                onClick={() => void navigate({ to: "/admin/real-estate", search: { tab: "waiting", open: record.waitingChangeId! } })}
              >
                A change is waiting
              </RecordNotice>
            ) : null}
            <MissingNotice lines={missing} />
            <RecordDetails
              storageId="property-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  openWhen: openRow === "title" || openRow === "price" || openRow === "address" || (openRow === "email" && !contactCard),
                  lines: (
            <PropertyRows>
              {editable ? (
                <PropertyTextRow
                  {...rowState("title")}
                  icon={<HouseIcon />}
                  label="Name"
                  value={form.title}
                  wraps
                  shown={form.title.trim() ? undefined : "Missing"}
                  tone={form.title.trim() ? "plain" : "wrong"}
                  maxLength={REAL_ESTATE_TITLE_MAX}
                  onType={(title) => update({ title })}
                />
              ) : (
                <PropertyFact icon={<HouseIcon />} label="Name" value={form.title} wraps />
              )}
              <PropertyFact
                icon={<CircleDotIcon />}
                label="Status"
                value={property.status === "waiting" ? sentAgo(property.submittedAt) : REAL_ESTATE_STATUS_LABELS[property.status]}
                tip={statusTip}
              />
              {building ? (
                <PropertyFact icon={<TagIcon />} label="For" value="For rent, a building with units" />
              ) : (
                menu(
                  { icon: <TagIcon />, label: "For", value: DEAL_LABELS[form.deal] },
                  {
                    options: DEALS.map((deal) => ({ value: deal, label: DEAL_LABELS[deal] })),
                    selected: form.deal,
                    onPick: (next) => {
                      const deal = readDeal(next)
                      // A sale has no rental answers, so none stay behind to show on its page.
                      update(deal === "sale" ? { deal, ...emptyRentalDetails(), lease: "" } : { deal })
                    },
                  }
                )
              )}
              {building ? (
                <PropertyFact icon={<DollarSignIcon />} label="Rent" value={price || "None"} tone={tone(price)} />
              ) : (
                box(
                  { icon: <DollarSignIcon />, label: rent ? "Rent" : "Price", ...rowState("price"), ...typed("price", price, true) },
                  <RealEstatePriceField {...fields} problem={wrong("price")} />
                )
              )}
              {rent && (editable || building) ? (
                <PropertyButton
                  icon={<Building2Icon />}
                  label="Units"
                  value={
                    building
                      ? `${property.units.length} ${plural(property.units.length, "unit")}, ${unitsFreeText(property.units).toLowerCase()}`
                      : "None"
                  }
                  tone={building ? "plain" : "empty"}
                  aria-haspopup="dialog"
                  open={units}
                  onClick={() => setUnits(true)}
                />
              ) : null}
              {menu(
                {
                  icon: <ShapesIcon />,
                  label: "Type",
                  value: kind ? <ListingTypeChip type={kind} /> : NO_KIND,
                  tone: kind ? "plain" : "empty",
                },
                {
                  options: [
                    ...kinds.map((each) => ({ value: each.id, label: <ListingTypeChip type={each} /> })),
                    ...(kinds.length ? [{ value: NONE, label: NO_KIND }] : []),
                  ],
                  selected: form.kindId ?? NONE,
                  onPick: (next) => update({ kindId: next === NONE ? null : next }),
                  empty: "Make a type first, under Property types on the left.",
                }
              )}
              {box(
                {
                  icon: <MapPinIcon />,
                  label: "Address",
                  ...rowState("address"),
                  value: address ? (form.hideAddress ? `${address}, hidden from visitors` : address) : "Missing",
                  tone: address ? "plain" : "missing",
                },
                <AddressFields form={form} update={update} neighbourhoods={record.neighbourhoods} />
              )}
              {contactCard ? null : contactLines}
              {property.pays ? (
                <PropertyFact
                  icon={<CreditCardIcon />}
                  label="Paid for"
                  value={
                    property.paidAt
                      ? `${fee ? `${fee}, ` : ""}paid ${formatDate(property.paidAt)}`
                      : property.status === "unpaid"
                        ? `${fee}, not paid yet`
                        : "Its poster pays before it goes up"
                  }
                />
              ) : null}
              {property.status === "active" ? (
                <PropertyMenuRow
                  icon={<StarIcon />}
                  label="Featured"
                  value={featuredWords}
                  tone={record.featured.on || record.featured.paid ? "plain" : "empty"}
                  options={FEATURED_CHOICES}
                  selected={record.featured.on ? "yes" : "no"}
                  onPick={(next) =>
                    // Not one of the fields the record saves by itself: the switch is the admin's alone.
                    work.act(property.id, () => setPropertyFeatured(property.id, next === "yes"))
                  }
                />
              ) : null}
              {property.status === "active" && property.endsAt ? (
                <LastDayRow
                  icon={<CalendarClockIcon />}
                  label="Ends"
                  at={property.endsAt}
                  atLeast={daysArePaid(property)}
                  note={lastDayNote(property)}
                  // Not one of the fields the record saves by itself.
                  onPick={(endsOn) => work.act(property.id, () => saveRealEstate(property.id, { endsOn }))}
                />
              ) : null}
              {property.status === "ended" && property.endedAt ? (
                <PropertyFact
                  icon={<CalendarXIcon />}
                  label="Ended"
                  value={
                    [
                        formatDate(property.endedAt),
                        property.endReason ? END_REASON_LABELS[property.endReason].toLowerCase() : "",
                        property.endReason === "sold" || property.endReason === "rented"
                          ? property.showAsEnded
                            ? "shown on the site"
                            : "not shown on the site"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(", ")
                  }
                />
              ) : null}
              {visitorCount < 3 ? visitorLines : null}
              {editable ? null : pageLines}
              {property.status === "refused" && property.reviewNote ? (
                <PropertyLong icon={<MessageSquareTextIcon />} label="Your note">
                  {property.reviewNote}
                </PropertyLong>
              ) : null}
              {property.source === "admin" ? null : (
                <>
                  <PostedByLines postedBy={record.postedBy} />
                  <PropertyFact icon={<SendIcon />} label="Sent from" value={property.source === "form" ? "Post a property" : "Their listing"} />
                </>
              )}
              <NewsletterPickLine kind="real-estate" id={property.id} />
              {editable ? (
                <PropertySaveRow
                  state={pagePart.saving ? "saving" : auto.state}
                  stopped={
                    why
                      ? { words: why, fix: () => setOpenRow(stops) }
                      : pagePart.problem
                        ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
                        : null
                  }
                />
              ) : null}
              <ListingPhotosRow
                featuredImage={form.featuredImage}
                gallery={form.gallery}
                max={MAX_REAL_ESTATE_GALLERY_IMAGES}
                missing={property.status === "active" && !form.featuredImage}
                readOnly={!editable}
                onFeaturedImage={(featuredImage) => update({ featuredImage })}
                onGallery={(gallery) => update({ gallery })}
              />
              <ListingPhotosRow
                name="Floor plans"
                one="floor plan"
                tip="Pictures only. Save the plan as a picture first."
                gallery={form.floorPlans}
                max={MAX_REAL_ESTATE_FLOOR_PLANS}
                readOnly={!editable}
                onGallery={(floorPlans) => update({ floorPlans })}
              />
            </PropertyRows>
                  ),
                },
                building && !rent
                  ? null
                  : {
                      key: "rooms",
                      name: building ? "Renting" : "Rooms",
                      openWhen: openRow === "beds" || openRow === "baths" || openRow === "size" || openRow === "lease",
                      lines: (
                        <>
                          {building ? null : <PropertyRows>{roomLines}</PropertyRows>}
                          {/* A fourth tab has no place, so what a tenant is told is under the rooms they would rent. */}
                          {!rent ? null : building ? (
                            <PropertyRows>{rentingLines}</PropertyRows>
                          ) : (
                            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                              <PanelHeading>Renting</PanelHeading>
                              <PropertyRows>{rentingLines}</PropertyRows>
                            </div>
                          )}
                        </>
                      ),
                    },
                editable
                  ? {
                      key: "page",
                      name: "Page",
                      openWhen: openRow === "video" || openRow === "page-address" || (openRow === "email" && contactCard),
                      lines: (
                        <>
                          <PropertyRows>{pageLines}</PropertyRows>
                          {/* Who its page names, and who came through it, are under the tab about the page. */}
                          {contactCard ? (
                            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                              <PanelHeading>Contact</PanelHeading>
                              <PropertyRows>{contactLines}</PropertyRows>
                            </div>
                          ) : null}
                          {visitorCount < 3 ? null : (
                            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                              <PanelHeading>Visitors</PanelHeading>
                              <PropertyRows>{visitorLines}</PropertyRows>
                            </div>
                          )}
                        </>
                      ),
                    }
                  : // One that waits is read as it was sent: its page's lines are in General, so this tab is only who listed it.
                    contactCard
                    ? { key: "contact", name: "Contact", lines: <PropertyRows>{contactLines}</PropertyRows> }
                    : null,
              ]}
            />
            {/* `inert` on a property that waits: it is answered as it was sent. */}
            <div inert={!editable} className="grid grid-cols-[minmax(0,1fr)]">
              <ListingCustomCards
                noun="property"
                sections={sections}
                values={form.customValues}
                onChange={(customValues) => update({ customValues })}
              />
            </div>
            {property.status === "waiting" ? (
              <NoteBackCard {...note} max={REAL_ESTATE_REVIEW_NOTE_MAX} onlyWithReject busy={work.busy} />
            ) : (
              <ViewsCard kind="property" id={property.id} />
            )}
          </>
        }
        footer={
          <RecordFooter
            // What waits has its own ticks, so Reject and Approve keep their words.
            kind={property.status === "waiting" ? "property-waiting" : "property"}
            defaults={property.status === "waiting" ? [] : ["publish", "done", "again", "page"]}
            label="More for this property"
            actions={[...(property.status === "waiting" ? answer : []), ...always]}
          />
        }
      />
      {timesOpen ? (
        <RealEstateTimesDropdown
          propertyId={property.id}
          title={form.title}
          load={loadRealEstateTimes}
          save={(id, times) => work.many([id], () => saveRealEstateTimesFor(id, times))}
          message={getRealEstateErrorMessage}
          onClose={() => setTimesOpen(null)}
          onSaved={() => void work.readAgain([property.id])}
        />
      ) : null}
      {units ? (
        <RealEstateUnitsDropdown
          title={form.title}
          units={property.units}
          message={getRealEstateErrorMessage}
          onClose={() => setUnits(false)}
          // What was typed on the record goes first, so reading it again loses nothing.
          onSave={async (next) => {
            await work.work(property.id, () => saveRealEstateUnitList(property.id, next))
            setUnits(false)
          }}
        />
      ) : null}
    </>
  )
}

/** The street address, which the map pin is looked up from, and the unit. */
function AddressFields({
  form,
  update,
  neighbourhoods,
}: {
  form: Form
  update: (patch: Partial<Form>) => void
  neighbourhoods: readonly { id: string; name: string }[]
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="property-address"
          hint="End it with the city, the province and the postal code, so the map finds the right street."
        >
          Street address
        </FieldLabel>
        {/* Never mid-word: each address saved is looked up on the map. */}
        <SavesWhenLeft
          id="property-address"
          maxLength={REAL_ESTATE_ADDRESS_MAX}
          placeholder="48 Sample Ave, Toronto, ON M6J 1G3"
          value={form.address}
          onSave={(address) => update({ address })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="property-unit">Unit</FieldLabel>
        <Input
          id="property-unit"
          maxLength={REAL_ESTATE_UNIT_MAX}
          placeholder="3"
          value={form.unit}
          onChange={(event) => update({ unit: event.target.value })}
        />
      </div>
      <RealEstateWhereFields idPrefix="property" draft={form} update={update} neighbourhoods={neighbourhoods} />
    </div>
  )
}

/** One of the site's listings, whose name the property follows, or a name typed by hand. */
function ListerFields({
  listing,
  form,
  update,
  onListing,
}: {
  listing: { name: string } | null
  form: Form
  update: (patch: Partial<Form>) => void
  onListing: (listing: { id: string; name: string } | null) => void
}) {
  if (listing) {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          {listing.name} is one of this site's listings. The property's page links to it and follows its name.
        </p>
        <Button type="button" variant="outline" className="w-fit" onClick={() => onListing(null)}>
          Type a name instead
        </Button>
      </div>
    )
  }
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <FieldLabel htmlFor="property-lister-name" hint="Who is selling it or renting it out, when they are not one of this site's listings.">
          Name
        </FieldLabel>
        <Input
          id="property-lister-name"
          maxLength={REAL_ESTATE_LISTER_NAME_MAX}
          value={form.listerName}
          onChange={(event) => update({ listerName: event.target.value })}
        />
      </div>
      <ListingPicker
        label="Pick a listing"
        inputId="property-lister-listing-search"
        onPick={(picked) => onListing({ id: picked.id, name: picked.title })}
      />
    </div>
  )
}
