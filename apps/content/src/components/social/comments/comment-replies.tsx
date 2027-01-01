import * as React from "react"
import { AlertTriangleIcon, ArrowUpIcon, ClockIcon, ExternalLinkIcon, Loader2Icon, ReplyIcon, SparklesIcon } from "lucide-react"

import { CharsOf } from "@/components/content-app/chars-of"
import { textLinkClassName } from "@/components/content-app/text-link"
import { When } from "@/components/content-app/when"
import { PanelCard } from "@/components/shared/panel-card"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { cancelReply, getReplyErrorMessage, loadReplies, sendReply, writeReplyDrafts, type CommentReplies } from "@/lib/api/social/comments"
import { keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { MAX_COMMENT_CHARS } from "@/lib/social/options"
import { waitingReplyText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { Hint } from "../hint"

/** How often to ask again while an answer is on its way now. */
const POLL_MS = 2_000

const NO_TEXTS: Record<string, string> = {}
const isTexts = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null && Object.values(value).every((each) => typeof each === "string")

type ReplyView = NonNullable<CommentReplies["replies"]>[number]

/** Only an address on Reddit is ever opened from a stored value. */
function openOnReddit(url: string) {
  if (url.startsWith("https://www.reddit.com/")) window.open(url, "_blank", "noopener,noreferrer")
}

/** How the replies of one sent comment stand, read on its own each time it opens. */
type Read = { commentId: string; data: CommentReplies | null; error: string | null }

/**
 * The replies directly under a sent comment, each with a box to answer it:
 * draft with AI, read it, click Reply. The answer goes out from the account
 * that sent the comment, under the same rules as Post. A part of the comment's
 * record (`comment-record.tsx`), where it was a window until 1 Jan 2027.
 *
 * The replies' words come from the comment's last check, so a comment never
 * read says so and Check again is in the record's footer. Nothing here answers
 * on its own, and a failed answer stays with why and the words that were tried.
 */
export function CommentRepliesCard({
  commentId,
  checkedAt,
  onAnswered,
}: {
  commentId: string
  /** The row's last reading, so a check that lands reads the replies again. */
  checkedAt: Date | null
  /** An answer went on its way or was taken back: the "to answer" counts move. */
  onAnswered: () => void
}) {
  // Write with AI spends the owner's credits, so a guest sent from Project writes their own.
  const guest = usePromoGuest()
  const owner = useKeptOwner()
  const [state, setState] = React.useState<Read | null>(null)
  /** What is typed in each reply's box, by reply id, kept until it is sent (coming-back.md). */
  const [texts, setTexts] = useKept<Record<string, string>>(keptKey("reddit-comment-answers", owner, commentId), NO_TEXTS, isTexts)
  /** The draft each box's words came from, until they are edited. */
  const [fromDraft, setFromDraft] = React.useState<Record<string, string | null>>({})
  /** The reply whose drafts, answer or cancel is on its way. */
  const [busy, setBusy] = React.useState<{ replyId: string; what: "draft" | "send" | "cancel" } | null>(null)
  const [invalid, setInvalid] = React.useState<string | null>(null)

  const data = state?.commentId === commentId ? state.data : null
  const checkedKey = checkedAt ? new Date(checkedAt).getTime() : 0

  const reload = React.useCallback(
    (): Promise<void> =>
      loadReplies(commentId).then(
        (next) => setState({ commentId, data: next, error: null }),
        (error: unknown) => setState({ commentId, data: null, error: getReplyErrorMessage(error) })
      ),
    [commentId]
  )

  // Read when opened, and again whenever a check of the comment lands.
  React.useEffect(() => {
    void reload()
  }, [checkedKey, reload])

  // An answer going out now finishes on its own, so this asks until it has.
  // One waiting for the account's morning is not asked about.
  const sending = Boolean(data?.replies?.some((reply) => reply.pending?.running))
  React.useEffect(() => {
    if (!sending) return
    const timer = setInterval(() => void reload(), POLL_MS)
    return () => clearInterval(timer)
  }, [sending, reload])

  async function doing(reply: ReplyView, what: "draft" | "send" | "cancel", job: () => Promise<unknown>) {
    setBusy({ replyId: reply.id, what })
    try {
      await job()
    } catch (error) {
      showErrorToast(getReplyErrorMessage(error))
    } finally {
      await reload()
      setBusy(null)
    }
  }

  async function send(reply: ReplyView) {
    const text = (texts[reply.id] ?? "").trim()
    if (!text) {
      setInvalid(reply.id)
      showErrorToast(`Write the answer to u/${reply.author} first${guest ? "" : ", or click Write with AI"}.`)
      return
    }
    await doing(reply, "send", async () => {
      await sendReply({ commentId, replyId: reply.id, text, draftId: fromDraft[reply.id] ?? null })
      setTexts((current) => ({ ...current, [reply.id]: "" }))
      setFromDraft((current) => ({ ...current, [reply.id]: null }))
      onAnswered()
    })
  }

  return (
    <PanelCard icon={<ReplyIcon />} storageId="content-sent-comment-replies" title="Replies">
      {state?.commentId !== commentId ? (
        <LoadingRow label="Reading the replies" />
      ) : state.error || !data ? (
        <ErrorRow message={state.error ?? "The replies could not be read."} onRetry={() => void reload()} />
      ) : data.replies === null ? (
        <p className="text-sm text-muted-foreground">The replies&apos; words have not been read yet. Check again reads them on Reddit, and they show here.</p>
      ) : data.replies.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody has replied directly to this comment.</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] divide-y [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
          {data.replies.map((reply) => (
            <Reply
              key={reply.id}
              reply={reply}
              handle={data.handle}
              text={texts[reply.id] ?? ""}
              fromDraft={fromDraft[reply.id] ?? null}
              invalid={invalid === reply.id}
              busy={busy?.replyId === reply.id ? busy.what : null}
              locked={busy !== null}
              onText={(text, draftId) => {
                setTexts((current) => ({ ...current, [reply.id]: text }))
                setFromDraft((current) => ({ ...current, [reply.id]: draftId }))
                if (invalid === reply.id) setInvalid(null)
              }}
              onDraft={guest ? null : () => void doing(reply, "draft", () => writeReplyDrafts(commentId, reply.id))}
              onSend={() => void send(reply)}
              onCancel={() => void doing(reply, "cancel", async () => (await cancelReply(commentId, reply.id), onAnswered()))}
            />
          ))}
        </div>
      )}
    </PanelCard>
  )
}

/** One reply under the comment, and the answer to it in whichever state it is. */
function Reply({
  reply,
  handle,
  text,
  fromDraft,
  invalid,
  busy,
  locked,
  onText,
  onDraft,
  onSend,
  onCancel,
}: {
  reply: ReplyView
  handle: string
  text: string
  fromDraft: string | null
  invalid: boolean
  busy: "draft" | "send" | "cancel" | null
  /** Something is on its way for one of the replies, so the buttons wait. */
  locked: boolean
  onText: (text: string, draftId: string | null) => void
  /** Null for a guest sent from Project, who has no Write with AI. */
  onDraft: (() => void) | null
  onSend: () => void
  onCancel: () => void
}) {
  const boxId = `reply-answer-${reply.id}`
  const posted = reply.postedAt ? new Date(reply.postedAt) : null

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="grid min-w-0 gap-0.5">
          <p className="truncate text-sm font-medium">u/{reply.author || "someone"}</p>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-0.5">
              <ArrowUpIcon className="size-3" aria-hidden="true" />
              {reply.score}
              <span className="sr-only">upvotes</span>
            </span>
            {posted ? <When at={posted} /> : null}
          </span>
        </div>
        <Hint label="Open this reply on Reddit">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Open u/${reply.author}'s reply on Reddit`}
            onClick={() => openOnReddit(reply.url)}
          >
            <ExternalLinkIcon className="size-4" />
          </Button>
        </Hint>
      </div>
        <p className="text-sm whitespace-pre-wrap wrap-anywhere">{reply.text}</p>
        {reply.gone ? (
          <p className="text-xs text-muted-foreground">
            This reply is no longer under your comment. It read like this when you answered it.
          </p>
        ) : null}

        {reply.answer ? (
          <div className="grid gap-1 rounded-lg bg-muted/50 p-3">
            <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Your answer · <When at={reply.answer.postedAt} /></span>
              <button
                type="button"
                className={textLinkClassName}
                onClick={() => openOnReddit(reply.answer?.url ?? "")}
              >
                Open on Reddit
              </button>
            </p>
            <p className="text-sm whitespace-pre-wrap">{reply.answer.text}</p>
          </div>
        ) : reply.pending ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-start gap-1.5">
              {reply.pending.running ? (
                <>
                  <Loader2Icon className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden="true" />
                  Sending your answer now. It takes a few minutes.
                </>
              ) : (
                <>
                  <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {reply.pending.runAfter && new Date(reply.pending.runAfter) > new Date()
                    ? waitingReplyText(new Date(reply.pending.runAfter), handle || null)
                    : "Your answer is next in line for the browser."}
                </>
              )}
            </span>
            {reply.pending.running ? null : (
              <Button type="button" variant="outline" disabled={locked} onClick={onCancel}>
                {busy === "cancel" ? <Loader2Icon className="animate-spin" /> : null}
                Cancel answer
              </Button>
            )}
          </div>
        ) : (
          <Composer
            reply={reply}
            boxId={boxId}
            text={text}
            fromDraft={fromDraft}
            invalid={invalid}
            busy={busy}
            locked={locked}
            onText={onText}
            onDraft={onDraft}
            onSend={onSend}
          />
        )}
    </div>
  )
}

/** The box under a reply nobody has answered: drafts, the words, and Reply. */
function Composer({
  reply,
  boxId,
  text,
  fromDraft,
  invalid,
  busy,
  locked,
  onText,
  onDraft,
  onSend,
}: {
  reply: ReplyView
  boxId: string
  text: string
  fromDraft: string | null
  invalid: boolean
  busy: "draft" | "send" | "cancel" | null
  locked: boolean
  onText: (text: string, draftId: string | null) => void
  /** Null for a guest sent from Project, who has no Write with AI. */
  onDraft: (() => void) | null
  onSend: () => void
}) {
  const over = text.trim().length > MAX_COMMENT_CHARS

  return (
    <div className="grid gap-2">
      {reply.failed ? (
        <div className="grid gap-1 rounded-lg border p-3 text-sm">
          <p className="flex items-start gap-1.5 font-medium">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            The last answer did not send.
          </p>
          <p className="text-muted-foreground">{reply.failed.error}</p>
          {reply.failed.text ? (
            <p className="text-xs whitespace-pre-wrap text-muted-foreground">
              The words tried: {reply.failed.text}
            </p>
          ) : null}
        </div>
      ) : null}

      <Label htmlFor={boxId}>Your answer to u/{reply.author || "someone"}</Label>
      {reply.drafts.length ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {reply.drafts.map((draft) => (
            <Hint key={draft.id} label={draft.text}>
              <button
                type="button"
                onClick={() => onText(draft.text, draft.id)}
                className={cn(
                  "h-16 overflow-hidden rounded-lg border bg-background p-2 text-left text-xs leading-relaxed",
                  fromDraft === draft.id ? "border-foreground bg-muted" : null
                )}
              >
                {draft.text}
              </button>
            </Hint>
          ))}
        </div>
      ) : null}
      <Textarea
        id={boxId}
        className="bg-background"
        value={text}
        aria-invalid={invalid || over || undefined}
        placeholder={
          reply.drafts.length
            ? "Pick a draft above, or write it yourself."
            : onDraft
              ? "Write it yourself, or click Write with AI."
              : "Write your answer."
        }
        onChange={(event) => {
          const next = event.target.value
          // Edited past the draft it came from, so the record stops claiming
          // the AI wrote what actually went out.
          const source = reply.drafts.find((draft) => draft.id === fromDraft)
          onText(next, source && source.text === next ? fromDraft : null)
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("text-xs tabular-nums", over ? "text-destructive" : "text-muted-foreground")}>
          <CharsOf used={text.trim().length} max={MAX_COMMENT_CHARS} />
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {onDraft ? (
            <Button type="button" variant="outline" disabled={locked} onClick={onDraft}>
              {busy === "draft" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              Write with AI
            </Button>
          ) : null}
          <Button type="button" disabled={locked} onClick={onSend}>
            {busy === "send" ? <Loader2Icon className="animate-spin" /> : null}
            Reply
          </Button>
        </div>
      </div>
    </div>
  )
}
