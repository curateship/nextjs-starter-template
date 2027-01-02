import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { AiAnswer } from "@/lib/api/newsletters/open-draft"
import { showErrorToast } from "@/lib/toast/error-toast"

type Try = { ask: () => Promise<AiAnswer<string[]>>; about: string }

/**
 * "Try it" for a prompt box (task newsletters/01, Part 44): what the AI writes
 * with it, right there. Paid, and it makes no draft. The button and the answer
 * come apart, so a dropdown view can put the button in its grey footer and
 * the answer under the boxes.
 */
export function useTryPrompt({ ask, about }: Try) {
  const [lines, setLines] = React.useState<string[] | null>(null)
  const [busy, setBusy] = React.useState(false)

  const attempt = async () => {
    if (busy) return
    setBusy(true)
    try {
      const answer = await ask()
      if (answer.problem === null) setLines(answer.value)
      else showErrorToast(answer.problem)
    } catch (error) {
      showErrorToast(getNewsletterErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return {
    button: (
      <Button type="button" variant="outline" size="sm" aria-label={`Try ${about}, about 1 cent`} aria-disabled={busy} onClick={() => void attempt()}>
        {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
        Try it, about 1 cent
      </Button>
    ),
    answer: lines ? (
      <div aria-live="polite" className="grid w-full gap-1.5 rounded-lg border bg-muted/50 p-3 text-sm">
        {lines.length ? lines.map((line, index) => <p key={index}>{line}</p>) : <p className="text-muted-foreground">It wrote nothing.</p>}
      </div>
    ) : null,
  }
}

/** The button with its answer under it, where there is no footer to put the button in. */
export function TryPrompt(props: Try) {
  const { button, answer } = useTryPrompt(props)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-2">
      {button}
      {answer}
    </div>
  )
}
