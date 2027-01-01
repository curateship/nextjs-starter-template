import * as React from "react"
import { ChevronDownIcon, CopyIcon, ImageIcon, Loader2Icon, MessageCircleQuestionIcon, Undo2Icon } from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { askWhatTheyMeant } from "@/lib/api/dating/chats"
import { sendItNow, type MatchDetail } from "@/lib/api/dating/dashboard"
import { takeBackMessage } from "@/lib/api/dating/moves"
import { goesNow } from "@/lib/dating/chat-words"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, HEART, MESSAGE_STATUS_WORDS, REACTION_ON_ITS_WAY, type AnyApp } from "@/lib/dating/options"
import { formatClockTime } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { DatingPicture } from "./picture"
import { useDating } from "./use-dating"
import { useSecondsLeft } from "./use-seconds-left"
import { comingWords } from "./words"

export type Message = MatchDetail["messages"][number]

/**
 * One message of the chat, as Tyler's mock of 20 Oct 2026 draws it: theirs on
 * the left with the time under it, ours on the right with "You" or "AI" and
 * the time. Short messages sent together share that one line under the last of
 * them (part 46 of "Polish/01"), and one that failed still says so itself.
 * Task "features/12" adds its English, a photo, our heart, "Seen", and one
 * that waits: "Sending in 10" with Undo, or its time with Send now and Cancel.
 * A click on a message offers Copy, with What did they mean? on one of theirs,
 * and Take it back on one of ours where the app can.
 */
export function MessageBubble({
  match,
  message,
  app,
  lastOfBatch,
  canPutBack,
  marked = false,
  start,
  onUndo,
  onOpenPhoto,
  onPutBack,
}: {
  match: MatchDetail
  message: Message
  /** The app this message is in. */
  app: AnyApp
  /** The last of the short messages sent together carries their one line and its buttons. */
  lastOfBatch: boolean
  /** Its chat still goes on, so a message that did not go may be tried again. */
  canPutBack: boolean
  /** The search found it, so it stands out. */
  marked?: boolean
  start: (action: RecordAction) => void
  /** Undo in the ten seconds, or Cancel on one that waits for its time: its words and photo go back in the box. */
  onUndo: (batchId: string) => void
  onOpenPhoto: (photoId: string) => void
  /** Puts one that did not go back in the reply box. */
  onPutBack: () => void
}) {
  const { busy, act } = useDating()
  const { theirName, sample } = match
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
  const takeBack: RecordAction = {
    tick: "take-back",
    label: "Take it back",
    icon: Undo2Icon,
    destructive: true,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title="Take this message back?"
        description={`The phone deletes it on ${appName(app)} for both of you. ${theirName} may have read it already, and ${appName(app)} may show that a message was deleted.`}
        confirmLabel="Take it back"
        destructive
        describeError={datingErrorMessage}
        work={() => act("take-back", () => takeBackMessage(match.id, message.id))}
      />
    ),
  }
  const wrong = ours && message.status !== "sent" && !later ? `${MESSAGE_STATUS_WORDS[message.status]}${message.error ? `. ${message.error}` : ""}` : ""
  const line = [
    ...(lastOfBatch ? [...(ours ? [message.sentBy === "ai" ? "AI" : "You"] : []), formatClockTime(message.sentAt ?? message.createdAt)] : []),
    ...(message.takenBackAt ? ["you took it back"] : message.seenWords ? [message.seenWords] : []),
  ].join(", ")
  return (
    <div data-message-id={message.id} className={cn("flex flex-col gap-1", ours ? "items-end" : "items-start")}>
      <div className={cn("flex max-w-[85%] flex-col", ours ? "items-end" : "items-start")}>
        {photoId ? (
          <button
            type="button"
            className={cn("max-w-full overflow-hidden rounded-xl border", focusRing, ours && message.status !== "sent" && "opacity-70", marked && "ring-2 ring-amber-400")}
            aria-label={ours ? "Open the photo you sent full size" : `Open ${theirName}'s photo full size`}
            onClick={() => onOpenPhoto(photoId)}
          >
            {/* One height whether it has loaded or not, so the chat never jumps, and the photo's own width. */}
            <DatingPicture pictureId={photoId} alt="" fit="contain" className="h-48 w-auto max-w-full min-w-24" />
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
                <DropdownMenuItem disabled={busy === `meaning:${message.id}`} onSelect={() => void act(`meaning:${message.id}`, () => askWhatTheyMeant(match.id, message.id))}>
                  <MessageCircleQuestionIcon /> What did they mean?
                </DropdownMenuItem>
              ) : null}
              {takesBack ? (
                <DropdownMenuItem variant="destructive" onSelect={() => start(takeBack)}>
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
          <WaitingLine match={match} message={message} onUndo={onUndo} />
        ) : null
      ) : line || wrong ? (
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          {line ? <span>{line}</span> : null}
          {wrong ? <span className={cn(message.status === "failed" && "text-destructive")}>{wrong}</span> : null}
        </div>
      ) : null}
      {busy === `meaning:${message.id}` ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2Icon className="size-3 animate-spin" /> The AI is reading it.
        </p>
      ) : message.meaning ? (
        <Meaning words={message.meaning} />
      ) : null}
      {/* Never on one that may have gone: sending it again would write to them twice. */}
      {ours && message.status === "failed" && (copies || photoId) && canPutBack ? (
        <Button type="button" variant="ghost" size="xs" onClick={onPutBack}>
          <Undo2Icon /> Put it back in the box
        </Button>
      ) : null}
    </div>
  )
}

/** What the AI said they meant. It is kept with the message, so folding it away and opening it again asks nothing (part 48 of "Polish/01"). */
function Meaning({ words }: { words: string }) {
  const [open, setOpen] = React.useState(true)
  return (
    <div className="max-w-[85%] rounded-md border px-2.5 py-1.5 text-xs leading-relaxed text-muted-foreground">
      <button type="button" aria-expanded={open} className={cn("flex cursor-pointer items-center gap-1 rounded-sm text-left font-medium text-foreground", focusRing)} onClick={() => setOpen(!open)}>
        What did they mean?
        <ChevronDownIcon aria-hidden className={cn("size-3.5 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? <p className="wrap-anywhere">{words}</p> : null}
    </div>
  )
}

/** Under a message that has not gone yet: "Sending in 10" with Undo, its time with Send now and Cancel, or that they wrote ahead of it. */
function WaitingLine({ match, message, onUndo }: { match: MatchDetail; message: Message; onUndo: (batchId: string) => void }) {
  const { busy, act } = useDating()
  const now = goesNow(message)
  const seconds = useSecondsLeft(now ? message.sendAt : null)
  const { batchId, sendAt } = message
  if (!batchId || !sendAt) return null
  const words = message.heldAt
    ? `${match.theirName} wrote first, so it waits. Send it anyway?`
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
        <Button type="button" variant="outline" size="xs" disabled={busy === `send-now:${batchId}`} onClick={() => void act(`send-now:${batchId}`, () => sendItNow(match.id, batchId))}>
          {busy === `send-now:${batchId}` ? <Loader2Icon className="animate-spin" /> : null}
          {message.heldAt ? "Send it anyway" : "Send now"}
        </Button>
      ) : null}
      {waits || seconds ? (
        <Button type="button" variant="ghost" size="xs" className="text-foreground" disabled={busy === `undo:${batchId}`} onClick={() => onUndo(batchId)}>
          {busy === `undo:${batchId}` ? <Loader2Icon className="animate-spin" /> : waits ? null : <Undo2Icon />}
          {waits ? "Cancel" : "Undo"}
        </Button>
      ) : null}
    </div>
  )
}
