import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { CharsOf } from "@/components/content-app/chars-of"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { draftLinkedinConnectNote, getLinkedinErrorMessage, sendLinkedinConnect } from "@/lib/api/social/linkedin"
import { CONNECT_NOTE_CHARS } from "@/lib/social/linkedin/options"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * The window for one connection request (part 39). Tyler, 22 Oct 2026: the
 * AI writes a short note and he can edit it before Send. The note is asked
 * for when the window opens, and a request goes out only on Send, under the
 * week's number in the ⋮ of Projects, under Behaviour.
 */
export function LinkedinConnectForm({
  accountId,
  accountName,
  personName,
  from,
  back,
  onLeave,
  onClose,
  onSent,
}: ActionView & {
  accountId: string
  accountName: string
  personName: string
  from: { commentRowId: string } | { viewerId: string }
  onSent: () => Promise<void>
}) {
  const [note, setNote] = React.useState("")
  const [written, setWritten] = React.useState("")
  const [drafting, setDrafting] = React.useState(true)
  const [sending, setSending] = React.useState(false)
  const byComment = "commentRowId" in from
  const fromKey = byComment ? from.commentRowId : from.viewerId

  /** Asks the AI for the note. Its answer is kept as the words the window opened with, so only a person's edit counts as one. */
  const ask = React.useCallback(
    () => draftLinkedinConnectNote({ accountId, from: byComment ? { commentRowId: fromKey } : { viewerId: fromKey } }),
    [accountId, byComment, fromKey]
  )

  // The note is asked for once, when the window opens.
  React.useEffect(() => {
    let live = true
    ask().then(
      (words) => {
        if (!live) return
        setNote(words)
        setWritten(words)
        setDrafting(false)
      },
      (failure: unknown) => {
        if (!live) return
        showErrorToast(getLinkedinErrorMessage(failure))
        setDrafting(false)
      }
    )
    return () => {
      live = false
    }
  }, [ask])

  async function draftAgain() {
    setDrafting(true)
    try {
      const words = await ask()
      setNote(words)
      setWritten(words)
    } catch (failure) {
      showErrorToast(getLinkedinErrorMessage(failure))
    } finally {
      setDrafting(false)
    }
  }

  const length = note.trim().length
  return (
    <DropdownView
      title={`Connect with ${personName || "this person"}`}
      tip={`The request goes from ${accountName}, with the note below. Change it as you like, or empty it to send none.`}
      back={back}
      dirty={note !== written}
      busy={sending}
      onLeave={onLeave}
      onSubmit={async () => {
        if (drafting) {
          showErrorToast("The note is still being written. Send it once it shows, or clear it to send no note.")
          return
        }
        if (length > CONNECT_NOTE_CHARS) {
          showErrorToast(`The note is ${length} characters. LinkedIn takes ${CONNECT_NOTE_CHARS} on most accounts.`)
          return
        }
        setSending(true)
        try {
          await sendLinkedinConnect({ accountId, note: note.trim(), from })
          await onSent()
          onClose()
        } catch (failure) {
          showErrorToast(getLinkedinErrorMessage(failure))
        } finally {
          setSending(false)
        }
      }}
      footer={<FormButtons submitLabel="Send request" busy={sending} onCancel={onLeave} />}
    >
      <div className="grid gap-2">
        <Label htmlFor="linkedin-connect-note">The note</Label>
        <Textarea
          id="linkedin-connect-note"
          rows={3}
          value={note}
          placeholder={drafting ? "The AI is writing a note" : "No note"}
          aria-invalid={length > CONNECT_NOTE_CHARS || undefined}
          onChange={(event) => setNote(event.target.value)}
        />
        <p className={cn("text-xs tabular-nums", length > CONNECT_NOTE_CHARS ? "text-destructive" : "text-muted-foreground")}>
          <CharsOf used={length} max={CONNECT_NOTE_CHARS} />
        </p>
      </div>
      <Button type="button" variant="outline" className="justify-self-start" disabled={drafting} onClick={() => void draftAgain()}>
        {drafting ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
        {note.trim() || drafting ? "Write again" : "Write with AI"}
      </Button>
    </DropdownView>
  )
}
