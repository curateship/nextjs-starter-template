import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { dismissAiDraft, redraftWithTone } from "@/lib/api/dating/chats"
import { reactWithHeart, regenerateDraft, type MatchDetail } from "@/lib/api/dating/dashboard"
import { burstsOf } from "@/lib/dating/chat-words"
import { heldDraftWords } from "@/lib/dating/date-talk"
import { appName, DRAFT_TONE_WORDS, DRAFT_TONES, HEART, type DraftKind } from "@/lib/dating/options"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { useDating } from "./use-dating"
import { comingWords } from "./words"

const DRAFT_LABELS: Record<DraftKind, string> = {
  reply: "AI draft",
  opener: "AI first message",
  nudge: "AI follow-up",
  confirm: "AI message to confirm the date",
  first: "AI first message here",
  react: "AI reaction",
  warm: "AI message before the date",
  event: "AI message about their day",
  after: "AI message after the date",
  second: "AI message about a second date",
}

/** Why a draft that names a day or a place waits for Send, or that a click brought it back. */
function heldWords(match: MatchDetail): string | null {
  if (match.draftHeld) return match.draftKind === "confirm" ? "This draft confirms your date. It waits for your Send." : heldDraftWords(match.draft)
  if (match.draftKind === "first") return "The first message to a new number waits for your Send."
  return null
}

/**
 * When the first draft goes, or why it waits. `whole` is a line of its own;
 * otherwise the draft goes by itself, and the line ends with how to stop it.
 */
export function draftLine(match: MatchDetail): { words: string; itself: boolean } | null {
  const { draftGate: gate, draftSendAt } = match
  const held = heldWords(match)
  if (held) return { words: held, itself: false }
  if (!match.draftAutomate) return null
  if (match.draftWaits) return { words: "You brought this draft back. It waits for your Send.", itself: false }
  if (!gate.go) {
    if (!gate.until) return { words: gate.why, itself: false }
    if (!draftSendAt) return null
    const goes = new Date(Math.max(new Date(gate.until).getTime(), new Date(draftSendAt).getTime()))
    return { words: `${gate.why} Sends by itself ${comingWords(goes)}.`, itself: true }
  }
  return draftSendAt ? { words: `Sends by itself ${comingWords(draftSendAt)}.`, itself: true } : null
}

/**
 * The AI's draft in its own box: "AI draft, 1 of 3" with Back and Next, the words as
 * the short messages they go out as in a chat app, their English, why the AI
 * wrote it, and when it goes or why it waits. A heart in place of words says
 * React with ❤️, with Write a reply beside it (part 40 of "features/12").
 */
export function DraftBox({
  match,
  inChatApp,
  drafts,
  at,
  quiet,
  undo,
  onShow,
  onUse,
  onWork,
}: {
  match: MatchDetail
  inChatApp: boolean
  drafts: string[]
  at: number
  /** The AI writes nothing here, so no tones are offered. */
  quiet: boolean
  /** Undo the draft, once a click here took one away. */
  undo: React.ReactNode
  /** Back or Next: the draft to show. */
  onShow: (at: number) => void
  /** Use this: the words into the box, with their English. */
  onUse: (words: string, english: string) => void
  /** Dismiss, a tone or Write a reply is on its way; it resolves true once the draft went. */
  onWork: (work: Promise<boolean>) => void
}) {
  const { busy, act, openAppSettings } = useDating()
  const { id, sample } = match
  /** Nothing about a sample is asked of the AI or the phone. */
  const ask = (key: string, work: () => Promise<unknown>) => !sample && onWork(act(key, work))
  const draftApp = match.chats.find((chat) => chat.id === match.draftChatId)?.app ?? match.app
  const heart = match.draftKind === "react"
  const first = at === 0
  const line = first ? draftLine(match) : null
  const writing = Boolean(busy?.startsWith("tone:"))
  return (
    <div className="grid gap-2 rounded-xl border bg-background p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <SparklesIcon className="size-3.5" aria-hidden />
        <span className="min-w-0 flex-1">
          {DRAFT_LABELS[match.draftKind]}
          {drafts.length > 1 ? `, ${at + 1} of ${drafts.length}` : ""}
          {match.draftProposesDate && first ? ", suggests meeting up" : ""}
        </span>
        {drafts.length > 1 ? (
          // Each keeps its place at its own end, so Next never moves under the pointer.
          <span className="flex">
            <Button type="button" variant="ghost" size="xs" className={cn("font-medium text-foreground", first && "invisible")} onClick={() => onShow(at - 1)}>
              Back
            </Button>
            <Button type="button" variant="ghost" size="xs" className={cn("font-medium text-foreground", at === drafts.length - 1 && "invisible")} onClick={() => onShow(at + 1)}>
              Next
            </Button>
          </span>
        ) : null}
      </div>
      {heart ? (
        <p className="text-sm leading-relaxed text-muted-foreground">Their message needs no answer, so the AI would react to it.</p>
      ) : inChatApp ? (
        <div className="grid justify-items-start gap-1.5">
          {burstsOf(drafts[at], true).map((part, index) => (
            <p key={index} className="max-w-full rounded-xl bg-muted px-3 py-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line">
              {part}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-line">{drafts[at]}</p>
      )}
      {first && match.draftEnglish ? <p className="text-xs leading-relaxed wrap-anywhere whitespace-pre-line text-muted-foreground">In English: {match.draftEnglish}</p> : null}
      {first && match.draftWhy ? <p className="text-xs leading-relaxed wrap-anywhere text-muted-foreground">{match.draftWhy}</p> : null}
      {line ? (
        <p className="text-xs text-muted-foreground">
          {line.words}
          {line.itself ? (
            <>
              {" "}
              Dismiss stops it, or switch it off in the{" "}
              <button type="button" className={cn("cursor-pointer rounded-sm font-medium text-foreground underline underline-offset-2", focusRing)} onClick={() => openAppSettings(draftApp)}>
                {appName(draftApp)} settings
              </button>
              .
            </>
          ) : null}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {heart ? (
          <>
            <Button type="button" variant="outline" size="sm" disabled={busy === "react"} onClick={() => ask("react", () => reactWithHeart(id))}>
              {busy === "react" ? <Loader2Icon className="animate-spin" /> : null}
              React with {HEART}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={busy === "write-reply"} onClick={() => ask("write-reply", () => regenerateDraft(id))}>
              {busy === "write-reply" ? <Loader2Icon className="animate-spin" /> : null}
              Write a reply
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={() => onUse(drafts[at], first ? match.draftEnglish : "")}>
            Use this
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" disabled={busy === "dismiss"} onClick={() => onWork(act("dismiss", () => dismissAiDraft(id)))}>
          {busy === "dismiss" ? <Loader2Icon className="animate-spin" /> : null}
          Dismiss
        </Button>
        {undo}
      </div>
      {quiet || heart ? null : (
        <div className="flex flex-wrap gap-1 border-t pt-2">
          {DRAFT_TONES.map((tone) => (
            <Button
              key={tone}
              type="button"
              variant="ghost"
              size="xs"
              // One at a time: two answers would race to be the draft.
              disabled={writing}
              onClick={() => ask(`tone:${tone}`, () => redraftWithTone(id, tone, drafts[at]))}
            >
              {busy === `tone:${tone}` ? <Loader2Icon className="animate-spin" /> : null}
              {DRAFT_TONE_WORDS[tone]}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
