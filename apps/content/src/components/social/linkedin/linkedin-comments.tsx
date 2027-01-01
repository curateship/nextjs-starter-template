import * as React from "react"
import { ClockIcon, Loader2Icon, SparklesIcon, ThumbsUpIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { CharsOf } from "@/components/content-app/chars-of"
import { listTimeText } from "@/lib/content-app/list-time"
import { UndoRewrite } from "@/components/social/undo-rewrite"
import { useAnswerWords } from "@/components/social/use-answer-words"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { draftLinkedinAnswer, getLinkedinErrorMessage, sendLinkedinAnswer, takeBackLinkedinComment } from "@/lib/api/social/linkedin"
import { LINKEDIN_COMMENT_CHARS, type LinkedinIncoming } from "@/lib/social/linkedin/options"
import { linkedinWaitingText } from "@/lib/social/linkedin/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { linkedinAccountName } from "./linkedin-words"

/** What became of an answer sent from this box: ten seconds to take it back, waiting for the workday, or gone to LinkedIn. */
type SentAnswer =
  | { state: "undo"; commentRowId: string; text: string; until: number }
  | { state: "later"; commentRowId: string; text: string; runAfter: Date }
  | { state: "going" }

/**
 * Somebody's reply under one of our comments, or a comment under one of our
 * own posts, with a drafted answer and Send (part 44). Nothing goes out until
 * Send, and it goes from the account they answered, with ten seconds to take
 * it back, or a wait for the account's workday. One answered already shows
 * as answered, with no box.
 */
export function LinkedinIncomingAnswer({
  projectId,
  accountId,
  handle,
  under,
  mine,
  item,
  answered = false,
  onChanged,
}: {
  projectId: string
  accountId: string
  /** The account the answer goes from, for the waiting line. */
  handle: string
  under: { commentRowId: string } | { postRowId: string }
  /** Our words they answered. */
  mine: string
  item: LinkedinIncoming
  answered?: boolean
  onChanged: () => Promise<void>
}) {
  const words = useAnswerWords()
  const { text } = words
  const [busy, setBusy] = React.useState<null | "draft" | "send" | "undo">(null)
  const [sent, setSent] = React.useState<SentAnswer | null>(null)
  const [clock, setClock] = React.useState(() => Date.now())
  const length = text.trim().length

  // The countdown on Take it back, ticking only while one shows.
  React.useEffect(() => {
    if (sent?.state !== "undo") return
    const until = sent.until
    const timer = setInterval(() => {
      const now = Date.now()
      setClock(now)
      if (now >= until) setSent({ state: "going" })
    }, 250)
    return () => clearInterval(timer)
  }, [sent])

  /** Takes a waiting answer back before it goes, and puts its words back in the box. */
  async function takeBack(waiting: { commentRowId: string; text: string }) {
    setBusy("undo")
    try {
      await takeBackLinkedinComment(waiting.commentRowId)
      words.setText(waiting.text)
      setSent(null)
      await onChanged()
    } catch (failure) {
      showErrorToast(getLinkedinErrorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const undoSeconds = sent?.state === "undo" ? Math.max(0, Math.ceil((sent.until - clock) / 1000)) : 0
  return (
    <div className="grid gap-2 rounded-lg bg-muted/50 p-3">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">{item.headline ? `${item.name}, ${item.headline}` : item.name || "Someone"}</span>
        <span className="inline-flex shrink-0 items-center gap-0.5">
          <ThumbsUpIcon className="size-3" aria-hidden="true" />
          {item.reactions}
        </span>
        {item.postedAt ? <span className="shrink-0">{listTimeText(item.postedAt)}</span> : null}
      </p>
      <p className="text-sm whitespace-pre-wrap break-words">{item.text}</p>
      {sent?.state === "undo" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="flex items-start gap-1.5">
            <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Sending in {undoSeconds} {undoSeconds === 1 ? "second" : "seconds"}.
          </span>
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void takeBack(sent)}>
            {busy === "undo" ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
            Take it back
          </Button>
        </div>
      ) : sent?.state === "later" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="flex items-start gap-1.5">
            <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {linkedinWaitingText(sent.runAfter, handle ? linkedinAccountName(handle) : null)}
          </span>
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void takeBack(sent)}>
            {busy === "undo" ? <Loader2Icon className="animate-spin" /> : null}
            Cancel it
          </Button>
        </div>
      ) : sent?.state === "going" ? (
        <p className="text-xs text-muted-foreground">Your answer is on its way to LinkedIn.</p>
      ) : answered ? (
        <p className="text-xs text-muted-foreground">Answered already.</p>
      ) : (
        <div className="grid grid-cols-1 rounded-lg border bg-background">
          <Textarea
            aria-label={`Your answer to ${item.name || "them"}`}
            className="min-h-[calc(2lh+1rem)] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
            value={text}
            aria-invalid={length > LINKEDIN_COMMENT_CHARS || undefined}
            onChange={(event) => words.setText(event.target.value)}
            placeholder="Write your answer"
          />
          {words.canUndo ? (
            <div className="px-1.5 pt-1.5">
              <UndoRewrite disabled={busy !== null} onUndo={words.undo} />
            </div>
          ) : null}
          <div className="flex items-center gap-1 p-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("draft")
                try {
                  words.land(await draftLinkedinAnswer({ projectId, accountId, mine, theirs: item.text, author: item.name }))
                } catch (failure) {
                  showErrorToast(getLinkedinErrorMessage(failure))
                } finally {
                  setBusy(null)
                }
              }}
            >
              {busy === "draft" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              Write with AI
            </Button>
            <span className={cn("flex-1 text-right text-xs tabular-nums", length > LINKEDIN_COMMENT_CHARS ? "text-destructive" : "text-muted-foreground")}>
              <CharsOf used={length} max={LINKEDIN_COMMENT_CHARS} />
            </span>
            <Button
              type="button"
              size="sm"
              disabled={busy !== null}
              onClick={async () => {
                if (!text.trim()) {
                  showErrorToast("Write the answer first, or click Write with AI.")
                  return
                }
                setBusy("send")
                try {
                  const answer = text.trim()
                  const queued = await sendLinkedinAnswer({ under, incomingId: item.id, text: answer })
                  if (queued.undoUntil) {
                    setSent({ state: "undo", commentRowId: queued.commentRowId, text: answer, until: new Date(queued.undoUntil).getTime() })
                    setClock(Date.now())
                  } else if (queued.runAfter) {
                    setSent({ state: "later", commentRowId: queued.commentRowId, text: answer, runAfter: new Date(queued.runAfter) })
                  } else {
                    setSent({ state: "going" })
                  }
                  words.clear()
                  if (queued.similarTo) toast.warning(`It still goes. ${queued.similarTo}`)
                  await onChanged()
                } catch (failure) {
                  showErrorToast(getLinkedinErrorMessage(failure))
                } finally {
                  setBusy(null)
                }
              }}
            >
              {busy === "send" ? <Loader2Icon className="animate-spin" /> : null}
              Send
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
