import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner, useKeptPath } from "@/lib/content-app/kept-in-browser"
import { NoMatches } from "@/components/content-app/no-matches"
import { useNavigate } from "@tanstack/react-router"
import {
  AlertTriangleIcon,
  Loader2Icon,
  RefreshCwIcon,
  ReplyIcon,
} from "lucide-react"

import { CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { useShowMore } from "@/components/content-app/show-more"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SearchToggle } from "@/components/shared/search-toggle"
import {
  type TableHeaderColumn,
} from "@/components/shared/sortable-table-header"
import { usePromoGuest, usePromoShell } from "@/components/social/guest/guest-mode"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Switch } from "@/components/ui/switch"
import { TableCell } from "@/components/ui/table"
import {
  checkComments,
  deleteComment,
  editComment,
  getCommentsErrorMessage,
  getReplyErrorMessage,
  loadComments,
  loadFailures,
  markNotExample,
  type CommentRow,
  type FailureRow,
} from "@/lib/api/social/comments"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { formatTimeAgo } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useSelection } from "@/lib/hooks/use-selection"
import { MAX_CHECKS_PER_PRESS } from "@/lib/social/options"
import {
  commentStateWords,
  postedDateText,
  subredditRemovalText,
  toAnswerText,
} from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

import { Hint } from "../hint"
import { HeaderActions } from "../header-actions"
import { LINE, TitledCell } from "../titled-cell"
import { useEveryProject, useProjectPrefix } from "../project-names"
import { CommentRepliesDialog } from "./comment-replies-dialog"
import { EditCommentDialog } from "./edit-comment-dialog"
import { FailedTable } from "./failed-table"

/** How often to ask again while a check, a delete or an edit is waiting or running. */
const POLL_MS = 2_000

export type CommentsTab = "sent" | "failed"

type CommentsPage = { comments: CommentRow[]; failures: FailureRow[] }

type SortColumn = "post" | "account" | "subreddit" | "sent" | "upvotes" | "replies" | "state" | "example"
const SORTS: readonly SortColumn[] = ["post", "account", "subreddit", "sent", "upvotes", "replies", "state", "example"]

const COLUMNS: TableHeaderColumn<SortColumn>[] = [
  { key: "post", label: "Post", column: "main", className: "min-w-40" },
  // The table sits in the project's middle column, so its columns go by the
  // column's width, not the window's. Every column takes 1,287px, so
  // narrower than 82rem the account and when it was sent fold into a line
  // under the post's title, and narrower than 68rem the subreddit, whether it
  // is still there, its upvotes and its replies fold into a second one.
  // Otherwise the row is wider than the column and its switch and buttons go
  // off the edge: 1,076px of columns in a 710px column at a 1440px window,
  // and 1,287px in 1,035px at 2000px, measured 15 Oct 2026.
  { key: "account", label: "Account", column: "meta", className: "hidden @[82rem]:table-cell" },
  { key: "subreddit", label: "Subreddit", column: "meta", className: "hidden @[68rem]:table-cell" },
  { key: "sent", label: "Sent", column: "meta", className: "hidden @[82rem]:table-cell" },
  { key: "upvotes", label: "Upvotes", column: "meta", className: "hidden text-right @[68rem]:table-cell" },
  { key: "replies", label: "Replies", column: "meta", className: "hidden text-right @[68rem]:table-cell" },
  { key: "state", label: "Still there", column: "meta", className: "hidden @[68rem]:table-cell" },
  // Sorts the examples in use first (Tyler, 1 Dec 2026: "Every table header should be sortable").
  // Not on a phone, where with it the list ran past the screen.
  { key: "example", label: "Voice example", column: "meta", className: "hidden @sm:table-cell" },
]

/** Not read sorts below every reading, so an unread row never passes for a zero. */
function reading(value: number | null, checked: boolean): number {
  return checked && value !== null ? value : Number.NEGATIVE_INFINITY
}

/** Gone first when sorting up, then there, then never read, then deleted by you. */
function stateOrder(row: CommentRow): number {
  if (row.deletedAt) return 3
  if (row.checkedAt === null || row.stillVisible === null) return 2
  return row.stillVisible ? 1 : 0
}

function compare(a: CommentRow, b: CommentRow, column: SortColumn): number {
  switch (column) {
    case "account":
      return (a.account.handle || "~").localeCompare(b.account.handle || "~")
    case "subreddit":
      return a.subreddit.localeCompare(b.subreddit)
    case "sent":
      return new Date(a.postedAt).getTime() - new Date(b.postedAt).getTime()
    case "upvotes":
      return reading(a.upvotes, a.checkedAt !== null) - reading(b.upvotes, b.checkedAt !== null)
    case "replies":
      return reading(a.replyCount, a.checkedAt !== null) - reading(b.replyCount, b.checkedAt !== null)
    case "state":
      return stateOrder(a) - stateOrder(b)
    case "example":
      return Number(a.notExample) - Number(b.notExample)
    default:
      return a.postTitle.localeCompare(b.postTitle)
  }
}

/** Only an address on Reddit is ever opened from a stored value. */
function openOnReddit(url: string) {
  if (url.startsWith("https://www.reddit.com/")) window.open(url, "_blank", "noopener,noreferrer")
}

/**
 * How many checked comments are gone in each subreddit, by lower-case name.
 * Only comments a check has read count, and ones you deleted never do.
 */
/**
 * One account's numbers over the comments listed (Features task Part 5), counted as its row on Accounts counts
 * them: upvotes, replies and removed from the comments read so far.
 */
function accountNumbersLine(account: CommentRow["account"], rows: CommentRow[]): string {
  const read = rows.filter((row) => !row.deletedAt && row.checkedAt !== null && row.stillVisible !== null)
  const sum = (pick: (row: CommentRow) => number | null) => read.reduce((total, row) => total + (pick(row) ?? 0), 0)
  const name = account.handle ? `u/${account.handle}` : "This account"
  if (!read.length) return `${name}: ${rows.length} sent, none checked yet.`
  const removed = read.filter((row) => !row.stillVisible).length
  const upvotes = sum((row) => row.upvotes)
  const replies = sum((row) => row.replyCount)
  return `${name}: ${rows.length} sent, ${read.length} checked, ${upvotes} ${plural(upvotes, "upvote")}, ${replies} ${plural(replies, "reply", "replies")}, ${removed} removed.`
}

function removalsBySubreddit(rows: CommentRow[]): Map<string, { removed: number; checked: number }> {
  const counts = new Map<string, { removed: number; checked: number }>()
  for (const row of rows) {
    if (row.deletedAt || row.checkedAt === null || row.stillVisible === null) continue
    const key = row.subreddit.toLowerCase()
    const count = counts.get(key) ?? { removed: 0, checked: 0 }
    count.checked += 1
    if (!row.stillVisible) count.removed += 1
    counts.set(key, count)
  }
  return counts
}

/**
 * The Sent tab of Reddit's lists in the Commenting block: every comment the
 * project's accounts sent, and what became of it, with what did not go out on
 * a list of its own. Tyler, 14 Oct 2026: "Today and comments can be part of
 * the views tabs". Your own posts, and the posts that did not go out, are on
 * the project's dashboard since 5 Nov 2026 (part 9 of
 * `workspace/tasks/Projects/commenting-dashboard.md`). A comment counts toward
 * the project its account is in now.
 *
 * Sent: upvotes, how many replies sit under it, whether it is still there and
 * who sent it. A reading needs the browser, so Check writes a job and the
 * screen asks again every two seconds until it is done. A comment nobody has
 * checked says so rather than showing 0 replies. Edit and Delete change it on
 * Reddit from the account that sent it.
 *
 * Failed: comments and answers that never reached Reddit, read off their
 * jobs, with Try again, which puts the words back in the box and never sends
 * them by itself.
 *
 * The lists are read when the tab opens. In the address, `?list=failed` picks
 * Failed, `?replies=<id>` opens a comment's Replies window and
 * `?comment=<id>` shows that one comment, which is where the bell's reply and
 * removal notices lead.
 */
export function CommentsDashboard({
  projectId,
  among,
  list,
  repliesId,
  commentId,
  onFailedCount,
  accountId,
  onAccounts,
}: {
  /** How many comments failed, for the header ⋮'s Failed comments, once the lists are read. */
  onFailedCount: (count: number) => void
  /** Filter's Account: Sent lists only this account's comments (Features task Part 5). */
  accountId?: string
  /** The accounts Sent's comments came from, for Filter's Account row, once the lists are read. */
  onAccounts?: (accounts: { id: string; label: string }[]) => void
  /** The project whose comments are listed; null lists every project's, each naming its project. */
  projectId: string | null
  /** With no project named, the projects listed: those commenting on Reddit (`commenting.md`). */
  among: readonly string[]
  list: CommentsTab
  /** The comment whose Replies window the address opens. */
  repliesId?: string
  /** One comment the address shows on its own. */
  commentId?: string
}) {
  const navigate = useNavigate()
  const [lists, setLists] = React.useState<CommentsPage | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const setSearch = React.useCallback(
    (patch: { list?: CommentsTab; replies?: string; comment?: string; sender?: string }) =>
      void navigate({
        to: ".",
        search: (previous: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...previous, ...patch }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          if (next.list === "sent") delete next.list
          return next
        },
      }),
    [navigate]
  )

  const refresh = React.useCallback(
    (): Promise<void> =>
      Promise.all([loadComments(projectId), loadFailures(projectId)]).then(
        ([comments, failures]) => {
          // Every list is read whole and narrowed to this project here: the
          // lists are one person's, and each row already says its project.
          // A failed post of your own is listed beside your posts instead.
          const listed = (id: string | null | undefined) => (projectId ? id === projectId : Boolean(id && among.includes(id)))
          const failed = failures.filter((row) => listed(row.projectId) && row.kind !== "submit")
          const sent = comments.filter((row) => listed(row.project?.id))
          setLists({ comments: sent, failures: failed })
          onFailedCount(failed.length)
          const accounts = new Map(sent.map((row) => [row.account.id, row.account.handle ? `u/${row.account.handle}` : "Reddit account, not signed in"]))
          onAccounts?.([...accounts].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label)))
          setError(null)
        },
        (failure: unknown) => setError(getCommentsErrorMessage(failure))
      ),
    [projectId, among, onFailedCount, onAccounts]
  )

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  // Asks again only while a check, a delete or an edit is waiting or running.
  const anyWorking = Boolean(lists?.comments.some((row) => row.checking || row.changing !== null))
  React.useEffect(() => {
    if (!anyWorking) return
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [anyWorking, refresh])

  if (!lists) {
    return error ? (
      <ErrorRow message={error} onRetry={() => void refresh()} />
    ) : (
      null
    )
  }

  if (list === "failed") {
    return (
      <FailedTable
        failures={lists.failures}
        error={error}
        onRefresh={refresh}
        onOpenReplies={(id) => setSearch({ list: "sent", replies: id })}
      />
    )
  }

  const fromAccount = accountId ? lists.comments.filter((row) => row.account.id === accountId) : lists.comments
  return (
    <SentTable
      rows={fromAccount}
      account={accountId ? (lists.comments.find((row) => row.account.id === accountId)?.account ?? null) : null}
      onEveryAccount={() => setSearch({ sender: undefined })}
      error={error}
      onRefresh={refresh}
      repliesId={repliesId ?? null}
      onReplies={(id) => setSearch({ replies: id ?? undefined })}
      commentId={commentId ?? null}
      onShowAll={() => setSearch({ comment: undefined })}
    />
  )
}

function SentTable({
  rows,
  account,
  onEveryAccount,
  error,
  onRefresh,
  repliesId,
  onReplies,
  commentId,
  onShowAll,
}: {
  rows: CommentRow[]
  /** The one account Filter shows, whose numbers lead the list; null for every account's. */
  account: CommentRow["account"] | null
  onEveryAccount: () => void
  error: string | null
  onRefresh: () => Promise<void>
  repliesId: string | null
  onReplies: (commentId: string | null) => void
  commentId: string | null
  onShowAll: () => void
}) {
  const everyProject = useEveryProject()
  const projectPrefix = useProjectPrefix()
  const { rowsPerPage } = usePromoShell()
  // A guest sent from Project may correct a comment's words, never delete it
  // from Reddit, and has no say in which comments teach the AI.
  const guest = usePromoGuest()
  const columns = guest ? COLUMNS.filter((column) => column.key !== "example") : COLUMNS
  // Kept per page after a reload too (coming-back.md).
  const [search, setSearch] = useKept(keptKey("comments-search", useKeptOwner(), useKeptPath()), "", isString)
  const { sort, direction, toggleSort } = useRememberedTableSort<SortColumn>("content-comments-sent", SORTS, { sort: "sent", direction: "desc" })
  const selection = useSelection()
  const [queueing, setQueueing] = React.useState<Set<string>>(new Set())
  const [marking, setMarking] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<string | null>(null)
  const [deleting, setDeleting] = React.useState<CommentRow | null>(null)
  const [deleteBusy, setDeleteBusy] = React.useState(false)
  const openRow = repliesId ? (rows.find((row) => row.id === repliesId) ?? null) : null
  const editRow = editing ? (rows.find((row) => row.id === editing) ?? null) : null

  const removals = React.useMemo(() => removalsBySubreddit(rows), [rows])

  const shown = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    const factor = direction === "asc" ? 1 : -1
    return rows
      .filter((row) => !commentId || row.id === commentId)
      .filter(
        (row) =>
          !query ||
          row.postTitle.toLowerCase().includes(query) ||
          row.subreddit.toLowerCase().includes(query) ||
          row.text.toLowerCase().includes(query) ||
          row.account.handle.toLowerCase().includes(query)
      )
      .sort((a, b) => factor * compare(a, b, sort))
  }, [commentId, direction, rows, search, sort])

  // A long list draws a page's worth at a time, with Show more under it, where it had a pager.
  const more = useShowMore(shown.length, rowsPerPage, `${search}|${sort}|${direction}|${commentId ?? ""}`)
  const visible = shown.slice(0, more.count)
  const visibleIds = visible.map((row) => row.id)

  async function check(picked: string[]) {
    // Ticks survive Show more and searching, so more than one press's worth can
    // be ticked. The first ones go now and the toast says how many are left.
    const ids = picked.slice(0, MAX_CHECKS_PER_PRESS)
    const left = picked.length - ids.length
    setQueueing(new Set(ids))
    try {
      await checkComments(ids)
      if (left) {
        selection.setSelected((current) => new Set([...current].filter((id) => !ids.includes(id))))
      } else {
        selection.clear()
      }
      await onRefresh()
    } catch (failure) {
      showErrorToast(getCommentsErrorMessage(failure))
    } finally {
      setQueueing(new Set())
    }
  }

  async function setExample(row: CommentRow, useIt: boolean) {
    setMarking(row.id)
    try {
      await markNotExample(row.id, !useIt)
      await onRefresh()
    } catch (failure) {
      showErrorToast(getCommentsErrorMessage(failure))
    } finally {
      setMarking(null)
    }
  }

  const only = commentId ? rows.find((row) => row.id === commentId) : null

  return (
    <>
        <CommentRepliesDialog
          commentId={repliesId}
          checkedAt={openRow?.checkedAt ?? null}
          checking={Boolean(openRow?.checking) || (repliesId !== null && queueing.has(repliesId))}
          onCheck={(id) => check([id])}
          onClose={() => {
            onReplies(null)
            // The "to answer" counts move once an answer lands.
            void onRefresh()
          }}
        />
        <EditCommentDialog
          comment={editRow}
          onClose={() => setEditing(null)}
          onSave={async (id, text) => {
            try {
              await editComment(id, text)
              await onRefresh()
            } catch (failure) {
              showErrorToast(getReplyErrorMessage(failure))
              throw failure
            }
          }}
        />
        <ConfirmDialog
          open={deleting !== null}
          onOpenChange={(open) => {
            if (!open && !deleteBusy) setDeleting(null)
          }}
          title="Delete this comment from Reddit?"
          description={
            deleting
              ? `It is deleted from Reddit by ${deleting.account.handle ? `u/${deleting.account.handle}` : "the account that sent it"}, which cannot be undone. Content keeps its record here, marked deleted by you.`
              : ""
          }
          confirmLabel="Delete from Reddit"
          loading={deleteBusy}
          onConfirm={async () => {
            if (!deleting) return
            setDeleteBusy(true)
            try {
              await deleteComment(deleting.id)
              setDeleting(null)
              await onRefresh()
            } catch (failure) {
              showErrorToast(getReplyErrorMessage(failure))
            } finally {
              setDeleteBusy(false)
            }
          }}
        />
        <HeaderActions>
          <>
            {/* First, in the header's search spot (Tyler, 28 Nov 2026: "search comment in the wrong spot"). */}
            <SearchToggle
              name="comment-search"
              label="Search comments"
              placeholder="Search comments…"
              value={search}
              onChange={setSearch}
            />
            {selection.selected.size ? (
              <DashboardToolbarButton
                type="button"
                variant="outline"
                disabled={queueing.size > 0}
                onClick={() => void check([...selection.selected])}
              >
                {queueing.size ? <Loader2Icon className="size-4 animate-spin" /> : <RefreshCwIcon className="size-4" />}
                Check ({selection.selected.size})
              </DashboardToolbarButton>
            ) : null}
          </>
        </HeaderActions>
        {/* Every list in Content is the same table, `CrmTable` (Tyler, 1 Dec 2026: "why not make all the tables
            share the same styling?"). Its own container, so the columns go by this list's width. */}
        <div className="@container flex min-h-0 flex-1 flex-col">
          {error ? <ErrorRow message={error} onRetry={() => void onRefresh()} /> : null}
          {commentId ? (
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <span className="text-sm text-muted-foreground">
                {only ? `Showing your comment on ${only.postTitle || "a post with no title"}.` : "That comment is not in this list any more."}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={onShowAll}>
                Show every comment
              </Button>
            </div>
          ) : null}
          {account ? (
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <span className="text-sm text-muted-foreground">{accountNumbersLine(account, rows)}</span>
              <Button type="button" variant="outline" size="sm" onClick={onEveryAccount}>
                Every account
              </Button>
            </div>
          ) : null}
          <CrmTable<SortColumn>
            columns={columns}
            sort={sort}
            direction={direction}
            onSort={toggleSort}
            // The tick boxes stay on here, as they were; Check (n) in the header reads the ticked ones again.
            select={{ noun: "comments", checked: selection.selectAllState(visibleIds), onToggle: () => selection.toggleVisible(visibleIds) }}
            empty={
              shown.length
                ? null
                : rows.length
                  ? (
                      <NoMatches
                        words={search}
                        noun="comments"
                        onClear={() => {
                          setSearch("")
                          onShowAll()
                        }}
                      />
                    )
                  : everyProject
                    ? "Nothing sent from any project yet."
                    : "Nothing sent from this project yet."
            }
            after={more.after}
          >
            {visible.map((row) => {
              const state = commentStateWords(row)
              const read = row.checkedAt !== null
              const busy = row.checking || queueing.has(row.id)
              const removal = subredditRemovalText(removals.get(row.subreddit.toLowerCase()) ?? { removed: 0, checked: 0 })
              const gone = Boolean(row.deletedAt)
              const title = row.postTitle || "A post with no title"
              // A button that cannot be pressed right now is left off rather than greyed out; Status says why.
              const buttons = [
                { label: `Replies to your comment on ${title}, and answering them`, icon: <ReplyIcon className="size-4" />, onPress: () => onReplies(row.id) },
                ...(gone || busy ? [] : [{ label: `Read your comment on ${title} again on Reddit`, icon: <RefreshCwIcon className="size-4" />, onPress: () => void check([row.id]) }]),
              ]
              const changeable = !gone && row.changing === null
              return (
                <CrmTableRow
                  key={row.id}
                  open={false}
                  label={`your comment on ${title}`}
                  tick={{ shown: true, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
                  onOpen={() => openOnReddit(row.commentUrl)}
                  cog={changeable ? { label: `Edit your comment on ${title} on Reddit`, onPress: () => setEditing(row.id) } : false}
                  buttons={buttons}
                  onDelete={changeable && !guest ? () => setDeleting(row) : undefined}
                >
                  <TitledCell name={title} hint={row.postTitle}>
                        <Hint label={row.text}>
                          <span className={LINE}>
                            {projectPrefix(row.project?.name)}
                            {row.editedAt ? "Edited · " : ""}
                            {row.text}
                          </span>
                        </Hint>
                        <span className={`${LINE} @[82rem]:hidden`}>
                          {row.account.handle ? `u/${row.account.handle}` : "Reddit account"}
                          {row.sentBy ? ` · ${row.sentBy}` : ""}
                          {` · sent ${postedDateText(new Date(row.postedAt)).toLowerCase()}`}
                        </span>
                        <span className={`${LINE} @[68rem]:hidden`}>
                          {`r/${row.subreddit} · `}
                          {row.changing === "delete" ? "Deleting" : row.changing === "edit" ? "Editing" : state.label}
                          {read && row.upvotes !== null ? ` · ${row.upvotes} ${row.upvotes === 1 ? "upvote" : "upvotes"}` : ""}
                          {read && row.replyCount !== null ? ` · ${row.replyCount} ${row.replyCount === 1 ? "reply" : "replies"}` : ""}
                          {toAnswerText(row.toAnswer) ? `, ${toAnswerText(row.toAnswer)}` : ""}
                          {removal ? ` · ${removal}` : ""}
                        </span>
                  </TitledCell>
                  <TableCell column="meta" className="hidden max-w-32 @[82rem]:table-cell">
                    <span className="block truncate">{row.account.handle ? `u/${row.account.handle}` : "Reddit account"}</span>
                    {row.sentBy ? <span className="block truncate text-xs text-muted-foreground">{row.sentBy}</span> : null}
                  </TableCell>
                  <TableCell column="meta" className="hidden max-w-32 @[68rem]:table-cell">
                    <span className="block truncate text-muted-foreground">r/{row.subreddit}</span>
                    {removal ? (
                      <Hint label={`Of your checked comments in r/${row.subreddit}, this many are gone. Counted from checks only.`}>
                        <span className="flex items-center gap-1 text-xs whitespace-nowrap text-amber-600 dark:text-amber-400">
                          <AlertTriangleIcon className="size-3 shrink-0" aria-hidden="true" />
                          {removal}
                        </span>
                      </Hint>
                    ) : null}
                  </TableCell>
                  <TableCell column="mutedMeta" className="hidden @[82rem]:table-cell">
                    {postedDateText(new Date(row.postedAt))}
                  </TableCell>
                  <TableCell column="mutedMeta" className="hidden text-right tabular-nums @[68rem]:table-cell">
                    {!read ? (
                      "Not read yet"
                    ) : row.upvotes === null ? (
                      <Hint label="Reddit hides this comment's score for now.">
                        <span className="text-muted-foreground">Hidden</span>
                      </Hint>
                    ) : (
                      row.upvotes
                    )}
                  </TableCell>
                  <TableCell column="mutedMeta" className="hidden text-right tabular-nums @[68rem]:table-cell">
                    {!read || row.replyCount === null ? (
                      "Not read yet"
                    ) : (
                      row.replyCount
                    )}
                    {toAnswerText(row.toAnswer) ? (
                      <span className="block text-xs whitespace-nowrap text-muted-foreground">{toAnswerText(row.toAnswer)}</span>
                    ) : null}
                  </TableCell>
                  <TableCell column="meta" className="hidden @[68rem]:table-cell">
                    <Hint label={state.detail}>
                      <span className="block text-sm">
                        {row.changing === "delete" ? "Deleting" : row.changing === "edit" ? "Editing" : state.label}
                      </span>
                    </Hint>
                    {row.changeError ? (
                      <Hint label={row.changeError}>
                        <span className="block max-w-48 truncate text-xs text-destructive">{row.changeError}</span>
                      </Hint>
                    ) : busy ? (
                      <span className="block text-xs text-muted-foreground">Reading now</span>
                    ) : read && !gone ? (
                      <span className="block text-xs text-muted-foreground">Read {formatTimeAgo(row.checkedAt).toLowerCase()}</span>
                    ) : null}
                  </TableCell>
                  {guest ? null : (
                    <TableCell column="meta" className="hidden @sm:table-cell">
                      <Hint
                        label={
                          row.notExample
                            ? "Not used as an example of how you write"
                            : row.inNextDraft
                              ? "In the next draft, as an example of how you write"
                              : "Used as an example once newer ones are switched off"
                        }
                      >
                        <span className="inline-flex items-center gap-2">
                          {marking === row.id ? <Loader2Icon className="size-4 animate-spin text-muted-foreground" /> : null}
                          <Switch
                            checked={!row.notExample}
                            disabled={marking !== null}
                            aria-label={`Use your comment on ${row.postTitle} as an example of how you write`}
                            onCheckedChange={(checked) => void setExample(row, checked)}
                          />
                          {row.inNextDraft ? <span className="text-xs text-muted-foreground">Next draft</span> : null}
                        </span>
                      </Hint>
                    </TableCell>
                  )}
                </CrmTableRow>
              )
            })}
          </CrmTable>
        </div>
    </>
  )
}
