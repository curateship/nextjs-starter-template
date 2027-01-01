import * as React from "react"
import { HandIcon, Loader2Icon, SparklesIcon } from "lucide-react"

import { UndoRewrite } from "@/components/social/undo-rewrite"
import { useAnswerWords } from "@/components/social/use-answer-words"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { draftMediumAnswer, getMediumErrorMessage, sendMediumAnswer } from "@/lib/api/social/medium"
import type { MediumIncoming } from "@/lib/social/medium/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Somebody's response under one of ours or under one of our articles, with
 * a drafted answer and Send (part 36). Nothing goes out until Send.
 */
export function IncomingAnswer({
  projectId,
  accountId,
  under,
  title,
  mine,
  item,
  onChanged,
}: {
  projectId: string
  accountId: string
  under: { responseId: string } | { articleId: string }
  title: string
  mine: string
  item: MediumIncoming
  onChanged: () => Promise<void>
}) {
  const words = useAnswerWords()
  const { text } = words
  const [busy, setBusy] = React.useState<null | "draft" | "send">(null)
  const [sent, setSent] = React.useState(false)
  return (
    <div className="grid gap-2 rounded-lg bg-muted/50 p-3">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>{item.writer ? `@${item.writer}` : "a reader"}</span>
        <span className="inline-flex items-center gap-0.5">
          <HandIcon className="size-3" aria-hidden="true" />
          {item.claps}
        </span>
      </p>
      <p className="text-sm whitespace-pre-wrap">{item.text}</p>
      {sent ? (
        <p className="text-xs text-muted-foreground">Your answer is on its way.</p>
      ) : (
        <div className="grid grid-cols-1 rounded-lg border bg-background">
          <Textarea
            aria-label={`Your answer to ${item.writer || "this reader"}`}
            className="min-h-[calc(2lh+1rem)] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
            value={text}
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
                  words.land((await draftMediumAnswer({ projectId, accountId, title, mine, theirs: item.text, writer: item.writer })).text)
                } catch (failure) {
                  showErrorToast(getMediumErrorMessage(failure))
                } finally {
                  setBusy(null)
                }
              }}
            >
              {busy === "draft" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              Write with AI
            </Button>
            <span className="flex-1" />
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
                  await sendMediumAnswer({ under, incomingId: item.id, text: text.trim() })
                  setSent(true)
                  await onChanged()
                } catch (failure) {
                  showErrorToast(getMediumErrorMessage(failure))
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
