import { useNavigate } from "@tanstack/react-router"
import {
  CalendarDaysIcon,
  CircleDotIcon,
  ClockIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { EventsLoaded, EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PropertyButton, PropertyDate, PropertyFact } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { LinkCell } from "@/components/shared/table-cells"
import { emailAction } from "@/components/shared/three-panel/email-them"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { AnswerRow, EmailRow, VisitorRecord } from "@/components/shared/three-panel/visitor-record"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { SignUpRow } from "@/lib/api/events/events-dashboard"
import { getSignUpErrorMessage, removeEventSignUp } from "@/lib/api/events/sign-ups"
import { wallClockWithYear } from "@/lib/events/event-time"
import {
  type EventsSearch,
  SIGN_UP_FILTER_LABELS,
  SIGN_UP_FILTERS,
  SIGN_UP_SORT_COLUMNS,
  type SignUpSortColumn,
  signUpSortDirection,
} from "@/lib/events/events-dashboard-search"
import { formatDate } from "@/lib/format/format-time"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<EventsLoaded, { section: "signups" }>

const NOUN = { one: "sign-up", many: "sign-ups" }

const STATUS_WORDS: Record<SignUpRow["status"], string> = {
  confirmed: "Coming",
  waiting: "Waiting",
  offered: "Seat held",
}

/** "Coming" only while the event is still to come; after it, they "Signed up" (polish/16, Part 22). */
function statusWords(row: SignUpRow): string {
  return row.over && row.status === "confirmed" ? "Signed up" : STATUS_WORDS[row.status]
}

/** Coming and Seat held are good news, a wait is a wait, and an event that is over is quiet. */
const statusTone = (row: SignUpRow) => (row.over ? "quiet" : row.status === "waiting" ? "waiting" : row.status === "offered" ? "coming" : "live")

/**
 * The Sign-ups row (task events/37, Part 1): everyone signed up across the
 * site's events, newest first, with the event they are for. Filter shows who
 * is coming (the default), who is waiting for a seat, or both. A row opens
 * the person on the right (polish/16, Part 21), and the event in either opens
 * the event, where somebody is added by hand.
 *
 * Removing somebody here is the same as the bin in the event's Sign-ups card:
 * their seat is freed, and the waiting list is offered it.
 */
export function SignUpsSection({ data, search, frame, onChanged }: EventsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page } = data
  const { rows } = page
  const q = search.q ?? ""
  const who = search.who ?? "coming"
  const sort = readOneOf(search.sort, SIGN_UP_SORT_COLUMNS) ?? "when"
  const direction = search.direction ?? signUpSortDirection(sort)
  const toggleSort = useListSort<SignUpSortColumn>({ sort, direction }, signUpSortDirection)
  const openId = search.open
  const filterKey = [q, who].join("|")
  const work = useRecordWork({ describeError: getSignUpErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: NOUN,
    rows,
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getSignUpErrorMessage,
  })
  const ticked = rows.filter((row) => list.ticked.includes(row.id))
  const openRow = rows.find((row) => row.id === openId)

  /** A past event is under Past, not in Upcoming's list. */
  const eventLink = (row: SignUpRow): EventsSearch => ({ open: row.eventId, ...(row.over ? { tab: "past" } : {}) })
  const actionsOf = (row: SignUpRow): RecordAction[] => [
    emailAction({ name: row.name, email: row.email, subject: row.eventTitle }),
    deleteAction({
      label: "Remove from the list",
      confirmLabel: "Remove",
      title: `Take ${row.name} off the list?`,
      description: `They come off the list for ${row.eventTitle}, and their seat is freed. They can sign up again while a seat is free.`,
      describeError: getSignUpErrorMessage,
      work: () => list.deleteMany(() => removeSignUps([row])),
    }),
  ]
  const narrowed = Boolean(q.trim() || who === "waiting")

  const middle = (
    <RecordsList<SignUpRow, SignUpSortColumn>
      name="event-sign-ups"
      list={list}
      rows={rows}
      heading={{ icon: UsersIcon, label: "Sign-ups" }}
      search={{ value: q, label: "Search sign-ups by name, email or event" }}
      filter={
        <FilterPopover
          contentClassName="w-60"
          count={who === "coming" ? 0 : 1}
          onClear={() => setListSearch({ who: undefined, page: undefined })}
          save={null}
        >
          <FilterRow id="sign-ups-who" label="Show">
            <Select value={who} onValueChange={(value) => setListSearch({ who: value === "coming" ? undefined : value, page: undefined })}>
              <SelectTrigger id="sign-ups-who" className="h-8 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SIGN_UP_FILTERS.map((each) => (
                  <SelectItem key={each} value={each}>
                    {SIGN_UP_FILTER_LABELS[each]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterRow>
        </FilterPopover>
      }
      main={{
        key: "person",
        label: "Person",
        cell: (row) => ({
          avatar: { name: row.name, email: row.email },
          name: row.name,
          narrow: row.eventTitle,
          line: row.answer ? `${row.email} · ${row.answer}` : row.email,
        }),
      }}
      columns={[
        {
          key: "event",
          label: "Event",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => (
            <LinkCell to="/admin/events" search={eventLink(row)}>
              {`${row.eventTitle}, ${wallClockWithYear(row.eventStart, page.today)}`}
            </LinkCell>
          ),
        },
        {
          key: "status",
          label: "Status",
          className: "hidden md:hidden @xl:table-cell",
          cell: (row) => <StatusLabel tone={statusTone(row)}>{statusWords(row)}</StatusLabel>,
        },
        { key: "when", label: "Signed up", className: "hidden md:hidden @2xl:table-cell", cell: (row) => formatDate(row.createdAt) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={actionsOf}
      bulk={{
        actions: [
          list.ask({
            tick: "delete",
            label: "Remove from the list",
            icon: Trash2Icon,
            destructive: true,
            title: `Take ${ticked.length === 1 ? "1 person" : `${ticked.length} people`} off their lists?`,
            description: "Each comes off their event's list, and their seats are freed for the waiting lists.",
            confirmLabel: "Remove",
            job: () => list.deleteMany(() => removeSignUps(ticked)),
          }),
        ],
      }}
      empty={
        // "Waiting for a seat" narrows the list, so an empty one offers the way back.
        narrowed ? (
          <NoMatches words={q} noun="sign-ups" onClear={() => setListSearch({ q: undefined, who: undefined, page: undefined })} />
        ) : (
          "Nobody has signed up yet. Open an event and set Take sign-ups to Yes."
        )
      }
      pager={page}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Sign-up",
      showLabel: "Show the sign-up",
      content: openRow ? (
        <SignUpRecord signUp={openRow} today={page.today} eventLink={eventLink(openRow)} actions={actionsOf(openRow)} />
      ) : (
        <EmptyRecord
          title="Sign-up"
          icon={<UsersIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Nobody has signed up yet."}
          hideLabel="Hide the sign-up"
        />
      ),
    },
  })
}

/** Takes these off their lists one by one. One that would not go doesn't stop the rest. */
async function removeSignUps(rows: SignUpRow[]) {
  const done: string[] = []
  const refused: { id: string; error: unknown }[] = []
  for (const row of rows) {
    try {
      await removeEventSignUp({ eventId: row.eventId, signUpId: row.id })
      done.push(row.id)
    } catch (error) {
      refused.push({ id: row.id, error })
    }
  }
  if (!done.length && refused[0]) throw refused[0].error
  return { done, kept: refused.map(({ id }) => id) }
}

/**
 * One person on the right: who they are, what they answered, where they
 * stand, and their event, a line that opens it. Nothing here is typed.
 */
function SignUpRecord({
  signUp,
  today,
  eventLink,
  actions,
}: {
  signUp: SignUpRow
  /** The site's day, so a date in another year says so. */
  today: string
  eventLink: EventsSearch
  actions: RecordAction[]
}) {
  const navigate = useNavigate()
  const event = `${signUp.eventTitle}, ${wallClockWithYear(signUp.eventStart, today)}`
  return (
    <VisitorRecord
      kind="event-sign-up"
      noun="sign-up"
      name={signUp.name}
      email={signUp.email}
      line={`${statusWords(signUp)} · ${signUp.eventTitle}`}
      status={{ label: statusWords(signUp), dot: STATUS_DOT[statusTone(signUp)] }}
      actions={actions}
    >
      <PropertyFact
        icon={<CircleDotIcon />}
        label="Status"
        value={<StatusLabel tone={statusTone(signUp)}>{statusWords(signUp)}</StatusLabel>}
        tip={
          signUp.over
            ? "The event is over."
            : signUp.status === "waiting"
              ? "Waiting for a seat to come free."
              : "Removing them frees their seat for the waiting list."
        }
      />
      <PropertyButton
        icon={<CalendarDaysIcon />}
        label="Event"
        value={event}
        onClick={() => void navigate({ to: "/admin/events", search: eventLink })}
      />
      <PropertyFact icon={<ClockIcon />} label="Signed up" value={<PropertyDate value={signUp.createdAt} time />} />
      <EmailRow email={signUp.email} subject={signUp.eventTitle} />
      <AnswerRow question={signUp.question} answer={signUp.answer} />
    </VisitorRecord>
  )
}
