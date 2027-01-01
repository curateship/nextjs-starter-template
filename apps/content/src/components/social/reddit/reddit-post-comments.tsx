import * as React from "react"
import { AlertTriangleIcon, ArrowUpIcon, ClockIcon, ExternalLinkIcon, Loader2Icon } from "lucide-react"

import { CharsOf } from "@/components/content-app/chars-of"
import { textLinkClassName } from "@/components/content-app/text-link"
import { When } from "@/components/content-app/when"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { answerOnOwnPost, getOwnPostErrorMessage, type OwnPostRow } from "@/lib/api/social/reddit/own-posts"
import { MAX_COMMENT_CHARS } from "@/lib/social/options"
import { waitingReplyText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

type PostComment = NonNullable<OwnPostRow["comments"]>[number]

function openOnReddit(url: string) {
  if (url.startsWith("https://www.reddit.com/")) window.open(url, "_blank", "noopener,noreferrer")
}

/**
 * One comment under a Reddit post of your own, with your answer, the answer on
 * its way, or a box to write one (part 6 of
 * `workspace/tasks/New features/new-features-18-nov.md`). Answer queues it from
 * the account that posted, under every rule a comment follows; nothing goes
 * out by itself.
 */
export function RedditPostComment({
  postId,
  handle,
  comment,
  guest,
  onChanged,
}: {
  postId: string
  /** The account that posted. */
  handle: string
  comment: PostComment
  /** A guest sent from Project reads the comments but doesn't answer them. */
  guest: boolean
  /** Something was queued, so the list is read again. */
  onChanged: () => Promise<void>
}) {
  const [text, setText] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const boxId = React.useId()
  const { answer } = comment
  const length = text.trim().length
  const invalid = (tried && !length) || length > MAX_COMMENT_CHARS

  async function send() {
    setTried(true)
    if (!length) {
      showErrorToast("Write the answer first.")
      return
    }
    setBusy(true)
    try {
      await answerOnOwnPost({ postId, commentUrl: comment.url, text: text.trim() })
      setText("")
      setTried(false)
      await onChanged()
    } catch (error) {
      showErrorToast(getOwnPostErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-2 rounded-lg bg-muted/50 p-3">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">u/{comment.author || "someone"}</span>
        <span className="inline-flex items-center gap-0.5">
          <ArrowUpIcon className="size-3" aria-hidden="true" />
          {comment.score}
          <span className="sr-only">upvotes</span>
        </span>
        <span className="flex-1" />
        <Hint label="Open on Reddit">
          <Button type="button" variant="ghost" size="icon" className="-my-2 -mr-2" aria-label={`Open u/${comment.author}'s comment on Reddit`} onClick={() => openOnReddit(comment.url)}>
            <ExternalLinkIcon className="size-4" />
          </Button>
        </Hint>
      </p>
      <p className="text-sm whitespace-pre-wrap wrap-anywhere">{comment.text}</p>
      {answer && "url" in answer ? (
        <div className="grid gap-1 rounded-lg border bg-background p-3">
          <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Your answer, sent <When at={answer.postedAt} never="earlier" /></span>
            <button type="button" className={textLinkClassName} onClick={() => openOnReddit(answer.url)}>
              Open on Reddit
            </button>
          </p>
          <p className="text-sm whitespace-pre-wrap">{answer.text}</p>
        </div>
      ) : answer && "waiting" in answer ? (
        <p className="flex items-start gap-1.5 text-sm">
          <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {answer.runAfter && new Date(answer.runAfter) > new Date()
            ? waitingReplyText(new Date(answer.runAfter), handle || null)
            : "Your answer is next in line for the browser."}
        </p>
      ) : guest ? null : (
        <div className="grid gap-2">
          {answer && "failed" in answer ? (
            <div className="grid gap-1 rounded-lg border bg-background p-3 text-sm">
              <p className="flex items-start gap-1.5 font-medium">
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                The last answer did not send.
              </p>
              <p className="text-muted-foreground">{answer.reason}</p>
              {answer.text ? <p className="text-xs whitespace-pre-wrap text-muted-foreground">The words tried: {answer.text}</p> : null}
            </div>
          ) : null}
          <Label htmlFor={boxId}>Your answer to u/{comment.author || "someone"}</Label>
          <Textarea
            className="bg-background"
            id={boxId}
            rows={1}
            value={text}
            aria-invalid={invalid || undefined}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground tabular-nums">
              <CharsOf used={length} max={MAX_COMMENT_CHARS} />
            </span>
            <Button type="button" disabled={busy} onClick={() => void send()}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Answer
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
