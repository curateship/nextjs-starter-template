import * as React from "react"
import { Link } from "@tanstack/react-router"
import { CalendarIcon, FileTextIcon, ImageIcon, ListIcon, MapPinIcon, QuoteIcon, StoreIcon, TypeIcon, UsersIcon } from "lucide-react"

import { PostedByLines } from "@/components/directory/posted-by-line"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { SentPhoto } from "@/components/directory/sent-photo"
import { TellPeopleTick } from "@/components/events/event-move-question"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyChange, PropertyFact, PropertyLong } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Requests, type Standing } from "@/components/shared/three-panel/requests-list"
import { getAdminSubmissionErrorMessage } from "@/lib/api/directory/submissions"
import { decideSuggestedEvent, type EventSubmission } from "@/lib/api/events/submissions"
import { EDIT_REQUEST_STATUS_LABELS } from "@/lib/directory/review-status"
import { submissionWhen } from "@/lib/events/event-submission-fields"
import { eventRowText } from "@/lib/events/event-time"
import type { EventsSearch } from "@/lib/events/events-dashboard-search"
import { peopleOnTheList } from "@/lib/events/people-on-the-list"

export const suggestionStanding = (row: EventSubmission): Standing => ({
  waiting: row.status === "pending",
  since: row.createdAt,
  label: EDIT_REQUEST_STATUS_LABELS[row.status],
  approved: row.status === "approved",
  answeredAt: row.reviewedAt,
})

/** What kind it is: the public's, a new one from a listing's owner, or their change to one that is up. */
export const suggestionKind = (row: EventSubmission) => (row.changes ? "Change" : row.fromOwner ? "From an owner" : "Suggestion")

/** An event of the site's own, opened in this dashboard. */
function EventLink({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <Link to="/admin/events" search={{ open: id }} className="font-medium underline underline-offset-2">
      {children}
    </Link>
  )
}

/** An owner's change: each part they touched, what the event says now crossed out above what they ask for. */
function ChangedLines({ row }: { row: EventSubmission }) {
  const current = row.changes?.current
  if (!row.changes || !current) return null
  const { asked, lastDescription } = row.changes
  const end = current.endTime ? { endDate: current.startDate, endTime: current.endTime } : { endDate: null, endTime: null }
  const lines = [
    { label: "Title", icon: <TypeIcon />, touched: asked.title, was: current.title, now: row.title },
    {
      label: "When",
      icon: <CalendarIcon />,
      touched: asked.when,
      was: eventRowText({ startDate: current.startDate, startTime: current.startTime, ...end }),
      now: eventRowText(submissionWhen(row)),
    },
    {
      label: "Summary",
      icon: <QuoteIcon />,
      touched: asked.description,
      was: current.summary,
      now: row.description.split(/\n{2,}/)[0]?.trim() ?? "",
    },
    { label: "Description", icon: <FileTextIcon />, touched: asked.description, was: lastDescription, now: row.description },
  ].filter((line) => line.touched && line.was !== line.now)
  const photo = asked.photo && row.photoUrl && row.photoUrl !== current.coverImage ? row.photoUrl : null
  if (!lines.length && !photo) {
    return <PropertyFact icon={<ListIcon />} label="Changes" value="The event says all of it already" tone="empty" />
  }
  return (
    <>
      {lines.map(({ label, icon, was, now }) => (
        <PropertyChange key={label} icon={icon} label={label} was={was || "None"} now={now || "None"} />
      ))}
      {photo ? (
        <PropertyChange
          icon={<ImageIcon />}
          label="Photo"
          was={current.coverImage ? <SentPhoto url={current.coverImage} small /> : "None"}
          now={<SentPhoto url={photo} />}
        />
      ) : null}
    </>
  )
}

/**
 * An event somebody sent in: the public's, which approving makes a draft, or
 * one from a listing's owner, which approving publishes (task polish/41, Part
 * 21). Until 1 Jan 2027 it was a window over a page of its own.
 */
export function SuggestionRecord({
  row,
  requests,
  actions,
}: {
  row: EventSubmission
  requests: Requests<EventSubmission>
  actions: RecordAction[]
}) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  const tickId = React.useId()
  const [tellPeople, setTellPeople] = React.useState(true)
  const { changes } = row
  const current = changes?.current
  const people = row.status === "pending" && current && changes.tell ? peopleOnTheList(changes.tell.signedUp, changes.tell.waiting) : null
  const send = (decision: "approve" | "reject") =>
    answer(row.id, async () => {
      const { emailed, eventId } = await decideSuggestedEvent({ id: row.id, decision, note: kept.note, ...(people ? { tellPeople } : {}) })
      // The public's becomes a draft to finish, so it opens. An owner's is up already.
      const draft = decision === "approve" && !row.fromOwner && eventId
      return { emailed, open: draft ? ({ ...LEAVE_THE_TAB, tab: "draft", open: eventId } satisfies EventsSearch) : undefined }
    })
  const title = row.title || "Event"
  const sender = row.submitterName || row.submitterEmail || "The sender"
  return (
    <RequestRecord
      kind="event-suggestion"
      noun="suggestion"
      icon={<RowThumbnail url={row.photoUrl ?? ""} icon={CalendarIcon} />}
      title={title}
      says={changes ? "Change to an event" : row.fromOwner ? "Event from an owner" : "Suggested event"}
      standing={suggestionStanding(row)}
      approving={
        changes
          ? "Approving changes the event, which stays published."
          : row.fromOwner
            ? "Approving publishes it."
            : "Approving saves it as a draft. Nothing is public until you publish it."
      }
      notices={
        <>
          {row.duplicateOf ? (
            <RecordNotice>
              This site already has <EventLink id={row.duplicateOf.id}>{row.duplicateOf.title}</EventLink> on this day. Approving still works.
            </RecordNotice>
          ) : null}
          {changes && !current ? <RecordNotice>The event this changes has been deleted, so there is nothing to compare it with.</RecordNotice> : null}
        </>
      }
      cards={
        people && current ? (
          <PanelCard storageId="event-suggestion-people" icon={<UsersIcon />} title="People on its list">
            <TellPeopleTick
              id={tickId}
              people={people}
              from={{ date: current.startDate, time: current.startTime }}
              checked={tellPeople}
              disabled={work.busy}
              onCheckedChange={setTellPeople}
            />
          </PanelCard>
        ) : null
      }
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: {
          label: changes ? "Approve the change" : row.fromOwner ? "Approve and publish" : "Approve as a draft",
          short: "Approve",
          act: () => void work.run(() => send("approve")),
        },
        reject: {
          title: changes ? `Reject the change to ${title}?` : `Reject ${title}?`,
          description: `${sender} gets the rejection email${kept.note.trim() ? " with your note" : ""}. ${changes ? "The event stays as it is." : "Nothing becomes an event."}`,
          work: () => send("reject"),
        },
        busy: work.busy,
        describeError: getAdminSubmissionErrorMessage,
      })}
      actions={actions}
    >
      <PostedByLines postedBy={row.submitterEmail ? { name: row.submitterName, email: row.submitterEmail } : null} label="Sent by" />
      {changes && current ? (
        <ChangedLines row={row} />
      ) : (
        <>
          <PropertyFact icon={<CalendarIcon />} label="When" value={eventRowText(submissionWhen(row))} />
          <PropertyFact icon={<StoreIcon />} label="Place" value={row.placeName || "None"} tone={row.placeName ? "plain" : "empty"} />
          <PropertyFact icon={<MapPinIcon />} label="Address" value={row.placeAddress || "None"} tone={row.placeAddress ? "plain" : "empty"} />
          {row.description ? (
            <PropertyLong icon={<FileTextIcon />} label="Description">
              {row.description}
            </PropertyLong>
          ) : (
            <PropertyFact icon={<FileTextIcon />} label="Description" value="None" tone="empty" />
          )}
          {row.photoUrl ? (
            <PropertyLong icon={<ImageIcon />} label="Photo">
              <SentPhoto url={row.photoUrl} />
            </PropertyLong>
          ) : (
            <PropertyFact icon={<ImageIcon />} label="Photo" value="None" tone="empty" />
          )}
        </>
      )}
    </RequestRecord>
  )
}

/** Takes the tab's own search and filters out of the address as what it became opens. */
const LEAVE_THE_TAB = { section: undefined, q: undefined, status: undefined, sort: undefined, direction: undefined, page: undefined }
