import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import {
  Loader2Icon,
} from "lucide-react"

import { CharacterCount } from "@/components/shared/character-count"
import {
  DirectorySuggestionList,
  useDirectorySuggestions,
  type DirectorySuggestionBox,
} from "@/components/directory/public/directory-suggestions"
import { FieldProblem } from "@/components/directory/public/field-problem"
import { PhotoFileField } from "@/components/directory/public/photo-file-field"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  useEventSubmission,
  type EventSubmissionBox,
} from "@/components/events/public/use-event-submission"
import { OtherEmailNote } from "@/components/my-dashboard/other-email-note"
import {
  EVENT_SUBMISSION_TRAP,
  type EventSubmissionForm as FormInfo,
} from "@/lib/api/events/submissions"
import {
  EVENT_PHOTO_TYPES,
  EVENT_SUBMISSION_MAX_LENGTH,
  eventPhotoProblem,
  type EventSubmissionField,
} from "@/lib/events/event-submission-fields"

/**
 * The boxes themselves, in three cards: the event, when and where, and about
 * you. `size` is "sm" inside a window, where the cards sit on a narrower
 * surface, and the default on the page.
 *
 * The photo box is this form's own and not the shared image upload. That one
 * files a picture in the Media library the moment it is picked, which needs
 * an account, and nobody filling this in has one. So the picture stays in the
 * browser until Send, and goes with the answers.
 */
export function EventSubmissionFields({
  box,
  form,
  size = "default",
  showIntro = true,
}: {
  box: EventSubmissionBox
  form: FormInfo
  size?: "default" | "sm"
  /** False where the window around the boxes already says who reads them. */
  showIntro?: boolean
}) {
  const { field, day } = box
  return (
    <>
      {/* A box no person sees or reaches. A bot fills every box it finds, and
          the server throws away anything that arrives with this one filled. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden"
      >
        <label htmlFor="suggest-trap">Leave this empty</label>
        <input
          id="suggest-trap"
          name={EVENT_SUBMISSION_TRAP}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={box.trap}
          onChange={(event) => box.setTrap(event.target.value)}
        />
      </div>

      <Card size={size}>
        <CardHeader>
          <CardTitle>The event</CardTitle>
          {showIntro ? (
            <CardDescription>
              Somebody reads every suggestion before it appears on{" "}
              {form.siteName}.
            </CardDescription>
          ) : null}
        </CardHeader>
        <CardContent className="grid gap-4">
          <TextField label="Name of the event" {...field("title")} />
          <TextField
            label="Description (optional)"
            multiline
            {...field("description")}
          />
          {form.photosAllowed ? (
            <PhotoFileField
              id="suggest-photo"
              hint="A JPG, PNG or WebP picture up to 5 MB, like the poster or a photo from last time."
              types={EVENT_PHOTO_TYPES}
              check={eventPhotoProblem}
              photo={box.photo}
              disabled={box.sending}
              onChange={box.setPhoto}
            />
          ) : null}
        </CardContent>
      </Card>

      <Card size={size}>
        <CardHeader>
          <CardTitle>When and where</CardTitle>
          <CardDescription>All times are {form.zone}.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="relative grid gap-2 sm:flex-1">
              <FieldLabel htmlFor="suggest-startDate">Day</FieldLabel>
              <DatePicker
                id="suggest-startDate"
                value={day.value}
                disabled={day.disabled}
                placeholder="Pick a day"
                aria-invalid={day.problem ? true : undefined}
                onChange={day.onChange}
              />
              <FieldProblem id="suggest-startDate" problem={day.problem} />
            </div>
            <TextField
              label="Starts"
              type="time"
              className="sm:flex-1"
              {...field("startTime")}
            />
            <TextField
              label="Ends (optional)"
              type="time"
              className="sm:flex-1"
              hint="Past midnight? Put the time it ends, and it counts as the next day."
              {...field("endTime")}
            />
          </div>
          <PlaceFields box={box} listingsOpen={form.listingsOpen} />
        </CardContent>
      </Card>

      <Card size={size}>
        <CardHeader>
          <CardTitle>About you</CardTitle>
          <CardDescription>
            Only the people who run {form.siteName} see this.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <TextField label="Your name (optional)" autoComplete="name" {...field("submitterName")} />
          <TextField
            label="Your email"
            type="email"
            autoComplete="email"
            hint="We email you once, when your suggestion has been looked at."
            {...field("submitterEmail")}
          />
          <OtherEmailNote who={box.me} email={box.values.submitterEmail} />
        </CardContent>
      </Card>
    </>
  )
}

/**
 * The Suggest an event page's form: the boxes above, with the thank-you and
 * the Send row the page needs around them. The Events page draws the same
 * boxes in a window instead, through `SuggestEventButton`.
 */
export function EventSubmissionForm({ form }: { form: FormInfo }) {
  const box = useEventSubmission(form)
  const { values, photo, dirty, sending, sent, startAgain } = box
  const [leaving, setLeaving] = React.useState(false)
  const navigate = useNavigate()
  const leave = () => void navigate({ to: "/events" })

  if (sent) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Thank you</CardTitle>
          <CardDescription>
            {values.title.trim()} went to {form.siteName}. Somebody reads every
            suggestion, and you will get an email at{" "}
            {values.submitterEmail.trim()} once it has been looked at.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={startAgain}>
            Suggest another event
          </Button>
          <Button asChild variant="ghost">
            <Link to="/events">Back to events</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <form
      className="relative grid gap-2 md:gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void box.send()
      }}
    >
      <EventSubmissionFields box={box} form={form} />

      <div className="flex items-center gap-2">
        {/* Stays enabled while empty: the boxes say what is missing when it
            is pressed, which a greyed-out button never does. */}
        <Button type="submit" disabled={sending}>
          {sending ? <Loader2Icon className="animate-spin" /> : null}
          Send suggestion
        </Button>
        <Button type="button" variant="ghost" disabled={sending} onClick={() => (dirty ? setLeaving(true) : leave())}>
          Cancel
        </Button>
      </div>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave this form?"
        description={photo ? "What you typed and the photo you picked are not kept." : "What you typed is not kept."}
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={leave}
      />
    </form>
  )
}

function TextField({
  name,
  label,
  hint,
  value,
  problem,
  disabled,
  multiline,
  type = "text",
  autoComplete,
  className,
  onBlur,
  onChange,
  suggestions,
}: {
  name: EventSubmissionField
  label: string
  hint?: string
  value: string
  problem: string | null
  disabled: boolean
  multiline?: boolean
  type?: "text" | "email" | "time"
  /** What a phone may offer to fill in from the visitor's own details. */
  autoComplete?: string
  className?: string
  onBlur: () => void
  onChange: (value: string) => void
  /** A list of this site's listings to pick from, hanging under the box. */
  suggestions?: DirectorySuggestionBox
}) {
  const id = `suggest-${name}`
  const max = EVENT_SUBMISSION_MAX_LENGTH[name]
  const shared = {
    id,
    value,
    disabled,
    maxLength: max,
    "aria-invalid": problem ? true : undefined,
    "aria-describedby": problem ? `${id}-problem` : undefined,
    onBlur,
  }
  return (
    <div className={`relative grid gap-2 ${className ?? ""}`}>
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
          autoComplete={autoComplete}
          {...shared}
          {...suggestions?.inputProps}
          onBlur={(event) => {
            onBlur()
            suggestions?.inputProps.onBlur(event)
          }}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <FieldProblem id={id} problem={problem} />
      {suggestions ? (
        <DirectorySuggestionList box={suggestions} label="Places on this site" />
      ) : null}
    </div>
  )
}

/**
 * The place and its street address (task events/37, Part 13). While the
 * directory is open to everyone, typing in the place box offers the site's
 * own listings under it, from the same lookup the directory's search box
 * uses. Picking one makes the event's place that listing: the street address
 * box goes, because the listing has one, and the approved event links to the
 * listing's page and uses its pin. Typing a place that is not in the
 * directory still works, and "Type a place instead" lets go of a pick.
 */
function PlaceFields({
  box,
  listingsOpen,
}: {
  box: EventSubmissionBox
  listingsOpen: boolean
}) {
  const place = box.field("placeName")
  const picked = box.values.placeListing
  // The site search's own list, keeping listings only: arrow keys, Enter and
  // Escape work the same as in the search box, and the list hangs over the
  // form instead of pushing it down. It was a list of buttons of its own
  // until 24 Nov 2026, with none of that.
  const suggestions = useDirectorySuggestions({
    text: place.value,
    kinds: ["listing"],
    enabled: listingsOpen && !picked,
    onPick: (listing) => {
      place.onChange(listing.title)
      box.field("placeListing").onChange(listing.slug)
      box.field("placeAddress").onChange("")
    },
  })

  return (
    <>
      <div className="grid gap-2">
        <TextField
          label="Place (optional)"
          hint={
            listingsOpen
              ? "Start typing to pick the place from this site's listings, or type any place."
              : undefined
          }
          {...place}
          disabled={place.disabled || Boolean(picked)}
          suggestions={suggestions}
        />
        {picked ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Picked from this site's listings, so its address and map come
              with it.
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={place.disabled}
              onClick={() => box.field("placeListing").onChange("")}
            >
              Type a place instead
            </Button>
          </div>
        ) : null}
      </div>
      {picked ? null : (
        <TextField
          label="Street address (optional)"
          {...box.field("placeAddress")}
        />
      )}
    </>
  )
}
