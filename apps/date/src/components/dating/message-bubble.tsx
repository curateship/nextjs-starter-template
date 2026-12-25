import * as React from "react"
import { CopyIcon, ImageIcon, Loader2Icon, MessageCircleQuestionIcon, Undo2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { goesNow } from "@/lib/dating/chat-words"
import { appName, HEART, MESSAGE_STATUS_WORDS, REACTION_ON_ITS_WAY, type AnyApp } from "@/lib/dating/options"
import { formatClockTime } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { DatingPicture } from "./picture"
import { useSecondsLeft } from "./use-seconds-left"
import { comingWords } from "./words"

export type Message = MatchDetail["messages"][number]

export type MessageActions = {
  /** Undo in the ten seconds, or Cancel on one that waits for its time: its words and photo go back in the box. */
  undoSend: (batchId: string) => void
  /** Send now, and Send it anyway. */
  sendNow: (batchId: string) => void
  /** Take it back, after the confirm. Resolves true when it was put on the phone's list. */
  takeBack: (messageId: string) => Promise<boolean>
  /** What did they mean? The answer is kept with the message. */
  meaning: (messageId: string) => void
}

/**
 * One message of the chat, as Tyler's mock of 20 Oct 2026 draws it: theirs on
 * the left with the time under it, ours on the right with "You" or "AI" and
 * the time. Task "features/12" adds its English, a photo, our heart, "Seen",
 * and one that waits: "Sending in 10" with Undo, or its time with Send now and
 * Cancel. A click on a message offers Copy, with What did they mean? on one of
 * theirs, and Take it back on one of ours where the app can.
 */
export function MessageBubble({
  message,
  app,
  theirName,
  sample,
  busy,
  /** The last of the short messages sent together carries their one row of buttons. */
  lastOfBatch,
  canPutBack,
  marked = false,
  actions,
  onOpenPhoto,
  onPutBack,
}: {
  message: Message
  /** The app this message is in. */
  app: AnyApp
  theirName: string
  sample: boolean
  busy: string | null
  lastOfBatch: boolean
  /** Its chat still goes on, so a message that did not go may be tried again. */
  canPutBack: boolean
  /** The search found it, so it stands out. */
  marked?: boolean
  actions: MessageActions
  onOpenPhoto: (photoId: string) => void
  /** Puts one that did not go back in the reply box. */
  onPutBack: () => void
}) {
  const [confirming, setConfirming] = React.useState(false)
  const ours = message.direction === "out"
  const later = message.status === "later"
  // Nothing about a sample is asked of the AI or the phone.
  const copies = message.kind === "text"
  const asks = !ours && copies && !message.meaning && !sample
  const takesBack = message.canTakeBack && !sample
  const look = cn(
    "max-w-full rounded-xl px-3 py-2 text-left text-sm leading-relaxed wrap-anywhere whitespace-pre-line",
    ours ? "bg-foreground text-background" : "bg-muted",
    ours && message.status !== "sent" && "opacity-70",
    message.takenBackAt && "line-through opacity-70",
    marked && "ring-2 ring-amber-400"
  )
  const words =
    message.kind === "text" ? (
      message.text
    ) : (
      // A photo, voice note and the like: what came, when Date has no picture of it.
      <span className="flex items-center gap-1.5 italic">
        <ImageIcon className="size-3.5 shrink-0" aria-hidden />
        {message.text}
      </span>
    )
  const { photoId } = message
  return (
    <div data-message-id={message.id} className={cn("flex flex-col gap-1", ours ? "items-end" : "items-start")}>
      <div className={cn("flex max-w-[85%] flex-col", ours ? "items-end" : "items-start")}>
        {photoId ? (
          <button
            type="button"
            className={cn("overflow-hidden rounded-xl border", focusRing, ours && message.status !== "sent" && "opacity-70", marked && "ring-2 ring-amber-400")}
            aria-label={ours ? "Open the photo you sent full size" : `Open ${theirName}'s photo full size`}
            onClick={() => onOpenPhoto(photoId)}
          >
            <DatingPicture pictureId={photoId} alt="" className="h-48 w-36" />
          </button>
        ) : copies || takesBack ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={cn(look, focusRing, "cursor-pointer select-text")}>
                {words}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align={ours ? "end" : "start"} collisionPadding={16} className="min-w-52">
              {copies ? (
                <DropdownMenuItem onSelect={() => void navigator.clipboard.writeText(message.text).catch(() => showErrorToast("That message could not be copied. Try again."))}>
                  <CopyIcon /> Copy
                </DropdownMenuItem>
              ) : null}
              {asks ? (
                <DropdownMenuItem disabled={busy === `meaning:${message.id}`} onSelect={() => actions.meaning(message.id)}>
                  <MessageCircleQuestionIcon /> What did they mean?
                </DropdownMenuItem>
              ) : null}
              {takesBack ? (
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                  <Undo2Icon /> Take it back
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className={look}>{words}</div>
        )}
        {message.reaction ? (
          <span className="z-10 -mt-1.5 ml-2 rounded-full border bg-background px-1.5 text-xs leading-5 text-muted-foreground">
            {message.reaction === REACTION_ON_ITS_WAY ? `${HEART} on its way` : <span aria-label={`You reacted with ${message.reaction}`}>{message.reaction}</span>}
          </span>
        ) : null}
      </div>
      {message.english ? <p className="max-w-[85%] text-xs leading-relaxed wrap-anywhere whitespace-pre-line text-muted-foreground">In English: {message.english}</p> : null}
      {later ? (
        lastOfBatch ? (
          <WaitingLine message={message} theirName={theirName} busy={busy} actions={actions} />
        ) : null
      ) : (
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <span>
            {ours ? `${message.sentBy === "ai" ? "AI" : "You"} · ` : ""}
            {formatClockTime(message.sentAt ?? message.createdAt)}
          </span>
          {ours && message.status !== "sent" ? (
            <span className={cn(message.status === "failed" && "text-destructive")}>
              · {MESSAGE_STATUS_WORDS[message.status]}
              {message.error ? `. ${message.error}` : ""}
            </span>
          ) : null}
          {message.takenBackAt ? <span>· You took it back</span> : message.seenWords ? <span>· {message.seenWords}</span> : null}
        </div>
      )}
      {busy === `meaning:${message.id}` ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2Icon className="size-3 animate-spin" /> The AI is reading it.
        </p>
      ) : message.meaning ? (
        <p className="max-w-[85%] rounded-md border px-2.5 py-1.5 text-xs leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">What did they mean? </span>
          {message.meaning}
        </p>
      ) : null}
      {/* Never on one that may have gone: sending it again would write to them twice. */}
      {ours && message.status === "failed" && (copies || photoId) && canPutBack ? (
        <Button type="button" variant="ghost" size="xs" onClick={onPutBack}>
          <Undo2Icon /> Put it back in the box
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Take this message back?"
        description={`The phone deletes it on ${appName(app)} for both of you. ${theirName} may have read it already, and ${appName(app)} may show that a message was deleted.`}
        confirmLabel="Take it back"
        loading={busy === "take-back"}
        onConfirm={() => void actions.takeBack(message.id).then((ok) => ok && setConfirming(false))}
      />
    </div>
  )
}

/** Under a message that has not gone yet: "Sending in 10" with Undo, its time with Send now and Cancel, or that they wrote ahead of it. */
function WaitingLine({ message, theirName, busy, actions }: { message: Message; theirName: string; busy: string | null; actions: MessageActions }) {
  const now = goesNow(message)
  const seconds = useSecondsLeft(now ? message.sendAt : null)
  const { batchId, sendAt } = message
  if (!batchId || !sendAt) return null
  const words = message.heldAt
    ? `${theirName} wrote first, so it waits. Send it anyway?`
    : now
      ? seconds
        ? `Sending in ${seconds}`
        : message.error
          ? `Not sent yet. ${message.error}`
          : "On its way to the phone"
      : message.error && new Date(sendAt) <= new Date()
        ? `Not sent yet. ${message.error}`
        : `Sends ${comingWords(sendAt)}`
  const waits = message.heldAt || !now || (!seconds && message.error)
  return (
    <div className="flex flex-wrap items-center justify-end gap-1 text-xs text-muted-foreground" aria-live={now ? "off" : undefined}>
      <span className="tabular-nums">{words}</span>
      {waits ? (
        <Button type="button" variant="outline" size="xs" disabled={busy === `send-now:${batchId}`} onClick={() => actions.sendNow(batchId)}>
          {busy === `send-now:${batchId}` ? <Loader2Icon className="animate-spin" /> : null}
          {message.heldAt ? "Send it anyway" : "Send now"}
        </Button>
      ) : null}
      {waits || seconds ? (
        <Button type="button" variant="ghost" size="xs" className="text-foreground" disabled={busy === `undo:${batchId}`} onClick={() => actions.undoSend(batchId)}>
          {busy === `undo:${batchId}` ? <Loader2Icon className="animate-spin" /> : waits ? null : <Undo2Icon />}
          {waits ? "Cancel" : "Undo"}
        </Button>
      ) : null}
    </div>
  )
}
