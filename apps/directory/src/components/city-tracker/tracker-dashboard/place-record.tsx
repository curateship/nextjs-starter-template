import * as React from "react"
import {
  AlignLeftIcon,
  Building2Icon,
  CalendarIcon,
  CalendarXIcon,
  CameraIcon,
  CircleDotIcon,
  CopyIcon,
  CrosshairIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FolderIcon,
  GlobeIcon,
  HardHatIcon,
  HistoryIcon,
  MapIcon,
  MapPinIcon,
  ShapesIcon,
  StoreIcon,
  Trash2Icon,
} from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { MakeListingWindow } from "@/components/city-tracker/tracker-dashboard/make-listing-window"
import { NewsCard, NotClosedCard, PeopleBehindCard, TimelineCard } from "@/components/city-tracker/tracker-dashboard/place-cards"
import { BeforeBox, CreditsBox, LastDayBox, ListingBox } from "@/components/city-tracker/tracker-dashboard/place-lines"
import { SamePlaceNote } from "@/components/city-tracker/tracker-dashboard/same-place-note"
import { StandingWindow, StepWindow } from "@/components/city-tracker/tracker-dashboard/standing-window"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { RecordFrame } from "@/components/crm/record-frame"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ADDRESS_WHY, AddressPartRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { CloseListingWindow } from "@/components/directory/listings-dashboard/close-listing-window"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import { AutoSaveWords, PickGroup, RecordMenu, useAutoSave, useOpenInMenu } from "@/components/directory/listings-dashboard/section-parts"
import { PhotoFocusPicker } from "@/components/directory/photo-focus-picker"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
  type PropertyTone,
} from "@/components/directory/property-rows"
import { CategoryTicks } from "@/components/directory/public/category-ticks"
import { ViewsTab } from "@/components/directory/views-tab"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { CharacterCount } from "@/components/shared/character-count"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  addTrackerStep,
  answerPlaceReports,
  getTrackerErrorMessage,
  loadPlaceViews,
  publishDraftPlace,
  removeTrackerStep,
  saveTrackerPlace,
  saveTrackerStanding,
  saveTrackerStep,
  setPlaceState,
  type StandingChange,
  type TrackerPatch,
  type TrackerPlaceForAdmin,
} from "@/lib/api/city-tracker/places"
import {
  isUpcoming,
  readTrackerStage,
  readTrackerStatus,
  standingLabel,
  TRACKER_ADDRESS_MAX,
  TRACKER_GALLERY_MAX,
  TRACKER_LINK_MAX,
  TRACKER_NAME_MAX,
  TRACKER_STAGE_LABELS,
  TRACKER_STAGES,
  TRACKER_STATUS_LABELS,
  TRACKER_STATUSES,
  TRACKER_SUMMARY_MAX,
  trackerPublishProblem,
  type TrackerGap,
  type TrackerKind,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { DISAGREEMENT_WORDS, listingDisagreement } from "@/lib/city-tracker/tracker-needs"
import { trackerDateText } from "@/lib/city-tracker/tracker-date"
import { firstLine, isPastItsDate, pushedBackText, standingDateText, type TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { PHOTO_FOCUS_START } from "@/lib/directory-people/person-photo"
import { cardFact, sectionsFor } from "@/lib/directory/custom-fields"
import { writeUpStart } from "@/lib/directory/listing-lines"
import { hasWords } from "@/lib/directory/needs-work"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

type PlaceRecordProps = {
  kinds: TrackerKind[]
  actions: { busy: boolean; duplicate: () => void; remove: () => void }
  /** What the server holds changed, and the list shows it. */
  onSaved: () => void
  /** The record is read again: something moved more than one line. */
  onReadAgain: () => Promise<void>
}

/**
 * One place on the right of the City tracker dashboard (task city-tracker/01,
 * Part 2): the fields as lines, the photos, the timeline, the news links, the
 * people and the site's own fields, saved by themselves 700ms after the last
 * change. A change of status, of a date or of a link to another record is one
 * save of its own, because the timeline or the server may refuse it.
 */
export function PlaceRecord({
  placeId,
  name,
  version,
  read: readPlace,
  ...rest
}: PlaceRecordProps & {
  placeId: string
  name: string
  /** Bumped to read the record again. */
  version: number
  read: (id: string) => Promise<TrackerPlaceForAdmin | null>
}) {
  // Wrapped, so a place that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readPlace(placeId).then((record) => ({ record, version })), getTrackerErrorMessage, {
    keys: [placeId, version],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<Building2Icon aria-hidden />}
        title={name}
        hideLabel="Hide the place"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That place no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the place…" />
          )
        }
      />
    )
  }
  return <PlaceForm key={`${placeId}-${read.data!.version}`} record={record} {...rest} />
}

/** What the open window is about. */
type Asking =
  | { kind: "standing"; to: TrackerStatus }
  | { kind: "step"; step: TrackerStep | null }
  | { kind: "write-up" }
  | { kind: "close-listing" }
  | { kind: "make-listing" }

const DATE_LABELS: Record<TrackerStatus, string> = { soon: "Opens", building: "Opens", open: "Opened", closed: "Closed" }

function PlaceForm({ record, kinds, actions, onSaved, onReadAgain }: PlaceRecordProps & { record: TrackerPlaceForAdmin }) {
  const { place, reports, today, steps, putBack } = record
  const navigate = useNavigate()
  const [form, setForm] = React.useState(() => ({
    name: place.name,
    address: place.address,
    summary: place.summary,
    body: place.body,
    photo: place.photo,
    photoFocus: place.photoFocus,
    photoCredit: place.photoCredit,
    photoCreditUrl: place.photoCreditUrl,
    gallery: place.gallery,
    website: place.website,
    news: place.news,
    customValues: place.customValues,
    kindId: place.kind?.id ?? null,
    neighbourhoodId: place.neighbourhood?.id ?? null,
    categoryIds: place.categories.map((category) => category.id),
  }))
  const change = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const [people, setPeople] = React.useState(record.people)
  const [asking, setAsking] = React.useState<Asking | null>(null)
  const [openRow, setOpenRow] = React.useState<"name" | "address" | "before" | "listing" | "last-day" | null>(null)
  const rowState = (row: NonNullable<typeof openRow>) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)

  const published = place.state === "published"
  const kind = kinds.find((each) => each.id === form.kindId) ?? null
  const neighbourhood = record.neighbourhoods.find((area) => area.id === form.neighbourhoodId)
  const own = sectionsFor(record.sections, form.kindId ? [form.kindId] : [])
  const named = Boolean(form.name.trim())
  const addressNeeded = published && !form.address.trim()
  const ready = named && !addressNeeded

  const value: Omit<Required<TrackerPatch>, "slug" | "listingId" | "before"> = {
    ...form,
    // A link still being typed has no address yet, and nothing to save.
    news: form.news.filter((link) => link.url.trim()),
    personIds: people.map((person) => person.id),
  }
  /** What the server holds, one piece of JSON to a field, so a save sends only what changed. */
  const [stored] = React.useState(() => new Map(Object.entries(value).map(([key, held]) => [key, JSON.stringify(held)])))
  const auto = useAutoSave({
    value,
    ready,
    message: getTrackerErrorMessage,
    save: async (next) => {
      const changed = Object.entries(next).filter(([key, held]) => stored.get(key) !== JSON.stringify(held))
      if (!changed.length) return
      await saveTrackerPlace(place.id, Object.fromEntries(changed) as TrackerPatch)
      for (const [key, held] of changed) stored.set(key, JSON.stringify(held))
      onSaved()
    },
  })
  const address = useAddressPart({
    id: "place-slug",
    saved: place.slug,
    save: async (slug) => {
      const saved = await saveTrackerPlace(place.id, { slug })
      onSaved()
      return saved.slug
    },
    message: getTrackerErrorMessage,
  })
  const { menu, openBox } = useOpenInMenu()

  /** A save of its own, once everything typed is saved. The record is read again after it. */
  const settle = (work: () => Promise<unknown>) =>
    void run(async () => {
      if (!(await auto.flush())) throw new Error("Your last changes are not saved yet. Fix what is in red first.")
      await work()
      setAsking(null)
      await onReadAgain()
    })
  const move = (next: StandingChange) => settle(() => saveTrackerStanding(place.id, next))
  const pickStatus = (to: TrackerStatus) => {
    // Back to how it stood a moment ago: the date comes back with it, so there is nothing to ask.
    if (putBack?.status === to) {
      move({ status: to, date: putBack.date, cancelled: putBack.cancelled, ...(putBack.stage ? { stage: putBack.stage } : {}) })
    } else setAsking({ kind: "standing", to })
  }
  const publish = () => {
    const problem = trackerPublishProblem({ ...form, status: place.status })
    if (problem) {
      showErrorToast(problem)
      if (!named) setOpenRow("name")
      else if (place.status) setOpenRow("address")
      return
    }
    settle(() => publishDraftPlace(place.id))
  }

  /** What a published place still lacks reads in amber, as the Needs work filter counts it. */
  const emptyTone = (gap: TrackerGap): PropertyTone => (published && record.gaps.includes(gap) ? "missing" : "empty")
  const written = hasWords(form.body)
  const credited = [form.photoCredit, ...form.gallery.map((photo) => photo.credit)].filter((credit) => credit.trim()).length
  const photos = (form.photo ? 1 : 0) + form.gallery.length
  const late = published && isPastItsDate(place, today)
  const disagreement = published ? listingDisagreement(place, place.listing) : null
  const writtenLine = firstLine(
    { ...place, kind: kind?.name ?? "", neighbourhood: neighbourhood?.name ?? "", fact: cardFact(own, form.customValues) },
    today
  )
  const why = !named
    ? { words: "Give it a name to save", fix: () => setOpenRow("name") }
    : addressNeeded
      ? { words: "Add an address to save", fix: () => setOpenRow("address") }
      : { words: ADDRESS_WHY, fix: () => openBox({ row: `${address.id}-row`, box: address.id }) }
  const listing = place.listing

  return (
    <>
      <RecordFrame
        avatar={<TrackerPhoto place={{ ...form, status: place.status, kind }} sizes="24px" iconClassName="size-3.5" className="size-6 rounded-md" />}
        title={form.name.trim() || "Unnamed place"}
        line={[standingLabel(place), standingDateText(place, today)].filter(Boolean).join(" · ")}
        hideLabel="Hide the place"
        actions={
          <>
            {published ? (
              <RecordPreviewLink word="place" path={`/city-tracker/${address.address}`} published />
            ) : (
              // The words typed a moment ago are saved before the new tab asks for them.
              <SeeDraft id={place.id} onOpen={() => void auto.flush()} />
            )}
            <RecordMenu
              label="Place menu"
              menu={menu}
              groups={
                <PickGroup title="Place">
                  <AddressPartRow
                    part={address}
                    title={form.name}
                    hint="The part after /city-tracker/ in its page's address. Old links forward to the new one."
                  />
                </PickGroup>
              }
              actions={[
                { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: actions.duplicate, disabled: busy || actions.busy },
                {
                  label: "Delete place",
                  icon: <Trash2Icon className="size-4" />,
                  destructive: true,
                  onSelect: actions.remove,
                  disabled: busy || actions.busy,
                },
              ]}
              tabs={[
                {
                  value: "views",
                  label: "Views",
                  content: <ViewsTab id={place.id} load={loadPlaceViews} message={getTrackerErrorMessage} />,
                },
              ]}
            />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            {reports.length ? <NotClosedCard reports={reports} /> : null}
            {late || disagreement ? (
              <p role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm font-medium">
                {late ? `${standingDateText(place, today)}.` : `${DISAGREEMENT_WORDS[disagreement!]}.`}
              </p>
            ) : null}
            {!published && named ? (
              <SamePlaceNote exceptId={place.id} typed={{ name: form.name, address: form.address, website: form.website }} />
            ) : null}
            <PropertyRows>
              <PropertyBoxRow
                {...rowState("name")}
                icon={<Building2Icon />}
                label="Name"
                value={named ? <PropertyText>{form.name.trim()}</PropertyText> : "Missing"}
                tone={named ? "plain" : "wrong"}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="place-name">Name</FieldLabel>
                  <Input id="place-name" maxLength={TRACKER_NAME_MAX} value={form.name} onChange={(event) => change({ name: event.target.value })} />
                </div>
              </PropertyBoxRow>
              <PropertyMenuRow
                icon={<CircleDotIcon />}
                label="Status"
                value={place.status ? (place.cancelled ? "Closed, cancelled" : TRACKER_STATUS_LABELS[place.status]) : "None"}
                tone={place.status ? "plain" : "empty"}
                options={TRACKER_STATUSES.map((status) => ({ value: status, label: TRACKER_STATUS_LABELS[status] }))}
                selected={place.status ?? ""}
                onPick={(next) => {
                  const to = readTrackerStatus(next)
                  if (to) pickStatus(to)
                }}
              />
              {place.status === "building" ? (
                <PropertyMenuRow
                  icon={<HardHatIcon />}
                  label="Stage"
                  value={place.stage ? TRACKER_STAGE_LABELS[place.stage] : "None"}
                  options={TRACKER_STAGES.map((stage) => ({ value: stage, label: TRACKER_STAGE_LABELS[stage] }))}
                  selected={place.stage ?? ""}
                  onPick={(next) => {
                    const stage = readTrackerStage(next)
                    if (stage) move({ stage })
                  }}
                />
              ) : null}
              {place.status ? (
                <PropertyButton
                  icon={<CalendarIcon />}
                  label={place.cancelled ? "Cancelled" : DATE_LABELS[place.status]}
                  value={place.date ? trackerDateText(place.date) : isUpcoming(place) ? "No date yet" : "Not known"}
                  tone={late ? "missing" : place.date ? "plain" : "empty"}
                  aria-haspopup="dialog"
                  open={asking?.kind === "standing" && asking.to === place.status}
                  onClick={() => setAsking({ kind: "standing", to: place.status! })}
                />
              ) : null}
              {pushedBackText(place, steps) ? <p className="px-2 pb-1 text-xs text-muted-foreground">{pushedBackText(place, steps)}</p> : null}
              {place.status === "open" ? (
                <PropertyBoxRow
                  {...rowState("last-day")}
                  icon={<CalendarXIcon />}
                  label="Last day"
                  value={place.lastDay ? trackerDateText({ start: place.lastDay, exact: "day" }) : "None"}
                  tone={place.lastDay ? "plain" : "empty"}
                >
                  <LastDayBox lastDay={place.lastDay} busy={busy} onPick={(lastDay) => move({ lastDay })} />
                </PropertyBoxRow>
              ) : null}
              <PropertyMenuRow
                icon={<ShapesIcon />}
                label="Kind"
                value={kind ? <ListingTypeChip type={kind} /> : "No kind"}
                tone={kind ? "plain" : "empty"}
                options={kinds.length ? [{ value: "", label: "No kind" }, ...kinds.map((each) => ({ value: each.id, label: each.name }))] : []}
                empty="Make a kind first, in the ⋮ beside City tracker on the left."
                selected={form.kindId ?? ""}
                onPick={(next) => change({ kindId: next || null })}
              />
              <PropertyBoxRow
                {...rowState("address")}
                icon={<MapPinIcon />}
                label="Address"
                value={form.address.trim() ? <PropertyText>{form.address.trim()}</PropertyText> : addressNeeded ? "Missing" : "None"}
                tone={form.address.trim() ? "plain" : addressNeeded ? "wrong" : "empty"}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="place-address" hint="It can be rough, such as a street corner.">
                    Address
                  </FieldLabel>
                  <Input
                    id="place-address"
                    maxLength={TRACKER_ADDRESS_MAX}
                    placeholder="Queen St W and Ossington Ave"
                    value={form.address}
                    onChange={(event) => change({ address: event.target.value })}
                  />
                </div>
              </PropertyBoxRow>
              {record.neighbourhoods.length ? (
                <PropertyMenuRow
                  icon={<MapIcon />}
                  label="Neighbourhood"
                  value={neighbourhood?.name ?? "None"}
                  tone={neighbourhood ? "plain" : emptyTone("neighbourhood")}
                  options={[{ value: "", label: "None" }, ...record.neighbourhoods.map((area) => ({ value: area.id, label: area.name }))]}
                  selected={form.neighbourhoodId ?? ""}
                  onPick={(next) => change({ neighbourhoodId: next || null })}
                />
              ) : null}
              {record.categoryChoices.length ? (
                <PropertyBoxRow
                  icon={<FolderIcon />}
                  label="Categories"
                  value={
                    form.categoryIds.length ? (
                      <PropertyText>
                        {record.categoryChoices
                          .filter((category) => form.categoryIds.includes(category.id))
                          .map((category) => category.name)
                          .join(", ")}
                      </PropertyText>
                    ) : (
                      "None"
                    )
                  }
                  tone={form.categoryIds.length ? "plain" : "empty"}
                >
                  <CategoryTicks
                    categories={record.categoryChoices}
                    chosen={form.categoryIds}
                    disabled={false}
                    onChange={(categoryIds) => change({ categoryIds })}
                  />
                </PropertyBoxRow>
              ) : null}
              <PropertyBoxRow
                icon={<AlignLeftIcon />}
                label="Summary"
                value={<PropertyText>{form.summary.trim() || writtenLine}</PropertyText>}
                tone={form.summary.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="place-summary" hint="Empty, it uses the grey line, which follows the place's status and fields.">
                      Summary
                    </FieldLabel>
                    <CharacterCount value={form.summary} max={TRACKER_SUMMARY_MAX} />
                  </div>
                  <Textarea
                    id="place-summary"
                    rows={3}
                    maxLength={TRACKER_SUMMARY_MAX}
                    placeholder={writtenLine}
                    value={form.summary}
                    onChange={(event) => change({ summary: event.target.value })}
                  />
                </div>
              </PropertyBoxRow>
              <PropertyButton
                icon={<FileTextIcon />}
                label="Write-up"
                value={written ? <PropertyText>{writeUpStart(form.body)}</PropertyText> : "None"}
                tone={written ? "plain" : emptyTone("writeUp")}
                aria-haspopup="dialog"
                open={asking?.kind === "write-up"}
                onClick={() => setAsking({ kind: "write-up" })}
              />
              <PropertyBoxRow
                icon={<GlobeIcon />}
                label="Website"
                value={form.website.trim() ? <PropertyText>{form.website.trim()}</PropertyText> : "None"}
                tone={form.website.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="place-website">Website</FieldLabel>
                  <Input
                    id="place-website"
                    inputMode="url"
                    maxLength={TRACKER_LINK_MAX}
                    placeholder="barnori.example"
                    value={form.website}
                    onChange={(event) => change({ website: event.target.value })}
                  />
                </div>
              </PropertyBoxRow>
              <PropertyBoxRow
                {...rowState("listing")}
                icon={<StoreIcon />}
                label="Listing"
                value={listing ? <PropertyText>{listing.title}</PropertyText> : "None"}
                tone={listing ? "plain" : "empty"}
              >
                <ListingBox
                  place={place}
                  busy={busy}
                  onPick={(listingId) => settle(() => saveTrackerPlace(place.id, { listingId }))}
                  onOpen={(id) => void navigate({ to: "/admin/listings", search: { open: id } })}
                />
              </PropertyBoxRow>
              <PropertyBoxRow
                {...rowState("before")}
                icon={<HistoryIcon />}
                label="Before this"
                value={place.before ? <PropertyText>{place.before.name}</PropertyText> : "None"}
                tone={place.before ? "plain" : "empty"}
              >
                <BeforeBox place={place} busy={busy} onPick={(before) => settle(() => saveTrackerPlace(place.id, { before }))} />
              </PropertyBoxRow>
              {form.photo ? (
                <PropertyBoxRow
                  icon={<CrosshairIcon />}
                  label="Photo focus"
                  value={form.photoFocus ? "Moved" : "Near the top"}
                  tone={form.photoFocus ? "plain" : "empty"}
                >
                  <PhotoFocusPicker
                    url={form.photo}
                    {...(form.photoFocus ?? PHOTO_FOCUS_START)}
                    start={PHOTO_FOCUS_START}
                    startLabel="Back to the start"
                    previews={[
                      { label: "Photo card", className: "flex-4", shape: "aspect-[4/3] rounded-md" },
                      { label: "Square", className: "flex-3", shape: "aspect-square rounded-md" },
                    ]}
                    onChange={(x, y) => change({ photoFocus: x === PHOTO_FOCUS_START.x && y === PHOTO_FOCUS_START.y ? null : { x, y } })}
                  />
                </PropertyBoxRow>
              ) : null}
              {photos ? (
                <PropertyBoxRow
                  icon={<CameraIcon />}
                  label="Photo credits"
                  value={credited ? `${credited} of ${photos}` : "None"}
                  tone={credited ? "plain" : "empty"}
                >
                  <CreditsBox value={form} onChange={change} />
                </PropertyBoxRow>
              ) : null}
              <NewsletterPickLine kind="tracker" id={place.id} />
            </PropertyRows>

            <ListingPhotosRow
              main="main photo"
              one="more photo"
              max={TRACKER_GALLERY_MAX}
              featuredImage={form.photo}
              gallery={form.gallery.map((photo) => photo.url)}
              missing={published && !form.photo}
              onFeaturedImage={(photo) => change({ photo, photoFocus: null, photoCredit: "", photoCreditUrl: "" })}
              onGallery={(urls) =>
                change({ gallery: urls.map((url) => form.gallery.find((photo) => photo.url === url) ?? { url, credit: "", creditUrl: "" }) })
              }
            />

            <div className="grid grid-cols-[minmax(0,1fr)]">
              <TimelineCard
                steps={steps}
                onAdd={() => setAsking({ kind: "step", step: null })}
                onOpen={(step) => setAsking({ kind: "step", step })}
              />
              <NewsCard news={form.news} onChange={(news) => change({ news })} />
              <PeopleBehindCard people={people} onChange={setPeople} />
              <ListingCustomCards
                noun="place"
                sections={own}
                values={form.customValues}
                onChange={(customValues) => change({ customValues })}
              />
            </div>
          </>
        }
        state={
          <>
            <AutoSaveWords
              state={address.saving ? "saving" : auto.state}
              ready={ready && !address.problem}
              why={why.words}
              onFix={why.fix}
            />
            <span className="text-muted-foreground">{published ? "Published" : "Draft"}</span>
          </>
        }
        footer={
          reports.length ? (
            <>
              <Button type="button" variant="outline" disabled={busy} onClick={() => settle(() => answerPlaceReports(place.id, "dismissed"))}>
                Keep it closed
              </Button>
              <Button type="button" disabled={busy} onClick={() => setAsking({ kind: "standing", to: "open" })}>
                It's open
              </Button>
            </>
          ) : late ? (
            <>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking({ kind: "standing", to: place.status! })}>
                Move the date
              </Button>
              <Button type="button" disabled={busy} onClick={() => setAsking({ kind: "standing", to: "open" })}>
                It's open
              </Button>
            </>
          ) : disagreement === "listing-open" ? (
            <Button type="button" disabled={busy} onClick={() => setAsking({ kind: "close-listing" })}>
              Close the listing
            </Button>
          ) : disagreement === "listing-closed" ? (
            <Button type="button" disabled={busy} onClick={() => setAsking({ kind: "standing", to: "closed" })}>
              Mark it closed
            </Button>
          ) : (
            <>
              {place.status === "open" && !listing ? (
                <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking({ kind: "make-listing" })}>
                  Make a listing
                </Button>
              ) : null}
              {published ? (
                <Button type="button" variant="outline" disabled={busy} onClick={() => settle(() => setPlaceState(place.id, "draft"))}>
                  Unpublish
                </Button>
              ) : (
                <Button type="button" disabled={busy} onClick={publish}>
                  Publish
                </Button>
              )}
            </>
          )
        }
      />
      {asking?.kind === "standing" ? (
        <StandingWindow
          to={asking.to}
          place={place}
          today={today}
          busy={busy}
          onClose={() => setAsking(null)}
          onSave={(next) =>
            settle(async () => {
              await saveTrackerStanding(place.id, next)
              // Moving it off Closed is the answer to "It hasn't closed".
              if (reports.length && next.status) await answerPlaceReports(place.id, "fixed")
            })
          }
        />
      ) : null}
      {asking?.kind === "step" ? (
        <StepWindow
          step={asking.step}
          today={today}
          busy={busy}
          onClose={() => setAsking(null)}
          onSave={({ happened, ...what }) =>
            settle(() =>
              asking.step
                ? saveTrackerStep(place.id, asking.step.id, { happened, what: asking.step.byHand ? what : undefined })
                : addTrackerStep(place.id, { ...what, happened })
            )
          }
          onDelete={() => settle(() => removeTrackerStep(place.id, asking.step!.id))}
        />
      ) : null}
      {asking?.kind === "close-listing" && listing ? (
        <CloseListingWindow listingId={listing.id} onCancel={() => setAsking(null)} onClosed={() => settle(async () => undefined)} />
      ) : null}
      {asking?.kind === "make-listing" ? (
        <MakeListingWindow
          placeId={place.id}
          onBefore={auto.flush}
          onClose={() => setAsking(null)}
          onMade={(listingId) => void navigate({ to: "/admin/listings", search: { open: listingId } })}
        />
      ) : null}
      <Dialog open={asking?.kind === "write-up"} onOpenChange={(open) => !open && setAsking(null)}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>Write-up</DialogTitle>
            <DialogDescription>The long text on its public page. It saves by itself.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <DocumentEditor value={form.body} onChange={(body) => change({ body })} placeholder="Write about this place…" />
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={() => setAsking(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Opens a draft as visitors will see it, in a new tab (Part 16). */
function SeeDraft({ id, onOpen }: { id: string; onOpen: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="icon-sm">
          <a href={`/place-preview/${id}`} target="_blank" rel="noreferrer" aria-label="See the draft as a page in a new tab" onPointerDown={onOpen}>
            <ExternalLinkIcon className="size-4" />
          </a>
        </Button>
      </TooltipTrigger>
      <TooltipContent>See it as a page</TooltipContent>
    </Tooltip>
  )
}
