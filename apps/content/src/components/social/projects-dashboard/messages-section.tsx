import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { MessageSquareIcon } from "lucide-react"

import { type ListFilter, useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmWideRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { NetworkIcon } from "@/components/social/network-icon"
import { canSkip, InboxRecord, inboxStatus, skipAction } from "@/components/social/phone-apps/inbox-record"
import { ErrorRow } from "@/components/ui/error-row"
import { getPhoneAppErrorMessage, loadMessages, type InboxRow } from "@/lib/api/social/phone-apps"
import { useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { accountNameWords, isNetwork, NETWORK_NAMES, NETWORKS } from "@/lib/social/networks"
import type { ProjectsSearch } from "@/lib/social/projects-dashboard-search"

const COLUMNS = ["from", "account", "status", "when"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "conversation", many: "messages" }
const nameOf = (row: InboxRow) => row.thread

/** How often the list asks again while an answer is on its way. */
const SENDING_POLL_MS = 3_000

const directionFor = (column: Column) => (column === "when" ? "desc" : "asc")

/**
 * The Messages section (Tyler, 12 Nov 2026): every account's direct
 * messages on every network, newest first, read off a phone after its
 * notification said one arrived, or off an X or LinkedIn browser on a clock
 * (`workspace/docs/messages-dashboard.md`). The conversation opens on the
 * right, with a suggested answer in the account's voice. Nothing is sent until
 * Send is clicked, and once answered or skipped the conversation is deleted,
 * words and all.
 *
 * The Projects block narrows the list to the conversations written to that
 * project's accounts.
 */
export function MessagesSection({
  initial,
  search,
  projectId,
  frame,
}: {
  initial: InboxRow[]
  search: ProjectsSearch
  projectId: string
  frame: CrmFrame
}) {
  const router = useRouter()
  const owner = useKeptOwner()
  const [all, setAll] = React.useState(initial)
  const [error, setError] = React.useState<string | null>(null)
  const q = search.q ?? ""
  const platform = search.platform ?? null
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-messages", COLUMNS, { sort: "when", direction: "desc" }, directionFor)

  const refresh = React.useCallback(
    (): Promise<void> =>
      loadMessages().then(
        (next) => {
          setAll(next)
          setError(null)
        },
        (failure: unknown) => setError(getPhoneAppErrorMessage(failure))
      ),
    []
  )
  // An answer on its way is waited on, so the row says when it went.
  const sending = all.some((row) => row.status === "sending")
  React.useEffect(() => {
    if (!sending) return
    const timer = setInterval(() => void refresh(), SENDING_POLL_MS)
    return () => clearInterval(timer)
  }, [refresh, sending])

  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const needle = q.trim().toLowerCase()
    return all
      .filter((row) => !projectId || row.account.projectId === projectId)
      .filter((row) => !platform || row.platform === platform)
      .filter(
        (row) =>
          !needle || [row.thread, row.author, row.account.handle, ...row.lines.map((line) => line.text)].some((value) => value.toLowerCase().includes(needle))
      )
      .sort((a, b) => {
        if (sort === "account") return (a.account.handle || "~").localeCompare(b.account.handle || "~") * sign
        if (sort === "status") return a.status.localeCompare(b.status) * sign
        if (sort === "from") return a.thread.localeCompare(b.thread) * sign
        return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * sign
      })
  }, [all, direction, platform, projectId, q, sort])
  const openRow = rows.find((row) => row.id === search.open) ?? null

  /** After a skip or a send, the list and the route's copy behind the left panel's counts read again. */
  const changed = React.useCallback(async () => {
    await refresh()
    void router.invalidate()
  }, [refresh, router])
  const work = useRecordWork({ describeError: getPhoneAppErrorMessage, refresh: changed })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    tickable: canSkip,
    search,
    known: openRow !== null,
    filterKey: `${q}|${platform}|${projectId}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getPhoneAppErrorMessage,
  })

  const filters = useListFilters({
    list: "messages",
    search,
    fresh: initial,
    describeError: getPhoneAppErrorMessage,
    filters: [{ key: "platform", label: "Network", any: "All networks", options: NETWORKS.map((network): [string, string] => [network, NETWORK_NAMES[network]]) }] satisfies ListFilter[],
  })

  const skipThese = (ids: readonly string[]) => skipAction({ ids, leave: true, list, work, owner })
  const actionsOf = (row: InboxRow): RecordAction[] => (canSkip(row) ? [skipThese([row.id])] : [])
  const narrowed = Boolean(q.trim()) || filters.count > 0

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<InboxRow, Column>
        name="content-messages"
        list={list}
        rows={shown}
        heading={{ icon: MessageSquareIcon, label: "Messages" }}
        search={{ value: q, label: "Search messages by name or words" }}
        filter={filters.filter}
        above={
          error ? (
            <CrmWideRow>
              <ErrorRow message={error} onRetry={() => void refresh()} />
            </CrmWideRow>
          ) : undefined
        }
        main={{
          key: "from",
          label: "Conversation",
          cell: (row) => {
            const last = row.lines[row.lines.length - 1]
            return {
              name: row.thread,
              lead: isNetwork(row.platform) ? <NetworkIcon network={row.platform} /> : undefined,
              children: last ? <span className="hidden min-w-0 truncate text-xs text-muted-foreground @lg:inline">{last.text}</span> : null,
              narrow: [inboxStatus(row).label, accountNameWords(row.platform, row.account.handle)].join(" · "),
            }
          },
        }}
        columns={[
          {
            key: "account",
            label: "To",
            className: "hidden md:hidden @2xl:table-cell",
            cellClassName: "max-w-48",
            cell: (row) => <span className="block truncate">{accountNameWords(row.platform, row.account.handle)}</span>,
          },
          { key: "status", label: "Status", className: "hidden md:hidden @md:table-cell", cell: (row) => <StatusLabel tone={inboxStatus(row).tone}>{inboxStatus(row).label}</StatusLabel> },
          { key: "when", label: "Last message", className: "hidden md:hidden @xl:table-cell", cell: (row) => <When at={row.updatedAt} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [skipThese(list.ticked)] }}
        empty={
          narrowed ? (
            <NoMatches words={q} noun="messages" onClear={filters.clearAll} />
          ) : (
            "No messages waiting. A conversation shows here once an account's phone or browser reads one."
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Conversation",
      showLabel: "Show the conversation",
      content: openRow ? (
        <InboxRecord key={openRow.id} row={openRow} actions={actionsOf(openRow)} onChanged={changed} />
      ) : (
        <EmptyRecord
          title="Conversation"
          icon={<MessageSquareIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "A conversation opens here to answer once one comes in."}
          hideLabel="Hide the conversation"
        />
      ),
    },
  })
}
