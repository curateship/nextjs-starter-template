import * as React from "react"

import { getCommentsErrorMessage, loadComments, loadFailures, type CommentRow, type FailureRow } from "@/lib/api/social/comments"

import { FailedList } from "./failed-list"
import { type CommentsListProps, SentList } from "./sent-list"

/** How often to ask again while a check, a delete or an edit is on its way. */
const POLL_MS = 2_000

/**
 * Sent, and Failed behind its ⋮, the last lists of Reddit's commenting. Both
 * are read when Sent opens, since the ⋮ says how many failed. A comment counts
 * toward the project its account is in now.
 */
export function CommentsLists({
  projectId,
  among,
  list,
  accountId,
  onFailedCount,
  onAccounts,
  ...props
}: Omit<CommentsListProps, "error" | "refresh"> & {
  /** The project whose comments are listed; null lists every project's, each naming its project. */
  projectId: string | null
  /** With no project named, the projects listed: those commenting on Reddit (`commenting.md`). */
  among: readonly string[]
  list: "sent" | "failed"
  /** Filter's Account: Sent lists only this account's comments (Features task Part 5). */
  accountId?: string
  /** How many comments failed, for the ⋮'s Failed comments. */
  onFailedCount: (count: number) => void
  /** The accounts Sent's comments came from, for Filter's Account row. */
  onAccounts: (accounts: { id: string; label: string }[]) => void
}) {
  const [lists, setLists] = React.useState<{ comments: CommentRow[]; failures: FailureRow[] } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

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
          onAccounts([...accounts].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label)))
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
  const working = Boolean(lists?.comments.some((row) => row.checking || row.changing !== null))
  React.useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [working, refresh])

  const shared = { ...props, error, refresh, loading: !lists && !error }
  if (list === "failed") return <FailedList {...shared} rows={lists?.failures ?? []} />
  const comments = lists?.comments ?? []
  return (
    <SentList
      {...shared}
      rows={accountId ? comments.filter((row) => row.account.id === accountId) : comments}
      account={accountId ? (comments.find((row) => row.account.id === accountId)?.account ?? null) : null}
    />
  )
}
