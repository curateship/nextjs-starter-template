import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  ActivityIcon,
  CalendarIcon,
  CircleDotIcon,
  Loader2Icon,
  LogInIcon,
  MailIcon,
  PlusIcon,
  SquareMousePointerIcon,
  TagIcon,
  Trash2Icon,
  UserIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"

import { ContactTagsBox } from "@/components/broadcasts/contact-tags-box"
import { SubscriberNameRow } from "@/components/broadcasts/subscriber-values"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import type { PickQuestion } from "@/components/shared/picked-value"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import {
  PropertyBoxRow,
  PropertyDate,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
} from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { InlineError } from "@/components/ui/inline-error"
import {
  deleteContacts,
  getContactErrorMessage,
  loadContactDetail,
  saveContactTags,
  setContactsStatus,
  type ContactDelivery,
  type ContactItem,
} from "@/lib/api/people/contacts"
import {
  addContactsToWorkspaceSegment,
  getSegmentErrorMessage,
  removeContactsFromWorkspaceSegment,
  type SegmentItem,
} from "@/lib/api/people/contact-segments"
import { CSV_IMPORT_SOURCE } from "@/lib/contacts/contact-csv"
import {
  CONTACT_SEGMENT_STATUSES,
  segmentStatusDotClassName,
  segmentStatusHints,
  segmentStatusLabels,
  type ContactSegmentStatus,
  type SegmentKind,
} from "@/lib/contacts/contact-segments"
import { formatRecentDay } from "@/lib/format/format-time"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { cn } from "@/lib/utils"

/**
 * The CRM's Subscribers panel: the open person, everything known about them
 * and what has happened with them. It reads its own person by id, so a link
 * can open somebody who is not on the page the list is showing. A change saves
 * the moment it is made, and a refused one keeps what was typed.
 */
export function ContactPanel({
  contactId,
  knownTags,
  segments,
  refreshes,
  askTagOff,
  onChanged,
  onSegment,
  onDeleted,
}: {
  contactId: string | undefined
  /** Every tag in use in the workspace, offered as the tags box is typed in. */
  knownTags: string[]
  /** Every segment, for the Segments row, which adds to the hand-picked ones. */
  segments: SegmentItem[]
  /** Goes up each time the list is read again; the panel reads its person again too. */
  refreshes: number
  /** What taking a tag off asks first, where it does more than that. */
  askTagOff?: (tag: string) => PickQuestion | null
  /** Re-reads the list after a change made here. */
  onChanged: () => Promise<void>
  onSegment: (segmentId: string) => void
  /** They were deleted from the footer; the list lets go of them. */
  onDeleted: () => void
}) {
  if (!contactId) {
    return (
      <EmptyRecord
        hideLabel="Hide the person"
        title="Person"
        icon={<SquareMousePointerIcon aria-hidden />}
        line="Click a person to see them here."
      />
    )
  }
  return (
    <OpenContact
      contactId={contactId}
      knownTags={knownTags}
      segments={segments}
      refreshes={refreshes}
      askTagOff={askTagOff}
      onChanged={onChanged}
      onSegment={onSegment}
      onDeleted={onDeleted}
    />
  )
}

/**
 * One contact on the CRM's right panel, in the frame every record there uses
 * (`RecordFrame`; Tyler, 7 Nov 2026: "The Ui is all over the place"):
 *
 * - **Header:** their initials, name and address.
 * - **Body:** Details, every line of them once (Tyler, 30 Dec 2026: "All the
 *   fields to be out of the 3 dot dropdown into a main block"). Status, Tags
 *   and Segments change right there and save themselves; the rest only says.
 *   Then Activity, what happened to each email they were sent.
 * - **On top:** their status in words. **Footer:** Take off or Put back on
 *   the list, Delete, and the ⋮ that says which of them are buttons.
 */
function OpenContact({
  contactId,
  knownTags,
  segments,
  refreshes,
  askTagOff,
  onChanged,
  onSegment,
  onDeleted,
}: {
  contactId: string
  knownTags: string[]
  segments: SegmentItem[]
  refreshes: number
  askTagOff?: (tag: string) => PickQuestion | null
  onChanged: () => Promise<void>
  onSegment: (segmentId: string) => void
  onDeleted: () => void
}) {
  const [historyPage, setHistoryPage] = React.useState(1)
  const [runStatus, changingStatus] = useAsyncAction(getContactErrorMessage)
  const [segmentsOpen, setSegmentsOpen] = React.useState(false)

  const load = useLoad(
    () => loadContactDetail(contactId, historyPage),
    getContactErrorMessage,
    { keys: [contactId, historyPage, refreshes] }
  )
  // A failed load shows only the failure, never the contact from before it.
  const detail = load.error ? null : load.data
  const contact = detail?.contact ?? null

  /** Picked, saved: a status is a thing done to somebody, not an edit to cancel. */
  const pickStatus = (next: ContactSegmentStatus) => {
    if (!contact || next === contact.status) return
    void runStatus(async () => {
      await setContactsStatus([contact.id], next)
      await onChanged()
    })
  }

  if (!contact || !detail) {
    return load.error ? (
      <EmptyRecord hideLabel="Hide the person" title="Person" icon={<UserIcon aria-hidden />} line={load.error} />
    ) : (
      <EmptyRecord hideLabel="Hide the person" title="Person" icon={null} line="" loading />
    )
  }

  const name = fullName(contact)
  const mailable = contact.status === "subscribed" || contact.status === "cold"

  return (
    <RecordFrame
      hideLabel="Hide the person"
      avatar={initialsOf(name, contact.email)}
      title={name || contact.email}
      line={name ? contact.email : null}
      status={{ label: segmentStatusLabels[contact.status], dot: segmentStatusDotClassName[contact.status] }}
      body={
        <>
          <RecordDetails storageId="crm-subscriber-details">
            <PropertyRows>
              <PropertyFact icon={<MailIcon />} label="Email" value={contact.email} />
              <SubscriberNameRow
                email={contact.email}
                name={{ firstName: contact.firstName ?? "", lastName: contact.lastName ?? "" }}
                onSaved={onChanged}
              />
              <PropertyMenuRow
                icon={<CircleDotIcon />}
                label="Status"
                value={<StatusWords status={contact.status} />}
                tip={segmentStatusHints[contact.status]}
                busy={changingStatus}
                options={CONTACT_SEGMENT_STATUSES.map((status) => ({ value: status, label: segmentStatusLabels[status] }))}
                selected={contact.status}
                onPick={(value) => pickStatus(value as ContactSegmentStatus)}
              />
              <PropertyBoxRow
                icon={<TagIcon />}
                label="Tags"
                value={contact.tags.length ? contact.tags.join(", ") : "None"}
                tone={contact.tags.length ? "plain" : "empty"}
              >
                <SubscriberTags
                  key={contact.tags.join("\n")}
                  contactId={contact.id}
                  tags={contact.tags}
                  knownTags={knownTags}
                  askOff={askTagOff}
                  onSaved={onChanged}
                />
              </PropertyBoxRow>
              <PropertyBoxRow
                icon={<UsersIcon />}
                label="Segments"
                value={detail.segments.length ? detail.segments.map((one) => one.name).join(", ") : "None"}
                tone={detail.segments.length ? "plain" : "empty"}
                open={segmentsOpen}
                onOpenChange={setSegmentsOpen}
              >
                <SegmentsBox
                  contactId={contact.id}
                  theirs={detail.segments}
                  segments={segments}
                  onSegment={(segmentId) => {
                    setSegmentsOpen(false)
                    onSegment(segmentId)
                  }}
                  onChanged={onChanged}
                />
              </PropertyBoxRow>
              <PropertyFact
                icon={<LogInIcon />}
                label="Came from"
                value={contact.source || "Not recorded"}
                tone={contact.source ? "plain" : "empty"}
              />
              <PropertyFact icon={<CalendarIcon />} label="Added" value={<PropertyDate value={contact.created_at} />} />
            </PropertyRows>
          </RecordDetails>
            <PanelCard icon={<ActivityIcon />} storageId="crm-subscriber-activity" title="Activity">
              <ActivityList
                contact={contact}
                history={detail.history}
                showJoined={!detail.hasMore}
                emptyPage={historyPage > 1}
              />
              {detail.hasMore || historyPage > 1 ? (
                <div className="flex items-center gap-2 border-t pt-3">
                  <span className="flex-1 text-xs text-muted-foreground">Page {historyPage}</span>
                  {/* Each button is drawn only when it has a page to go to,
                      never greyed out at an end. The row is only drawn when
                      one of them is, so it keeps its height. */}
                  {historyPage > 1 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setHistoryPage((current) => Math.max(1, current - 1))}
                    >
                      Newer
                    </Button>
                  ) : null}
                  {detail.hasMore ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setHistoryPage((current) => current + 1)}
                    >
                      Older
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </PanelCard>
          </>
        }
      footer={
        <RecordFooter
          kind="contact"
          defaults={["list"]}
          label="More for this person"
          actions={[
            {
              tick: "list",
              label: mailable ? "Take off the list" : "Put back on the list",
              short: mailable ? "Take off" : "Put back",
              icon: mailable ? UserMinusIcon : UserPlusIcon,
              busy: changingStatus,
              act: () => pickStatus(mailable ? "unsubscribed" : "subscribed"),
            },
            {
              tick: "delete",
              label: "Delete contact",
              short: "Delete",
              icon: Trash2Icon,
              destructive: true,
              view: (dropdown) => (
                <ActionQuestion
                  {...dropdown}
                  title={`Delete ${quoteOneLine(contact.email)}?`}
                  description="They come off the list for good, along with the record of what was already sent to them. To simply stop emailing them, use Take off the list instead."
                  confirmLabel="Delete contact"
                  describeError={getContactErrorMessage}
                  work={async () => {
                    await deleteContacts([contact.id])
                    onDeleted()
                    await onChanged()
                  }}
                />
              ),
            },
          ]}
        />
      }
    />
  )
}

/** Their status with its dot. */
function StatusWords({ status }: { status: ContactSegmentStatus }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", segmentStatusDotClassName[status])} />
      <span className="truncate">{segmentStatusLabels[status]}</span>
    </span>
  )
}

/** Two letters for the round badge: the name's first and last, or the address's first. */
function initialsOf(name: string, email: string) {
  if (!name) return email.slice(0, 1).toUpperCase()
  const words = name.split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")).toUpperCase()
}

/**
 * Their tags, each placed or removed saved at once. The pills change straight
 * away and go back if the save is refused, with the reason in the error
 * toast. Tags decide who is in a rules segment, so a save reads the list and
 * the segments again. Keyed by the saved tags, so a save from elsewhere starts
 * the box afresh.
 */
export function SubscriberTags({
  contactId,
  tags: savedTags,
  knownTags,
  askOff,
  onSaved,
}: {
  contactId: string
  tags: string[]
  knownTags: string[]
  /** What taking one off asks first, where it does more than that. */
  askOff?: (tag: string) => PickQuestion | null
  onSaved: () => Promise<void>
}) {
  const [tags, setTags] = React.useState(savedTags)
  const [run, saving] = useAsyncAction(getContactErrorMessage)
  const [asking, setAsking] = React.useState<{ tag: string; question: PickQuestion } | null>(null)
  const takeOff = (tag: string) => void save(tags.filter((entry) => entry !== tag))

  const save = async (next: string[]) => {
    const before = tags
    setTags(next)
    const ok = await run(async () => {
      await saveContactTags(contactId, next)
      await onSaved()
    })
    if (!ok) setTags(before)
    return ok
  }

  return (
    <>
      <ContactTagsBox
        id={`contact-tags-${contactId}`}
        tags={tags}
        knownTags={knownTags}
        disabled={saving}
        onAdd={(tag) => save([...tags, tag])}
        onRemove={(tag) => {
          const question = askOff?.(tag)
          if (question) setAsking({ tag, question })
          else takeOff(tag)
        }}
      />
      {asking ? (
        <QuestionDropdown
          open
          onOpenChange={(open) => {
            if (!open) setAsking(null)
          }}
          {...asking.question}
          onConfirm={() => {
            setAsking(null)
            takeOff(asking.tag)
          }}
        />
      ) : null}
    </>
  )
}

/**
 * The segments they are in right now, as pills: pressing one shows its
 * people in the list. A hand-picked segment's pill has an × that takes them
 * out, and the card's + puts them in another hand-picked one. A rules
 * segment has no ×, because its rules decide who is in it; its dot is solid
 * where a hand-picked one's is grey, as in the left panel.
 */
function SegmentsBox({
  contactId,
  theirs,
  segments,
  onSegment,
  onChanged,
}: {
  contactId: string
  theirs: { id: string; name: string; kind: SegmentKind }[]
  segments: SegmentItem[]
  onSegment: (segmentId: string) => void
  onChanged: () => Promise<void>
}) {
  const [run, changing] = useAsyncAction(getSegmentErrorMessage)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const inIds = new Set(theirs.map((segment) => segment.id))
  const addable = segments.filter((segment) => segment.kind === "static" && !inIds.has(segment.id))

  const add = (segment: SegmentItem) =>
    void run(async () => {
      await addContactsToWorkspaceSegment(segment.id, [contactId])
      await onChanged()
    })
  const remove = (segment: { id: string; name: string }) =>
    void run(async () => {
      await removeContactsFromWorkspaceSegment(segment.id, [contactId])
      await onChanged()
    })

  return (
    <div className="grid gap-3">
      {theirs.length ? (
        <div className="flex flex-wrap gap-2">
          {theirs.map((segment) => (
            <span key={segment.id} className="inline-flex h-7 items-center rounded-md border bg-background text-sm">
              <button
                type="button"
                className="flex h-full items-center gap-1.5 rounded-md pr-1 pl-2 hover:underline"
                aria-label={`Show the people in ${segment.name}`}
                onClick={() => onSegment(segment.id)}
              >
                <span
                  aria-hidden
                  className={cn("size-1.5 rounded-full", segment.kind === "static" ? "bg-muted-foreground/50" : "bg-foreground")}
                />
                {segment.name}
              </button>
              {segment.kind === "static" ? (
                <button
                  type="button"
                  className="flex h-full items-center rounded-md pr-2 pl-1 text-muted-foreground hover:text-foreground"
                  aria-label={`Take them out of ${segment.name}`}
                  disabled={changing}
                  onClick={() => remove(segment)}
                >
                  <XIcon className="size-3.5" />
                </button>
              ) : (
                <span className="pr-1" />
              )}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">They are not in any segment right now.</p>
      )}
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={changing}>
            {changing ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
            Add to a segment
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel>Add to a hand-picked segment</DropdownMenuLabel>
          {addable.length ? (
            addable.map((segment) => (
              <DropdownMenuItem key={segment.id} onSelect={() => add(segment)}>
                <span className="min-w-0 truncate">{segment.name}</span>
              </DropdownMenuItem>
            ))
          ) : (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">
              {segments.some((segment) => segment.kind === "static")
                ? "They are in every hand-picked segment already."
                : "No hand-picked segments yet. Save one from Filter."}
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** One line of Activity: what happened, which email, and when. */
type ActivityEntry = {
  key: string
  words: string
  subject?: { text: string; broadcastId: string | null }
  at: string
  error?: string | null
}

/**
 * What has happened with them, newest first, on a line down the left: one
 * line per email at the furthest it got (bounced, clicked, opened, sent, or
 * could not be sent), then the day they joined at the very end.
 *
 * Bouncing is checked first: `status` says what happened when the message was
 * handed to the mail provider, and a bounce arrives afterwards, so a message
 * can be both sent and bounced, and the bounce is the part worth reading.
 */
function ActivityList({
  contact,
  history,
  showJoined,
  emptyPage,
}: {
  contact: ContactItem
  history: ContactDelivery[]
  /** This page reaches the end, so the join is on it. */
  showJoined: boolean
  emptyPage: boolean
}) {
  const entries: ActivityEntry[] = history.map((delivery) => {
    const subject = { text: delivery.subject.trim() || "No subject", broadcastId: delivery.broadcastId }
    if (delivery.bouncedAt) return { key: delivery.id, words: "Bounced", subject, at: delivery.bouncedAt }
    if (delivery.status === "failed") {
      return { key: delivery.id, words: "Could not send", subject, at: delivery.created_at, error: delivery.error }
    }
    if (delivery.clickedAt) {
      return { key: delivery.id, words: "Clicked a link in", subject, at: delivery.clickedAt }
    }
    if (delivery.openedAt) return { key: delivery.id, words: "Opened", subject, at: delivery.openedAt }
    return { key: delivery.id, words: "Sent", subject, at: delivery.created_at }
  })
  if (showJoined) {
    entries.push({ key: "joined", words: joinedWords(contact.source), at: contact.created_at })
  }
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyPage ? "Nothing more to show." : "Nothing yet."}</p>
  }

  return (
    <ol className="grid">
      {entries.map((entry, index) => (
        <li key={entry.key} className="relative grid grid-cols-[1rem_minmax(0,1fr)_auto] gap-x-2 pb-3 last:pb-0">
          {/* The line down to the next entry. */}
          {index < entries.length - 1 ? (
            <span aria-hidden className="absolute top-5 bottom-0 left-[7px] border-l" />
          ) : null}
          <span
            aria-hidden
            className={cn(
              "mt-1 flex size-3.5 items-center justify-center rounded-full border",
              index === 0 ? "border-foreground" : "border-muted-foreground/40"
            )}
          >
            {index === 0 ? <span className="size-1.5 rounded-full bg-foreground" /> : null}
          </span>
          <span className="min-w-0 text-sm">
            {entry.words}
            {entry.subject ? (
              <>
                {" "}
                {entry.subject.broadcastId ? (
                  <Link
                    to="/admin/crm"
                    search={{ tab: "broadcasts", view: "sent", open: entry.subject.broadcastId }}
                    className="underline-offset-2 hover:underline"
                  >
                    {quoteOneLine(entry.subject.text)}
                  </Link>
                ) : (
                  quoteOneLine(entry.subject.text)
                )}
              </>
            ) : null}
            {entry.error ? <InlineError className="mt-1">{entry.error}</InlineError> : null}
          </span>
          <span className="pt-0.5 text-xs whitespace-nowrap text-muted-foreground">{formatRecentDay(entry.at)}</span>
        </li>
      ))}
    </ol>
  )
}

/** How the join reads, by where they came from. */
function joinedWords(source: string | null): string {
  if (!source) return "Joined"
  if (source === "Added by hand") return "Added by hand"
  if (source === CSV_IMPORT_SOURCE) return "Added from a CSV file"
  return `Joined from ${source}`
}

function fullName(contact: { firstName: string | null; lastName: string | null }) {
  return [contact.firstName, contact.lastName].filter(Boolean).join(" ")
}
