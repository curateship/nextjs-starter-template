import * as React from "react"
import { CircleDotIcon, XIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { RecordFrame } from "@/components/crm/record-frame"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type ListColumn, type Noun, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { type KeptNote, NoteBackCard, SentNoteCard, useKeptNotes, warnNotEmailed } from "@/components/shared/three-panel/request-answer"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { changeOneAtATime } from "@/lib/bulk-change"
import { formatDate } from "@/lib/format/format-time"
import { waitedText, waitedTooLong, waitingWords } from "@/lib/format/waiting"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

/**
 * Anything somebody sent in that waits for a yes or a no, such as a claim or a
 * report: one list and one record for every kind of it (Tyler's polish picks,
 * 31 Dec 2026). A dashboard says what each kind holds and how it is answered.
 */

/** How a request stands. */
export type Standing = {
  waiting: boolean
  /** When it was sent. */
  since: Date | string
  /** What its status is called: "Waiting", "Approved". */
  label: string
  /** The answer was a yes. */
  approved?: boolean
  answeredAt?: Date | string | null
}

/** How a row of a list that holds only waiting ones stands. */
export const needStanding = ({ waitingSince }: { waitingSince: Date }): Standing => ({ waiting: true, since: waitingSince, label: "Waiting" })

/** What came of an answer: false from `emailed` is an email that didn't go, and `open` is the address of what it became, such as a draft. */
export type Answered = { emailed?: boolean; open?: Record<string, unknown> } | void

/** The columns every list of requests sorts by. */
type RequestSortColumn = "name" | "waited"

/** How long something has waited, orange from three days. */
export function WaitingLabel({ since }: { since: Date | string }) {
  return <StatusLabel tone={waitedTooLong(since) ? "waiting" : "quiet"}>{waitedText(since)}</StatusLabel>
}

const toneOf = ({ waiting, approved }: Standing): StatusTone => (waiting ? "waiting" : approved ? "live" : "quiet")

/** Filter's Status, which opens on the ones waiting. `children` are the list's other filters. */
export function RequestStatusFilter({
  id,
  value,
  waiting,
  options,
  count = 0,
  onClear,
  children,
}: {
  id: string
  /** The status in the address, "all", or none for the waiting ones. */
  value: string | undefined
  /** The status that waits. */
  waiting: string
  options: { value: string; label: string }[]
  /** How many of `children` are set. */
  count?: number
  /** Empties `children` too. */
  onClear?: () => void
  children?: React.ReactNode
}) {
  const setListSearch = useListSearchNavigate()
  return (
    <FilterPopover
      contentClassName="w-60"
      count={(value ? 1 : 0) + count}
      onClear={onClear ?? (() => setListSearch({ status: undefined, page: undefined }))}
      save={null}
    >
      <FilterRow id={id} label="Status">
        <Select
          value={value ?? waiting}
          onValueChange={(next) => setListSearch({ status: next === waiting ? undefined : next, page: undefined })}
        >
          <SelectTrigger id={id} className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </FilterRow>
      {children}
    </FilterPopover>
  )
}

/** What a list of requests remembers: the notes being written, and what happens once one is answered. */
export function useRequests<Row extends { id: string }>({
  noun,
  rows,
  nameOf,
  standingOf,
  answeredToo = false,
  openId,
  filterKey,
  page,
  sort = "waited",
  direction = answeredToo ? "desc" : "asc",
  describeError,
  refresh,
}: {
  noun: Noun
  rows: readonly Row[]
  nameOf: (row: Row) => string
  standingOf: (row: Row) => Standing
  /** Filter shows the answered ones too, so one just answered stays in the list. */
  answeredToo?: boolean
  openId: string | undefined
  /** The search and the filters. */
  filterKey: string
  page?: { page: number; pageSize: number }
  sort?: RequestSortColumn
  /** The longest wait first, unless answered ones show. */
  direction?: "asc" | "desc"
  describeError: (error: unknown) => string
  refresh: () => Promise<unknown>
}) {
  const setListSearch = useListSearchNavigate()
  const notes = useKeptNotes()
  const work = useRecordWork({ describeError, refresh })
  const list = useRecordsList({
    noun,
    rows: rows.map((row) => ({ id: row.id, name: nameOf(row) })),
    tickable: rows.filter((row) => standingOf(row).waiting).map((row) => row.id),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page?.page, page?.pageSize].join("|"),
    work,
    describeError,
  })
  const onSort = useListSort<RequestSortColumn>({ sort, direction })

  /** Sends one answer, then opens what it became, or the next request. */
  const answer = async (id: string, send: () => Promise<Answered>) => {
    const sent = await send()
    if (sent?.emailed === false) warnNotEmailed()
    notes.drop([id])
    if (sent?.open) {
      await work.refresh()
      setListSearch(sent.open)
    } else if (answeredToo) await work.readAgain([id])
    else await list.answered()
  }

  /** Answers the ticked ones, one at a time. One that fails doesn't stop the rest, and stays ticked. */
  const answerTicked = (send: (id: string) => Promise<{ emailed?: boolean } | void>) =>
    list.changeMany(
      list.ticked,
      async () => {
        let missed = 0
        const change = await changeOneAtATime(
          list.ticked,
          async (id) => {
            if ((await send(id))?.emailed === false) missed += 1
          },
          describeError
        )
        if (missed) warnNotEmailed(missed)
        notes.drop(change.done)
        return change
      },
      { leave: !answeredToo }
    )

  return {
    list,
    work,
    rows,
    nameOf,
    standingOf,
    answeredToo,
    sort,
    direction,
    onSort,
    pager: page,
    noteFor: notes.noteFor,
    answer,
    answerTicked,
  }
}

export type Requests<Row extends { id: string }> = ReturnType<typeof useRequests<Row>>

/**
 * The list: who or what it is about, how long it has waited, and what the kind
 * adds. Status shows only while Filter lets the answered ones in, since every
 * other row waits. Approving is one at a time, read first; `ticked` is what
 * Select offers instead, such as Reject.
 */
export function RequestsList<Row extends { id: string }>({
  requests,
  main,
  columns = [],
  ticked,
  total,
  ...rest
}: Pick<
  React.ComponentProps<typeof RecordsList<Row, RequestSortColumn>>,
  "name" | "tabs" | "heading" | "search" | "filter" | "primary" | "actions" | "empty"
> & {
  requests: Requests<Row>
  main: { label: string; cell: React.ComponentProps<typeof RecordsList<Row, RequestSortColumn>>["main"]["cell"] }
  /** After Waiting. */
  columns?: ListColumn<Row, string>[]
  ticked?: RecordAction[]
  total?: number
}) {
  const { standingOf, pager } = requests
  return (
    <RecordsList<Row, string>
      {...rest}
      list={requests.list}
      rows={requests.rows}
      main={{ key: "name", ...main }}
      columns={[
        {
          key: "waited",
          label: "Waiting",
          cell: (row) => {
            const { waiting, since } = standingOf(row)
            return waiting ? <WaitingLabel since={since} /> : `Sent ${formatDate(since)}`
          },
        },
        ...(requests.answeredToo
          ? [
              {
                key: "status",
                label: "Status",
                sortable: false,
                className: "hidden md:hidden @lg:table-cell",
                cell: (row: Row) => <StatusLabel tone={toneOf(standingOf(row))}>{standingOf(row).label}</StatusLabel>,
              },
            ]
          : []),
        ...columns,
      ]}
      sort={requests.sort}
      direction={requests.direction}
      onSort={(column) => requests.onSort(column as RequestSortColumn)}
      usualSort={{ sort: "waited", direction: requests.answeredToo ? "desc" : "asc" }}
      bulk={ticked ? { actions: ticked } : null}
      pager={pager && total !== undefined ? { ...pager, total } : null}
    />
  )
}

/** Reject, or another answer, on the ticked ones. It asks first. */
export function answerTickedAction<Row extends { id: string }>(
  { list, answerTicked }: Requests<Row>,
  {
    label = "Reject",
    title = (these) => `${label} ${these}?`,
    description,
    icon = XIcon,
    destructive = true,
    send,
  }: {
    label?: string
    /** Handed "3 claims" or "this claim". */
    title?: (these: string) => string
    description: string
    icon?: RecordAction["icon"]
    destructive?: boolean
    send: (id: string) => Promise<{ emailed?: boolean } | void>
  }
): RecordAction {
  return list.ask({
    tick: label,
    label,
    icon,
    destructive,
    title: title(list.these),
    description,
    confirmLabel: label,
    job: () => answerTicked(send),
  })
}

/**
 * One request on the right: how it stands and what was sent, a note back while
 * it waits, then the two answers in the footer. Once answered it reads only.
 */
export function RequestRecord({
  kind,
  noun,
  icon,
  title,
  says,
  standing,
  approving,
  notices,
  children,
  cards,
  note,
  noteOnlyWithReject,
  sentNote,
  busy,
  answers,
  actions,
}: {
  /** What its footer's ticks and its cards are saved under. Never renamed. */
  kind: string
  /** "claim", for "Hide the claim". */
  noun: string
  /** A picture or an icon. */
  icon: React.ReactNode
  title: string
  /** What kind of request it is, before how it stands: "Claim · Waiting 4 days". */
  says: string
  standing: Standing
  /** What Approve does: "Approving publishes it." */
  approving?: string
  /** What to read before answering, such as a place that is already listed: `RecordNotice`s, behind the dot. */
  notices?: React.ReactNode
  /** Its own lines in Details, after Status. */
  children: React.ReactNode
  /** Its own cards, after Details. */
  cards?: React.ReactNode
  /** The note being written back, where one can be. */
  note?: KeptNote
  noteOnlyWithReject?: boolean
  sentNote?: string | null
  busy: boolean
  /** Reject and Approve, from `answerActions`. Drawn only while it waits. */
  answers: RecordAction[]
  /** What can always be done, such as Open the listing. */
  actions: RecordAction[]
}) {
  const { waiting, since, label, answeredAt } = standing
  return (
    <RecordFrame
      avatar={icon}
      title={title}
      line={`${says} · ${waiting ? waitingWords(since) : label}`}
      status={{ label, dot: STATUS_DOT[toneOf(standing)] }}
      hideLabel={`Hide the ${noun}`}
      body={
        <>
          {waiting ? notices : null}
          <RecordDetails storageId={`${kind}-details`}>
            <PropertyRows>
              <PropertyFact
                icon={<CircleDotIcon />}
                label="Status"
                value={
                  <span className="flex min-w-0 items-center gap-2">
                    <StatusLabel tone={toneOf(standing)}>{label}</StatusLabel>
                    <span className="truncate text-muted-foreground @max-[14.75rem]/details:hidden">
                      {waiting ? waitedText(since) : answeredAt ? formatDate(answeredAt) : null}
                    </span>
                  </span>
                }
                tip={waiting ? approving : undefined}
              />
              {children}
            </PropertyRows>
          </RecordDetails>
          {cards}
          {waiting ? (
            note ? (
              <NoteBackCard {...note} onlyWithReject={noteOnlyWithReject} busy={busy} />
            ) : null
          ) : (
            <SentNoteCard note={sentNote} />
          )}
        </>
      }
      footer={
        // An answered one has no Reject or Approve, so its buttons are ticked apart.
        <RecordFooter
          kind={waiting ? kind : `${kind}-answered`}
          defaults={waiting ? [] : actions.map((action) => action.tick)}
          label={`More for this ${noun}`}
          actions={[...(waiting ? answers : []), ...actions]}
        />
      }
    />
  )
}
