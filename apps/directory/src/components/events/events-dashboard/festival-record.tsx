import * as React from "react"
import {
  AlignLeftIcon,
  CalendarDaysIcon,
  CalendarIcon,
  FileTextIcon,
  ImageIcon,
  SparklesIcon,
  TentIcon,
  TypeIcon,
} from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ADDRESS_WHY, AddressPartRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import {
  AutoSaveWords,
  PickGroup,
  RecordMenu,
  useAutoSave,
  useOpenInMenu,
} from "@/components/directory/listings-dashboard/section-parts"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
} from "@/components/directory/property-rows"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { FestivalEvents } from "@/components/events/events-dashboard/festival-events"
import { CharacterCount } from "@/components/shared/character-count"
import { ImageUpload } from "@/components/shared/image-upload"
import { PickMenuRow } from "@/components/shared/notes/pick-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { Button } from "@/components/ui/button"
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
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import {
  getFestivalErrorMessage,
  loadFestivalForEdit,
  saveFestival,
  type FestivalEvent,
  type FestivalForEdit,
} from "@/lib/api/events/festivals"
import { eventsSectionSearch } from "@/lib/events/events-dashboard-search"
import {
  FESTIVAL_STATUS_LABELS,
  FESTIVAL_STATUSES,
  festivalDatesText,
  festivalEventsText,
  festivalLeavesOut,
  festivalPublishProblem,
  festivalShownText,
  MAX_FESTIVAL_BODY,
  MAX_FESTIVAL_SUMMARY,
  MAX_FESTIVAL_TITLE,
  type FestivalStatus,
} from "@/lib/events/festivals"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * One festival on the right of the Events dashboard (task events/38, Part 1),
 * in the shell's record frame, its fields as lines the way an open job's are.
 * It saves itself 700ms after the last change. Its events save as they are
 * added or taken out, and its dates are read from them.
 */
export function FestivalRecord({
  festivalId,
  title,
  read: readFestival,
  actions,
  busy,
  onSaved,
}: {
  festivalId: string
  /** The row's name, for the header while the record is read. */
  title: string
  /** The row's own read, which a hover may have started already. */
  read: (id: string) => Promise<FestivalForEdit | null>
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => void
}) {
  // Wrapped, so a festival that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readFestival(festivalId).then((record) => ({ record })), getFestivalErrorMessage, {
    keys: [festivalId],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<TentIcon aria-hidden />}
        title={title}
        hideLabel="Hide the festival"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That festival no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the festival…" />
          )
        }
      />
    )
  }
  return <FestivalForm key={festivalId} record={record} actions={actions} busy={busy} onSaved={onSaved} />
}

/** "Jul 3 to 5", from the events its page shows, or null while there are none. */
function datesOf(shown: FestivalEvent[], today: string): string | null {
  if (!shown.length) return null
  const startDate = shown.map((event) => event.startDate).reduce((a, b) => (a < b ? a : b))
  const endDate = shown.map((event) => event.endDate ?? event.startDate).reduce((a, b) => (a > b ? a : b))
  return festivalDatesText({ startDate, endDate }, today)
}

function FestivalForm({
  record,
  actions,
  busy,
  onSaved,
}: {
  record: FestivalForEdit
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => void
}) {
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
  const [titleOpen, setTitleOpen] = React.useState(false)
  const [writing, setWriting] = React.useState(false)
  /** Publish was refused for want of an event, so their card is open. */
  const [askEvent, setAskEvent] = React.useState(false)
  const ready = title.trim().length > 0

  const auto = useAutoSave({
    value: { title, summary, body, coverImage, status, featured },
    ready,
    message: getFestivalErrorMessage,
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
  const { menu, openBox } = useOpenInMenu()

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

  return (
    <>
      <RecordFrame
        avatar={coverImage ? <img src={coverImage} alt="" className="size-6 rounded-md object-cover" /> : <TentIcon aria-hidden />}
        title={title.trim() || "Untitled festival"}
        line={`${FESTIVAL_STATUS_LABELS[status]} · /festivals/${address.address}`}
        hideLabel="Hide the festival"
        actions={
          <>
            <RecordPreviewLink word="festival" path={`/festivals/${address.address}`} published={status === "published"} />
            <RecordMenu
              label="Festival menu"
              menu={menu}
              groups={
                <PickGroup title="Festival">
                  <AddressPartRow
                    part={address}
                    title={title}
                    hint="The part after /festivals/ in the festival's address. Changing it changes the address. Old links forward to the new one."
                  />
                  <PickMenuRow
                    label="Status"
                    value={FESTIVAL_STATUS_LABELS[status]}
                    options={FESTIVAL_STATUSES.map((each) => ({ value: each, label: FESTIVAL_STATUS_LABELS[each] }))}
                    selected={status}
                    onPick={(value) => (value === "published" ? publish() : setStatus("draft"))}
                  />
                </PickGroup>
              }
              actions={actions.map((action) => ({ ...action, disabled: busy }))}
            />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            <PropertyRows>
              <PropertyBoxRow
                icon={<TypeIcon />}
                label="Title"
                value={title.trim() ? <PropertyText>{title.trim()}</PropertyText> : "Missing"}
                tone={ready ? "plain" : "wrong"}
                open={titleOpen}
                onOpenChange={setTitleOpen}
              >
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="festival-title">Title</FieldLabel>
                    <CharacterCount value={title} max={MAX_FESTIVAL_TITLE} />
                  </div>
                  <Input
                    id="festival-title"
                    value={title}
                    maxLength={MAX_FESTIVAL_TITLE}
                    aria-invalid={!ready}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </div>
              </PropertyBoxRow>
              <PropertyFact
                icon={<CalendarDaysIcon />}
                label="Dates"
                value={dates ?? "Come from its events"}
                tone={dates ? "plain" : "empty"}
              />
              <PropertyBoxRow
                icon={<AlignLeftIcon />}
                label="Summary"
                value={summary.trim() ? <PropertyText>{summary.trim()}</PropertyText> : "None"}
                tone={summary.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="festival-summary" hint="Shown on its card and under its title.">
                      Summary
                    </FieldLabel>
                    <CharacterCount value={summary} max={MAX_FESTIVAL_SUMMARY} />
                  </div>
                  <Textarea
                    id="festival-summary"
                    className="min-h-20"
                    maxLength={MAX_FESTIVAL_SUMMARY}
                    value={summary}
                    onChange={(event) => setSummary(event.target.value)}
                  />
                </div>
              </PropertyBoxRow>
              <PropertyButton
                icon={<FileTextIcon />}
                label="Write-up"
                value={body.trim() ? <PropertyText>{body.trim()}</PropertyText> : "None"}
                tone={body.trim() ? "plain" : "empty"}
                aria-haspopup="dialog"
                open={writing}
                onClick={() => setWriting(true)}
              />
              <PropertyBoxRow
                icon={<ImageIcon />}
                label="Cover image"
                value={coverImage ? <img src={coverImage} alt="" className="size-6 rounded-md object-cover" /> : "None"}
                tone={coverImage ? "plain" : "empty"}
              >
                <ImageUpload
                  label="Cover image"
                  hint="Shown at the top of the festival's page, on its card, and when it is shared."
                  value={coverImage}
                  aspect="square"
                  fit="cover"
                  className="max-w-24"
                  onChange={(url) => setCoverImage(url)}
                />
              </PropertyBoxRow>
              <PropertyMenuRow
                icon={<SparklesIcon />}
                label="Featured"
                value={featured ? "Yes" : "No"}
                options={[
                  { value: "no", label: "No" },
                  { value: "yes", label: "Yes, at the top of the Events page until it is over" },
                ]}
                selected={featured ? "yes" : "no"}
                onPick={(next) => setFeatured(next === "yes")}
              />
            </PropertyRows>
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
        footer={
          <>
            <FooterState>
              <AutoSaveWords
                state={address.saving ? "saving" : auto.state}
                ready={ready && !address.problem}
                why={ready ? ADDRESS_WHY : "Give it a title to save"}
                onFix={() => (ready ? openBox({ row: `${address.id}-row`, box: address.id }) : setTitleOpen(true))}
              />
              <span className="text-muted-foreground">· {festivalEventsText(shown.length)}</span>
            </FooterState>
            {status === "published" ? (
              <Button type="button" variant="outline" onClick={() => setStatus("draft")}>
                Unpublish
              </Button>
            ) : (
              <Button type="button" onClick={publish}>
                Publish
              </Button>
            )}
          </>
        }
      />
      <Dialog open={writing} onOpenChange={setWriting}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>
              <WrappedTitle>{title.trim() || "Untitled festival"}</WrappedTitle>
            </DialogTitle>
            <DialogDescription>It saves itself as you type.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="festival-write-up" hint="An empty line starts a new paragraph.">
                  Write-up
                </FieldLabel>
                <CharacterCount value={body} max={MAX_FESTIVAL_BODY} />
              </div>
              <Textarea
                id="festival-write-up"
                // The box grows with its words, so a floor keeps an empty one a place to write.
                className="min-h-72"
                maxLength={MAX_FESTIVAL_BODY}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={() => setWriting(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
