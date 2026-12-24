import * as React from "react"
import { Link } from "@tanstack/react-router"
import { AlertTriangleIcon, Loader2Icon, RotateCcwIcon, XIcon } from "lucide-react"
import { commentingAddress } from "@/lib/content-app/commenting-search"

import { CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { useShowMore } from "@/components/content-app/show-more"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { usePromoGuest, usePromoShell } from "@/components/social/guest/guest-mode"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { TableCell } from "@/components/ui/table"
import { dismissFailed, getCommentsErrorMessage, type FailureRow } from "@/lib/api/social/comments"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { formatTimeAgo } from "@/lib/format/format-time"
import { useSelection } from "@/lib/hooks/use-selection"
import { showErrorToast } from "@/lib/toast/error-toast"

import { Hint } from "../hint"
import { HeaderActions } from "../header-actions"
import { LINE, TitledCell } from "../titled-cell"

/** Only an address on Reddit is ever opened from a stored value. */
function openOnReddit(url: string) {
  if (url.startsWith("https://www.reddit.com/")) window.open(url, "_blank", "noopener,noreferrer")
}

type SortColumn = "what" | "account" | "why" | "when"
const SORTS: readonly SortColumn[] = ["what", "account", "why", "when"]

const COLUMNS: TableHeaderColumn<SortColumn>[] = [
  { key: "what", label: "What", column: "main", className: "min-w-40" },
  // By the middle column's width, not the window's: narrower than 56rem the
  // account and when fold into a line under what failed.
  { key: "account", label: "Account", column: "meta", className: "hidden @4xl:table-cell" },
  { key: "why", label: "Why", column: "meta" },
  { key: "when", label: "When", column: "meta", className: "hidden @4xl:table-cell" },
]

function what(row: FailureRow): string {
  return row.kind === "submit"
    ? row.title || "A post with no title"
    : row.post?.title || "A post that is no longer saved"
}

function compare(a: FailureRow, b: FailureRow, column: SortColumn): number {
  switch (column) {
    case "account":
      return (a.account?.handle ?? "~").localeCompare(b.account?.handle ?? "~")
    // The ones that may be on Reddit anyway first when sorting up.
    case "why":
      return Number(b.mayHaveLanded) - Number(a.mayHaveLanded) || a.reason.localeCompare(b.reason)
    case "when":
      return new Date(a.failedAt).getTime() - new Date(b.failedAt).getTime()
    default:
      return what(a).localeCompare(what(b))
  }
}

function accountText(row: FailureRow): string {
  if (!row.account) return "Account gone"
  return row.account.handle ? `u/${row.account.handle}` : "Reddit account"
}

const KIND_WORDS: Record<FailureRow["kind"], string> = {
  comment: "Comment",
  reply: "Answer to a reply",
  submit: "Post of your own",
}

/**
 * The comments, answers and posts that did not reach Reddit, newest first.
 *
 * A failure is never tried again by itself, because a second go could post
 * twice. One whose browser stopped part-way may be on Reddit anyway, so it
 * says so and offers the post to check by eye. Try again puts the words back
 * where they were written, and Post still needs a press. Dismiss takes a row
 * off this tab once it has been dealt with; the record stays.
 */
export function FailedTable({
  title = "Comments that did not go out",
  failures,
  error,
  onRefresh,
  onOpenReplies,
}: {
  /** "Comments that did not go out" on Commenting, "Posts that did not go out" beside your posts. */
  title?: string
  failures: FailureRow[]
  error: string | null
  onRefresh: () => Promise<void>
  /** Opens the Replies window of the sent comment an answer sits under. */
  onOpenReplies: (commentId: string) => void
}) {
  const { rowsPerPage } = usePromoShell()
  const selection = useSelection()
  const [busy, setBusy] = React.useState(false)
  const { sort, direction, toggleSort } = useRememberedTableSort<SortColumn>("content-comments-failed", SORTS, { sort: "when", direction: "desc" })
  const sorted = React.useMemo(() => {
    const factor = direction === "asc" ? 1 : -1
    return [...failures].sort((a, b) => factor * compare(a, b, sort))
  }, [direction, failures, sort])

  // A long list draws a page's worth at a time, with Show more under it, where it had a pager.
  const more = useShowMore(sorted.length, rowsPerPage, `${sort}|${direction}`)
  const visible = sorted.slice(0, more.count)
  const visibleIds = visible.map((row) => row.id)

  async function dismiss(ids: string[]) {
    setBusy(true)
    try {
      await dismissFailed(ids)
      selection.clear()
      await onRefresh()
    } catch (failure) {
      showErrorToast(getCommentsErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <HeaderActions>
        {selection.selected.size ? (
          <DashboardToolbarButton type="button" variant="outline" disabled={busy} onClick={() => void dismiss([...selection.selected])}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : <XIcon className="size-4" />}
            Dismiss ({selection.selected.size})
          </DashboardToolbarButton>
        ) : null}
      </HeaderActions>
      {/* Every list in Content is the same table, `CrmTable` (Tyler, 1 Dec 2026: "why not make all the tables
          share the same styling?"). Its own container, so the columns go by this list's width. The actions
          are the row's own cell, since Try again is a link to where the words were written. */}
      <div className="@container flex min-h-0 flex-1 flex-col" aria-label={title}>
        {error ? <ErrorRow message={error} onRetry={() => void onRefresh()} /> : null}
        <CrmTable<SortColumn>
          columns={[...COLUMNS, { key: "actions", label: <span className="sr-only">Actions</span>, sortable: false, column: "meta" }]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          actions={false}
          select={{ noun: "failures", checked: selection.selectAllState(visibleIds), onToggle: () => selection.toggleVisible(visibleIds) }}
          empty={failures.length ? null : "Nothing failed. Everything you sent went out."}
          after={more.after}
        >
          {visible.map((row) => {
            const name = what(row)
            // A press opens the post on Reddit, the same as a row on the Sent tab, so a failure that may have
            // landed is one press from being checked.
            const post = row.post
            return (
              <CrmTableRow
                key={row.id}
                open={false}
                label={`the failure on ${name}`}
                tick={{ shown: true, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
                onOpen={() => {
                  if (post) openOnReddit(post.url)
                }}
              >
                <TitledCell name={name} hint={post ? `${name}. Opens the post on Reddit.` : name}>
                      <Hint label={row.text}>
                        <span className={LINE}>
                          {KIND_WORDS[row.kind]}
                          {row.subreddit ? ` in r/${row.subreddit}` : ""} · {row.text || "No words were saved."}
                        </span>
                      </Hint>
                      <span className={`${LINE} @4xl:hidden`}>
                        {accountText(row)} · {formatTimeAgo(row.failedAt)}
                      </span>
                </TitledCell>
                <TableCell column="meta" className="hidden max-w-32 @4xl:table-cell">
                  <Hint label={accountText(row)}>
                    <span className="block truncate">{accountText(row)}</span>
                  </Hint>
                </TableCell>
                <TableCell column="meta" className="max-w-72">
                  {row.mayHaveLanded ? (
                    <Hint label="The browser stopped part-way, so it may have gone out. Click the row to open the post and look before trying again.">
                      <span className="flex min-w-0 items-center gap-1 text-sm text-amber-600 dark:text-amber-400">
                        <AlertTriangleIcon className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">May be on Reddit already</span>
                      </span>
                    </Hint>
                  ) : null}
                  <Hint label={row.reason}>
                    <span className="block truncate text-xs text-muted-foreground">{row.reason}</span>
                  </Hint>
                </TableCell>
                <TableCell column="mutedMeta" className="hidden whitespace-nowrap @4xl:table-cell">
                  {formatTimeAgo(row.failedAt)}
                </TableCell>
                <TableCell column="actions">
                  <TryAgain row={row} onOpenReplies={onOpenReplies} />
                  {busy ? null : (
                    <Hint label="Dismiss: take it off this tab">
                      <Button type="button" variant="ghost" size="icon-sm" onClick={() => void dismiss([row.id])} aria-label={`Dismiss the failure on ${name}`}>
                        <XIcon className="size-4" />
                      </Button>
                    </Hint>
                  )}
                </TableCell>
              </CrmTableRow>
            )
          })}
        </CrmTable>
      </div>
    </>
  )
}

/**
 * Where the words go back to: a comment to its post on Reddit's Commenting
 * in its project, with the box filled in, an answer to its comment's Replies
 * window, and a post of your own to New post on its project's dashboard.
 * None of them sends anything.
 */
function TryAgain({ row, onOpenReplies }: { row: FailureRow; onOpenReplies: (commentId: string) => void }) {
  // Try again opens the project's page, which for a guest sent from Project is their own one.
  const guest = usePromoGuest()
  const label = "Try again: put the words back where they were written. Nothing is sent until you click Post."
  if (row.kind === "reply" && row.commentId) {
    const commentId = row.commentId
    return (
      <Hint label={label}>
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => onOpenReplies(commentId)} aria-label="Try again">
          <RotateCcwIcon className="size-4" />
        </Button>
      </Hint>
    )
  }
  if (!row.projectId || (row.kind === "comment" && !row.post)) return null
  // A guest has no commenting (Tyler, 27 Nov 2026: "No commenting").
  if (guest && row.kind === "comment") return null
  const projectId = row.projectId
  // A comment's words go back in its box on Reddit's lists from the Commenting block, with its project in Filter;
  // a post's into New post on the project's Reddit.
  const link =
    row.kind === "comment" ? (
      <Link to="/admin/projects" search={commentingAddress("reddit", "new", { project: projectId, open: row.post?.findId, retry: row.id })} aria-label="Try again">
        <RotateCcwIcon className="size-4" />
      </Link>
    ) : (
    <Link
      to={guest ? "/guest/promo/$projectId" : "/admin/projects/$projectId"}
      params={{ projectId }}
      search={{ network: "reddit", newPost: row.id }}
      aria-label="Try again"
    >
      <RotateCcwIcon className="size-4" />
    </Link>
  )
  return (
    <Hint label={label}>
      <Button type="button" variant="ghost" size="icon-sm" asChild>
        {link}
      </Button>
    </Hint>
  )
}
