import * as React from "react"
import { MessageSquareIcon } from "lucide-react"

import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import type { ProjectMenuMore } from "@/components/content-app/project-top"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { canSkip, InboxRecord, inboxStatus, skipAction } from "@/components/social/phone-apps/inbox-record"
import { getPhoneAppErrorMessage, type InboxRow } from "@/lib/api/social/phone-apps"
import { useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { accountNameWords, type Network } from "@/lib/social/networks"

type CommentColumn = "comment" | "account" | "status" | "when"
const SORTS: readonly CommentColumn[] = ["comment", "account", "status", "when"]
const directionFor = (column: CommentColumn) => (column === "when" ? "desc" : "asc")
const NOUN = { one: "comment", many: "comments" }
const nameOf = (row: InboxRow) => `The comment by ${row.author}`

/**
 * Comments left under this project's posts on a network (phone farm part 37),
 * read when the app's notification said one arrived. The open one is on the
 * right with a suggested answer; nothing is sent until Send is clicked. Skip
 * puts one away without answering, and it stays listed as Skipped.
 */
export function NetworkComments({
  network,
  rows: all,
  reading,
  emptyText,
  search,
  linked,
  tabs,
  newPost,
  projectMenu,
  refresh,
  frame,
}: {
  network: Network
  rows: InboxRow[]
  /** While the comments are read, what shows in place of an empty line. */
  reading: React.ReactNode
  emptyText: string
  search: { q?: string; open?: string; page?: number; size?: number }
  /** The comment a link named, which a phone shows on arrival. */
  linked?: string
  tabs: React.ReactNode
  newPost: React.ReactNode
  projectMenu: ProjectMenuMore
  refresh: () => Promise<void>
  frame: CrmFrame
}) {
  const owner = useKeptOwner()
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<CommentColumn>(
    `content-app-comments-${network}`,
    SORTS,
    { sort: "when", direction: "desc" },
    directionFor
  )
  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const needle = q.trim().toLowerCase()
    return all
      .filter((row) => !needle || [row.author, row.thread, row.account.handle, ...row.lines.map((line) => line.text)].some((value) => value.toLowerCase().includes(needle)))
      .sort((a, b) => {
        if (sort === "account") return sign * (a.account.handle || "~").localeCompare(b.account.handle || "~")
        if (sort === "status") return sign * a.status.localeCompare(b.status)
        if (sort === "when") return sign * (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime())
        return sign * a.author.localeCompare(b.author)
      })
  }, [all, direction, q, sort])
  const openRow = all.find((row) => row.id === search.open) ?? null

  const work = useRecordWork({ describeError: getPhoneAppErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    tickable: canSkip,
    search,
    known: openRow !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getPhoneAppErrorMessage,
  })
  const skipThese = (ids: readonly string[]) => skipAction({ ids, leave: false, list, work, owner })
  const actionsOf = (row: InboxRow): RecordAction[] => (canSkip(row) ? [skipThese([row.id])] : [])

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor ?? (linked && linked === search.open ? linked : undefined),
    middle: (
      <PageList<InboxRow, CommentColumn>
        name="content-network-comments"
        list={list}
        rows={shown}
        tabs={tabs}
        search={{ value: q, label: "Search comments by name or words" }}
        primary={newPost}
        projectMenu={projectMenu}
        main={{
          key: "comment",
          label: "Comment",
          cell: (row) => ({
            name: `${row.author}: ${row.lines[row.lines.length - 1]?.text ?? ""}`,
            lead: <MessageSquareIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
            line: row.thread ? `Under "${row.thread}"` : "Under one of its posts",
            strong: row.status === "open",
          }),
        }}
        columns={[
          {
            key: "account",
            label: "On a post by",
            className: "hidden md:hidden @4xl:table-cell",
            cellClassName: "max-w-32",
            cell: (row) => <span className="block truncate">{accountNameWords(network, row.account.handle)}</span>,
          },
          { key: "status", label: "Status", className: "hidden md:hidden @md:table-cell", cell: (row) => <StatusLabel tone={inboxStatus(row).tone}>{inboxStatus(row).label}</StatusLabel> },
          { key: "when", label: "Read", className: "hidden md:hidden @2xl:table-cell", cell: (row) => <When at={row.updatedAt} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [skipThese(list.ticked)] }}
        empty={reading ?? (q.trim() ? <NoMatches words={q} noun="comments" onClear={() => setListSearch({ q: undefined, page: undefined })} /> : emptyText)}
        pager={pager}
      />
    ),
    right: {
      label: "Comment",
      showLabel: "Show the comment",
      content: openRow ? (
        <InboxRecord key={openRow.id} row={openRow} actions={actionsOf(openRow)} onChanged={refresh} />
      ) : (
        <EmptyRecord
          title="Comment"
          icon={<MessageSquareIcon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : "A comment opens here to answer once one comes in."}
          loading={Boolean(reading)}
          hideLabel="Hide the comment"
        />
      ),
    },
  })
}
