import * as React from "react"
import { AlertTriangleIcon, RefreshCwIcon, SendIcon } from "lucide-react"

import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { StatusLabel } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { useEveryProject } from "@/components/social/project-names"
import { ErrorRow } from "@/components/ui/error-row"
import { checkComments, getCommentsErrorMessage, type CommentRow } from "@/lib/api/social/comments"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { plural } from "@/lib/format/plural"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { MAX_CHECKS_PER_PRESS } from "@/lib/social/options"
import { subredditRemovalText, toAnswerText } from "@/lib/social/wording"

import { Hint } from "../hint"
import { accountName, commentActions, CommentRecord, commentStatus, commentTitle } from "./comment-record"

const COLUMNS = ["post", "account", "subreddit", "sent", "upvotes", "replies", "state", "project"] as const
type SortColumn = (typeof COLUMNS)[number]
const directionFor = (column: SortColumn) => (column === "sent" || column === "upvotes" || column === "replies" ? "desc" : "asc")
const NOUN = { one: "comment", many: "comments" }
const nameOf = (row: CommentRow) => commentTitle(row.postTitle)

/** Not read sorts below every reading, so an unread row never passes for a zero. */
const reading = (value: number | null, row: CommentRow) => (row.checkedAt !== null && value !== null ? value : Number.NEGATIVE_INFINITY)

/** Gone first when sorting up, then there, then never read, then deleted by you. */
function stateOrder(row: CommentRow): number {
  if (row.deletedAt) return 3
  if (row.checkedAt === null || row.stillVisible === null) return 2
  return row.stillVisible ? 1 : 0
}

/** The comments a check has read, apart from ones you deleted. */
const readOnes = (rows: readonly CommentRow[]) => rows.filter((row) => !row.deletedAt && row.checkedAt !== null && row.stillVisible !== null)

/**
 * One account's numbers over the comments listed (Features task Part 5), counted as its row on Accounts counts
 * them: upvotes, replies and removed from the comments read so far.
 */
function accountNumbersLine(account: CommentRow["account"], rows: CommentRow[]): string {
  const read = readOnes(rows)
  const sum = (pick: (row: CommentRow) => number | null) => read.reduce((total, row) => total + (pick(row) ?? 0), 0)
  const name = account.handle ? `u/${account.handle}` : "This account"
  if (!read.length) return `${name}: ${rows.length} sent, none checked yet.`
  const removed = read.filter((row) => !row.stillVisible).length
  const upvotes = sum((row) => row.upvotes)
  const replies = sum((row) => row.replyCount)
  return `${name}: ${rows.length} sent, ${read.length} checked, ${upvotes} ${plural(upvotes, "upvote")}, ${replies} ${plural(replies, "reply", "replies")}, ${removed} removed.`
}

/** How many checked comments are gone in each subreddit, by lower-case name. */
function removalsBySubreddit(rows: readonly CommentRow[]): Map<string, { removed: number; checked: number }> {
  const counts = new Map<string, { removed: number; checked: number }>()
  for (const row of readOnes(rows)) {
    const key = row.subreddit.toLowerCase()
    const count = counts.get(key) ?? { removed: 0, checked: 0 }
    count.checked += 1
    if (!row.stillVisible) count.removed += 1
    counts.set(key, count)
  }
  return counts
}

/** What Sent and Failed are handed by the module: its tabs, its Filter and the rest of the one header. */
export type CommentsListProps = {
  frame: CrmFrame
  tabs: React.ReactNode
  filter: React.ReactNode
  view: React.ReactNode
  primary: React.ReactNode
  menuItems: { label: string; icon: React.ReactNode; onClick: () => void }[]
  search: { q?: string; open?: string; page?: number; size?: number }
  error: string | null
  refresh: () => Promise<void>
  windows: React.ReactNode
}

/**
 * Sent, the last of Reddit's own lists in the Commenting block: every comment
 * the project's accounts sent, and what became of it: upvotes, how many
 * replies sit under it, whether it is still there and who sent it. A reading
 * needs the browser, so Check again writes a job and the list is asked again
 * every two seconds until it is done. A comment nobody has checked says so
 * rather than showing 0 replies. The comment opens on the right with its
 * replies (`comment-record.tsx`), which is where the bell's reply and removal
 * notices lead.
 */
export function SentList({
  rows,
  account,
  loading,
  search,
  error,
  refresh,
  ...header
}: CommentsListProps & {
  rows: CommentRow[]
  /** The one account Filter shows, whose numbers lead the list; null for every account's. */
  account: CommentRow["account"] | null
  loading: boolean
}) {
  const everyProject = useEveryProject()
  const guest = Boolean(usePromoGuest())
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<SortColumn>("content-comments-sent", COLUMNS, { sort: "sent", direction: "desc" }, directionFor)
  const removals = React.useMemo(() => removalsBySubreddit(rows), [rows])
  const found = sortRows(
    rows.filter((row) => !needle || `${row.postTitle}\n${row.subreddit}\n${row.text}\n${row.account.handle}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      post: (row) => row.postTitle.toLowerCase(),
      project: (row) => row.project?.name.toLowerCase() ?? "",
      account: (row) => row.account.handle.toLowerCase() || "~",
      subreddit: (row) => row.subreddit.toLowerCase(),
      sent: (row) => new Date(row.postedAt).getTime(),
      upvotes: (row) => reading(row.upvotes, row),
      replies: (row) => reading(row.replyCount, row),
      state: stateOrder,
    }
  )
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const work = useRecordWork({ describeError: getCommentsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows: found,
    nameOf,
    search,
    known: loading || openRow !== null,
    filterKey: `${q}|${account?.id ?? ""}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getCommentsErrorMessage,
  })

  return header.frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows: header.windows,
    middle: (
      <PageList<CommentRow, SortColumn>
        name="content-comments-sent"
        list={list}
        rows={shown}
        tabs={header.tabs}
        search={{ value: q, label: "Search comments by their words, post, subreddit or account" }}
        filter={header.filter}
        view={header.view}
        primary={header.primary}
        menuItems={header.menuItems}
        notice={account ? accountNumbersLine(account, rows) : null}
        main={{
          key: "post",
          label: "Post",
          cell: (row) => ({
            name: nameOf(row),
            line: (
              <>
                <span className="@lg:hidden">{[everyProject ? row.project?.name : null, `r/${row.subreddit}`, accountName(row.account.handle)].filter(Boolean).join(" · ")}</span>
                <span className="hidden @lg:inline">
                  {row.editedAt ? "Edited · " : ""}
                  {row.text}
                </span>
              </>
            ),
          }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project" as const, label: "Project", className: "hidden md:hidden @4xl:table-cell", cellClassName: "max-w-32", cell: (row: CommentRow) => <span className="block truncate">{row.project?.name}</span> }]
            : []),
          { key: "account", label: "Account", className: "hidden md:hidden @5xl:table-cell", cellClassName: "max-w-32", cell: (row) => <span className="block truncate">{accountName(row.account.handle)}</span> },
          {
            key: "subreddit",
            label: "Where",
            className: "hidden md:hidden @6xl:table-cell",
            cellClassName: "max-w-36",
            cell: (row) => {
              const removal = subredditRemovalText(removals.get(row.subreddit.toLowerCase()) ?? { removed: 0, checked: 0 })
              return (
                <span className="flex min-w-0 items-center gap-1">
                  <span className="truncate">r/{row.subreddit}</span>
                  {removal ? (
                    <Hint label={`r/${row.subreddit}: ${removal}, of your checked comments there.`}>
                      <AlertTriangleIcon className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-label={removal} />
                    </Hint>
                  ) : null}
                </span>
              )
            },
          },
          { key: "sent", label: "Sent", className: "hidden md:hidden @2xl:table-cell", cell: (row) => <When at={row.postedAt} /> },
          { key: "upvotes", label: "Upvotes", className: "hidden md:hidden @3xl:table-cell", cellClassName: "tabular-nums", cell: (row) => <Reading value={row.checkedAt ? row.upvotes : null} empty={row.checkedAt ? "Hidden" : "Not read"} /> },
          {
            key: "replies",
            label: "Replies",
            className: "hidden md:hidden @xl:table-cell",
            cellClassName: "tabular-nums whitespace-nowrap",
            cell: (row) =>
              row.checkedAt && row.replyCount !== null ? [row.replyCount.toLocaleString(), toAnswerText(row.toAnswer)].filter(Boolean).join(", ") : <Reading value={null} empty="Not read" />,
          },
          {
            key: "state",
            label: "Still there",
            cell: (row) => {
              const status = commentStatus(row)
              return (
                <Hint label={row.changeError || status.detail}>
                  <span>
                    <StatusLabel tone={row.changeError ? "wrong" : status.tone}>{status.label}</StatusLabel>
                  </span>
                </Hint>
              )
            },
          },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={(row) => commentActions(row, work, guest)}
        bulk={{
          actions: [
            {
              tick: "check",
              label: "Check again",
              icon: RefreshCwIcon,
              act: () =>
                void work.run(() =>
                  list.changeMany(
                    list.ticked,
                    async () => {
                      // One click's worth go now, and the rest stay ticked for the next.
                      const { completed, skipped } = await checkComments(list.ticked.slice(0, MAX_CHECKS_PER_PRESS))
                      return {
                        done: completed,
                        same: [],
                        kept: [
                          ...skipped.map((id) => ({ id, reason: "it is being read already, or you deleted it" })),
                          ...list.ticked.slice(MAX_CHECKS_PER_PRESS).map((id) => ({ id, reason: `${MAX_CHECKS_PER_PRESS} go at a time` })),
                        ],
                      }
                    },
                    { could: "could not be checked" }
                  )
                ),
            },
          ],
        }}
        instead={error && !rows.length ? <ErrorRow message={error} onRetry={() => void refresh()} className="p-4" /> : undefined}
        empty={
          loading ? null : needle ? (
            <NoMatches words={q} noun="comments" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>{everyProject ? "Nothing sent from any project yet." : "Nothing sent from this project yet."}</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Comment",
      showLabel: "Show the comment",
      content: openRow ? (
        <CommentRecord key={openRow.id} row={openRow} work={work} />
      ) : loading ? null : (
        <EmptyRecord title="Comment" icon={<SendIcon aria-hidden />} line={needle ? NO_MATCH_LINE : "A comment you send opens here, with the replies under it."} hideLabel="Hide the comment" />
      ),
    },
  })
}

/** A figure a check reads, and what it says until then. */
function Reading({ value, empty }: { value: number | null; empty: string }) {
  return value === null ? <span className="text-muted-foreground">{empty}</span> : value.toLocaleString()
}
