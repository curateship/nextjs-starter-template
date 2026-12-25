import * as React from "react"
import { ImagePlusIcon, Loader2Icon, MessageSquareIcon, MessageSquareShareIcon, PencilIcon, SendIcon, SparklesIcon, Undo2Icon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, type DraftTone } from "@/lib/dating/options"
import { photoToSend, type PhotoToSend } from "@/lib/dating/photo-to-send"
import { awaitsOutcome, outcomeWords } from "@/lib/dating/send-gate"
import { forgetSent, keepUnsent, keepUnsentPhoto, readUnsent, readUnsentPhoto, type Unsent } from "@/lib/dating/unsent-words"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { ChatNote } from "./chat-cards"
import { DraftBox } from "./draft-box"
import { KeyMark } from "./key-mark"
import { LaterMenu } from "./later-menu"
import type { ChatView } from "./lead-chat"
import { canMove } from "./move-dialog"
import { SAMPLE_LINE, whenWords } from "./words"

/** What goes with the words: a time for Send later, their English, and a photo as base64. */
export type SendWith = { at: Date | null; english: string; photo: string | null }

export type ReplyActions = {
  /** Resolves true once the server has it. */
  send: (text: string, sendWith: SendWith) => Promise<boolean>
  /** Three fresh drafts to pick from. Resolves true once they are there, as the next three do. */
  showThree: () => Promise<boolean>
  /** Shorter, Funnier or Warmer: the draft shown, written again that way. */
  tone: (tone: DraftTone, shown: string) => Promise<boolean>
  /** The AI's draft goes, and no new one is written for the same message. */
  dismissDraft: () => Promise<boolean>
  /** Undo after any of those three: the draft before comes back, and waits for Send. */
  undoDraft: () => void
  /** React with ❤️, and Write a reply in its place. */
  react: () => Promise<boolean>
  writeReply: () => Promise<boolean>
  /** The member's words in their voice and the lead's language, with their English, or null when it failed (the toast says why). */
  tidy: (text: string) => Promise<{ text: string; english: string } | null>
  setAiDrafts: (on: boolean) => void
  saveNote: (note: string) => Promise<boolean>
  /** Opens Move to. */
  moveTo: () => void
  /** The left ⋮ at Rules, where automate is switched. */
  openRules: () => void
}

/** What the panel around the box can ask of it. */
export type ReplyBoxHandle = {
  matchId: string
  chatId: string | null
  /** A message back in the box, ready to change or send. What it held comes back with Undo. */
  putIn: (back: Unsent) => void
}

/** Why the AI writes nothing here, when it does not. The member can still write and send. */
function quietWords(match: MatchDetail): string | null {
  if (match.aiOff) return "You took this chat over, so the AI writes nothing here."
  if (match.movedToTextAt) return `You moved this chat to text ${whenWords(match.movedToTextAt)}, so the AI writes nothing here.`
  if (match.dateOutcome === "no_spark") return "No spark after the date, so the AI writes nothing here."
  if (match.endedAt) return "The AI read this chat as over, so it writes nothing here."
  // Tyler, 24 Dec 2026: "Nothing should ever goes out to that lead at all after the date until I record how the date went".
  if (awaitsOutcome({ dateAt: match.dateAt ? new Date(match.dateAt) : null, dateOutcome: match.dateOutcome, otherDayAt: match.otherDayAt }, new Date())) return outcomeWords(match.theirName)
  return null
}

/** Why nothing can be sent in a chat, and what Move to does about it, or null while the chat is open. */
function closedWords(match: MatchDetail, chat: ChatView): { words: string; moveTo?: string } | null {
  if (chat.open) return null
  const name = match.theirName
  const onApp = appName(chat.app)
  if (chat.id === null) return { words: match.unmatchedBy === "them" ? `${name} unmatched you: the chat is gone from the app. Nothing can be sent.` : `You unmatched ${name}, so nothing can be sent.` }
  if (chat.blocked) return { words: `You blocked ${name} on ${onApp}, so nothing can be sent.` }
  if (chat.unreachable) return { words: `Nothing can be sent on ${onApp}.`, moveTo: "Move to takes another number or another app." }
  return { words: "This chat is not used now.", moveTo: "Move to opens it again." }
}

/** At a closed chat's foot: why nothing can be sent, with Move to where it helps. The "Can't reach" card above has the same button, so it never shows twice. */
function ClosedChat({ match, words, moveTo, onMoveTo }: { match: MatchDetail; words: string; moveTo?: string; onMoveTo: () => void }) {
  const offered = moveTo && canMove(match) && !match.unreachableOn.length
  return (
    <div className="grid justify-items-start gap-2 border-t p-4 text-sm text-muted-foreground">
      <p>{offered ? `${words} ${moveTo}` : words}</p>
      {offered ? (
        <Button type="button" variant="outline" size="sm" onClick={onMoveTo}>
          <MessageSquareShareIcon /> Move to
        </Button>
      ) : null}
    </div>
  )
}

/**
 * The foot of the Chat tab, as Tyler's mock of 20 Oct 2026 draws it
 * (`workspace/docs/assets/pasted-image-1792550342758871000.png`), pinned while
 * the chat scrolls above it, white boxes on a light grey band (Tyler, the same
 * day, `pasted-image-1792551008786131000.png`: "bg here should be light gray
 * too"):
 *
 * - **The AI's draft** in its own box (`draft-box.tsx`), in the chat it
 *   answers. A lead's other chat says where the draft is.
 * - **Your box**, "Write your own reply", three lines tall to start (Tyler,
 *   20 Oct 2026: "the chat field needs to be 3 row"). It keeps what is typed
 *   while drafts come and go, and each chat's own words and photo while others
 *   are open (`unsent-words.ts`), until they are sent or cleared. With
 *   Draft (three new drafts), Tidy (your words in your voice, and in their
 *   language with the English under it), Note (the note to the AI about this
 *   lead), Photo in a chat app, the clock for Send later, and Send, which says
 *   the app it goes out on ("Send on WhatsApp"). Cmd+Enter, or Ctrl+Enter on
 *   Windows, clicks it too.
 * - **Undo the draft**, beside Dismiss or where the draft was, brings back the
 *   one the last Dismiss, Draft or tone took away, until they write again or
 *   another lead is opened. It then waits for Send, automate or not.
 * - **Undo** in the box, beside Tidy, brings back what the box held before the last Tidy or Use this,
 *   or before an unsent message was put back, the newest of them, so nothing typed or picked is lost to a click.
 * - **AI drafts replies here**, the lead's own switch, and how many drafts are
 *   ready.
 */
export function ReplyBox({
  match,
  chat,
  busy,
  typeHere = false,
  actions,
  onChat,
  ref,
}: {
  match: MatchDetail
  /** The chat shown above, which Send goes to. */
  chat: ChatView
  busy: string | null
  /** The chat opened after a Send in the one before, so the cursor starts in the box. */
  typeHere?: boolean
  actions: ReplyActions
  /** Shows another of the lead's chats. */
  onChat: (chatId: string | null) => void
  ref?: React.Ref<ReplyBoxHandle>
}) {
  const box = React.useRef<HTMLTextAreaElement | null>(null)
  const file = React.useRef<HTMLInputElement | null>(null)
  // A chat only opens in the browser, so its kept words are there on the first draw.
  const [text, setText] = React.useState(() => readUnsent(match.id, chat.id))
  React.useEffect(() => keepUnsent(match.id, chat.id, text), [match.id, chat.id, text])
  // The English of the words in the box, while they are the ones it is of.
  const [english, setEnglish] = React.useState<{ of: string; words: string } | null>(null)
  const inEnglish = english && english.of === text ? english.words : ""
  const [photo, setPhoto] = React.useState<PhotoToSend | null>(() => readUnsentPhoto(match.id, chat.id))
  React.useEffect(() => keepUnsentPhoto(match.id, chat.id, photo), [match.id, chat.id, photo])
  // What the box held before the last Tidy, Use this or message put back, for Undo. A photo is named only when another one took its place.
  const [undo, setUndo] = React.useState<{ text: string; photo?: PhotoToSend | null; label: string } | null>(null)
  // A draft went by a click here, so Undo is offered. Another lead's box starts without it.
  const [draftWent, setDraftWent] = React.useState(false)
  const watchDraft = (work: Promise<boolean>) => void work.then((went) => went && setDraftWent(true))
  const [noteOpen, setNoteOpen] = React.useState(Boolean(match.memberNote))
  const inChatApp = chat.id !== null
  const here = match.draftChatId === chat.id
  const drafts = match.draft && here ? [match.draft, ...match.draftChoices] : []
  const draftElsewhere = match.draft && !here ? match.chats.find((other) => other.id === match.draftChatId) : undefined
  const [shown, setShown] = React.useState(0)
  // New drafts start again at the first; what the member typed stays.
  const madeAt = match.draftMadeAt ? new Date(match.draftMadeAt).getTime() : 0
  const [draftsFrom, setDraftsFrom] = React.useState(madeAt)
  if (madeAt !== draftsFrom) {
    setDraftsFrom(madeAt)
    setShown(0)
  }
  const at = Math.min(shown, Math.max(drafts.length - 1, 0))
  const boxId = React.useId()
  const switchId = React.useId()
  const quiet = quietWords(match)
  const canUndoDraft = draftWent && match.canUndoDraft

  const putIn = (back: Unsent, itsEnglish = "") => {
    // A photo that went alone has no words, so the ones in the box stay.
    const words = back.text || text
    // What was in the box comes back with Undo; an empty box has nothing to bring back.
    setUndo((text.trim() && text !== words) || (photo && back.photo) ? { text, label: "Undo", ...(back.photo ? { photo } : {}) } : null)
    setText(words)
    if (back.photo) setPhoto(back.photo)
    if (itsEnglish) setEnglish({ of: words, words: itsEnglish })
    // Ready for Cmd+Enter, or for a change first.
    box.current?.focus()
  }
  React.useImperativeHandle(ref, () => ({ matchId: match.id, chatId: chat.id, putIn }))

  /** With nothing typed, Send and Tidy put the cursor in the box and ask nothing. */
  const nothingTyped = () => {
    if (text.trim()) return false
    box.current?.focus()
    return true
  }

  const send = (goesAt: Date | null) => {
    if (!photo && nothingTyped()) return
    void actions.send(text, { at: goesAt, english: inEnglish, photo: photo?.base64 ?? null }).then((ok) => {
      if (!ok) return
      // Send may have gone on to the next lead, and this box with it, so the kept words go by themselves.
      forgetSent(match.id, chat.id, { text, photo })
      setText((now) => (now === text ? "" : now))
      setPhoto((now) => (now === photo ? null : now))
      setUndo(null)
    })
  }

  const undoDraft = canUndoDraft ? (
    <Button type="button" variant="ghost" size="sm" aria-label="Undo the draft" disabled={busy === "undo-draft"} onClick={actions.undoDraft}>
      {busy === "undo-draft" ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
      Undo
    </Button>
  ) : null

  const closed = closedWords(match, chat)
  if (closed) return <ClosedChat match={match} {...closed} onMoveTo={actions.moveTo} />

  // Read where the box is drawn, in the browser: a chat only opens there.
  const sendKeys = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘↵" : "Ctrl ↵"

  return (
    <div className="grid grid-cols-1 gap-3 border-t bg-muted/50 p-3">
      {match.sample ? <p className="px-1 text-xs text-muted-foreground">{SAMPLE_LINE}</p> : null}
      {quiet ? <p className="px-1 text-xs text-muted-foreground">{quiet}</p> : null}
      {match.aiError ? <p className="px-1 text-sm text-destructive">{match.aiError}</p> : null}
      {drafts.length ? (
        <DraftBox
          match={match}
          inChatApp={inChatApp}
          drafts={drafts}
          at={at}
          quiet={quiet !== null}
          busy={busy}
          undo={undoDraft}
          actions={actions}
          onNext={() => setShown((at + 1) % drafts.length)}
          onUse={(words, itsEnglish) => putIn({ text: words, photo: null }, itsEnglish)}
          onWork={watchDraft}
        />
      ) : draftElsewhere ? (
        <p className="px-1 text-xs text-muted-foreground">
          The AI's draft answers them on{" "}
          <button type="button" className={cn("rounded-sm font-medium text-foreground underline underline-offset-2", focusRing)} onClick={() => onChat(draftElsewhere.id)}>
            {appName(draftElsewhere.app)}
          </button>
          .
        </p>
      ) : match.aiBusy ? (
        <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" /> The AI is writing a draft.
        </p>
      ) : undoDraft ? (
        <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
          <span className="min-w-0 flex-1">Draft dismissed.</span>
          {undoDraft}
        </div>
      ) : null}

      {noteOpen ? <ChatNote key={`note:${match.id}`} match={match} onSave={actions.saveNote} /> : null}

      <form
        className="grid rounded-xl border bg-background focus-within:ring-[3px] focus-within:ring-ring/50"
        onSubmit={(event) => {
          event.preventDefault()
          send(null)
        }}
      >
        <Label htmlFor={boxId} className="sr-only">
          Your reply
        </Label>
        {photo ? (
          <div className="relative m-2 mb-0 w-fit">
            <img src={photo.url} alt="The photo to send" className="h-24 rounded-md border object-contain" />
            <Button type="button" variant="outline" size="icon-xs" className="absolute top-1 right-1 bg-background/80" aria-label="Take the photo out" onClick={() => setPhoto(null)}>
              <XIcon />
            </Button>
          </div>
        ) : null}
        <Textarea
          id={boxId}
          ref={box}
          autoFocus={typeHere}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Cmd+Enter, or Ctrl+Enter, sends; Enter alone stays a new line.
            if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }}
          placeholder={photo ? "A line with the photo, if you like" : "Write your own reply"}
          rows={3}
          className="max-h-48 min-h-[calc(3lh+1rem)] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        {inEnglish ? <p className="px-3 pb-2 text-xs leading-relaxed wrap-anywhere whitespace-pre-line text-muted-foreground">In English: {inEnglish}</p> : null}
        <div className="flex flex-wrap items-center gap-1 px-2 pb-2">
          {quiet ? null : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button type="button" variant="ghost" size="sm" disabled={busy === "three"} onClick={() => watchDraft(actions.showThree())}>
                  {busy === "three" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                  Draft
                </Button>
              </TooltipTrigger>
              <TooltipContent>Three new drafts to pick from. Automate only ever sends the first.</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy === "tidy"}
                onClick={() => {
                  if (nothingTyped()) return
                  const mine = text
                  void actions.tidy(mine).then((tidied) => {
                    if (tidied === null) return
                    setUndo({ text: mine, label: "Undo tidy" })
                    setText(tidied.text)
                    setEnglish(tidied.english ? { of: tidied.text, words: tidied.english } : null)
                  })
                }}
              >
                {busy === "tidy" ? <Loader2Icon className="animate-spin" /> : <PencilIcon />}
                Tidy
              </Button>
            </TooltipTrigger>
            <TooltipContent>Puts your own words in your voice and their language, keeping what you meant. You see it before Send.</TooltipContent>
          </Tooltip>
          {undo ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setText(undo.text)
                if (undo.photo !== undefined) setPhoto(undo.photo)
                setUndo(null)
              }}
            >
              <Undo2Icon /> {undo.label}
            </Button>
          ) : null}
          <Button type="button" variant="ghost" size="sm" aria-pressed={noteOpen} onClick={() => setNoteOpen(!noteOpen)}>
            <MessageSquareIcon />
            Note
          </Button>
          {inChatApp ? (
            <>
              <input
                ref={file}
                type="file"
                accept="image/*"
                className="hidden"
                aria-hidden
                tabIndex={-1}
                onChange={(event) => {
                  const picked = event.target.files?.[0]
                  // The same file can be picked again after it was taken out.
                  event.target.value = ""
                  if (!picked) return
                  photoToSend(picked).then(setPhoto, (error: unknown) => showErrorToast(datingErrorMessage(error)))
                }}
              />
              <Button type="button" variant="ghost" size="sm" onClick={() => file.current?.click()}>
                <ImagePlusIcon />
                Photo
              </Button>
            </>
          ) : null}
          <span className="ml-auto flex items-center gap-1">
            <LaterMenu name={match.theirName} zone={match.zone} busy={busy === "send"} onOpen={() => Boolean(photo) || !nothingTyped()} onPick={send} />
            <Button type="submit" disabled={busy === "send"} aria-label={chat.app === "text" ? "Send as a text" : `Send on ${appName(chat.app)}`} aria-keyshortcuts="Meta+Enter Control+Enter">
              {busy === "send" ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
              {/* The app and the keys are left out where the button would be wider than the panel at its narrowest. */}
              <span>
                Send<span className="hidden @2xs/lead:inline"> {chat.app === "text" ? "as a text" : `on ${appName(chat.app)}`}</span>
              </span>
              <span className="hidden @xs/lead:contents">
                <KeyMark>{sendKeys}</KeyMark>
              </span>
            </Button>
          </span>
        </div>
      </form>

      <div className="flex items-center gap-3 px-1">
        <Switch id={switchId} checked={!match.aiOff} onCheckedChange={actions.setAiDrafts} />
        <Label htmlFor={switchId} className="min-w-0 flex-1 text-sm font-normal">
          AI drafts replies here
        </Label>
        {drafts.length ? (
          <span className="shrink-0 text-xs text-muted-foreground">
            {drafts.length} {drafts.length === 1 ? "draft" : "drafts"} ready
          </span>
        ) : null}
      </div>
    </div>
  )
}
