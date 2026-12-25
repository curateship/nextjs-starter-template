import * as React from "react"
import { ArrowDownIcon, BanIcon, Loader2Icon, RefreshCwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { addressWords } from "@/lib/dating/chat-address"
import { datingErrorMessage } from "@/lib/dating/errors"
import { asksHowItWent } from "@/lib/dating/leads"
import { photoOfMessage } from "@/lib/dating/photo-to-send"
import type { Unsent } from "@/lib/dating/unsent-words"
import { appName, isChatApp, WALK_WORDS, type ChatApp } from "@/lib/dating/options"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { BlockDialog } from "./block-dialog"
import { OutcomeForm } from "./chat-cards"
import { Notice } from "./chat-notice"
import type { LeadActions } from "./lead-panel"
import { LeadQuestions, type OtherLead, type Stranger } from "./lead-questions"
import { MessageBubble, type Message, type MessageActions } from "./message-bubble"
import { DatingPicture } from "./picture"
import { chatDayWords, comingWords, whenWords } from "./words"

export type ChatView = MatchDetail["chats"][number]

/** The dating app's own chat of a lead, or undefined for one added by hand. */
export function datingChatOf(match: MatchDetail): ChatView | undefined {
  return match.chats.find((chat) => chat.id === null)
}

/**
 * One of a lead's chats, as Tyler's mock of 20 Oct 2026 draws it: a line for
 * each day, theirs on the left, ours on the right, newest at the bottom. A
 * lead who moved has a chat per app, and this is the one picked in the switch
 * above it (Tyler, 24 Dec 2026: "Where they wrote last"). Where the move
 * happened both have a grey line, with Back on Tinder.
 */
export function LeadChat({
  match,
  chat,
  strangers,
  others,
  busy,
  actions,
  onPutBack,
  jumpTo = null,
}: {
  match: MatchDetail
  chat: ChatView
  /** The new numbers that may be this lead, and the other leads one may be. */
  strangers: Stranger[]
  others: OtherLead[]
  busy: string | null
  actions: Omit<LeadActions, "undoSend"> & MessageActions
  /** A message that did not go, back in this chat's reply box. */
  onPutBack: (back: Unsent) => void
  /** The message a search found, which the chat opens at. */
  jumpTo?: string | null
}) {
  const section = React.useRef<HTMLElement | null>(null)
  const messages = match.messages.filter((message) => message.chatId === chat.id)
  const last = messages[messages.length - 1]
  const newest = last?.id ?? ""
  const mine = last?.direction === "out" && last.sentBy === "member"
  // The newest message when the member scrolled up from the bottom, or null while they are at it.
  const [leftAt, setLeftAt] = React.useState<string | null>(null)
  const following = React.useRef(true)
  const newestRef = React.useRef(newest)

  const toBottom = React.useCallback(() => {
    const box = scrollerOf(section.current)
    if (box) box.scrollTop = box.scrollHeight
  }, [])

  React.useEffect(() => {
    const box = scrollerOf(section.current)
    if (!box) return
    const onScroll = () => {
      following.current = box.scrollHeight - box.scrollTop - box.clientHeight < AT_BOTTOM_PX
      setLeftAt((now) => (following.current ? null : (now ?? newestRef.current)))
    }
    box.addEventListener("scroll", onScroll, { passive: true })
    return () => box.removeEventListener("scroll", onScroll)
  }, [])

  // The chat opens at its newest message, and follows a new one only from the
  // bottom, so somebody reading older ones is left where they are. The
  // member's own Send always goes down.
  React.useEffect(() => {
    newestRef.current = newest
    if (following.current || mine) toBottom()
  }, [newest, mine, toBottom])

  // A search's message instead, once, in the middle of the panel.
  React.useEffect(() => {
    if (!jumpTo) return
    const found = section.current?.querySelector(`[data-message-id="${CSS.escape(jumpTo)}"]`)
    if (!found) return
    following.current = false
    found.scrollIntoView({ block: "center" })
  }, [jumpTo])

  const own = datingChatOf(match)
  // The moves, in the dating app's chat where they happened, and first in the chat app's own.
  const moves = chat.id === null ? match.chats.filter((other) => other.id !== null && other.startedAt) : own && chat.startedAt ? [chat] : []
  const canGoBack = Boolean(own?.open) && match.chats.some((other) => other.id !== null && other.open)
  const movedLine = (move: ChatView) => (
    <p key={`move:${move.id}`} className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-muted-foreground">
      <span>
        Moved to {move.app === "text" ? "texting" : appName(move.app)} {whenWords(move.startedAt)}
      </span>
      {canGoBack && move.open && own ? (
        <Button type="button" variant="outline" size="xs" disabled={busy === "back"} onClick={actions.backOnDatingApp}>
          {busy === "back" ? <Loader2Icon className="animate-spin" /> : null}
          Back on {appName(own.app)}
        </Button>
      ) : null}
    </p>
  )

  /** A photo brings the line that was sent with it. */
  const putBack = async (message: Message) => {
    if (!message.photoId) return onPutBack({ text: message.text, photo: null })
    const together = messages.filter((each) => each.batchId !== null && each.batchId === message.batchId && each.status === "failed" && each.kind === "text")
    const photo = await photoOfMessage(message.photoId).catch((error: unknown) => {
      showErrorToast(datingErrorMessage(error))
      return null
    })
    onPutBack({ text: together.map((each) => each.text).join("\n\n"), photo })
  }

  const timeOf = (message: Message) => new Date(message.status === "later" && message.sendAt ? message.sendAt : (message.sentAt ?? message.createdAt))
  let day = ""
  const rows: React.ReactNode[] = chat.id === null ? [] : moves.map(movedLine)
  const toPlace = chat.id === null ? [...moves].sort((a, b) => time(a.startedAt) - time(b.startedAt)) : []
  messages.forEach((message, index) => {
    const at = timeOf(message)
    const waits = message.status === "later"
    while (toPlace.length && (waits || time(toPlace[0].startedAt) <= at.getTime())) rows.push(movedLine(toPlace.shift() as ChatView))
    const heading = waits ? WAITING : chatDayWords(at)
    if (heading !== day) {
      rows.push(
        <p key={`day:${message.id}`} className="text-center text-xs text-muted-foreground">
          {heading}
        </p>
      )
      day = heading
    }
    rows.push(
      <MessageBubble
        key={message.id}
        message={message}
        app={chat.app}
        theirName={match.theirName}
        sample={match.sample}
        busy={busy}
        lastOfBatch={message.batchId === null || messages[index + 1]?.batchId !== message.batchId}
        canPutBack={chat.open}
        marked={message.id === jumpTo}
        actions={actions}
        onOpenPhoto={(id) => actions.openPicture({ id, title: message.direction === "out" ? "A photo you sent" : `${match.theirName}'s photos`, set: messages.flatMap((each) => (each.photoId ? [each.photoId] : [])) })}
        onPutBack={() => void putBack(message)}
      />
    )
  })
  rows.push(...toPlace.map(movedLine))

  return (
    <section ref={section} className="grid gap-3" aria-label="Chat">
      {messages.length ? null : (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">{chat.id === null ? "No messages yet." : `No messages on ${appName(chat.app)} yet.`}</p>
          {/* Not on a chat that is gone from the app: there is nothing left to read. */}
          {chat.open ? (
            <Button type="button" variant="outline" size="sm" disabled={busy === "refresh"} onClick={actions.refresh}>
              {busy === "refresh" ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
              Read the chat again
            </Button>
          ) : null}
        </div>
      )}
      {rows}
      <ChatEnd match={match} chat={chat} />
      {chat.waitsForAccept ? (
        <Notice words={`Waiting for them to accept. ${appName(chat.app)} puts a first message from somebody they don't follow under Requests, where ${match.theirName} may not see it.`} />
      ) : null}
      {chat.quietUntil && chat.open ? (
        <Notice
          words={`You answered on your own phone, so the AI writes nothing here until ${comingWords(chat.quietUntil).replace(/^at /, "")}.`}
          actions={[{ label: "Start now", busy: busy === "start-now", onClick: actions.startNow }]}
        />
      ) : null}
      {asksHowItWent(match) ? (
        <div className="grid gap-3 rounded-md border bg-background px-3 py-3">
          <p className="text-center text-sm font-medium">How did your date go?</p>
          <OutcomeForm match={match} busy={busy} onOutcome={actions.outcome} />
        </div>
      ) : null}
      {match.endedAt && !match.gone && !match.chats.some((each) => each.blocked) ? (
        <Notice
          words={`The AI read this chat as over ${whenWords(match.endedAt)}${match.endedLine ? `, from "${match.endedLine}"` : ""}. It writes nothing here. Unmatching stays yours.`}
          actions={[{ label: "Not over", busy: busy === "not-over", onClick: actions.notOver }]}
        />
      ) : null}
      {match.movedToTextAt && !match.gone ? (
        // Moved the old way, before 24 Dec 2026. Either button lets the AI write again.
        <Notice
          words={`Moved to text ${whenWords(match.movedToTextAt)}. The AI writes nothing here.`}
          actions={[
            ...(own?.open ? [{ label: `Back on ${appName(own.app)}`, busy: busy === "back", onClick: actions.backOnDatingApp }] : []),
            { label: "Move to", onClick: actions.moveTo },
          ]}
        />
      ) : null}
      <ScamCheck match={match} chat={chat} busy={busy} actions={actions} />
      <LeadQuestions match={match} strangers={strangers} others={others} busy={busy} actions={actions} />
      {match.pending.length ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" />
          On the phone: {match.pending.map((kind) => WALK_WORDS[kind].toLowerCase()).join(", then ")}.
        </p>
      ) : null}
      {leftAt !== null && leftAt !== newest ? (
        // No height of its own, so the chat does not move as it comes and goes.
        <div className="sticky bottom-2 z-10 -mt-3 flex h-0 items-end justify-center">
          <Button type="button" variant="outline" size="sm" className="bg-background shadow-sm dark:bg-background" onClick={toBottom}>
            <ArrowDownIcon /> New message
          </Button>
        </div>
      ) : null}
    </section>
  )
}

/** The heading over messages that wait for their time, in place of a day. */
const WAITING = "Waiting to go out"

const time = (at: Date | null) => (at ? new Date(at).getTime() : 0)

/** Why a chat is at its end, under its last message. */
function ChatEnd({ match, chat }: { match: MatchDetail; chat: ChatView }) {
  const onApp = appName(chat.app)
  const words =
    chat.id === null
      ? match.unmatchedAt
        ? match.unmatchedBy === "them"
          ? `${match.theirName} unmatched you: ${onApp} showed them gone by ${whenWords(match.unmatchedAt)}.`
          : `You unmatched ${match.theirName} ${whenWords(match.unmatchedAt)}.`
        : ""
      : chat.blocked
        ? `You blocked ${match.theirName} on ${onApp}.`
        : chat.unreachable
          ? `Nobody is on ${onApp} with ${addressWords(chat.app as ChatApp, chat.address)}.`
          : chat.leftAt
            ? `The chat went back to ${appName(match.app)} ${whenWords(chat.leftAt)}.`
            : ""
  return words ? <p className="text-center text-sm text-muted-foreground">{words}</p> : null
}

/**
 * What does not fit after the move (part 16 of "features/12"): a number from
 * another country than their card, or another name in the chat app. Their photo
 * there sits beside their card's, for the member to judge; the AI never
 * compares faces. It warns, and stops nothing. It's them closes it, until the
 * app shows somebody else (part 6 of "features/13").
 */
function ScamCheck({ match, chat, busy, actions }: { match: MatchDetail; chat: ChatView; busy: string | null; actions: Pick<LeadActions, "openPicture" | "itsThem" | "block"> }) {
  const [blocking, setBlocking] = React.useState(false)
  if (!match.moveWarnings.length || !isChatApp(chat.app) || !chat.open) return null
  const card = match.profile?.photoIds.length ? match.profile.photoIds : match.photoId ? [match.photoId] : []
  const photos = [...(chat.shownPhotoId ? [chat.shownPhotoId] : []), ...card.slice(0, 3)]
  const { app } = chat
  return (
    <div className="grid min-w-0 gap-2 rounded-md border border-amber-500/50 bg-background px-3 py-3 text-sm">
      <p className="font-medium">Is this really {match.theirName}?</p>
      {match.moveWarnings.map((line) => (
        <p key={line} className="leading-relaxed wrap-anywhere text-muted-foreground">
          {line}
        </p>
      ))}
      {chat.shownPhotoId ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {photos.map((id, index) => (
              <button
                key={`${id}:${index}`}
                type="button"
                className={cn("grid gap-0.5 rounded-md text-left text-xs text-muted-foreground", focusRing)}
                onClick={() => actions.openPicture({ id, title: index === 0 ? `Their photo on ${appName(app)}` : `${match.theirName}'s card`, set: photos })}
              >
                <DatingPicture pictureId={id} alt="" className="h-20 w-16 rounded-md border" />
                {index === 0 ? appName(app) : "Card"}
              </button>
            ))}
          </div>
          {chat.shownPhotoSame === null ? null : (
            <p className="text-xs text-muted-foreground">
              {chat.shownPhotoSame ? "The first one is the same picture as one on their card." : "The first one is not a picture on their card. Compare the faces yourself."}
            </p>
          )}
        </>
      ) : null}
      <p className="text-xs text-muted-foreground">The AI goes on writing until you block them.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy === "its-them"} onClick={actions.itsThem}>
          {busy === "its-them" ? <Loader2Icon className="animate-spin" /> : null}
          It's them
        </Button>
        <Button type="button" variant="destructive" size="sm" onClick={() => setBlocking(true)}>
          <BanIcon /> Block on {appName(app)}
        </Button>
      </div>
      <BlockDialog name={match.theirName} app={app} sample={match.sample} open={blocking} loading={busy === "block"} onClose={() => setBlocking(false)} onBlock={() => actions.block(app)} />
    </div>
  )
}

/** This close to the end counts as the bottom of the chat. */
const AT_BOTTOM_PX = 24

/** The box a part of the panel scrolls in. */
function scrollerOf(part: HTMLElement | null): HTMLElement | null {
  return part?.closest<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null
}
