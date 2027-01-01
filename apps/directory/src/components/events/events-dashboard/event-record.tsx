import * as React from "react"
import {
  CalendarDaysIcon,
  CalendarIcon,
  CircleDotIcon,
  ClockIcon,
  EyeIcon,
  FileTextIcon,
  GlobeIcon,
  MapPinIcon,
  RepeatIcon,
  StarIcon,
  TagIcon,
  TentIcon,
  TextIcon,
  TicketCheckIcon,
  TicketIcon,
  UsersRoundIcon,
} from "lucide-react"
import { toast } from "sonner"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { PickedPeople } from "@/components/directory-people/picked-people"
import { CategoryCombobox } from "@/components/directory/category-combobox"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { DayTimeRow } from "@/components/directory/day-time-row"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { ViewsCard } from "@/components/directory/views-card"
import { EventMoveQuestion, type EventStart } from "@/components/events/event-move-question"
import { EventDatesList, EventRepeatFields, SeriesDateNote } from "@/components/events/event-repeat-cards"
import { EventScheduleRow } from "@/components/events/event-schedule-row"
import { EventSignUpsFields } from "@/components/events/event-sign-ups-card"
import { useJoinFestival } from "@/components/events/events-dashboard/use-join-festival"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { PostEditor } from "@/components/posts/post-editor"
import { CharacterCount } from "@/components/shared/character-count"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyBoxRow, PropertyFact, PropertyMenuRow, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails, RecordGroup } from "@/components/shared/record-details"
import { RecordNotice } from "@/components/shared/record-status"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import type { PickedPerson } from "@/lib/api/directory-people/listing-people"
import type { Category } from "@/lib/api/directory/categories"
import {
  type EventForEdit,
  type EventSignUp,
  type EventSummary,
  type EventWaitingPerson,
  getEventErrorMessage,
  saveEvent,
} from "@/lib/api/events/events"
import { getFestivalErrorMessage, leaveFestival } from "@/lib/api/events/festivals"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { EVENT_PEOPLE_MAX } from "@/lib/directory-people/person-fields"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { type CustomValues, formCustomValues } from "@/lib/directory/custom-fields"
import { describeRepeat, repeatProblem, type RepeatRule } from "@/lib/events/event-repeat"
import { eventHasStarted, formatEventShortDay } from "@/lib/events/event-time"
import { EVENT_TITLE_MAX, PLACE_ADDRESS_MAX, PLACE_NAME_MAX } from "@/lib/events/field-lengths"
import { peopleOnTheList } from "@/lib/events/people-on-the-list"
import { SCHEDULE_STATUS_LABELS } from "@/lib/events/schedule-status"
import { readSeats } from "@/lib/events/sign-up-fields"
import { cleanTicketsUrl, TICKETS_URL_MAX } from "@/lib/events/tickets-url"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { type PostBody, postBodyText } from "@/lib/posts/post-body"
import { showErrorToast } from "@/lib/toast/error-toast"

const SUMMARY_MAX = 300

const STATUS_LABELS = { draft: "Draft", published: "Published" } as const
const NO_FESTIVAL = "none"
const VISIBILITY_LABELS = { public: "Public", private: "Private, link only" } as const

/** What the actions need to know of an event. `laterDates` is how many a repeat has, which go with it. */
export type ActionEvent = Pick<EventSummary, "id" | "title" | "slug" | "status"> & { laterDates: number }

type EventRecordProps = {
  categories: Category[]
  work: RecordWork
  /** What can be done to any event, the same from its row. */
  actionsOf: (event: ActionEvent) => RecordAction[]
  onSaved: () => void
  /** Opens another event on the right: a date of this one, or its main. */
  onOpenEvent: (id: string) => void
}

/**
 * One event on the right of the Events dashboard (task events/37, Part 1).
 * Every line saves itself 700ms after the last change. Moving an event with
 * people on its list, cancelling it, and putting it in a festival ask first or
 * have a door of their own.
 *
 * Details holds every single value, the write-up included. Sign-ups, Later
 * dates and People are cards of their own, because they are lists.
 */
export function EventRecord({
  eventId,
  title,
  read: readEvent,
  onGone,
  ...rest
}: EventRecordProps & {
  eventId: string
  /** The row's name, for the header while the record is read. */
  title: string
  read: (id: string) => Promise<EventForEdit | null>
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so an event that is gone (an answer of null) is told apart from
  // one still being read.
  const read = useLoad(() => readEvent(eventId).then((data) => ({ data, version })), getEventErrorMessage, { keys: [eventId, version] })
  const data = read.data?.data
  if (!data) {
    return (
      <OpeningRecord
        icon={<CalendarIcon aria-hidden />}
        title={title}
        noun="event"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <EventForm key={`${eventId}-${read.data!.version}`} data={data} {...rest} />
}

/** "Thu, Oct 29", "Thu, Oct 29 and Thu, Nov 5", "a, b and c". */
function listOfDays(days: string[]): string {
  const names = days.map(formatEventShortDay)
  return names.length === 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

function readable(check: () => unknown): boolean {
  try {
    check()
    return true
  } catch {
    return false
  }
}

/**
 * The line under a typed street address saying whether the event page has a
 * map for it. The lookup happens on save, only when the address has changed.
 */
function mapStatus(address: string, data: EventForEdit): string {
  if (!data.canLocate) {
    return "No map: this site has no Google Maps API key under Search by town or postal code in Settings → Directory."
  }
  if (address.trim() !== data.event.locatedFor) return "The address is looked up for the map when it saves."
  return data.event.position
    ? "On the map on the event page."
    : "Google could not find this address, so the event page has no map. Check the spelling."
}

/** "www.eventbrite.ca/e/123" shows as "eventbrite.ca", so the row's value fits. */
function linkHost(url: string): string {
  try {
    return new URL(url.trim()).host.replace(/^www\./, "")
  } catch {
    return url.trim()
  }
}

/** The lines that something elsewhere opens: what stops a save, and the way to it. */
type Row = "title" | "start" | "end" | "repeat" | "seats" | "tickets" | "page-address"

function EventForm({ data, categories, work, actionsOf, onSaved, onOpenEvent }: EventRecordProps & { data: EventForEdit }) {
  const event = data.event
  const series = data.series
  const isDate = Boolean(series.main)

  const [title, setTitle] = React.useState(event.title)
  const [summary, setSummary] = React.useState(event.summary)
  const [coverImage, setCoverImage] = React.useState(event.coverImage)
  const [status, setStatus] = React.useState(event.status)
  // Saved through its own door after a confirm, never by the autosave below.
  const [schedule, setSchedule] = React.useState(event.scheduleStatus)
  const [visibility, setVisibility] = React.useState(event.visibility)
  const [featured, setFeatured] = React.useState(event.featured)
  const [ticketsUrl, setTicketsUrl] = React.useState(event.ticketsUrl)
  const [startDate, setStartDate] = React.useState(event.startDate)
  const [startTime, setStartTime] = React.useState(event.startTime)
  /** The day and time as the two boxes show them. With people on the list, a new one is asked about before it counts. */
  const [starting, setStarting] = React.useState<EventStart>({ date: event.startDate, time: event.startTime })
  const [askingMove, setAskingMove] = React.useState(false)
  const [tellMovedTo, setTellMovedTo] = React.useState<{ startDate: string; startTime: string } | null>(null)
  // A same-day end is stored as the start day; the box shows it empty.
  const [endDate, setEndDate] = React.useState(event.endDate && event.endDate !== event.startDate ? event.endDate : "")
  const [endTime, setEndTime] = React.useState(event.endTime ?? "")
  const [picked, setPicked] = React.useState<ListingChoice | null>(data.placeListing)
  const [listingId, setListingId] = React.useState(event.listingId ?? "")
  const [placeName, setPlaceName] = React.useState(data.placeListing?.title ?? event.placeName)
  const [placeAddress, setPlaceAddress] = React.useState(data.placeListing?.address ?? event.placeAddress)
  const [repeat, setRepeat] = React.useState<RepeatRule | null>(event.repeat)
  const [takesSignUps, setTakesSignUps] = React.useState(event.takesSignUps)
  const [seats, setSeats] = React.useState(event.seats === null ? "" : String(event.seats))
  const [closeHours, setCloseHours] = React.useState(event.signUpsCloseHours)
  const [question, setQuestion] = React.useState(event.signUpQuestion)
  const [questionRequired, setQuestionRequired] = React.useState(event.signUpQuestionRequired)
  const [categoryIds, setCategoryIds] = React.useState<string[]>(() => [...data.categoryIds].sort())
  const [body, setBody] = React.useState<PostBody>(event.body)
  // The site's own event fields (task events/07), every one with a value so
  // the form compares like with like; the server keeps only what is filled in.
  const [customValues, setCustomValues] = React.useState<CustomValues>(() =>
    formCustomValues(data.customSections, data.customValues)
  )
  const [listings, setListings] = React.useState<Map<string, ListingChoice>>(
    () => new Map(data.listings.map((row) => [row.id, row]))
  )
  const [people, setPeople] = React.useState<PickedPerson[]>(data.people)
  /** Who is coming and who is waiting. Removing or adding somebody changes them at once. */
  const [signUps, setSignUps] = React.useState<EventSignUp[]>(data.signUps)
  const [waitingList, setWaitingList] = React.useState<EventWaitingPerson[]>(data.waitingList)

  const onTheList = peopleOnTheList(signUps.length, waitingList.length)
  // A repeat's main event moves as it always has: its day remakes the later
  // dates, and the ones people signed up for stay on their own days.
  const asksBeforeMoving = onTheList !== null && schedule === "scheduled" && (isDate || !repeat)
  const setStart = (next: EventStart) => {
    setStarting(next)
    setStartDate(next.date)
    setStartTime(next.time)
  }
  const typeStart = (next: EventStart) => (asksBeforeMoving ? setStarting(next) : setStart(next))
  const [openRow, setOpenRow] = React.useState<Row | null>(null)
  const rowState = (row: Row) => ({ open: openRow === row, onOpenChange: (open: boolean) => setOpenRow(open ? row : null) })
  /** The day was picked, or the time box was left: asks when somebody would be moved. */
  const leaveStart = (next: EventStart = starting) => {
    if (askingMove || (next.date === startDate && next.time === startTime)) return
    if (!asksBeforeMoving) return setStart(next)
    if (!next.date || !next.time) return
    if (eventHasStarted({ startDate: next.date, startTime: next.time }, data.timeZone, new Date())) return setStart(next)
    setOpenRow(null)
    setAskingMove(true)
  }

  const seatsOk = !takesSignUps || readable(() => readSeats(seats))
  const ticketsOk = readable(() => cleanTicketsUrl(ticketsUrl))
  // Checked here as well as on the server, so a repeat half picked (weekly
  // with no day ticked yet) or an end typed before its start waits rather
  // than being sent, refused and toasted while the admin is still clicking.
  const repeatOk = isDate || !repeat || !startDate || !repeatProblem(repeat, startDate)
  const endOk = !endTime || !startTime || (endDate && endDate > startDate) || endTime > startTime
  const endDayOk = !endDate || !startDate || endDate >= startDate
  const ready = Boolean(title.trim() && starting.date && starting.time && seatsOk && ticketsOk && repeatOk && endOk && endDayOk)
  /** What stops the save, and the line that fixes it. */
  const stop: { words: string; row: Row } | null = !title.trim()
    ? { words: "Give it a title to save", row: "title" }
    : !starting.date
      ? { words: "Give it a day to save", row: "start" }
      : !starting.time
        ? { words: "Give it a start time to save", row: "start" }
        : !endDayOk || !endOk
          ? { words: "The end comes before the start", row: "end" }
          : !repeatOk
            ? { words: "Finish the repeat to save", row: "repeat" }
            : !seatsOk
              ? { words: "Fix the seats to save", row: "seats" }
              : !ticketsOk
                ? { words: "Fix the tickets link to save", row: "tickets" }
                : null

  const value = {
    title,
    summary,
    coverImage,
    status,
    visibility,
    featured,
    ticketsUrl,
    when: { startDate, startTime, endDate: endDate || null, endTime: endTime || null },
    tellMovedTo,
    listingId: listingId || null,
    placeName,
    placeAddress,
    repeat,
    takesSignUps,
    seats,
    signUpsCloseHours: closeHours,
    signUpQuestion: question,
    signUpQuestionRequired: questionRequired,
    categoryIds,
    peopleIds: people.map((person) => person.id),
    body,
    customValues,
  }

  const auto = useFormAutoSave({
    value,
    ready,
    describeError: getEventErrorMessage,
    save: async (next) => {
      const { seats: typedSeats, repeat: nextRepeat, featured: nextFeatured, ticketsUrl: typedTickets, ...rest } = next
      const saved = await saveEvent({
        id: event.id,
        ...rest,
        ticketsUrl: cleanTicketsUrl(typedTickets),
        // Read only while sign-ups are on; with them off the seats stay as saved.
        ...(rest.takesSignUps ? { seats: readSeats(typedSeats) } : {}),
        // One date of a repeat never carries a rule or a featured switch of
        // its own: both belong to the main event.
        ...(isDate ? {} : { repeat: nextRepeat, featured: nextFeatured }),
      })
      onSaved()
      if (saved.keptDates.length) {
        toast.warning(
          `${listOfDays(saved.keptDates)} ${saved.keptDates.length === 1 ? "was" : "were"} changed on ${saved.keptDates.length === 1 ? "its" : "their"} own, so kept as ${saved.keptDates.length === 1 ? "it is" : "they are"}. Open ${saved.keptDates.length === 1 ? "it" : "them"} under Later dates to change or delete ${saved.keptDates.length === 1 ? "it" : "them"}.`,
          { duration: 15_000 }
        )
      }
      if (saved.keptForSignUps.length) {
        toast.warning(
          `${listOfDays(saved.keptForSignUps)} ${saved.keptForSignUps.length === 1 ? "has" : "have"} people signed up, so ${saved.keptForSignUps.length === 1 ? "it was" : "they were"} kept. Open ${saved.keptForSignUps.length === 1 ? "it" : "them"} under Later dates to change or delete ${saved.keptForSignUps.length === 1 ? "it" : "them"}.`,
          { duration: 15_000 }
        )
      }
      if (saved.keptForFestivals.length) {
        toast.warning(
          `${listOfDays(saved.keptForFestivals)} ${saved.keptForFestivals.length === 1 ? "is in a festival, so it was" : "are in a festival, so they were"} kept. Open ${saved.keptForFestivals.length === 1 ? "it" : "them"} under Later dates to change or delete ${saved.keptForFestivals.length === 1 ? "it" : "them"}.`,
          { duration: 15_000 }
        )
      }
    },
  })

  // The festival has a door of its own, never the autosave above: a date saved
  // through that one stops following its repeat (task events/38, Part 2).
  const [festivalId, setFestivalId] = React.useState(data.festivals.festivalId)
  const joining = useJoinFestival({
    onJoined: (joined) => {
      setFestivalId(joined)
      onSaved()
    },
  })
  const [runLeave] = useAsyncAction(getFestivalErrorMessage)
  const pickFestival = (next: string) => {
    if (next !== NO_FESTIVAL) return joining.join(next, [event.id])
    void runLeave(async () => {
      await leaveFestival(event.id)
      setFestivalId(null)
      onSaved()
    })
  }
  const festivalTitles = new Map(data.festivals.choices.map((choice) => [choice.id, choice.title]))
  const festivalTitle = festivalId ? festivalTitles.get(festivalId) : undefined
  const address = useAddressPart({
    id: "event-slug",
    saved: event.slug,
    save: async (slug) => {
      const saved = await saveEvent({ id: event.id, slug })
      onSaved()
      return saved.event.slug
    },
    message: getEventErrorMessage,
  })
  useOpenForm(work.openForm, event.id, auto.flush)

  const orderedCategories = React.useMemo(() => categoryTreeOrder(categories), [categories])
  const checked = React.useMemo(() => new Set(categoryIds), [categoryIds])

  const categoryNames = orderedCategories.filter((row) => checked.has(row.category.id)).map((row) => row.category.name)
  const published = status === "published"
  const shownTitle = title.trim() || "Untitled event"
  const words = postBodyText(body).trim()

  const actions = actionsOf({ id: event.id, title: shownTitle, slug: address.address, status, laterDates: series.dates.length }).map((action) =>
    // Saved with the rest of the form, which can say which later dates kept their own.
    action.tick !== "publish"
      ? action
      : {
          ...action,
          act: () => {
            if (!published && stop) {
              showErrorToast(stop.words)
              setOpenRow(stop.row)
            } else setStatus(published ? "draft" : "published")
          },
        }
  )

  return (
    <>
      <RecordFrame
        avatar={
          coverImage ? <img src={coverImage} alt="" className="size-6 rounded-md object-cover" /> : <CalendarIcon aria-hidden />
        }
        title={shownTitle}
        line={[
          STATUS_LABELS[status],
          schedule !== "scheduled" ? SCHEDULE_STATUS_LABELS[schedule] : visibility === "private" ? "Private" : startDate ? formatEventShortDay(startDate) : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        onRename={async (next) => setTitle(next.slice(0, EVENT_TITLE_MAX))}
        hideLabel="Hide the event"
        status={{
          label: schedule === "scheduled" ? STATUS_LABELS[status] : `${STATUS_LABELS[status]}, ${SCHEDULE_STATUS_LABELS[schedule].toLowerCase()}`,
          dot: STATUS_DOT[status === "draft" ? "quiet" : schedule === "scheduled" ? "live" : "wrong"],
        }}
        body={
          <>
            {event.sourceUrl && !published ? (
              <RecordNotice>
                <span>
                  An automation drafted this. Check the day and time against{" "}
                  <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    {linkHost(event.sourceUrl)}
                  </a>{" "}
                  before publishing.
                </span>
              </RecordNotice>
            ) : null}
            <RecordDetails storageId="event-details">
              <PropertyRows>
                <PropertyTextRow
                  {...rowState("title")}
                  icon={<CalendarIcon />}
                  label="Name"
                  value={title}
                  shown={title.trim() ? undefined : "Missing"}
                  tone={title.trim() ? "plain" : "wrong"}
                  maxLength={EVENT_TITLE_MAX}
                  counted
                  onType={setTitle}
                />
                <PropertyFact icon={<CircleDotIcon />} label="Status" value={STATUS_LABELS[status]} />
                <PropertyBoxRow
                  icon={<MapPinIcon />}
                  label="Place"
                  value={placeName.trim() || "None"}
                  tone={placeName.trim() ? "plain" : "empty"}
                >
                  <>
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="event-place-name">Place</FieldLabel>
                        <CharacterCount value={placeName} max={PLACE_NAME_MAX} />
                      </div>
                      <Input
                        id="event-place-name"
                        value={placeName}
                        maxLength={PLACE_NAME_MAX}
                        placeholder="Trinity Bellwoods Park"
                        disabled={Boolean(listingId)}
                        onChange={(e) => setPlaceName(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="event-place-address">Street address</FieldLabel>
                        <CharacterCount value={placeAddress} max={PLACE_ADDRESS_MAX} />
                      </div>
                      <Input
                        id="event-place-address"
                        value={placeAddress}
                        maxLength={PLACE_ADDRESS_MAX}
                        placeholder="790 Queen St W, Toronto"
                        disabled={Boolean(listingId)}
                        onChange={(e) => setPlaceAddress(e.target.value)}
                      />
                    </div>
                    {listingId ? (
                      <div className="grid gap-2">
                        <p className="text-sm text-muted-foreground">
                          {picked?.status === "draft"
                            ? "The place is a draft listing. The event page names it without a link until the listing is published."
                            : "The place is one of this site's listings. The event page links to it and follows its name, address and map pin."}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-fit"
                          onClick={() => {
                            setListingId("")
                            setPicked(null)
                          }}
                        >
                          Type a place instead
                        </Button>
                      </div>
                    ) : (
                      <ListingPicker
                        label="Pick a listing"
                        inputId="event-place-listing-search"
                        onPick={(listing) => {
                          setPicked(listing)
                          setListingId(listing.id)
                          setPlaceName(listing.title)
                          setPlaceAddress(listing.address)
                        }}
                      />
                    )}
                    {!listingId && placeAddress.trim() ? (
                      <p role="status" className="text-xs text-muted-foreground">
                        {mapStatus(placeAddress, data)}
                      </p>
                    ) : null}
                  </>
                </PropertyBoxRow>
                <PropertyMenuRow
                  icon={<TentIcon />}
                  label="Festival"
                  value={festivalTitle ?? "None"}
                  tone={festivalTitle ? "plain" : "empty"}
                  tip={series.dates.length ? "Each date joins a festival by itself. This is the first date's. Open a later one to pick its own." : undefined}
                  options={data.festivals.choices.length ? [{ value: NO_FESTIVAL, label: "None" }, ...data.festivals.choices.map((choice) => ({ value: choice.id, label: choice.title }))] : []}
                  empty="Make a festival in the Festivals row first."
                  selected={festivalId ?? NO_FESTIVAL}
                  onPick={pickFestival}
                />
                <PropertyBoxRow
                  icon={<TagIcon />}
                  label="Categories"
                  value={categoryNames.join(", ") || "None"}
                  tone={categoryNames.length ? "plain" : "empty"}
                >
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="event-category" hint="The same categories listings and posts are filed under.">
                      Categories
                    </FieldLabel>
                    <CategoryCombobox
                      idPrefix="event-category"
                      rows={orderedCategories}
                      checked={checked}
                      onToggle={(id) =>
                        setCategoryIds((current) => (current.includes(id) ? current.filter((each) => each !== id) : [...current, id]).sort())
                      }
                    />
                  </div>
                </PropertyBoxRow>
                <PropertyTextRow
                  {...rowState("tickets")}
                  icon={<TicketIcon />}
                  label="Tickets link"
                  value={ticketsUrl}
                  shown={ticketsOk ? linkHost(ticketsUrl) || undefined : "Not a full address"}
                  tone={!ticketsOk ? "wrong" : ticketsUrl.trim() ? "plain" : "empty"}
                  tip="A full address starting https://, where tickets are sold. The event's page shows a Get tickets button, and Google is told where to buy them. Leave empty for none."
                  placeholder="https://www.eventbrite.ca/e/"
                  inputMode="url"
                  maxLength={TICKETS_URL_MAX}
                  counted
                  onType={setTicketsUrl}
                />
                <PropertyMenuRow
                  icon={<EyeIcon />}
                  label="Who can find it"
                  value={VISIBILITY_LABELS[visibility]}
                  options={(["public", "private"] as const).map((each) => ({ value: each, label: VISIBILITY_LABELS[each] }))}
                  selected={visibility}
                  onPick={(next) => setVisibility(next as typeof visibility)}
                />
                {/* A date of a repeat follows its main event, so this is on the main event only. */}
                {isDate ? null : (
                  <PropertyMenuRow
                    icon={<StarIcon />}
                    label="Featured"
                    value={featured ? "Featured" : data.paidSpot ? `Paid for until ${formatDate(data.paidSpot.endsAt)}` : "Not featured"}
                    tone={featured || data.paidSpot ? "plain" : "empty"}
                    tip={
                      data.paidSpot
                        ? `${data.paidSpot.buyerEmail} paid to feature it until it ends on ${formatDate(data.paidSpot.endsAt)}, so it stays featured whatever is picked here. Stop it in Featured events.`
                        : "A featured event is at the top of the Events page until it ends, and marked in the calendar. A repeating one puts its next date on top. It is free when picked here."
                    }
                    options={[
                      { value: "yes", label: "Featured" },
                      { value: "no", label: "Not featured" },
                    ]}
                    selected={featured ? "yes" : "no"}
                    onPick={(next) => setFeatured(next === "yes")}
                  />
                )}
                {event.sourceUrl && published ? (
                  <PropertyFact
                    icon={<GlobeIcon />}
                    label="Drafted from"
                    value={
                      <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer" className="truncate underline underline-offset-2">
                        {linkHost(event.sourceUrl)}
                      </a>
                    }
                  />
                ) : null}
                <NewsletterPickLine kind="events" id={event.id} />
                <PropertySaveRow
                  state={address.saving ? "saving" : auto.state}
                  stopped={
                    stop
                      ? { words: stop.words, fix: () => setOpenRow(stop.row) }
                      : address.problem
                        ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
                        : null
                  }
                />
                <ListingPhotosRow name="Cover photo" main="cover photo" featuredImage={coverImage} gallery={[]} max={0} onFeaturedImage={setCoverImage} onGallery={() => undefined} />
              </PropertyRows>
            </RecordDetails>
            <RecordGroup storageId="event-when" icon={<CalendarDaysIcon />} title="When" openWhen={openRow === "start" || openRow === "end" || openRow === "repeat"}>
              <EventScheduleRow
                event={{ id: event.id, title, startDate, startTime }}
                status={schedule}
                repeats={!isDate && Boolean(repeat)}
                signedUp={signUps.length}
                waiting={waitingList.length}
                timeZone={data.timeZone}
                onChanged={(saved) => {
                  setSchedule(saved.scheduleStatus)
                  // A new date was saved on the server; the form takes it, or
                  // its next save would put the old one back.
                  setStart({ date: saved.startDate, time: saved.startTime })
                  setEndDate(saved.endDate && saved.endDate !== saved.startDate ? saved.endDate : "")
                  setEndTime(saved.endTime ?? "")
                  onSaved()
                }}
              />
              <DayTimeRow
                {...rowState("start")}
                id="event-start"
                icon={<CalendarDaysIcon />}
                label="Starts"
                tip="Days and times are the site's own clock, in the time zone set in Settings, Directory."
                date={starting.date}
                time={starting.time}
                empty="Missing"
                tone={starting.date && starting.time ? "plain" : "wrong"}
                problem={!starting.date ? "Pick the day it starts." : !starting.time ? "Give it a start time." : undefined}
                onDate={(date) => {
                  const next = { ...starting, date }
                  typeStart(next)
                  leaveStart(next)
                }}
                onTime={(time) => typeStart({ ...starting, time })}
                onLeaveTime={() => leaveStart()}
              />
              <DayTimeRow
                {...rowState("end")}
                id="event-end"
                icon={<ClockIcon />}
                label="Ends"
                tip="Leave the day out for one that ends the day it starts."
                date={endDate}
                time={endTime}
                empty="None"
                tone={!endDayOk || !endOk ? "wrong" : endDate || endTime ? "plain" : "empty"}
                problem={!endDayOk || !endOk ? "The end comes before the start." : undefined}
                clearLabel="Same day"
                timeTip="With no end time, the page shows only the start, and the event counts as over when its day is over."
                onDate={setEndDate}
                onTime={setEndTime}
              />
              <PropertyBoxRow
                {...rowState("repeat")}
                icon={<RepeatIcon />}
                label="Repeat"
                value={isDate ? "One date of a repeat" : !repeat ? "None" : repeatOk ? describeRepeat(repeat) : "Not finished"}
                tone={!repeatOk ? "wrong" : isDate || repeat ? "plain" : "empty"}
              >
                {series.main ? (
                  <SeriesDateNote
                    main={series.main}
                    editedAlone={event.editedAlone}
                    disabled={false}
                    onOpenMain={() => onOpenEvent(series.main!.id)}
                  />
                ) : (
                  <EventRepeatFields repeat={repeat} startDate={startDate} disabled={false} onChange={setRepeat} />
                )}
              </PropertyBoxRow>
            </RecordGroup>
            <RecordGroup storageId="event-page" icon={<FileTextIcon />} title="Page" openWhen={openRow === "page-address"}>
              <PropertyTextRow
                icon={<TextIcon />}
                label="Summary"
                value={summary}
                tip="One or two sentences. Shown under the title on the event's page and when it is shared."
                multiline
                maxLength={SUMMARY_MAX}
                counted
                onType={setSummary}
              />
              <PropertyBoxRow
                icon={<FileTextIcon />}
                label="Description"
                value={words.slice(0, 200) || "None"}
                tone={words ? "plain" : "empty"}
                wide="writing"
              >
                <PostEditor
                  placeholder="Write about the event…"
                  value={body}
                  listings={listings}
                  onChange={setBody}
                  onListingPicked={(listing) => setListings((current) => new Map(current).set(listing.id, listing))}
                />
              </PropertyBoxRow>
              <PageAddressRow
                {...rowState("page-address")}
                part={address}
                title={title}
                hint="The part after /events/ in the event's address. Changing it changes the address. Old links forward to the new one."
              />
            </RecordGroup>
            <PanelCard
              storageId="event-sign-ups"
              icon={<TicketCheckIcon />}
              title="Sign-ups"
              meta={signUps.length || undefined}
              tip="Visitors sign up on the event's page with a name and an email. A full event takes names for a waiting list, and a freed seat is offered by email."
              startShut={!takesSignUps && !signUps.length}
              openWhen={openRow === "seats"}
            >
              <EventSignUpsFields
                eventId={event.id}
                takesSignUps={takesSignUps}
                seats={seats}
                savedSeats={event.seats}
                closeHours={closeHours}
                question={question}
                questionRequired={questionRequired}
                savedQuestion={event.signUpQuestion}
                signUps={signUps}
                waitingList={waitingList}
                seatsInvalid={!seatsOk}
                seatsRow={rowState("seats")}
                onTakesSignUpsChange={setTakesSignUps}
                onSeatsChange={setSeats}
                onCloseHoursChange={setCloseHours}
                onQuestionChange={setQuestion}
                onQuestionRequiredChange={setQuestionRequired}
                onListsChange={(lists) => {
                  setSignUps(lists.signUps)
                  setWaitingList(lists.waitingList)
                }}
              />
            </PanelCard>
            {series.dates.length ? (
              <PanelCard
                storageId="event-later-dates"
                icon={<CalendarDaysIcon />}
                title="Later dates"
                meta={series.dates.length}
                tip="This event is the first date. Open a later one to change it on its own."
              >
                <EventDatesList
                  series={series}
                  disabled={false}
                  onOpenDate={onOpenEvent}
                  festivalOf={(id) => festivalTitles.get(data.festivals.dates[id] ?? "")}
                />
              </PanelCard>
            ) : null}
            <PanelCard storageId="event-people" icon={<UsersRoundIcon />} title="People" meta={people.length || undefined}>
              <PickedPeople
                id="event-people"
                people={people}
                most={EVENT_PEOPLE_MAX}
                nothing="Nobody yet. The people here show on the event's page, and the event on theirs."
                removeLabel={(name) => `Take ${name} off this event`}
                onOrder={setPeople}
                onPick={(person) => setPeople((current) => [...current, person])}
                onRemove={(id) => setPeople((current) => current.filter((person) => person.id !== id))}
              />
            </PanelCard>
            <ListingCustomCards noun="event" sections={data.customSections} values={customValues} onChange={setCustomValues} />
            <ViewsCard kind="event" id={event.id} />
          </>
        }
        footer={<RecordFooter kind="event" defaults={["publish", "page"]} label="More for this event" actions={actions} />}
      />
      {joining.question}
      <EventMoveQuestion
        open={askingMove}
        title={title.trim() || "this event"}
        from={{ date: startDate, time: startTime }}
        to={starting}
        timeZone={data.timeZone}
        people={onTheList ?? ""}
        onChange={setStarting}
        onCancel={() => {
          setStarting({ date: startDate, time: startTime })
          setAskingMove(false)
        }}
        onConfirm={(tell) => {
          setTellMovedTo(tell ? { startDate: starting.date, startTime: starting.time } : null)
          setStart(starting)
          setAskingMove(false)
        }}
      />
    </>
  )
}
