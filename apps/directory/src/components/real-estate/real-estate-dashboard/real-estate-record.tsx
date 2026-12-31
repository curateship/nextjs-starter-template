import * as React from "react"
import {
  BadgeCheckIcon,
  BathIcon,
  BedDoubleIcon,
  BriefcaseBusinessIcon,
  Building2Icon,
  CalendarClockIcon,
  CalendarIcon,
  CalendarXIcon,
  ClipboardListIcon,
  ClockIcon,
  CopyIcon,
  CreditCardIcon,
  DollarSignIcon,
  DoorOpenIcon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  HouseIcon,
  ImagesIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  LinkIcon,
  ListChecksIcon,
  ListIcon,
  MailIcon,
  MapIcon,
  MapPinIcon,
  MessageSquareIcon,
  PawPrintIcon,
  RulerIcon,
  ShapesIcon,
  SofaIcon,
  StarIcon,
  TagIcon,
  Trash2Icon,
  TypeIcon,
  UserIcon,
  VideoIcon,
} from "lucide-react"
import { Link, useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"

import { RecordFrame } from "@/components/crm/record-frame"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import { ADDRESS_WHY, AddressPartRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import {
  AutoSaveWords,
  PickGroup,
  RecordMenu,
  SavesWhenLeft,
  useAutoSave,
  useOpenInMenu,
  type MenuAction,
} from "@/components/directory/listings-dashboard/section-parts"
import { PostedByLine } from "@/components/directory/posted-by-line"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyChange,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
  type PropertyTone,
} from "@/components/directory/property-rows"
import { WrappedTitle } from "@/components/directory/wrapped-title"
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
import { RealEstateTimesDialog } from "@/components/real-estate/real-estate-times-dialog"
import { RealEstateUnitsDialog } from "@/components/real-estate/real-estate-units-dialog"
import { RealEstateWriteUpField } from "@/components/real-estate/real-estate-write-up-field"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { CharacterCount } from "@/components/shared/character-count"
import { RowButton } from "@/components/shared/notes/pick-rows"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import type { RealEstateKind } from "@/lib/api/real-estate/kinds"
import { loadRealEstateTimes, saveRealEstateTimesFor } from "@/lib/api/real-estate/people"
import { setPropertyFeatured } from "@/lib/api/real-estate/featured"
import {
  answerRealEstate,
  getRealEstateErrorMessage,
  loadRealEstate,
  markRealEstateDone,
  postRealEstateAgain,
  publishDraftRealEstate,
  saveRealEstate,
  saveRealEstateUnitList,
  sendNewPrivateLink,
  stopShowingRealEstateAsEnded,
  takeRealEstateDown,
  type RealEstateForAdmin,
  type RealEstatePatch,
} from "@/lib/api/real-estate/real-estate"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { MAX_REAL_ESTATE_FLOOR_PLANS, MAX_REAL_ESTATE_GALLERY_IMAGES } from "@/lib/directory/listing-details"
import { NO_KIND } from "@/lib/directory/listing-types"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRing } from "@/lib/layout/focus-ring"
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
import { realEstateTabOf, type RealEstateTab } from "@/lib/real-estate/real-estate-sort"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const NONE = "none"

/** What the list that owns the record does for it. */
export type RealEstateRecordActions = {
  busy: boolean
  duplicate: () => void
  /** Asks before deleting it, by the name it has on screen. */
  remove: (title: string) => void
  /** The record left the list showing: where it is now, or null when it is in none of the tabs. */
  moved: (to: { open: string; tab?: Exclude<RealEstateTab, "active"> } | null) => Promise<void>
  /** Something the record does not hold itself changed, such as its units: it is read again. */
  reread: () => Promise<void>
  /** A link to another property was clicked, so a phone shows that one and not its list. */
  followed: (id: string) => void
}

/** What taking a property down does, said before it happens. Used by the open property and by Select. */
export const TAKEN_DOWN_WORDS =
  'It leaves the site at once, with no review. Its page then says "No longer available" and drops its photos, floor plans, video and street number.'

/** The sentence after it when changes wait to what is ending. `one` is a single property, whose change needs no count. */
export function droppedChangesWords(changes: number, one: boolean): string {
  if (!changes) return ""
  if (one) return " The change that is waiting is dropped."
  return changes === 1 ? " 1 change that is waiting is dropped." : ` ${changes} changes that are waiting are dropped.`
}

/**
 * One property on the right of the Real estate dashboard (task
 * real-estate/01, Parts 1 to 8), in the shell's record frame, its fields as
 * lines the way an open listing's are.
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
  kinds,
  actions,
  onSaved,
}: {
  propertyId: string
  /** The row's name, for the header while the record is read. */
  title: string
  kinds: RealEstateKind[]
  actions: RealEstateRecordActions
  onSaved: () => void
}) {
  // Wrapped, so a property that is gone (an answer of null) is told apart
  // from one still being read.
  const read = useLoad(() => loadRealEstate(propertyId).then((record) => ({ record })), getRealEstateErrorMessage, {
    keys: [propertyId],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<HouseIcon aria-hidden />}
        title={title}
        hideLabel="Hide the property"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That property no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the property…" />
          )
        }
      />
    )
  }
  return record.live ? (
    <ChangeRecord key={propertyId} record={record} live={record.live} kinds={kinds} actions={actions} />
  ) : (
    <RealEstateForm key={propertyId} record={record} kinds={kinds} actions={actions} onSaved={onSaved} />
  )
}

function Photo({ url }: { url: string }) {
  return url ? <img src={url} alt="" className="size-6 rounded-md object-cover" /> : <HouseIcon aria-hidden />
}

/** Don't approve and Approve, for a property or a change, with the window that asks for a note. */
function useAnswer(record: RealEstateForAdmin, moved: RealEstateRecordActions["moved"]) {
  const change = record.live !== null
  const [asking, setAsking] = React.useState(false)
  const [note, setNote] = React.useState("")
  const [run, busy] = useAsyncAction(getRealEstateErrorMessage)
  const answer = (approve: boolean) =>
    void run(async () => {
      const answered = await answerRealEstate({ id: record.property.id, approve, note: approve ? undefined : note })
      setAsking(false)
      // One its poster pays for waits under Waiting until the payment arrives.
      await moved(approve ? { open: answered.propertyId, tab: answered.unpaid ? "waiting" : undefined } : null)
      // Amber, not red: the answer held, only its email did not go. An admin's own property has nobody to email.
      if (record.property.source !== "admin" && !answered.emailed) {
        toast.warning("That is saved, but the email to whoever sent it did not go. Tell them yourself.")
      }
    })
  return {
    busy,
    reject: () => setAsking(true),
    approve: () => answer(true),
    window: (
      <Dialog open={asking} onOpenChange={(open) => !busy && setAsking(open)}>
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              <WrappedTitle>
                {record.live ? `Don't approve the change to ${record.live.title}?` : `Don't approve ${record.property.title}?`}
              </WrappedTitle>
            </DialogTitle>
            <DialogDescription>
              {change
                ? "The property on the site stays as it was."
                : "It stays off the site. Whoever sent it can fix it and send it again."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="property-review-note">Note to whoever sent it (optional)</FieldLabel>
                <CharacterCount value={note} max={REAL_ESTATE_REVIEW_NOTE_MAX} />
              </div>
              <Textarea
                id="property-review-note"
                rows={4}
                maxLength={REAL_ESTATE_REVIEW_NOTE_MAX}
                value={note}
                disabled={busy}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => answer(false)}>
              Don't approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  }
}

function sentAgo(since: Date | string | null) {
  if (!since) return "Sent today"
  const text = waitedText(since)
  return text === "Today" ? "Sent today" : `Sent ${text} ago`
}

function deleteAction(label: string, title: string, actions: RealEstateRecordActions): MenuAction {
  return {
    label,
    icon: <Trash2Icon className="size-4" />,
    destructive: true,
    onSelect: () => actions.remove(title),
    disabled: actions.busy,
  }
}

/** Another property named in a note, opened on the tab its row is on. */
function PropertyLink({
  id,
  tab,
  actions,
  children,
}: {
  id: string
  tab: Exclude<RealEstateTab, "active"> | undefined
  actions: RealEstateRecordActions
  children: React.ReactNode
}) {
  return (
    <Link
      to="/admin/real-estate"
      search={{ tab, open: id }}
      onClick={() => actions.followed(id)}
      className={cn("rounded-sm text-foreground underline underline-offset-2", focusRing)}
    >
      {children}
    </Link>
  )
}

/** Each changed line's icon, the same one the property's own line has. A site's own field gets the list icon. */
const CHANGE_ICONS: Record<string, React.ReactNode> = {
  "For sale or for rent": <TagIcon />,
  Title: <TypeIcon />,
  Price: <DollarSignIcon />,
  Units: <Building2Icon />,
  Kind: <ShapesIcon />,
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
  "Write-up": <FileTextIcon />,
}

/** A change to an active property: who sent it, then only the lines it would move. */
function ChangeRecord({
  record,
  live,
  kinds,
  actions,
}: {
  record: RealEstateForAdmin
  live: NonNullable<RealEstateForAdmin["live"]>
  kinds: RealEstateKind[]
  actions: RealEstateRecordActions
}) {
  const { property, sections } = record
  const answer = useAnswer(record, actions.moved)
  const differences = realEstateDifferences(live, property, kinds, sections, record.neighbourhoods)
  return (
    <>
      <RecordFrame
        avatar={<Photo url={live.featuredImage} />}
        title={live.title}
        line="Change to an active property"
        hideLabel="Hide the change"
        actions={
          <>
            <RecordPreviewLink word="property" path={`/real-estate/${live.slug}`} published={live.status !== "draft"} />
            <RecordMenu label="Change menu" actions={[deleteAction("Delete change", live.title, actions)]} />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            <PropertyRows>
              <PostedByLine postedBy={record.postedBy} />
              {differences.map((line) => (
                <PropertyChange key={line.label} icon={CHANGE_ICONS[line.label] ?? <ListIcon />} label={line.label} was={line.was} now={line.now} />
              ))}
            </PropertyRows>
            {differences.length ? null : <DetailNote>The property on the site already says all of this.</DetailNote>}
          </>
        }
        state={
          <span className="text-muted-foreground">
            {sentAgo(property.submittedAt)}. The property on the site stays as it was, and the change adds no days.
          </span>
        }
        footer={
          <>
            <Button type="button" variant="outline" disabled={answer.busy} onClick={answer.reject}>
              Don't approve
            </Button>
            <Button type="button" disabled={answer.busy} onClick={answer.approve}>
              Approve the change
            </Button>
          </>
        }
      />
      {answer.window}
    </>
  )
}

/** Everything the open property saves by itself, as it is typed. */
type Form = RealEstateDraft & { listingId: string | null; listerName: string }

type Look = { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: PropertyTone }

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: NONE, label: "Not said" },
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

function RealEstateForm({
  record,
  kinds,
  actions,
  onSaved,
}: {
  record: RealEstateForAdmin
  kinds: RealEstateKind[]
  actions: RealEstateRecordActions
  onSaved: () => void
}) {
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
  const auto = useAutoSave({
    value: form,
    ready: !why,
    message: getRealEstateErrorMessage,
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
  const { menu: recordMenu, openBox } = useOpenInMenu()

  const answer = useAnswer(record, actions.moved)
  const [run, busy] = useAsyncAction(getRealEstateErrorMessage)
  const [writing, setWriting] = React.useState(false)
  const [units, setUnits] = React.useState(false)
  const [timesOpen, setTimesOpen] = React.useState(false)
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
  const [ending, setEnding] = React.useState<"done" | "down" | null>(null)
  const [showAsEnded, setShowAsEnded] = React.useState(false)

  const rent = form.deal === "rent"
  const doneWord = rent ? "Rented" : "Sold"

  const publish = () =>
    void run(async () => {
      if (why) throw new Error(why)
      const problem = read.details
        ? publishProblem(building ? { ...read.details, priceCents: property.priceCents } : read.details)
        : null
      if (problem) throw new Error(problem)
      // The last words typed go first, so what is published is what is on screen.
      if (patch) await save(patch)
      await publishDraftRealEstate(property.id)
      await actions.moved({ open: property.id })
    })
  const end = () =>
    void run(async () => {
      if (ending === "done") await markRealEstateDone(property.id, showAsEnded)
      else await takeRealEstateDown(property.id)
      setEnding(null)
      await actions.moved({ open: property.id, tab: "ended" })
    })
  const stopShowing = () =>
    void run(async () => {
      await stopShowingRealEstateAsEnded(property.id)
      await actions.moved({ open: property.id, tab: "ended" })
    })
  const postAgain = () =>
    void run(async () => {
      const made = await postRealEstateAgain(property.id)
      await actions.moved({ open: made.id, tab: "draft" })
    })

  const fields = { idPrefix: "property", draft: form, update }
  const kind = kinds.find((each) => each.id === form.kindId) ?? null
  const tone = (value: string): PropertyTone => (value ? "plain" : "empty")
  const toComeWords = (count: number) => (count ? `${count} to come` : "None")
  const words = (value: string) => (value ? <PropertyText>{value}</PropertyText> : "None")
  /** A typed line: what it reads as, or "Not finished" in red while its box holds something that cannot be saved. */
  const typed = (field: RealEstateDraftField, text: string, missing = false): Pick<Look, "value" | "tone"> =>
    wrong(field)
      ? { value: "Not finished", tone: "wrong" }
      : text
        ? { value: <PropertyText>{text}</PropertyText>, tone: "plain" }
        : missing
          ? { value: "Missing", tone: "missing" }
          : { value: "None", tone: "empty" }

  /** A line with a small box behind it, or plain words on a property that waits for an answer. */
  const box = (look: Look, children: React.ReactNode) =>
    editable ? <PropertyBoxRow {...look}>{children}</PropertyBoxRow> : <PropertyFact {...look} />
  /** The same for a line whose choices drop at once. */
  const menu = (look: Look, choices: Pick<React.ComponentProps<typeof PropertyMenuRow>, "options" | "selected" | "onPick" | "empty">) =>
    editable ? <PropertyMenuRow {...look} {...choices} /> : <PropertyFact {...look} />

  const details = read.details
  const price = building ? priceText(property) : details ? priceText(details) : ""
  const address = fullAddressText(form)
  const photos = (form.featuredImage ? 1 : 0) + form.gallery.length
  const poster = [record.postedBy?.name, record.postedBy?.email].filter(Boolean).join(", ")
  const postedBy =
    property.source === "form"
      ? `${poster}, through Post a property`
      : property.source === "listing"
        ? `${poster}, the listing's owner`
        : poster || "An admin"
  const fee = property.feeCents && property.feeCurrency ? feeText(property.feeCents, property.feeCurrency) : ""
  const newLink = () =>
    void run(async () => {
      const { emailed } = await sendNewPrivateLink(property.id)
      if (!emailed) throw new Error("The old link no longer works, but the email with the new one did not go. Try again.")
    })
  const statusWords = `${REAL_ESTATE_STATUS_LABELS[property.status]}, ${DEAL_LABELS[form.deal].toLowerCase()}`
  const { paid } = record.featured
  /** The admin's own switch, then a spot its agent paid for, which runs whatever the switch says. */
  const featuredWords = [
    record.featured.on ? "Featured" : paid ? "" : "Not featured",
    paid ? `${paid.plan ?? "A paid spot"}, to ${formatDate(paid.endsAt)}` : "",
  ]
    .filter(Boolean)
    .join(", and ")

  return (
    <>
      <RecordFrame
        avatar={<Photo url={form.featuredImage} />}
        title={form.title}
        line={statusWords}
        hideLabel="Hide the property"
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
        actions={
          <>
            <RecordPreviewLink
              word="property"
              path={`/real-estate/${pagePart.address}`}
              published={property.status === "active" || property.status === "ended"}
            />
            <RecordMenu
              label="Property menu"
              menu={recordMenu}
              groups={
                <PickGroup title="The property">
                  {editable ? (
                    <AddressPartRow
                      part={pagePart}
                      title={form.title}
                      hint="The part after /real-estate/ in the property's address. Changing it changes the address. Old links forward to the new one."
                    />
                  ) : (
                    <RowButton label="Address part" value={pagePart.address} disabled open={false} />
                  )}
                  <RowButton label="Posted by" value={postedBy} disabled open={false} />
                  <RowButton label="Status" value={REAL_ESTATE_STATUS_LABELS[property.status]} disabled open={false} />
                </PickGroup>
              }
              actions={[
                ...(editable
                  ? [
                      {
                        label: "Duplicate",
                        icon: <CopyIcon className="size-4" />,
                        onSelect: actions.duplicate,
                        disabled: actions.busy,
                      },
                    ]
                  : []),
                ...(property.source === "form" && property.status !== "refused"
                  ? [
                      {
                        label: "Email a new private link",
                        icon: <LinkIcon className="size-4" />,
                        onSelect: newLink,
                        disabled: busy,
                      },
                    ]
                  : []),
                ...(property.status === "ended" && property.showAsEnded
                  ? [
                      {
                        label: `Stop showing as ${doneWord}`,
                        icon: <EyeOffIcon className="size-4" />,
                        onSelect: stopShowing,
                        disabled: busy,
                      },
                    ]
                  : []),
                deleteAction("Delete property", form.title, actions),
              ]}
            />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            {property.status === "refused" && property.reviewNote ? <DetailNote>You said: {property.reviewNote}</DetailNote> : null}
            {record.waitingChangeId ? (
              <DetailNote>
                <PropertyLink id={record.waitingChangeId} tab="waiting" actions={actions}>
                  A change to this property
                </PropertyLink>{" "}
                has been sent. It is under Waiting.
              </DetailNote>
            ) : null}
            {record.same ? (
              <DetailNote>
                Another property is at this address:{" "}
                <PropertyLink id={record.same.id} tab={realEstateTabOf(record.same.status)} actions={actions}>
                  {record.same.title}
                </PropertyLink>
                , which is{" "}
                {REAL_ESTATE_STATUS_LABELS[record.same.status].toLowerCase()}. Approve this one only if it is not the same
                property posted twice.
              </DetailNote>
            ) : null}
            {property.status === "unpaid" ? (
              <DetailNote>
                Approved, and waiting for its poster to pay {fee}. It goes up when they do. After {UNPAID_DAYS} days unpaid
                it goes back to them and nothing is charged.
              </DetailNote>
            ) : null}
            <PropertyRows>
              {!editable && property.source !== "admin" ? <PostedByLine postedBy={record.postedBy} /> : null}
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
                  { icon: <DollarSignIcon />, label: rent ? "Rent" : "Price", ...typed("price", price, true) },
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
                  label: "Kind",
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
                  empty: "Make kinds in the Kinds row.",
                }
              )}
              {building ? null : (
                <>
                  {box(
                    { icon: <BedDoubleIcon />, label: "Beds", ...typed("beds", details ? bedsText(details.beds) : form.beds) },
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
                    { icon: <BathIcon />, label: "Baths", ...typed("baths", form.baths.trim()) },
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
                    { icon: <RulerIcon />, label: "Size", ...typed("size", details ? sizeText(details.sizeSqft) : form.size) },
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
              )}
              {box(
                {
                  icon: <MapPinIcon />,
                  label: "Address",
                  value: address ? (
                    <PropertyText>{form.hideAddress ? `${address}, hidden from visitors` : address}</PropertyText>
                  ) : (
                    "Missing"
                  ),
                  tone: address ? "plain" : "missing",
                },
                <AddressFields form={form} update={update} neighbourhoods={record.neighbourhoods} />
              )}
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
                        { value: NONE, label: "No title" },
                      ],
                      selected: form.agentTitle ?? NONE,
                      onPick: (next) => update({ agentTitle: next === NONE ? null : readAgentTitle(next) }),
                    }
                  )}
              {box(
                { icon: <MailIcon />, label: "Enquiries to", ...typed("email", form.enquiryEmail.trim(), true) },
                <RealEstateEnquiryEmailField {...fields} problem={wrong("email")} />
              )}
              {property.pays ? (
                <PropertyFact
                  icon={<CreditCardIcon />}
                  label="Paid for"
                  value={
                    <PropertyText>
                      {property.paidAt
                        ? `${fee ? `${fee}, ` : ""}paid ${formatDate(property.paidAt)}`
                        : property.status === "unpaid"
                          ? `${fee}, not paid yet`
                          : "Its poster pays before it goes up"}
                    </PropertyText>
                  }
                />
              ) : null}
              {rent ? (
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
              ) : null}
              {box(
                { icon: <VideoIcon />, label: "Video tour", ...typed("video", form.videoUrl.trim()) },
                <RealEstateVideoField {...fields} problem={wrong("video")} />
              )}
              {property.status === "active" ? (
                <PropertyMenuRow
                  icon={<StarIcon />}
                  label="Featured"
                  value={<PropertyText>{featuredWords}</PropertyText>}
                  tone={record.featured.on || record.featured.paid ? "plain" : "empty"}
                  options={FEATURED_CHOICES}
                  selected={record.featured.on ? "yes" : "no"}
                  onPick={(next) =>
                    void run(async () => {
                      // Not one of the fields the record saves by itself: the switch is the admin's alone.
                      await setPropertyFeatured(property.id, next === "yes")
                      await actions.reread()
                      onSaved()
                    })
                  }
                />
              ) : null}
              {property.status === "active" && property.endsAt ? (
                <PropertyFact icon={<CalendarClockIcon />} label="Ends" value={formatDate(property.endsAt)} />
              ) : null}
              {property.status === "ended" && property.endedAt ? (
                <PropertyFact
                  icon={<CalendarXIcon />}
                  label="Ended"
                  value={
                    <PropertyText>
                      {[
                        formatDate(property.endedAt),
                        property.endReason ? END_REASON_LABELS[property.endReason].toLowerCase() : "",
                        property.endReason === "sold" || property.endReason === "rented"
                          ? property.showAsEnded
                            ? "shown on the site"
                            : "not shown on the site"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </PropertyText>
                  }
                />
              ) : null}
              {record.counts && (property.status === "active" || property.status === "ended") ? (
                <>
                  <PropertyFact icon={<EyeIcon />} label="Views" value={record.counts.views.toLocaleString()} />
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
                    open={timesOpen}
                    onClick={() => setTimesOpen(true)}
                  />
                  <PropertyButton
                    icon={<ClockIcon />}
                    label="Viewing times"
                    value={toComeWords(record.timesToCome.viewingTimes)}
                    tone={tone(record.timesToCome.viewingTimes ? "some" : "")}
                    aria-haspopup="dialog"
                    open={timesOpen}
                    onClick={() => setTimesOpen(true)}
                  />
                </>
              ) : null}
              {editable ? (
                <PropertyButton
                  icon={<FileTextIcon />}
                  label="Write-up"
                  value={words(form.description.trim())}
                  tone={tone(form.description.trim())}
                  aria-haspopup="dialog"
                  open={writing}
                  onClick={() => setWriting(true)}
                />
              ) : null}
              <NewsletterPickLine kind="real-estate" id={property.id} />
            </PropertyRows>
            {editable ? null : (
              <section className="grid gap-1 text-sm">
                <h3 className="text-muted-foreground">Write-up</h3>
                <p className="[overflow-wrap:anywhere] whitespace-pre-line">{form.description.trim() || "None"}</p>
              </section>
            )}
            {/* `inert` on a property that waits: it is answered as it was sent. */}
            <div inert={!editable} className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <section className="grid gap-2">
                <h3 className="text-sm text-muted-foreground">
                  Photos, {photos} of {MAX_REAL_ESTATE_GALLERY_IMAGES + 1}
                </h3>
                <ListingPhotosRow
                  featuredImage={form.featuredImage}
                  gallery={form.gallery}
                  max={MAX_REAL_ESTATE_GALLERY_IMAGES}
                  onFeaturedImage={(featuredImage) => update({ featuredImage })}
                  onGallery={(gallery) => update({ gallery })}
                />
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm text-muted-foreground">
                  Floor plans, {form.floorPlans.length} of {MAX_REAL_ESTATE_FLOOR_PLANS}
                </h3>
                <ListingPhotosRow
                  name="Floor plans"
                  one="floor plan"
                  gallery={form.floorPlans}
                  max={MAX_REAL_ESTATE_FLOOR_PLANS}
                  onGallery={(floorPlans) => update({ floorPlans })}
                />
                <p className="text-xs text-muted-foreground">Pictures only. Save the plan as a picture first.</p>
              </section>
              <ListingCustomCards
                noun="property"
                sections={sections}
                values={form.customValues}
                onChange={(customValues) => update({ customValues })}
              />
            </div>
          </>
        }
        state={
          editable ? (
            <AutoSaveWords
              state={pagePart.saving ? "saving" : auto.state}
              ready={!why && !pagePart.problem}
              why={why ?? ADDRESS_WHY}
              onFix={why ? undefined : () => openBox({ row: `${pagePart.id}-row`, box: pagePart.id })}
            />
          ) : (
            <span className="text-muted-foreground">
              {property.status === "waiting" ? sentAgo(property.submittedAt) : REAL_ESTATE_STATUS_LABELS[property.status]}
            </span>
          )
        }
        footer={
          property.status === "waiting" ? (
            <>
              <Button type="button" variant="outline" disabled={answer.busy} onClick={answer.reject}>
                Don't approve
              </Button>
              <Button type="button" disabled={answer.busy} onClick={answer.approve}>
                {property.pays ? "Approve" : "Approve and publish"}
              </Button>
            </>
          ) : property.status === "draft" ? (
            <Button type="button" disabled={busy} onClick={publish}>
              Publish
            </Button>
          ) : property.status === "active" ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setShowAsEnded(false)
                  setEnding("done")
                }}
              >
                Mark as {doneWord.toLowerCase()}
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setEnding("down")}>
                Take it down
              </Button>
            </>
          ) : property.status === "ended" ? (
            <Button type="button" variant="outline" disabled={busy} onClick={postAgain}>
              Post again
            </Button>
          ) : null
        }
      />
      {answer.window}
      <ConfirmDialog
        open={ending === "down"}
        onOpenChange={(open) => !open && setEnding(null)}
        title={<WrappedTitle>Take {form.title} down?</WrappedTitle>}
        description={TAKEN_DOWN_WORDS + droppedChangesWords(record.waitingChangeId ? 1 : 0, true)}
        confirmLabel="Take it down"
        loading={busy}
        onConfirm={end}
      />
      <Dialog open={ending === "done"} onOpenChange={(open) => !busy && !open && setEnding(null)}>
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              <WrappedTitle>
                Mark {form.title} as {doneWord.toLowerCase()}?
              </WrappedTitle>
            </DialogTitle>
            <DialogDescription>
              It leaves the Real estate page at once, with no review.
              {droppedChangesWords(record.waitingChangeId ? 1 : 0, true)}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id="property-show-as-ended"
                checked={showAsEnded}
                disabled={busy}
                onCheckedChange={(next) => setShowAsEnded(next === true)}
              />
              <Label htmlFor="property-show-as-ended" className="font-normal">
                Show it as {doneWord} on the site.
              </Label>
            </div>
            <p className="text-sm text-muted-foreground">
              {showAsEnded
                ? `Its page stays up saying ${doneWord} and keeps its photos. No price shows there.`
                : 'Unticked, its page says "No longer available" and drops its photos, floor plans, video and street number.'}
            </p>
            {rent ? null : (
              <p className="text-sm text-muted-foreground">Ontario asks agents for written consent to advertise a sale.</p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setEnding(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={end}>
              Mark as {doneWord.toLowerCase()}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={writing} onOpenChange={setWriting}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>
              <WrappedTitle>{form.title}</WrappedTitle>
            </DialogTitle>
            <DialogDescription>It saves itself as you type.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <RealEstateWriteUpField
              id="property-write-up"
              value={form.description}
              rows={14}
              onChange={(description) => update({ description })}
            />
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={() => setWriting(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <RealEstateTimesDialog
        propertyId={timesOpen ? property.id : undefined}
        title={form.title}
        load={loadRealEstateTimes}
        save={saveRealEstateTimesFor}
        message={getRealEstateErrorMessage}
        onClose={() => setTimesOpen(false)}
        onSaved={() => void actions.reread()}
      />
      {units ? (
        <RealEstateUnitsDialog
          open
          title={form.title}
          units={property.units}
          message={getRealEstateErrorMessage}
          onClose={() => setUnits(false)}
          onSave={async (next) => {
            // What was typed on the record goes first, so reading it again loses nothing.
            if (patch && !why) await save(patch)
            await saveRealEstateUnitList(property.id, next)
            setUnits(false)
            await actions.reread()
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
