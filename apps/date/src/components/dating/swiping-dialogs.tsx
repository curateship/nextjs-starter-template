import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { DeadMatch } from "@/lib/api/dating/chats"
import { draftsToSend, type LeadListItem, type TickedDraft } from "@/lib/dating/leads"
import { appName, type PauseOf } from "@/lib/dating/options"
import { dayWords } from "@/lib/dating/phone-clock"

import { keepFocusOnWhatOpened } from "./keep-focus"
import { dayWords as shortDay } from "./words"

/**
 * The small windows task "features/10" added to the Dating dashboard: until
 * when a pause lasts (part 23), swiping with an empty About me (part 17), and
 * the drafts Send drafts would send (part 12). Unmatch dead chats came with
 * "features/13".
 */

/** The day clicked on the calendar, as "2099-01-05". */
function dayOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

/** Pause, for one app or everything: until Resume is clicked, or until a day picked on the calendar. */
export function PauseDialog({
  what,
  busy,
  onClose,
  onPause,
}: {
  what: PauseOf | null
  busy: boolean
  onClose: () => void
  /** `until` is "2099-01-05", or "" for until Resume. */
  onPause: (what: PauseOf, until: string) => void
}) {
  const [day, setDay] = React.useState<Date | undefined>(undefined)
  // Each opening starts with no day picked.
  const [openFor, setOpenFor] = React.useState(what)
  if (openFor !== what) {
    setOpenFor(what)
    setDay(undefined)
  }
  const name = what === "everything" || what === null ? "everything" : appName(what)
  const tomorrow = new Date()
  tomorrow.setHours(0, 0, 0, 0)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return (
    <Dialog open={what !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Pause {name} until when?</DialogTitle>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <DialogDescription>Pick a day and the pause ends by itself at 12:00 AM that day, on the phone's clock. With no day it lasts until you click Resume. Nothing starts swiping when it ends.</DialogDescription>
          <Calendar mode="single" className="justify-self-center" selected={day} onSelect={setDay} disabled={{ before: tomorrow }} />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={() => what && onPause(what, day ? dayOf(day) : "")}>
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            {day ? `Pause until ${dayWords(dayOf(day))}` : "Pause until I resume"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Start swiping with About me empty: it may start, and the AI asks for each fact it needs. */
export function NoAboutMeDialog({ open, onClose, onFillIn, onStart }: { open: boolean; onClose: () => void; onFillIn: () => void; onStart: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent variant="admin" onCloseAutoFocus={keepFocusOnWhatOpened}>
        <DialogHeader>
          <DialogTitle>About me is empty</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>The AI never makes up a fact about you, so it will stop and ask you for each one a reply needs. You can fill in About me first, or start now.</DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onStart}>
            Start anyway
          </Button>
          <Button type="button" onClick={onFillIn}>
            Fill it in
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Send drafts: each name with its draft's words, before anything goes to the phone. */
export function SendDraftsDialog({
  ticked,
  busy,
  onClose,
  onSend,
}: {
  ticked: LeadListItem[] | null
  busy: boolean
  onClose: () => void
  onSend: (drafts: TickedDraft[]) => void
}) {
  // As ticked when the window opened, so what is sent is what it lists.
  const { drafts, skipped } = React.useMemo(() => draftsToSend(ticked ?? []), [ticked])
  const count = drafts.length
  if (!count) {
    return (
      <Dialog open={ticked !== null} onOpenChange={(open) => !open && onClose()}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>No drafts to send</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>None of the ticked chats has a draft the phone may send{skipped ? `: ${skipped}` : ""}.</DialogDescription>
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <ConfirmDialog
      open={ticked !== null}
      onOpenChange={(open) => !open && onClose()}
      title={`Send ${count === 1 ? "this draft" : `these ${count} drafts`}?`}
      description={`The phone types and sends each one as it is here, one at a time, within your messages an hour.${skipped ? ` Left out: ${skipped}.` : ""}`}
      confirmLabel={count === 1 ? "Send draft" : "Send drafts"}
      destructive={false}
      loading={busy}
      onConfirm={() => onSend(drafts)}
    >
      <ScrollArea viewportClassName="max-h-72">
        <ul className="grid gap-3 pr-3 text-sm">
          {drafts.map((draft) => (
            <li key={draft.matchId} className="grid gap-0.5">
              <span className="font-medium">
                {draft.name} on {appName(draft.app)}
              </span>
              <span className="leading-relaxed whitespace-pre-line text-muted-foreground">{draft.text}</span>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </ConfirmDialog>
  )
}

/**
 * Unmatch dead chats, from the ticked rows: only the ones the server counts as
 * dead, each with the day of its last message (part 22 of "features/13"). With
 * none it says so, and there is nothing to unmatch.
 */
export function DeadChatsDialog({
  chats,
  busy,
  onClose,
  onUnmatch,
}: {
  /** The dead ones among the ticked, and how many of the ticked are not. */
  chats: { dead: DeadMatch[]; alive: number } | null
  busy: boolean
  onClose: () => void
  onUnmatch: (matchIds: string[]) => void
}) {
  if (!chats) return null
  const { dead, alive } = chats
  if (!dead.length) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>No dead chats</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>
              {alive === 1 ? "This chat is not dead" : `None of these ${alive} chats is dead`}. A chat is dead after 30 days with no message either way. One that is over, dated or in another app, and a sample, is never counted.
            </DialogDescription>
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }
  const one = dead.length === 1
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={one ? "Unmatch this dead chat?" : `Unmatch these ${dead.length} dead chats?`}
      description={`No message either way in 30 days. The phone unmatches ${one ? "it" : "each one"} through its app's own menu${one ? "" : ", one at a time"}. An unmatch cannot be undone.${alive ? ` The other ${alive === 1 ? "chat" : `${alive} chats`} you ticked ${alive === 1 ? "is" : "are"} not dead, and ${alive === 1 ? "stays" : "stay"}.` : ""}`}
      confirmLabel={one ? "Unmatch dead chat" : "Unmatch dead chats"}
      loading={busy}
      onConfirm={() => onUnmatch(dead.map((chat) => chat.id))}
    >
      <ScrollArea viewportClassName="max-h-60">
        <ul className="grid gap-1 pr-3 text-sm">
          {dead.map((chat) => (
            <li key={chat.id} className="flex min-w-0 items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate font-medium">{chat.theirName}</span>
              <span className="shrink-0 text-muted-foreground">{chat.noMessages ? `Matched ${shortDay(chat.lastAt)}, no messages` : `Last message ${shortDay(chat.lastAt)}`}</span>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </ConfirmDialog>
  )
}
