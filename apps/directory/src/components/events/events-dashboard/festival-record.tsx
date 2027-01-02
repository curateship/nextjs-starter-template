import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CalendarDaysIcon, CalendarIcon, CircleDotIcon, FileTextIcon, StarIcon, TentIcon, TextIcon } from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { FestivalEvents } from "@/components/events/events-dashboard/festival-events"
import { CharacterCount } from "@/components/shared/character-count"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyBoxRow, PropertyFact, PropertyMenuRow, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import {
  type FestivalEvent,
  type FestivalForEdit,
  type FestivalSummary,
  getFestivalErrorMessage,
  loadFestivalForEdit,
  saveFestival,
} from "@/lib/api/events/festivals"
import { eventsSectionSearch } from "@/lib/events/events-dashboard-search"
import {
  FESTIVAL_STATUS_LABELS,
  festivalDatesText,
  festivalEventsText,
  festivalLeavesOut,
  festivalPublishProblem,
  festivalShownText,
  type FestivalStatus,
  MAX_FESTIVAL_BODY,
  MAX_FESTIVAL_SUMMARY,
  MAX_FESTIVAL_TITLE,
} from "@/lib/events/festivals"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/** What the actions need to know of a festival. */
export type ActionFestival = Pick<FestivalSummary, "id" | "title" | "slug" | "status" | "events">

type FestivalRecordProps = {
  work: RecordWork
  /** What can be done to any festival, the same from its row. */
  actionsOf: (festival: ActionFestival) => RecordAction[]
  onSaved: () => void
}

/**
 * One festival on the right of the Events dashboard (task events/38, Part 1).
 * It saves itself 700ms after the last change. Its events save as they are
 * added or taken out, and its dates are read from them.
 */
export function FestivalRecord({
  festivalId,
  title,
  read: readFestival,
  onGone,
  ...rest
}: FestivalRecordProps & {
  festivalId: string
  /** The row's name, for the header while the record is read. */
  title: string
  /** The row's own read, which a hover may have started already. */
  read: (id: string) => Promise<FestivalForEdit | null>
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so a festival that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readFestival(festivalId).then((record) => ({ record, version })), getFestivalErrorMessage, {
    keys: [festivalId, version],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<TentIcon aria-hidden />}
        title={title}
        noun="festival"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <FestivalForm key={`${festivalId}-${read.data!.version}`} record={record} {...rest} />
}

/** "Jul 3 to 5", from the events its page shows, or null while there are none. */
function datesOf(shown: FestivalEvent[], today: string): string | null {
  if (!shown.length) return null
  const startDate = shown.map((event) => event.startDate).reduce((a, b) => (a < b ? a : b))
  const endDate = shown.map((event) => event.endDate ?? event.startDate).reduce((a, b) => (a > b ? a : b))
  return festivalDatesText({ startDate, endDate }, today)
}

function FestivalForm({ record, work, actionsOf, onSaved }: FestivalRecordProps & { record: FestivalForEdit }) {
  const festival = record.festival
  const navigate = useNavigate()
  const [title, setTitle] = React.useState(festival.title)
  const [summary, setSummary] = React.useState(festival.summary)
  const [body, setBody] = React.useState(festival.body)
  const [coverImage, setCoverImage] = React.useState(festival.coverImage)
  const [status, setStatus] = React.useState<FestivalStatus>(festival.status)
  const [featured, setFeatured] = React.useState(festival.featured)
  /** Its events and the site's today, read again after each one joins or leaves. */
  const [held, setHeld] = React.useState({ events: record.events, today: record.today })
  const [openRow, setOpenRow] = React.useState<"title" | "page-address" | null>(null)
  const rowState = (row: NonNullable<typeof openRow>) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  /** Publish was refused for want of an event, so their card is open. */
  const [askEvent, setAskEvent] = React.useState(false)
  const ready = title.trim().length > 0

  const auto = useFormAutoSave({
    value: { title, summary, body, coverImage, status, featured },
    ready,
    describeError: getFestivalErrorMessage,
    save: async (next) => {
      try {
        await saveFestival({ id: festival.id, ...next })
      } catch (error) {
        // The server found nothing to show: the last event was taken down
        // since this opened. Everything else typed still saves, as a draft.
        const problem = getFestivalErrorMessage(error)
        if (problem !== festivalPublishProblem(0)) throw error
        await saveFestival({ id: festival.id, ...next, status: "draft" })
        setStatus("draft")
        setAskEvent(true)
        showErrorToast(problem)
      }
      onSaved()
    },
  })
  const address = useAddressPart({
    id: "festival-slug",
    saved: festival.slug,
    save: async (slug) => {
      const saved = await saveFestival({ id: festival.id, slug })
      onSaved()
      return saved.slug
    },
    message: getFestivalErrorMessage,
  })
  useOpenForm(work.openForm, festival.id, auto.flush)

  const shown = held.events.filter((event) => !festivalLeavesOut(event))
  const dates = datesOf(shown, held.today)
  const publish = () => {
    const problem = status === "draft" ? festivalPublishProblem(shown.length) : null
    setAskEvent(Boolean(problem))
    if (problem) showErrorToast(problem)
    else setStatus("published")
  }
  const readEvents = async () => {
    const fresh = await loadFestivalForEdit(festival.id)
    if (fresh) setHeld({ events: fresh.events, today: fresh.today })
    onSaved()
  }
  /** The Events row, on the tab that lists it. */
  const openEvent = (event: FestivalEvent) => {
    const over = (event.endDate ?? event.startDate) < held.today
    const tab = event.status === "draft" ? "draft" : over ? "past" : undefined
    void navigate({ to: "/admin/events", search: eventsSectionSearch("events", { tab, open: event.id }) })
  }

  const name = title.trim() || "Untitled festival"
  const published = status === "published"
  const actions = actionsOf({ id: festival.id, title: name, slug: address.address, status, events: held.events.length }).map((action) =>
    // Saved with the rest of the form. Here a refusal opens the events it needs.
    action.tick === "publish" ? { ...action, act: published ? () => setStatus("draft") : publish } : action
  )

  return (
      <RecordFrame
        avatar={coverImage ? <img src={coverImage} alt="" className="size-6 rounded-md object-cover" /> : <TentIcon aria-hidden />}
        title={name}
        line={`${FESTIVAL_STATUS_LABELS[status]} · ${dates ?? festivalEventsText(shown.length)}`}
        onRename={async (next) => setTitle(next.slice(0, MAX_FESTIVAL_TITLE))}
        hideLabel="Hide the festival"
        status={{ label: FESTIVAL_STATUS_LABELS[status], dot: STATUS_DOT[published ? "live" : "quiet"] }}
        body={
          <>
            <RecordDetails
              storageId="festival-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  openWhen: openRow === "title",
                  lines: (
              <PropertyRows>
                <PropertyTextRow
                  {...rowState("title")}
                  icon={<TentIcon />}
                  label="Name"
                  value={title}
                  shown={ready ? undefined : "Missing"}
                  tone={ready ? "plain" : "wrong"}
                  maxLength={MAX_FESTIVAL_TITLE}
                  counted
                  onType={setTitle}
                />
                <PropertyFact icon={<CircleDotIcon />} label="Status" value={FESTIVAL_STATUS_LABELS[status]} />
                <PropertyFact
                  icon={<CalendarDaysIcon />}
                  label="Dates"
                  value={dates ?? "None"}
                  tone={dates ? "plain" : "empty"}
                  tip="They come from its events, the ones a visitor can see."
                />
                <PropertyMenuRow
                  icon={<StarIcon />}
                  label="Featured"
                  value={featured ? "Featured" : "Not featured"}
                  tone={featured ? "plain" : "empty"}
                  tip="A featured festival is at the top of the Events page until it is over."
                  options={[
                    { value: "yes", label: "Featured" },
                    { value: "no", label: "Not featured" },
                  ]}
                  selected={featured ? "yes" : "no"}
                  onPick={(next) => setFeatured(next === "yes")}
                />
                <PropertySaveRow
                  state={address.saving ? "saving" : auto.state}
                  stopped={
                    !ready
                      ? { words: "Give it a title to save", fix: () => setOpenRow("title") }
                      : address.problem
                        ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
                        : null
                  }
                />
                <ListingPhotosRow name="Cover photo" main="cover photo" featuredImage={coverImage} gallery={[]} max={0} onFeaturedImage={setCoverImage} onGallery={() => undefined} />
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
                icon={<TextIcon />}
                label="Summary"
                value={summary}
                tip="Shown on its card and under its title."
                multiline
                maxLength={MAX_FESTIVAL_SUMMARY}
                counted
                onType={setSummary}
              />
              <PropertyBoxRow
                icon={<FileTextIcon />}
                label="Description"
                value={body.trim().slice(0, 200) || "None"}
                tone={body.trim() ? "plain" : "empty"}
                wide="writing"
              >
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="festival-description" hint="An empty line starts a new paragraph.">
                      Description
                    </FieldLabel>
                    <CharacterCount value={body} max={MAX_FESTIVAL_BODY} />
                  </div>
                  <Textarea
                    id="festival-description"
                    autoFocus
                    // The box grows with its words, so a floor keeps an empty one a place to write.
                    className="min-h-72"
                    maxLength={MAX_FESTIVAL_BODY}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                  />
                </div>
              </PropertyBoxRow>
              <PageAddressRow
                {...rowState("page-address")}
                part={address}
                title={title}
                hint="The part after /festivals/ in the festival's address. Changing it changes the address. Old links forward to the new one."
              />
              </PropertyRows>
                  ),
                },
              ]}
            />
            <PanelCard
              storageId="festival-events"
              icon={<CalendarIcon />}
              title="Events"
              meta={held.events.length ? festivalShownText(shown.length, held.events.length) : undefined}
              openWhen={askEvent}
            >
              <FestivalEvents festivalId={festival.id} events={held.events} onChanged={readEvents} onOpenEvent={openEvent} />
            </PanelCard>
          </>
        }
        footer={<RecordFooter kind="festival" defaults={["publish", "page"]} label="More for this festival" actions={actions} />}
      />
  )
}
