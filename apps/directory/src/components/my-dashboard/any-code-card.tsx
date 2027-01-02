import * as React from "react"
import { CheckCircle2Icon, Loader2Icon, ScanLineIcon } from "lucide-react"

import { COUNTER_TIP } from "@/components/promotions/counter-panel"
import { BoxProblem } from "@/components/shared/box-problem"
import { CardTop, FeedCard } from "@/components/shared/feed-card"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { type AnyDealCode, checkCodeOfAnyDeal, getOwnerDeskErrorMessage } from "@/lib/api/my-dashboard/owner"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { readScannedCode } from "@/lib/promotions/claim-code"

/** One code box for every deal the owner has, so staff need not open the right deal first (task directory/52, Part 10). */
export function AnyCodeCard() {
  const [typed, setTyped] = React.useState("")
  const [refused, setRefused] = React.useState(false)
  const [answer, setAnswer] = React.useState<AnyDealCode | null>(null)
  const [run, busy] = useAsyncAction(getOwnerDeskErrorMessage)
  const readable = readScannedCode(typed) !== ""
  const problem = refused && !readable ? "A code is eight characters, like K7QX-P2MD. Type it or paste the whole link from their screen." : undefined

  const send = (use: boolean) => {
    setRefused(!readable)
    if (!readable) return document.getElementById("any-code")?.focus()
    void run(async () => setAnswer(await checkCodeOfAnyDeal(typed, use)))
  }
  return (
    <FeedCard>
      <CardTop icon={ScanLineIcon} title="Check a code" />
      <CardContent className="grid gap-4 py-4">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            send(false)
          }}
          className="grid gap-2"
        >
          <FieldLabel htmlFor="any-code" hint={COUNTER_TIP}>
            Their code
          </FieldLabel>
          <div className="flex gap-2">
            <Input
              id="any-code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="K7QX-P2MD"
              maxLength={200}
              value={typed}
              disabled={busy}
              aria-invalid={Boolean(problem)}
              aria-describedby={problem ? "any-code-problem" : undefined}
              onChange={(event) => {
                setTyped(event.target.value)
                setAnswer(null)
              }}
            />
            <Button type="submit" variant="outline" disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Check code
            </Button>
          </div>
          <BoxProblem id="any-code" words={problem} />
        </form>
        {answer ? (
          <div className="grid gap-2 border-t pt-4">
            <p role="status" className="text-sm font-medium wrap-anywhere">
              {wordsOf(answer)}
            </p>
            {answer.claim ? (
              <p className="text-sm text-muted-foreground wrap-anywhere">
                {answer.deal} · {answer.claim.name} · {answer.claim.email} · {answer.claim.code}
              </p>
            ) : null}
            {answer.state === "good" ? (
              <Button type="button" className="w-fit" disabled={busy} onClick={() => send(true)}>
                {busy ? <Loader2Icon className="animate-spin" /> : <CheckCircle2Icon />}
                Mark used
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </FeedCard>
  )
}

function wordsOf({ state, justUsed, claim }: AnyDealCode): string {
  if (justUsed) return "Used, and that is it done."
  switch (state) {
    case "good":
      return "Good to use."
    case "used":
      return `Already used, ${formatDateTime(claim?.usedAt ?? null)}.`
    case "cancelled":
      return "That claim was taken away, so this code is nobody's. It cannot be used."
    case "unknown":
      return "No code like that has been claimed for any of your deals."
  }
}
