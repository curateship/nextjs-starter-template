import * as React from "react"
import { HeartIcon, MessageSquareIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { loadVideoCommentsFn, readVideoCommentsFn, type ViralComments } from "@/lib/api/viral/viral-finding"
import { formatCount } from "@/lib/viral/creators"
import type { ViralVideo } from "@/lib/viral/viral"
import { showErrorToast } from "@/lib/toast/error-toast"

type State = { state: "loading" } | { state: "failed"; error: string } | { state: "done"; answer: ViralComments }

/** While a read waits on a reading account, the card asks how it stands this often. */
const READING_POLL_MS = 5_000

/**
 * Top comments on a find's right panel (Tyler, 4 Nov 2026: "20 comments
 * only"; 30 Nov 2026: "On a press"). Nothing is read until Read comments is
 * pressed, which queues one read on a reading account and counts as one post
 * of its day. What it read is kept for a day (`workspace/docs/ig-research.md`).
 * It is the same folding `PanelCard` as Numbers and Details beside it (Tyler,
 * 1 Dec 2026: "the comments is not using stardard foldable card").
 */
export function CommentsCard({ video, projectId }: { video: ViralVideo; projectId: string }) {
  const { platform, platformVideoId } = video
  return (
    <TopCommentsCard
      postKey={`${projectId}:${platform}:${platformVideoId}`}
      load={() => loadVideoCommentsFn({ projectId, platform, platformVideoId })}
      read={() => readVideoCommentsFn({ projectId, platform, platformVideoId })}
    />
  )
}

/**
 * The card itself, for any post: `load` says what is kept, `read` asks a
 * reading account for them. IG Account Tracker's post panel hands it its own
 * two, which count against the tracker's share of the day
 * (`workspace/docs/ig-account-tracker.md`).
 */
export function TopCommentsCard({ postKey, load, read }: { postKey: string; load: () => Promise<ViralComments>; read: () => Promise<ViralComments> }) {
  const [result, setResult] = React.useState<State>({ state: "loading" })
  const [attempt, setAttempt] = React.useState(0)
  const [asking, setAsking] = React.useState(false)
  const reading = result.state === "done" && result.answer.state === "reading"
  // The latest pair of reads, so a new render's functions never restart the read on their own.
  const latest = React.useRef({ load, read })
  React.useLayoutEffect(() => {
    latest.current = { load, read }
  })

  React.useEffect(() => {
    let live = true
    latest.current.load()
      .then((answer) => {
        if (live) setResult({ state: "done", answer })
      })
      .catch((error) => {
        if (live) setResult({ state: "failed", error: getViralErrorMessage(error) })
      })
    return () => {
      live = false
    }
  }, [attempt, postKey])

  // A read waiting on a reading account lands when the browser program gets to it.
  React.useEffect(() => {
    if (!reading) return
    const timer = setInterval(() => setAttempt((count) => count + 1), READING_POLL_MS)
    return () => clearInterval(timer)
  }, [reading])

  async function readComments() {
    setAsking(true)
    try {
      setResult({ state: "done", answer: await latest.current.read() })
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    } finally {
      setAsking(false)
    }
  }

  return (
    <PanelCard icon={<MessageSquareIcon />} storageId="viral-video-comments" title="Top comments">
      {result.state === "loading" ? (
        <LoadingRow label="Opening the comments" />
      ) : result.state === "failed" ? (
        <ErrorRow
          message={result.error}
          onRetry={() => {
            setResult({ state: "loading" })
            setAttempt((count) => count + 1)
          }}
        />
      ) : result.answer.state === "unread" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">Not read yet. Reading the 20 most-liked comments counts as one post of a reading account's day.</p>
          <Button type="button" variant="outline" size="sm" className="max-w-full" disabled={asking} onClick={() => void readComments()}>
            <MessageSquareIcon />
            <span className="truncate">Read comments</span>
          </Button>
        </div>
      ) : result.answer.state === "reading" ? (
        <p role="status" className="text-sm text-muted-foreground">Waiting for a reading account to read them…</p>
      ) : result.answer.state === "disabled" ? (
        <p className="text-sm text-muted-foreground">Comments are switched off on this post.</p>
      ) : result.answer.comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody has commented yet.</p>
      ) : (
        <ol className="grid gap-3 text-sm">
          {result.answer.comments.map((comment, index) => (
            <li key={index} className="grid gap-0.5">
              <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="truncate">{comment.author || "Someone"}</span>
                <span className="flex shrink-0 items-center gap-1 tabular-nums">
                  <HeartIcon className="size-3" aria-hidden />
                  {formatCount(comment.likes)}
                  <span className="sr-only">likes</span>
                </span>
              </span>
              <span className="break-words whitespace-pre-line">{comment.text}</span>
            </li>
          ))}
        </ol>
      )}
    </PanelCard>
  )
}
