import * as React from "react"
import { ClockIcon, HeartIcon, Loader2Icon, SparklesIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { CharsOf } from "@/components/content-app/chars-of"
import { listTimeText } from "@/lib/content-app/list-time"
import { UndoRewrite } from "@/components/social/undo-rewrite"
import { useAnswerWords } from "@/components/social/use-answer-words"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { draftXAnswer, getXErrorMessage, sendXAnswer, takeBackXReply } from "@/lib/api/social/x"
import { xLength, xPostLimit, type XIncoming } from "@/lib/social/x/options"
import { shortCount, xWaitingText } from "@/lib/social/x/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What became of an answer sent from this box: ten seconds to take it back, waiting for the waking hours, or gone to X. */
type SentAnswer =
  | { state: "undo"; replyId: string; text: string; until: number }
  | { state: "morning"; replyId: string; text: string; runAfter: Date }
  | { state: "going" }

/**
 * Somebody's reply under one of ours, under one of our own posts, or a post
 * naming the account, with a drafted answer and Send (parts 38 and 39).
 * Nothing goes out until Send, and it goes from the account they answered,
 * with ten seconds to take it back, or a wait for the account's waking hours.
 * One answered already shows as answered, with no box.
 */
export function XIncomingAnswer({
  projectId,
  accountId,
  handle,
  paid,
  under,
  mine,
  item,
  answered = false,
  onChanged,
}: {
  projectId: string
  accountId: string
  /** The account the answer goes from, for the waiting line. */
  handle: string | null
  paid: boolean
  under: { replyId: string } | { postRowId: string } | { mentionId: string }
  /** Our words they answered, or "" for a mention. */
  mine: string
  item: XIncoming
  answered?: boolean
  onChanged: () => Promise<void>
}) {
  const words = useAnswerWords()
  const { text } = words
  const [busy, setBusy] = React.useState<null | "draft" | "send" | "undo">(null)
  const [sent, setSent] = React.useState<SentAnswer | null>(null)
  const [clock, setClock] = React.useState(() => Date.now())
  const limit = xPostLimit(paid)
  const length = xLength(text)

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
  async function takeBack(waiting: { replyId: string; text: string }) {
    setBusy("undo")
    try {
      await takeBackXReply(waiting.replyId)
      words.setText(waiting.text)
      setSent(null)
      await onChanged()
    } catch (failure) {
      showErrorToast(getXErrorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const undoSeconds = sent?.state === "undo" ? Math.max(0, Math.ceil((sent.until - clock) / 1000)) : 0
  return (
    <div className="grid gap-2 rounded-lg bg-muted/50 p-3">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">{item.name ? `${item.name} @${item.handle}` : `@${item.handle}`}</span>
        <span className="inline-flex items-center gap-0.5">
          <HeartIcon className="size-3" aria-hidden="true" />
          {shortCount(item.likes)}
        </span>
        {item.postedAt ? <span>{listTimeText(item.postedAt)}</span> : null}
      </p>
      <p className="text-sm whitespace-pre-wrap">{item.text}</p>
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
      ) : sent?.state === "morning" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="flex items-start gap-1.5">
            <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {xWaitingText(sent.runAfter, handle)}
          </span>
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void takeBack(sent)}>
            {busy === "undo" ? <Loader2Icon className="animate-spin" /> : null}
            Cancel it
          </Button>
        </div>
      ) : sent?.state === "going" ? (
        <p className="text-xs text-muted-foreground">Your answer is on its way to X.</p>
      ) : answered ? (
        <p className="text-xs text-muted-foreground">Answered already.</p>
      ) : (
        <div className="grid grid-cols-1 rounded-lg border bg-background">
          <Textarea
            aria-label={`Your answer to @${item.handle}`}
            className="min-h-[calc(2lh+1rem)] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
            value={text}
            aria-invalid={length > limit || undefined}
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
                  words.land(await draftXAnswer({ projectId, accountId, mine, theirs: item.text, author: item.handle }))
                } catch (failure) {
                  showErrorToast(getXErrorMessage(failure))
                } finally {
                  setBusy(null)
                }
              }}
            >
              {busy === "draft" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              Write with AI
            </Button>
            <span className={cn("flex-1 text-right text-xs tabular-nums", length > limit ? "text-destructive" : "text-muted-foreground")}>
              <CharsOf used={length} max={limit} />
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
                  const queued = await sendXAnswer({ under, ...("mentionId" in under ? {} : { incomingId: item.id }), text: answer })
                  if (queued.undoUntil) {
                    setSent({ state: "undo", replyId: queued.replyId, text: answer, until: new Date(queued.undoUntil).getTime() })
                    setClock(Date.now())
                  } else if (queued.runAfter) {
                    setSent({ state: "morning", replyId: queued.replyId, text: answer, runAfter: new Date(queued.runAfter) })
                  } else {
                    setSent({ state: "going" })
                  }
                  words.clear()
                  if (queued.similarTo) toast.warning(`It still goes. ${queued.similarTo}`)
                  await onChanged()
                } catch (failure) {
                  showErrorToast(getXErrorMessage(failure))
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
