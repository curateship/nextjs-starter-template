import * as React from "react"
import { ExternalLinkIcon, Loader2Icon, MegaphoneIcon, RefreshCwIcon } from "lucide-react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getProjectErrorMessage,
  loadPromoThreads,
  lookForPromoThreads,
  type PromoThreadRow,
} from "@/lib/api/social/projects"
import { editedWhen } from "@/lib/content-app/edited-when"
import { showErrorToast } from "@/lib/toast/error-toast"

import { Hint } from "../hint"

/** How often to ask again while a look is on its way. */
const POLL_MS = 3_000

/** Only an address on Reddit is ever opened from a stored value. */
function openOnReddit(url: string) {
  if (url.startsWith("https://www.reddit.com/")) window.open(url, "_blank", "noopener,noreferrer")
}

/** "the next is due in 4 days", "the next is due today", or "the next was due 2 days ago". */
function dueText(row: PromoThreadRow, now: Date): string | null {
  if (!row.nextDue) return null
  const days = Math.round((new Date(row.nextDue).getTime() - now.getTime()) / 86_400_000)
  if (days < 0) return `the next was due ${-days} ${days === -1 ? "day" : "days"} ago`
  if (days === 0) return "the next is due today"
  if (days === 1) return "the next is due tomorrow"
  return `the next is due in ${days} days`
}

/** "Went up 2 days ago, about every 7 days, the next one is due. You commented in it.", without what nobody knows. */
function threadLine(row: PromoThreadRow, due: string | null): string {
  const facts = [
    row.newest.postedAt ? `went up ${editedWhen(row.newest.postedAt)}` : null,
    row.everyDays ? `about every ${row.everyDays} ${row.everyDays === 1 ? "day" : "days"}` : null,
    due,
  ]
    .filter(Boolean)
    .join(", ")
  const commented = row.newest.commented ? "You commented in it." : ""
  return [facts ? `${facts.charAt(0).toUpperCase()}${facts.slice(1)}.` : "", commented].filter(Boolean).join(" ")
}

/**
 * Each of the project's subreddits' own self-promotion thread: the newest one
 * found, when it went up, and when the next is due.
 *
 * These threads are where mentioning what you make is welcome instead of
 * bannable. Pressing one opens it in the comment box like any post, so every
 * rule Post has still applies. Look for them reads the subreddits the
 * project's posts come from, in the reader browser.
 */
export function PromoThreads({
  projectId,
  onOpen,
}: {
  projectId: string
  /** Opens a thread in the comment box. */
  onOpen: (findId: string) => void
}) {
  const [state, setState] = React.useState<{ threads: PromoThreadRow[]; looking: number } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState(false)

  const refresh = React.useCallback(
    (): Promise<void> =>
      loadPromoThreads(projectId).then(
        (next) => {
          setState(next)
          setError(null)
        },
        (failure: unknown) => setError(getProjectErrorMessage(failure))
      ),
    [projectId]
  )

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const looking = (state?.looking ?? 0) > 0
  React.useEffect(() => {
    if (!looking) return
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [looking, refresh])

  const now = new Date()

  return (
    <div className="grid gap-2">
      <div className="flex items-start justify-between gap-2">
        {/* The dropdown around it carries the title. */}
        <p className="min-w-0 text-sm text-muted-foreground">
          Looked for in the subreddits this project&apos;s posts come from most.
        </p>
        <Hint label="Look in the subreddits this project's posts come from">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={asking || looking}
            onClick={async () => {
              setAsking(true)
              try {
                await lookForPromoThreads(projectId)
                await refresh()
              } catch (failure) {
                showErrorToast(getProjectErrorMessage(failure))
              } finally {
                setAsking(false)
              }
            }}
          >
            {asking || looking ? <Loader2Icon className="animate-spin" /> : <MegaphoneIcon />}
            {looking ? "Looking" : "Look"}
          </Button>
        </Hint>
      </div>

      {error ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">The threads could not be read. {error}</p>
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => void refresh()}>
            <RefreshCwIcon />
            Try again
          </Button>
        </div>
      ) : !state ? (
        <LoadingRow label="Reading the threads" />
      ) : !state.threads.length ? (
        <p className="text-sm text-muted-foreground">
          {looking
            ? "Looking in this project's subreddits. Each one takes the reader browser a minute."
            : "None found yet. Click Look, and Content searches the subreddits this project's posts come from. Every subreddit names its thread differently, so some are missed."}
        </p>
      ) : (
        <div className="grid gap-2">
          {state.threads.map((row) => {
            const due = dueText(row, now)
            return (
              <div key={row.subreddit} className="flex min-w-0 items-start gap-2 rounded-lg border p-3">
                <button
                  type="button"
                  onClick={() => onOpen(row.newest.findId)}
                  className="grid min-w-0 flex-1 gap-1 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="block truncate text-sm font-medium">r/{row.subreddit}</span>
                  <span className="block truncate text-xs">
                    {row.newest.title}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {threadLine(row, due)}
                  </span>
                </button>
                <Hint label="Open the thread on Reddit">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Open r/${row.subreddit}'s thread on Reddit`}
                    onClick={() => openOnReddit(row.newest.url)}
                  >
                    <ExternalLinkIcon />
                  </Button>
                </Hint>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * Self-promotion threads, from the Commenting block's ⋮. Opening a thread
 * shuts the dropdown and puts the thread on the right, with the comment box.
 */
export function PromoThreadsDropdown({
  projectId,
  open,
  onClose,
  onOpen,
}: {
  projectId: string
  open: boolean
  onClose: () => void
  onOpen: (findId: string) => void
}) {
  return (
    <FormDropdown open={open} title="Self-promotion threads" tip="Each subreddit's own thread where saying what you make is allowed." onClose={onClose}>
      <PromoThreads projectId={projectId} onOpen={onOpen} />
    </FormDropdown>
  )
}
