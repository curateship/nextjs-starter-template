import * as React from "react"
import { Loader2Icon, SendIcon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import { EmptyRow } from "@/components/shared/feed-card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { answerInMyVoice, type VoiceLine } from "@/lib/api/dating/chats"
import { datingErrorMessage } from "@/lib/dating/errors"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { NearlyFull } from "./settings-rows"

/** The newest lines sent along: the server reads no longer pretend chat than this. */
const LINES_SENT = 40

/** A line of the pretend chat. `note` is why the AI would write nothing to the one before it. */
type Shown = VoiceLine | { from: "note"; text: string }

/** How long one message of the pretend chat may be. */
const MAX_LINE = 1_000

/**
 * Try your voice (part 44 of "features/12"), a view in the You tab: the member
 * writes as somebody they matched with, and the AI answers as it would in a
 * chat. Leaving it throws the chat away; only the cost is kept.
 */
export function TryVoice({ onLeave }: { onLeave: () => void }) {
  const id = React.useId()
  const [lines, setLines] = React.useState<Shown[]>([])
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const end = React.useRef<HTMLDivElement | null>(null)
  const box = React.useRef<HTMLTextAreaElement | null>(null)
  // Nothing to scroll to until there is a message, and the box below takes the cursor.
  React.useEffect(() => {
    if (lines.length) end.current?.scrollIntoView({ block: "end" })
  }, [lines, busy])
  React.useEffect(() => box.current?.focus(), [])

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
    <DropdownView
      title="Try your voice"
      tip="Write as somebody you matched with, and the AI answers as you. Nothing is saved and nothing reaches the phone. It counts toward your AI cap."
      // A click outside must not throw the chat away.
      holdOpen={lines.length > 0 || text !== ""}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void say()}
      footer={
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
          Send as them
        </Button>
      }
    >
      <ScrollArea viewportClassName="h-64">
        <div className="grid gap-3 pr-3" aria-live="polite">
          {lines.length ? null : <EmptyRow>No messages yet. Write their first one below.</EmptyRow>}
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
          {busy ? <p className="text-xs text-muted-foreground">The AI is writing.</p> : null}
          <div ref={end} />
        </div>
      </ScrollArea>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={id}>Their message</Label>
          <NearlyFull value={text} max={MAX_LINE} />
        </div>
        <Textarea
          id={id}
          ref={box}
          rows={2}
          value={text}
          maxLength={MAX_LINE}
          placeholder="so what do you do for fun?"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }}
        />
      </div>
    </DropdownView>
  )
}
