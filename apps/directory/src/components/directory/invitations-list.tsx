import * as React from "react"
import { AtSignIcon, CalendarCheckIcon, CircleDotIcon, type LucideIcon, SendIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { ContactLink } from "@/components/directory/contact-link"
import { QuestionView } from "@/components/shared/dropdown-view"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordNotice } from "@/components/shared/record-status"
import { type ActionView, type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { getOutreachErrorMessage } from "@/lib/api/directory/outreach"
import { type BulkChange, namesInASentence } from "@/lib/bulk-change"
import {
  INVITATION_STATUSES,
  type InvitationSortColumn,
  invitationSortDirection,
  invitationSortOf,
  type InvitationStatus,
} from "@/lib/directory/invitation-sort"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

/**
 * The invitations to look after a page: one list for a listing's owner, in
 * Listings, and for a person, in People (Tyler's polish pick, 31 Dec 2026:
 * "one list called Invitations, with the same words on both"). Nothing here
 * sends by itself, and every way to send asks first and says who it goes to.
 */

/** One send carries this many, the most the server takes at once. */
const SEND_GROUP = 50

const STATUS: Record<InvitationStatus, { label: string; tone: StatusTone }> = {
  ready: { label: "Ready", tone: "coming" },
  sent: { label: "Invited", tone: "live" },
  failed: { label: "Failed", tone: "wrong" },
  opted_out: { label: "Opted out", tone: "quiet" },
}

type Invitation = {
  /** The listing's or the person's. */
  id: string
  name: string
  email: string
  status: InvitationStatus
  sentAt: Date | null
}

/** Something they can be asked, such as to claim their listing. */
type InvitationAsk<Row> = {
  /** What its tick in the footer is saved under. Never renamed. */
  tick: string
  /** "Send invitation". */
  label: string
  /** For the ticked ones: "Send invitations". */
  manyLabel: string
  icon: LucideIcon
  title: (name: string) => string
  /** What the email does, after "gets one email": "asking them to claim their listing". */
  asking: string
  /** Whether this one can still be sent it. */
  ready: (row: Row) => boolean
  send: (ids: string[]) => Promise<{ sent: string[]; skipped: string[]; failed: string[] }>
}

export function InvitationsList<Row extends Invitation>({
  name,
  rows,
  page,
  asks,
  problem,
  noun,
  standings = INVITATION_STATUSES,
  search,
  frame,
  onChanged,
  lead,
  details,
  cards,
  open,
  nothing,
  ...top
}: {
  /** What its columns and its footer are saved under. Never renamed. */
  name: string
  rows: Row[]
  page: { page: number; pageSize: number; total: number }
  asks: InvitationAsk<Row>[]
  /** Why nobody can be invited now, such as claims being off. */
  problem?: string | null
  /** Who they are: "listing", "listings". */
  noun: { one: string; many: string }
  /** The standings one can have here, for Filter. People has no Failed: one that didn't go can be sent again. */
  standings?: readonly InvitationStatus[]
  search: { q?: string; open?: string; status?: string; sort?: string; direction?: "asc" | "desc" }
  frame: CrmFrame
  onChanged: () => Promise<unknown>
  tabs?: React.ReactNode
  heading?: React.ComponentProps<typeof RecordsList>["heading"]
  /** Its picture. */
  lead: (row: Row) => React.ReactNode
  /** Its own lines in Details, and its own cards. */
  details?: (row: Row) => React.ReactNode
  cards?: (row: Row) => React.ReactNode
  /** Opens the listing or the person. */
  open: (row: Row) => RecordAction
  nothing: string
}) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const status = readOneOf(search.status, standings)
  const { sort, direction } = invitationSortOf(search)
  const onSort = useListSort<InvitationSortColumn>({ sort, direction }, invitationSortDirection)
  const describeError = getOutreachErrorMessage
  const work = useRecordWork({ describeError, refresh: onChanged })
  const list = useRecordsList({
    noun,
    rows,
    tickable: rows.filter((row) => asks.some((ask) => ask.ready(row))).map((row) => row.id),
    openId: search.open,
    filterKey: [q, status].join("|"),
    listKey: [q, status, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError,
  })
  // Ticks survive paging, so every row that has been on screen is remembered: who a ticked one is, and what it can be sent.
  const [seen, setSeen] = React.useState<Map<string, Row>>(() => new Map())
  if (rows.some((row) => seen.get(row.id) !== row)) {
    setSeen(new Map([...seen, ...rows.map((row) => [row.id, row] as const)]))
  }
  const ticked = list.ticked.flatMap((id) => seen.get(id) ?? [])

  /** In groups, one after the other. The ones that didn't go stay ticked, so sending again picks up where it stopped. */
  const sendAll = (ask: InvitationAsk<Row>, ids: string[], onProgress: (words: string) => void) =>
    list.changeMany(
      ids,
      async () => {
        const change: BulkChange = { done: [], same: [], kept: [] }
        for (let start = 0; start < ids.length; start += SEND_GROUP) {
          const group = ids.slice(start, start + SEND_GROUP)
          onProgress(`Sending ${start + group.length} of ${ids.length}`)
          try {
            const went = await ask.send(group)
            change.done.push(...went.sent)
            change.kept.push(
              ...went.failed.map((id) => ({ id, reason: "the email didn't go" })),
              ...went.skipped.map((id) => ({ id, reason: "already invited, or asked not to be" }))
            )
          } catch (error) {
            const reason = describeError(error).replace(/\.$/, "")
            change.kept.push(...ids.slice(start).map((id) => ({ id, reason })))
            break
          }
        }
        return change
      },
      { could: "could not be invited" }
    )

  const action = (ask: InvitationAsk<Row>, to: Row[], many = false): RecordAction => ({
    tick: ask.tick,
    label: many ? ask.manyLabel : ask.label,
    icon: ask.icon,
    refusal: problem,
    view: (dropdown) => <SendQuestion {...dropdown} ask={ask} to={to} onSend={(say) => sendAll(ask, to.map((row) => row.id), say)} />,
  })
  const actionsOf = (row: Row) => [...asks.filter((ask) => ask.ready(row)).map((ask) => action(ask, [row])), open(row)]
  const openRow = rows.find((row) => row.id === search.open)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Row, InvitationSortColumn>
        {...top}
        name={name}
        list={list}
        rows={rows}
        search={{ value: q, label: `Search ${noun.many} to invite by name or email` }}
        filters={{
          filters: [
            {
              id: "status",
              label: "Status",
              all: "All statuses",
              value: status,
              options: standings.map((each) => ({ value: each, label: STATUS[each].label })),
              onPick: (next) => setListSearch({ status: next, page: undefined }),
            },
          ],
          onClear: () => setListSearch({ status: undefined, page: undefined }),
        }}
        main={{ key: "name", label: noun.one[0]!.toUpperCase() + noun.one.slice(1), cell: (row) => ({ lead: lead(row), name: row.name, line: row.email }) }}
        columns={[
          { key: "status" as InvitationSortColumn, label: "Status", sortable: false, width: 130, cell: (row) => <StatusLabel tone={STATUS[row.status].tone}>{STATUS[row.status].label}</StatusLabel> },
          {
            key: "invited",
            label: "Invited on",
            width: 130,
            cell: (row) => (row.sentAt ? formatDate(row.sentAt) : "Never"),
          },
        ]}
        sort={sort}
        direction={direction}
        onSort={onSort}
        usualSort={invitationSortOf({})}
        actions={actionsOf}
        bulk={{
          actions: asks.flatMap((ask) => {
            const to = ticked.filter(ask.ready)
            return to.length ? [action(ask, to, true)] : []
          }),
        }}
        pager={page}
        empty={q.trim() || status ? <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, status: undefined, page: undefined })} /> : nothing}
      />
    ),
    right: {
      label: "Invitation",
      showLabel: "Show the invitation",
      content: openRow ? (
        <RecordFrame
          key={openRow.id}
          avatar={lead(openRow)}
          title={openRow.name}
          line={`Invitation · ${STATUS[openRow.status].label}`}
          status={{ label: STATUS[openRow.status].label, dot: STATUS_DOT[STATUS[openRow.status].tone] }}
          hideLabel="Hide the invitation"
          body={
            <>
              {problem ? <RecordNotice>{problem}</RecordNotice> : null}
              <RecordDetails storageId={`${name}-details`}>
                <PropertyRows>
                  <PropertyFact
                    icon={<CircleDotIcon />}
                    label="Status"
                    value={<StatusLabel tone={STATUS[openRow.status].tone}>{STATUS[openRow.status].label}</StatusLabel>}
                    tip={STATUS_TIPS[openRow.status]}
                  />
                  <PropertyFact icon={<AtSignIcon />} label="Email" value={<ContactLink value={openRow.email} />} tip="Visitors never see who was invited." />
                  <PropertyFact
                    icon={<CalendarCheckIcon />}
                    label="Invited on"
                    value={openRow.sentAt ? <PropertyDate value={openRow.sentAt} /> : "Never"}
                    tone={openRow.sentAt ? "plain" : "empty"}
                  />
                  {details?.(openRow)}
                </PropertyRows>
              </RecordDetails>
              {cards?.(openRow)}
            </>
          }
          footer={
            <RecordFooter
              kind={name}
              defaults={[...asks.map((ask) => ask.tick), open(openRow).tick]}
              label="More for this invitation"
              actions={actionsOf(openRow)}
            />
          }
        />
      ) : (
        <EmptyRecord
          title="Invitation"
          icon={<SendIcon aria-hidden />}
          line={page.total ? `Click a ${noun.one} to see its invitation here.` : q.trim() || status ? NO_MATCH_LINE : "Nobody to invite yet."}
          hideLabel="Hide the invitation"
        />
      ),
    },
  })
}

const STATUS_TIPS: Partial<Record<InvitationStatus, string>> = {
  sent: "One address is invited once for each page.",
  opted_out: "They asked not to be written to again.",
}

/** Who gets it, and what it says. The email goes out the moment it is answered, so it shuts either way. */
function SendQuestion<Row extends Invitation>({
  back,
  onLeave,
  onClose,
  ask,
  to,
  onSend,
}: ActionView & { ask: InvitationAsk<Row>; to: Row[]; onSend: (onProgress: (words: string) => void) => Promise<void> }) {
  const [progress, setProgress] = React.useState("")
  const [run, busy] = useAsyncAction(getOutreachErrorMessage)
  const [one] = to
  const alone = to.length === 1 && one
  const groups = to.length > SEND_GROUP
  return (
    <QuestionView
      back={back}
      onLeave={onLeave}
      busy={busy}
      destructive={false}
      title={alone ? ask.title(alone.name) : `Send ${to.length.toLocaleString()} invitations?`}
      description={
        <span className="wrap-anywhere">
          {alone
            ? `${alone.email} gets one email ${ask.asking}. It can't be taken back.`
            : `Each gets one email ${ask.asking}. They go to ${namesInASentence(to.map((row) => row.name))}${groups ? `, in groups of ${SEND_GROUP}` : ""}. They can't be taken back.`}
        </span>
      }
      confirmLabel={alone ? "Send invitation" : `Send ${to.length.toLocaleString()}`}
      onConfirm={() =>
        void run(async () => {
          try {
            await onSend(setProgress)
          } finally {
            onClose()
          }
        })
      }
    >
      {/* Its line is there before the send starts, so the question never grows under its buttons. */}
      {groups ? (
        <p role="status" className="min-h-5 text-sm font-medium tabular-nums">
          {progress}
        </p>
      ) : null}
    </QuestionView>
  )
}
