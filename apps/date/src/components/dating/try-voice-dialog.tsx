import * as React from "react"
import { Loader2Icon, SendIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { answerInMyVoice, type VoiceLine } from "@/lib/api/dating/chats"
import { datingErrorMessage } from "@/lib/dating/errors"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** The newest lines sent along: the server reads no longer pretend chat than this. */
const LINES_SENT = 40

/** A line of the pretend chat. `note` is why the AI would write nothing to the one before it. */
type Shown = VoiceLine | { from: "note"; text: string }

/**
 * Try your voice (part 44 of "features/12"): the member writes as somebody
 * they matched with, and the AI answers as it would in a chat. Closing it
 * throws the chat away; only the cost is kept.
 */
export function TryVoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open ? <TryVoice onClose={onClose} /> : null}
    </Dialog>
  )
}

function TryVoice({ onClose }: { onClose: () => void }) {
  const id = React.useId()
  const [lines, setLines] = React.useState<Shown[]>([])
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const end = React.useRef<HTMLDivElement | null>(null)
  const box = React.useRef<HTMLTextAreaElement | null>(null)
  React.useEffect(() => end.current?.scrollIntoView({ block: "end" }), [lines, busy])

  async function say() {
    if (!text.trim()) return box.current?.focus()
    const next: Shown[] = [...lines, { from: "them", text: text.trim() }]
    setLines(next)
    setText("")
    setBusy(true)
    dismissErrorToast()
    try {
      const { text: answer, instead } = await answerInMyVoice(next.filter((line): line is VoiceLine => line.from !== "note").slice(-LINES_SENT))
      setLines([...next, answer ? { from: "me", text: answer } : { from: "note", text: instead }])
    } catch (error) {
      // Back in the box, so nothing typed is lost.
      setLines(lines)
      setText(text)
      showErrorToast(datingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogContent variant="admin" className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Try your voice</DialogTitle>
        <DialogDescription>Write as somebody you matched with, and the AI answers as you. Nothing is saved and nothing reaches the phone. It counts toward your AI cap.</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <ScrollArea viewportClassName="h-72">
          <div className="grid gap-3 pr-3" aria-live="polite">
            {lines.length ? null : <p className="text-sm text-muted-foreground">No messages yet. Write their first one below.</p>}
            {lines.map((line, index) =>
              line.from === "note" ? (
                <p key={index} className="text-center text-sm text-muted-foreground">
                  {line.text}
                </p>
              ) : (
                <p
                  key={index}
                  className={cn(
                    "max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line",
                    line.from === "me" ? "justify-self-end bg-foreground text-background" : "justify-self-start bg-muted"
                  )}
                >
                  {line.text}
                </p>
              )
            )}
            {busy ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2Icon className="size-3.5 animate-spin" /> The AI is writing.
              </p>
            ) : null}
            <div ref={end} />
          </div>
        </ScrollArea>
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void say()
          }}
        >
          <Label htmlFor={id}>Their message</Label>
          <Textarea
            id={id}
            ref={box}
            rows={2}
            autoFocus
            value={text}
            maxLength={1_000}
            placeholder="so what do you do for fun?"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
          />
          <Button type="submit" variant="outline" size="sm" className="justify-self-end" disabled={busy}>
            {busy ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
            Send as them
          </Button>
        </form>
      </DialogBody>
      <DialogFooter>
        <Button type="button" onClick={onClose}>
          Done
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
