import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  CalendarIcon,
  Loader2Icon,
  MapPinIcon,
  PlusIcon,
  RotateCcwIcon,
  SettingsIcon,
  Trash2Icon,
} from "lucide-react"

import { FeaturedPlansPopover } from "@/components/directory/featured-plans-popover"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { ShareButtons } from "@/components/posts/public/post-share"
import { CharacterCount } from "@/components/shared/character-count"
import { ImageUpload } from "@/components/shared/image-upload"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { focusRing } from "@/lib/layout/focus-ring"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { DatePicker } from "@/components/ui/date-picker"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { OwnedListing } from "@/lib/api/directory/claims"
import {
  loadEventFeaturedPurchase,
  startEventFeaturedCheckout,
} from "@/lib/api/directory/featured"
import {
  changeMyListingEvent,
  getEventSubmissionErrorMessage,
  loadMyEventPeople,
  sendEventForMyListing,
  withdrawMyListingEvent,
  type OwnerEvent,
  type OwnerEvents,
} from "@/lib/api/events/submissions"
import {
  EVENT_SUBMISSION_MAX_LENGTH,
  emptyEventSubmission,
  eventSubmissionProblems,
  submissionWhen,
} from "@/lib/events/event-submission-fields"
import { eventRowText } from "@/lib/events/event-time"
import { peopleNotTold } from "@/lib/events/people-on-the-list"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * An owner's events at their own listing, on the business dashboard: the ones they have
 * sent, each with where it stands, and "Add event".
 *
 * Nothing here publishes anything. Every event goes to the site's admin, and
 * approving it puts it on the Events page. The place is the listing and
 * cannot be changed, so the window says where it is instead of asking.
 *
 * A published event that has not been and gone has a Feature button while the
 * site has an event plan on sale, which pays to put it at the top of the
 * Events page until it ends.
 *
 * Each event the owner sent can be changed or withdrawn (task events/37,
 * Part 3), one that was not approved has Fix (polish/21, Part 3), and a
 * published one taking sign-ups lists who is coming, names and emails
 * (Part 7).
 */
export function OwnerEventsCard({
  listing,
  owner,
  fix,
  featuredOnSale,
}: {
  listing: OwnedListing
  owner: OwnerEvents
  /** The event whose window opens with the page, from Needs you. */
  fix?: string
  /** The site sells featured events, so there is something behind Feature. */
  featuredOnSale: boolean
}) {
  const router = useRouter()
  /** The event the window is open on and what for, "new" for a new one, or null while closed. */
  const [opened, setOpened] = React.useState<OpenedEvent | "new" | null>(() => {
    const event = owner.events[listing.listingId]?.find((each) => each.id === fix)
    return event ? { event, again: false } : null
  })
  // Held through each window's closing fade, so its words stay.
  const lastOpened = useLastValue(opened)
  const [withdrawing, setWithdrawing] = React.useState<{ event: OwnerEvent; people: string | null } | null>(null)
  const lastWithdrawing = useLastValue(withdrawing)
  const [run, busy] = useAsyncAction(getEventSubmissionErrorMessage)
  const events = owner.events[listing.listingId] ?? []
  const site = owner.sites[listing.siteId]
  const eventsOn = site?.eventsOn ?? false

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarIcon
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <CardTitle>Events at {listing.title}</CardTitle>
          </div>
          {eventsOn ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpened("new")}
            >
              <PlusIcon />
              Add event
            </Button>
          ) : null}
        </div>
        <CardDescription>
          {eventsOn
            ? `Each event goes to ${listing.siteName}'s admin. Once it is approved, it is on the Events page.`
            : `${listing.siteName} has its Events page switched off, so events cannot be added here.`}
        </CardDescription>
      </CardHeader>
      {events.length || eventsOn ? (
        <CardContent>
          {events.length ? (
            <ul className="-mx-4 divide-y border-t">
              {events.map((event) => (
                <OwnerEventRow
                  key={event.id}
                  event={event}
                  siteUrl={listing.siteUrl}
                  // An event that is over has nothing to feature.
                  canFeature={
                    eventsOn &&
                    !event.ended &&
                    event.eventId !== null &&
                    event.startDate >= (site?.today ?? "") &&
                    (event.featured || featuredOnSale)
                  }
                  canChange={eventsOn}
                  canWithdraw={
                    event.status === "pending" ||
                    (event.status === "approved" && !event.withdrawn)
                  }
                  onChange={() => setOpened({ event, again: false })}
                  onAgain={() => setOpened({ event, again: true })}
                  onWithdraw={() =>
                    void run(async () =>
                      setWithdrawing({
                        event,
                        // Read now, not for every event: a waiting one has no page to sign up on.
                        people: event.status === "approved" ? peopleNotTold(await loadMyEventPeople(event.id)) : null,
                      })
                    )
                  }
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No events yet. Add one, and it goes to the admin to approve.
            </p>
          )}
        </CardContent>
      ) : null}

      {site ? (
        <OwnerEventDialog
          open={opened !== null}
          listing={listing}
          today={site.today}
          from={lastOpened === "new" ? null : lastOpened}
          onClose={() => setOpened(null)}
        />
      ) : null}

      <ConfirmDialog
        open={withdrawing !== null}
        onOpenChange={(open) => {
          if (!open) setWithdrawing(null)
        }}
        title="Withdraw this event?"
        description={
          lastWithdrawing?.event.status === "pending"
            ? `${lastWithdrawing.event.title} is taken out of the queue, and the admin never sees it.`
            : [
                `${lastWithdrawing?.event.title} comes off the Events page at once. The admin can put it back.`,
                lastWithdrawing?.people,
              ]
                .filter(Boolean)
                .join(" ")
        }
        confirmLabel="Withdraw"
        loading={busy}
        onConfirm={() => {
          if (!withdrawing) return
          void run(async () => {
            const result = await withdrawMyListingEvent(withdrawing.event.id)
            if (!result.withdrawn) throw new Error(result.problem)
            await router.invalidate()
            setWithdrawing(null)
          })
        }}
      />
    </Card>
  )
}

/** What the badge says, and how loudly. Withdrawn wins over a day that has been. */
function badgeOf(event: OwnerEvent): { words: string; variant: "default" | "secondary" | "outline" } {
  if (event.withdrawn) return { words: "Withdrawn", variant: "outline" }
  if (event.status === "approved" && event.ended) return { words: "Ended", variant: "outline" }
  const variant = event.status === "pending" ? "default" : event.status === "approved" ? "secondary" : "outline"
  return { words: STATUS_WORDS[event.status], variant }
}

const STATUS_WORDS: Record<OwnerEvent["status"], string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Not approved",
}

function OwnerEventRow({
  event,
  siteUrl,
  canFeature,
  canChange,
  canWithdraw,
  onChange,
  onAgain,
  onWithdraw,
}: {
  event: OwnerEvent
  siteUrl: string
  canFeature: boolean
  canChange: boolean
  canWithdraw: boolean
  onChange: () => void
  onAgain: () => void
  onWithdraw: () => void
}) {
  const eventId = event.eventId
  const badge = badgeOf(event)
  return (
    <li className="grid grid-cols-1 gap-1 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium">
          {event.title}
        </span>
        <Badge variant={badge.variant}>{badge.words}</Badge>
        {event.changeWaiting ? (
          <Badge variant="outline">Change waiting for approval</Badge>
        ) : null}
        {event.eventSlug ? (
          <a
            href={`${siteUrl}/events/${event.eventSlug}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`See the page for ${event.title}`}
            className={`rounded-sm text-sm underline-offset-4 hover:underline ${focusRing}`}
          >
            See its page
          </a>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {eventRowText(submissionWhen(event))}
        {event.views ? ` · ${viewsLine(event.views)}` : ""}
      </p>
      {event.status === "rejected" && event.reviewNote ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">
          The admin said: {event.reviewNote}
        </p>
      ) : null}
      {event.changeRefused !== null ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">
          Your last change was not made.
          {event.changeRefused ? ` The admin said: ${event.changeRefused}` : ""}
        </p>
      ) : null}
      {event.signUps ? <OwnerWhoIsComing signUps={event.signUps} /> : null}
      {(canFeature && eventId) || canChange || canWithdraw ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {canFeature && eventId ? (
            <FeaturedPlansPopover
              featuredNow={event.featured}
              noun="event"
              of={event.title}
              size="sm"
              load={() => loadEventFeaturedPurchase(eventId)}
              start={(planId) => startEventFeaturedCheckout(eventId, planId)}
            />
          ) : null}
          {canChange && event.ended ? (
            <Button type="button" variant="outline" size="sm" aria-label={`Run ${event.title} again`} onClick={onAgain}>
              <RotateCcwIcon />
              Run again
            </Button>
          ) : null}
          {canChange ? (
            <Button type="button" variant="outline" size="sm" aria-label={`${event.status === "rejected" ? "Fix" : "Change"} ${event.title}`} onClick={onChange}>
              <SettingsIcon />
              {event.status === "rejected" ? "Fix" : "Change"}
            </Button>
          ) : null}
          {canWithdraw ? (
            <Button type="button" variant="ghost" size="sm" aria-label={`Withdraw ${event.title}`} onClick={onWithdraw}>
              <Trash2Icon />
              Withdraw
            </Button>
          ) : null}
        </div>
      ) : null}
      {event.eventSlug && !event.ended ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <ShareButtons title={event.title} url={`${siteUrl}/events/${event.eventSlug}`} />
        </div>
      ) : null}
    </li>
  )
}

/**
 * Who is coming to one of the owner's own events: the count, then each
 * person's name and email, and their answer to the event's question when they
 * gave one (Tyler, 19 Nov 2026: "Count, names and emails"). Read only:
 * taking somebody off stays with the site's admins. A long list opens on its
 * first few names.
 */
const FIRST_COMING = 5

function OwnerWhoIsComing({
  signUps,
}: {
  signUps: NonNullable<OwnerEvent["signUps"]>
}) {
  const coming = signUps.people.length
  const [all, setAll] = React.useState(false)
  const shown = all ? signUps.people : signUps.people.slice(0, FIRST_COMING)
  const count =
    signUps.seats === null
      ? `${coming} signed up`
      : `${coming} of ${signUps.seats} ${signUps.seats === 1 ? "seat" : "seats"} taken`
  return (
    <div className="grid gap-1 pt-1">
      <p className="text-xs font-medium">Who's coming: {count}</p>
      {coming ? (
        <ul className="grid gap-0.5 text-xs text-muted-foreground">
          {shown.map((person) => (
            <li key={person.email} className="min-w-0 break-words">
              {person.name}, {person.email}
              {person.answer ? ` · ${person.answer}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {coming > FIRST_COMING ? (
        <Button type="button" variant="ghost" size="sm" className="-ml-2 w-fit" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${coming}`}
        </Button>
      ) : null}
    </div>
  )
}

/**
 * The two counts under a published event: the last 30 days first, because
 * that is the one that moves, and all time after it. Both count visits to the
 * event's page at its address as it is now. An address that changes leaves the
 * old page's views behind.
 */
function viewsLine(views: NonNullable<OwnerEvent["views"]>): string {
  const recent = views.recent.toLocaleString()
  const all = views.all.toLocaleString()
  return `${recent} ${views.recent === 1 ? "view" : "views"} in 30 days · ${all} all time`
}

type Fields = Pick<
  ReturnType<typeof emptyEventSubmission>,
  "title" | "startDate" | "startTime" | "endTime" | "description"
>

/** From the top of the window down, so the cursor goes to the first wrong one. */
const BOX_ORDER = ["title", "description", "startDate", "startTime", "endTime"] as const satisfies readonly (keyof Fields)[]

const BLANK: Fields = {
  title: "",
  startDate: "",
  startTime: "",
  endTime: "",
  description: "",
}

type OpenedEvent = { event: OwnerEvent; again: boolean }

/** The old event with its day left to pick, which is the one thing that has to change. */
function copyForAnotherDay(event: OwnerEvent): Fields {
  const { title, startTime, endTime, description } = event
  return { title, startDate: "", startTime, endTime: endTime ?? "", description }
}

/**
 * The owner's Add event window. The same boxes and the same check as the
 * Suggest an event page, less the place and the person, which come from the
 * listing and the account.
 */
function OwnerEventDialog({
  open,
  listing,
  today,
  from,
  onClose,
}: {
  open: boolean
  listing: OwnedListing
  today: string
  /** The event being changed or fixed, or the one to run again. Null to add a new one. */
  from: OpenedEvent | null
  onClose: () => void
}) {
  /** Run again is a new event that starts from the old one. */
  const again = from?.again ? from.event : null
  const editing = from && !from.again ? from.event : null
  const router = useRouter()
  const [fields, setFields] = React.useState<Fields>(BLANK)
  const [coverImage, setCoverImage] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  // Blank each time the window opens, so a second event starts clean, or
  // filled in with what was last sent when an event is being changed.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setFields(
        editing
          ? {
              title: editing.title,
              startDate: editing.startDate,
              startTime: editing.startTime,
              endTime: editing.endTime ?? "",
              description: editing.description,
            }
          : again
            ? copyForAnotherDay(again)
            : BLANK
      )
      setCoverImage(from?.event.coverImage ?? "")
      setTried(false)
    }
  }

  // The email comes from the account, so its answer is left out here. The
  // server checks the same boxes, and the listing too.
  const { submitterEmail: _fromAccount, ...problems } = eventSubmissionProblems(
    { ...emptyEventSubmission(), ...fields },
    today
  )
  const problemFor = (field: keyof Fields) =>
    tried ? (problems[field] ?? null) : null
  const set = (field: keyof Fields, value: string) =>
    setFields((was) => ({ ...was, [field]: value }))
  const dirty = editing
    ? fields.title !== editing.title ||
      fields.startDate !== editing.startDate ||
      fields.startTime !== editing.startTime ||
      fields.endTime !== (editing.endTime ?? "") ||
      fields.description !== editing.description ||
      coverImage !== editing.coverImage
    : again
      ? JSON.stringify(fields) !== JSON.stringify(copyForAnotherDay(again)) || coverImage !== again.coverImage
      : Object.values(fields).some((value) => value.trim()) || Boolean(coverImage)

  async function send() {
    dismissErrorToast()
    setTried(true)
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = BOX_ORDER.find((field) => problems[field])
    if (first) {
      document.getElementById(`owner-event-${first}`)?.focus()
      return
    }
    setBusy(true)
    try {
      const result = editing
        ? await changeMyListingEvent({ id: editing.id, ...fields, coverImage })
        : await sendEventForMyListing({
            claimId: listing.claimId,
            ...fields,
            coverImage,
          })
      if (!result.sent) {
        showErrorToast(result.problem)
        return
      }
      // Read again before the window closes, so the new row is there when
      // it does.
      await router.invalidate()
      onClose()
    } catch (error) {
      showErrorToast(getEventSubmissionErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? (
                <WrappedTitle>{`${editing.status === "rejected" ? "Fix" : "Change"} ${editing.title}`}</WrappedTitle>
              ) : again ? (
                <WrappedTitle>{`Run ${again.title} again`}</WrappedTitle>
              ) : (
                "Add an event"
              )}
            </DialogTitle>
            <DialogDescription>
              {editing?.status === "approved"
                ? `The change goes to ${listing.siteName}'s admin. The event stays as it is until the change is approved.`
                : `It goes to ${listing.siteName}'s admin, and is on the Events page once it is approved.`}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>The event</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <OwnerField
                  name="title"
                  label="Name of the event"
                  value={fields.title}
                  problem={problemFor("title")}
                  disabled={busy}
                  onChange={(value) => set("title", value)}
                />
                <OwnerField
                  name="description"
                  label="Description (optional)"
                  multiline
                  value={fields.description}
                  problem={problemFor("description")}
                  disabled={busy}
                  onChange={(value) => set("description", value)}
                />
                <ImageUpload
                  label="Photo (optional)"
                  aspect="square"
                  fit="cover"
                  className="max-w-24"
                  value={coverImage}
                  disabled={busy}
                  onChange={(url) => setCoverImage(url)}
                />
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader>
                <CardTitle>When and where</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-2">
                  <FieldLabel htmlFor="owner-event-startDate">Day</FieldLabel>
                  <DatePicker
                    id="owner-event-startDate"
                    value={dayForPicker(fields.startDate)}
                    placeholder="Pick a day"
                    disabled={busy}
                    aria-invalid={Boolean(problemFor("startDate"))}
                    onChange={(date) => set("startDate", dayFromPicker(date))}
                  />
                  <FieldProblem
                    id="owner-event-startDate"
                    problem={problemFor("startDate")}
                  />
                </div>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <OwnerField
                    name="startTime"
                    label="Starts"
                    type="time"
                    className="sm:flex-1"
                    value={fields.startTime}
                    problem={problemFor("startTime")}
                    disabled={busy}
                    onChange={(value) => set("startTime", value)}
                  />
                  <OwnerField
                    name="endTime"
                    label="Ends (optional)"
                    type="time"
                    className="sm:flex-1"
                    hint="Past midnight? Put the time it ends, and it counts as the next day."
                    value={fields.endTime}
                    problem={problemFor("endTime")}
                    disabled={busy}
                    onChange={(value) => set("endTime", value)}
                  />
                </div>
                <div className="grid gap-1">
                  <span className="text-sm font-medium">Place</span>
                  {/* Wraps rather than truncating: one long line in a grid
                      widens the whole column, and every box beside it. */}
                  <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                    <MapPinIcon
                      className="mt-0.5 size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {listing.title}. Your events are always at your listing.
                    </span>
                  </p>
                </div>
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => void send()}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              {editing?.status === "approved"
                ? "Send the change"
                : editing?.status === "pending"
                  ? "Save changes"
                  : "Send for approval"}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

function OwnerField({
  name,
  label,
  hint,
  value,
  problem,
  disabled,
  multiline,
  type = "text",
  className,
  onChange,
}: {
  name: keyof Fields
  label: string
  hint?: string
  value: string
  problem: string | null
  disabled: boolean
  multiline?: boolean
  type?: "text" | "time"
  className?: string
  onChange: (value: string) => void
}) {
  const id = `owner-event-${name}`
  const max = EVENT_SUBMISSION_MAX_LENGTH[name]
  const shared = {
    id,
    value,
    disabled,
    maxLength: max,
    "aria-invalid": problem ? true : undefined,
    "aria-describedby": problem ? `${id}-problem` : undefined,
  }
  return (
    <div className={`grid gap-2 ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id} hint={hint}>
          {label}
        </FieldLabel>
        {type === "time" ? null : <CharacterCount value={value} max={max} />}
      </div>
      {multiline ? (
        <Textarea
          rows={1}
          {...shared}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          type={type}
          {...shared}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <FieldProblem id={id} problem={problem} />
    </div>
  )
}

function FieldProblem({ id, problem }: { id: string; problem: string | null }) {
  return problem ? (
    <p id={`${id}-problem`} className="text-xs text-destructive">
      {problem}
    </p>
  ) : null
}
