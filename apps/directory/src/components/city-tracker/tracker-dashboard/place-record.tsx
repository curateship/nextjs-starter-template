import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  AlignLeftIcon,
  Building2Icon,
  CalendarIcon,
  CalendarXIcon,
  CircleDotIcon,
  GlobeIcon,
  HardHatIcon,
  HistoryIcon,
  LockIcon,
  MapIcon,
  MapPinIcon,
  ShapesIcon,
  StoreIcon,
  TagIcon,
  type LucideIcon,
} from "lucide-react"

import { MakeListingForm } from "@/components/city-tracker/tracker-dashboard/make-listing-form"
import { NewsCard, NotClosedCard, PeopleBehindCard, TimelineCard } from "@/components/city-tracker/tracker-dashboard/place-cards"
import { BeforeBox, CreditFields, LastDayBox, ListingBox } from "@/components/city-tracker/tracker-dashboard/place-lines"
import { SamePlaceNote } from "@/components/city-tracker/tracker-dashboard/same-place-note"
import { StandingForm, StepForm } from "@/components/city-tracker/tracker-dashboard/standing-form"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { CategoryCombobox } from "@/components/directory/category-combobox"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { CloseListingQuestion } from "@/components/directory/listings-dashboard/close-listing-question"
import { MissingNotice } from "@/components/directory/missing-notice"
import { PhotoFocusPicker } from "@/components/directory/photo-focus-picker"
import { ViewsCard } from "@/components/directory/views-card"
import { WriteUpRow } from "@/components/directory/write-up-row"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertySaveRow,
} from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordNotice } from "@/components/shared/record-status"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { FieldLabel } from "@/components/ui/field-label"
import {
  addTrackerStep,
  answerPlaceReports,
  getTrackerErrorMessage,
  publishDraftPlace,
  removeTrackerStep,
  saveTrackerPlace,
  saveTrackerStanding,
  saveTrackerStep,
  type StandingChange,
  type TrackerPatch,
  type TrackerPlaceForAdmin,
} from "@/lib/api/city-tracker/places"
import { trackerDateShort } from "@/lib/city-tracker/tracker-date"
import {
  isUpcoming,
  readTrackerStage,
  readTrackerStatus,
  TRACKER_ADDRESS_MAX,
  TRACKER_GALLERY_MAX,
  TRACKER_GAP_LABELS,
  TRACKER_GAPS,
  TRACKER_LINK_MAX,
  TRACKER_NAME_MAX,
  TRACKER_STAGE_LABELS,
  TRACKER_STAGES,
  TRACKER_STATUS_LABELS,
  TRACKER_STATUSES,
  TRACKER_SUMMARY_MAX,
  type TrackerGap,
  type TrackerKind,
  trackerPublishProblem,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { DISAGREEMENT_WORDS, listingDisagreement } from "@/lib/city-tracker/tracker-needs"
import { firstLine, isPastItsDate, pushedBackText, standingLine, type TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { PHOTO_FOCUS_START } from "@/lib/directory-people/person-photo"
import { categoryTreeOrder, toggled } from "@/lib/directory/category-tree"
import { cardFact, sectionsFor } from "@/lib/directory/custom-fields"
import { hasWords } from "@/lib/directory/needs-work"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

type PlaceRecordProps = {
  kinds: TrackerKind[]
  work: RecordWork
  /** What can be done to any place, the same from its row. */
  actionsOf: (place: { id: string; name: string; slug: string; published: boolean }) => RecordAction[]
  /** What the server holds changed, and the list shows it. */
  onSaved: () => void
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
  read: readPlace,
  onGone,
  ...rest
}: PlaceRecordProps & {
  placeId: string
  name: string
  onGone: () => void
  read: (id: string) => Promise<TrackerPlaceForAdmin | null>
}) {
  const { version } = rest.work
  // Wrapped, so a place that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readPlace(placeId).then((record) => ({ record, version })), getTrackerErrorMessage, {
    keys: [placeId, version],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<Building2Icon aria-hidden />}
        title={name}
        noun="place"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <PlaceForm key={`${placeId}-${read.data!.version}`} record={record} {...rest} />
}

/** What the open dropdown is about. */
type Asking =
  | { kind: "standing"; to: TrackerStatus }
  | { kind: "step"; step: TrackerStep | null }
  | { kind: "close-listing" }
  | { kind: "make-listing" }

const DATE_LABELS: Record<TrackerStatus, string> = { soon: "Opens", building: "Opens", open: "Opened", closed: "Closed" }

function PlaceForm({ record, kinds, work, actionsOf, onSaved }: PlaceRecordProps & { record: TrackerPlaceForAdmin }) {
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
  const [openRow, setOpenRow] = React.useState<"name" | "address" | "before" | "listing" | "last-day" | "page-address" | null>(null)
  const rowState = (row: NonNullable<typeof openRow>) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  const { busy } = work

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
  const auto = useFormAutoSave({
    value,
    ready,
    describeError: getTrackerErrorMessage,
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
  useOpenForm(work.openForm, place.id, auto.flush)

  /** A save of its own, once everything typed is saved. The record is read again after it. */
  const settle = (job: () => Promise<unknown>) =>
    work.act(place.id, async () => {
      await job()
      setAsking(null)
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

  /** What a published place still lacks, as the Needs work filter counts it. */
  const lacks = (gap: TrackerGap) =>
    published &&
    record.gaps.includes(gap) &&
    { photo: !form.photo, writeUp: !hasWords(form.body), neighbourhood: !neighbourhood, news: !value.news.length }[gap]
  const late = published && isPastItsDate(place, today)
  const disagreement = published ? listingDisagreement(place, place.listing) : null
  const writtenLine = firstLine(
    { ...place, kind: kind?.name ?? "", neighbourhood: neighbourhood?.name ?? "", fact: cardFact(own, form.customValues) },
    today
  )
  const stopped = !named
    ? { words: "Give it a name to save", fix: () => setOpenRow("name") }
    : addressNeeded
      ? { words: "Add an address to save", fix: () => setOpenRow("address") }
      : address.problem
        ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
        : null
  const listing = place.listing
  const name = form.name.trim() || "Unnamed place"

  /** What waits for an answer stands in the footer, before what can always be done. */
  const answer = (tick: string, label: string, icon: LucideIcon, act: () => void, primary = false): RecordAction => ({
    tick,
    label,
    icon,
    act,
    primary,
    pinned: true,
    busy,
  })
  const itsOpen = () => setAsking({ kind: "standing", to: "open" })
  const waiting: RecordAction[] = reports.length
    ? [
        answer("keep-closed", "Keep it closed", LockIcon, () => settle(() => answerPlaceReports(place.id, "dismissed"))),
        answer("its-open", "It's open", StoreIcon, itsOpen, true),
      ]
    : late
      ? [
          answer("move-date", "Move the date", CalendarIcon, () => setAsking({ kind: "standing", to: place.status! })),
          answer("its-open", "It's open", StoreIcon, itsOpen, true),
        ]
      : disagreement === "listing-open"
        ? [answer("close-listing", "Close the listing", LockIcon, () => setAsking({ kind: "close-listing" }), true)]
        : disagreement === "listing-closed"
          ? [answer("mark-closed", "Mark it closed", LockIcon, () => setAsking({ kind: "standing", to: "closed" }), true)]
          : []
  const always = actionsOf({ id: place.id, name, slug: address.address, published }).map((action) =>
    // Here it can say which line is missing, and go to it.
    action.tick === "publish" && !published ? { ...action, act: publish } : action
  )
  const actions: RecordAction[] = [
    ...waiting,
    ...always.filter((action) => !action.destructive),
    ...(place.status === "open" && !listing
      ? [{ tick: "make-listing", label: "Make a listing", short: "Listing", icon: StoreIcon, act: () => setAsking({ kind: "make-listing" }) }]
      : []),
    ...always.filter((action) => action.destructive),
  ]

  return (
    <>
      <RecordFrame
        avatar={<TrackerPhoto place={{ ...form, status: place.status, kind }} sizes="24px" iconClassName="size-3.5" className="size-6 rounded-md" />}
        title={name}
        line={[published ? "Published" : "Draft", place.status ? standingLine(place, today) : ""].filter(Boolean).join(" · ")}
        onRename={async (next) => change({ name: next })}
        hideLabel="Hide the place"
        status={{ label: published ? "Published" : "Draft", dot: STATUS_DOT[published ? "live" : "quiet"] }}
        body={
          <>
            {reports.length ? <NotClosedCard reports={reports} /> : null}
            {late || disagreement ? (
              <RecordNotice>{late ? standingLine(place, today) : DISAGREEMENT_WORDS[disagreement!]}</RecordNotice>
            ) : null}
            <MissingNotice lines={TRACKER_GAPS.filter(lacks).map((gap) => TRACKER_GAP_LABELS[gap])} />
            {!published && named ? (
              <SamePlaceNote exceptId={place.id} typed={{ name: form.name, address: form.address, website: form.website }} />
            ) : null}
            <RecordDetails
              storageId="tracker-place-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  openWhen: openRow === "name" || openRow === "address",
                  lines: (
            <PropertyRows>
              <PropertyTextRow
                {...rowState("name")}
                icon={<Building2Icon />}
                label="Name"
                value={form.name}
                wraps
                shown={named ? undefined : "Missing"}
                tone={named ? "plain" : "wrong"}
                maxLength={TRACKER_NAME_MAX}
                onType={(next) => change({ name: next })}
              />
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
              <PropertyMenuRow
                icon={<ShapesIcon />}
                label="Type"
                value={kind ? <ListingTypeChip type={kind} /> : "None"}
                tone={kind ? "plain" : "empty"}
                options={kinds.length ? [{ value: "", label: "None" }, ...kinds.map((each) => ({ value: each.id, label: each.name }))] : []}
                empty="Make a type first, under Place types on the left."
                selected={form.kindId ?? ""}
                onPick={(next) => change({ kindId: next || null })}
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
                  value={place.date ? trackerDateShort(place.date) : isUpcoming(place) ? "No date yet" : "Not known"}
                  tone={late ? "missing" : place.date ? "plain" : "empty"}
                  aria-haspopup="dialog"
                  open={asking?.kind === "standing" && asking.to === place.status}
                  onClick={() => setAsking({ kind: "standing", to: place.status! })}
                />
              ) : null}
              {pushedBackText(place, steps) ? (
                <PropertyFact icon={<HistoryIcon />} label="Moved" value={pushedBackText(place, steps)!} />
              ) : null}
              {place.status === "open" ? (
                <PropertyBoxRow
                  {...rowState("last-day")}
                  icon={<CalendarXIcon />}
                  label="Last day"
                  value={place.lastDay ? trackerDateShort({ start: place.lastDay, exact: "day" }) : "None"}
                  tone={place.lastDay ? "plain" : "empty"}
                >
                  <LastDayBox lastDay={place.lastDay} busy={busy} onPick={(lastDay) => move({ lastDay })} />
                </PropertyBoxRow>
              ) : null}
              <PropertyTextRow
                {...rowState("address")}
                icon={<MapPinIcon />}
                label="Address"
                tip="It can be rough, such as a street corner."
                value={form.address}
                shown={form.address.trim() ? undefined : addressNeeded ? "Missing" : "None"}
                tone={form.address.trim() ? "plain" : addressNeeded ? "wrong" : "empty"}
                placeholder="Queen St W and Ossington Ave"
                maxLength={TRACKER_ADDRESS_MAX}
                onType={(next) => change({ address: next })}
              />
              {record.neighbourhoods.length ? (
                <PropertyMenuRow
                  icon={<MapIcon />}
                  label="Neighbourhood"
                  value={neighbourhood?.name ?? (lacks("neighbourhood") ? "Missing" : "None")}
                  tone={neighbourhood ? "plain" : lacks("neighbourhood") ? "missing" : "empty"}
                  options={[{ value: "", label: "None" }, ...record.neighbourhoods.map((area) => ({ value: area.id, label: area.name }))]}
                  selected={form.neighbourhoodId ?? ""}
                  onPick={(next) => change({ neighbourhoodId: next || null })}
                />
              ) : null}
              {record.categoryChoices.length ? (
                <PropertyBoxRow
                  icon={<TagIcon />}
                  label="Categories"
                  value={
                    record.categoryChoices
                      .filter((category) => form.categoryIds.includes(category.id))
                      .map((category) => category.name)
                      .join(", ") || "None"
                  }
                  tone={form.categoryIds.length ? "plain" : "empty"}
                >
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="place-category-field" hint="The same categories listings, posts and events are filed under.">
                      Categories
                    </FieldLabel>
                    <CategoryCombobox
                      idPrefix="place-category"
                      rows={categoryTreeOrder(record.categoryChoices)}
                      checked={new Set(form.categoryIds)}
                      onToggle={(id) => change({ categoryIds: toggled(form.categoryIds, id) })}
                    />
                  </div>
                </PropertyBoxRow>
              ) : null}
              <PropertyTextRow
                icon={<GlobeIcon />}
                label="Website"
                value={form.website}
                inputMode="url"
                placeholder="barnori.example"
                maxLength={TRACKER_LINK_MAX}
                onType={(website) => change({ website })}
              />
              <PropertyBoxRow
                {...rowState("listing")}
                icon={<StoreIcon />}
                label="Listing"
                value={listing ? listing.title : "None"}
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
                value={place.before ? place.before.name : "None"}
                tone={place.before ? "plain" : "empty"}
              >
                <BeforeBox place={place} busy={busy} onPick={(before) => settle(() => saveTrackerPlace(place.id, { before }))} />
              </PropertyBoxRow>
              <NewsletterPickLine kind="tracker" id={place.id} />
              <PropertySaveRow state={address.saving ? "saving" : auto.state} stopped={stopped} />
              <ListingPhotosRow
                max={TRACKER_GALLERY_MAX}
                featuredImage={form.photo}
                gallery={form.gallery.map((photo) => photo.url)}
                missing={lacks("photo")}
                settings={(photo) => (
                  <>
                    {photo === "featured" ? (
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
                    ) : null}
                    <CreditFields
                      credit={photo === "featured" ? form.photoCredit : form.gallery[photo].credit}
                      link={photo === "featured" ? form.photoCreditUrl : form.gallery[photo].creditUrl}
                      onChange={(credit, creditUrl) =>
                        change(
                          photo === "featured"
                            ? { photoCredit: credit, photoCreditUrl: creditUrl }
                            : { gallery: form.gallery.map((each, at) => (at === photo ? { ...each, credit, creditUrl } : each)) }
                        )
                      }
                    />
                  </>
                )}
                onFeaturedImage={(photo) => change({ photo, photoFocus: null, photoCredit: "", photoCreditUrl: "" })}
                onGallery={(urls) =>
                  change({ gallery: urls.map((url) => form.gallery.find((photo) => photo.url === url) ?? { url, credit: "", creditUrl: "" }) })
                }
              />
            </PropertyRows>
                  ),
                },
                {
                  key: "page",
                  name: "Page",
                  openWhen: openRow === "page-address",
                  lines: (
            <PropertyRows>
              <PropertyTextRow
                icon={<AlignLeftIcon />}
                label="Summary"
                tip="Empty, it uses the grey line, which follows the place's status and fields."
                value={form.summary}
                shown={form.summary.trim() || writtenLine}
                tone={form.summary.trim() ? "plain" : "empty"}
                multiline
                counted
                placeholder={writtenLine}
                maxLength={TRACKER_SUMMARY_MAX}
                onType={(summary) => change({ summary })}
              />
              <WriteUpRow
                value={form.body}
                missing={lacks("writeUp")}
                placeholder="Write about this place…"
                onChange={(body) => change({ body })}
              />
              <PageAddressRow
                {...rowState("page-address")}
                part={address}
                title={form.name}
                hint="The part after /city-tracker/ in its page's address. Old links forward to the new one."
              />
            </PropertyRows>
                  ),
                },
              ]}
            />
              <PeopleBehindCard people={people} onChange={setPeople} />
              <ListingCustomCards
                noun="place"
                sections={own}
                values={form.customValues}
                onChange={(customValues) => change({ customValues })}
              />
              <TimelineCard
                steps={steps}
                onAdd={() => setAsking({ kind: "step", step: null })}
                onOpen={(step) => setAsking({ kind: "step", step })}
              />
              <NewsCard news={form.news} onChange={(news) => change({ news })} />
              <ViewsCard kind="place" id={place.id} />
          </>
        }
        footer={<RecordFooter kind="tracker-place" defaults={["publish", "page"]} label="More for this place" actions={actions} />}
      />
      {asking?.kind === "standing" ? (
        <StandingForm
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
        <StepForm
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
        <CloseListingQuestion listingId={listing.id} name={listing.title} onCancel={() => setAsking(null)} onClosed={() => settle(async () => undefined)} />
      ) : null}
      {asking?.kind === "make-listing" ? (
        <MakeListingForm
          placeId={place.id}
          onBefore={auto.flush}
          onClose={() => setAsking(null)}
          onMade={(listingId) => void navigate({ to: "/admin/listings", search: { open: listingId } })}
        />
      ) : null}
    </>
  )
}
