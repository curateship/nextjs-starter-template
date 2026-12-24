import * as React from "react"
import { FlagIcon, Loader2Icon, ShieldAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { DATING_APP_WORDS, MATCH_FLAG_WORDS } from "@/lib/dating/options"

import { whenWords } from "./words"

export type NoDraftActions = {
  answer: (answer: string) => Promise<boolean>
  letDraft: () => void
  /** Resolves true when the report was put on the phone's list. */
  report: () => Promise<boolean>
}

/** Whether there is anything for `NoDraftReason` to say. */
export function hasNoDraftReason(match: MatchDetail): boolean {
  return Boolean(match.flagged || match.reportedAt)
}

/**
 * Why the AI drafts nothing in this chat, with what to do about it: its
 * question and an Answer box, or the reason with Let the AI draft here again,
 * and Report and unmatch on a scam. One piece for the Chat tab, above the
 * reply box, and the AI analysis tab, so the two always say the same.
 */
export function NoDraftReason({ match, busy, actions }: { match: MatchDetail; busy: string | null; actions: NoDraftActions }) {
  const [answer, setAnswer] = React.useState("")
  const [reporting, setReporting] = React.useState(false)
  const answerId = React.useId()
  if (!hasNoDraftReason(match)) return null
  const appName = DATING_APP_WORDS[match.app].name
  return (
    <>
      {match.flagged === "missing_fact" ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void actions.answer(answer).then((ok) => ok && setAnswer(""))
          }}
        >
          <Label htmlFor={answerId}>{match.askQuestion || "The AI needs a fact about you."}</Label>
          <Textarea id={answerId} value={answer} onChange={(event) => setAnswer(event.target.value)} rows={1} />
          <p className="text-xs text-muted-foreground">Your answer is added to About me in the Dating settings, then the AI drafts again.</p>
          <Button type="submit" variant="outline" size="sm" className="justify-self-start" disabled={busy === "answer"}>
            {busy === "answer" ? <Loader2Icon className="animate-spin" /> : null}
            Answer
          </Button>
        </form>
      ) : match.flagged ? (
        <div className="grid gap-2">
          <p className="flex gap-2 text-sm">
            <FlagIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            {MATCH_FLAG_WORDS[match.flagged]}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy === "let-draft"} onClick={actions.letDraft}>
              {busy === "let-draft" ? <Loader2Icon className="animate-spin" /> : null}
              Let the AI draft here again
            </Button>
            {match.canReport ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setReporting(true)}>
                <ShieldAlertIcon /> Report and unmatch
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      {match.reportedAt ? (
        <p className="text-sm text-muted-foreground">
          Reported to {appName} as a scam {whenWords(match.reportedAt)}.
        </p>
      ) : null}
      <ConfirmDialog
        open={reporting}
        onOpenChange={setReporting}
        title={`Report ${match.theirName} as a scam?`}
        description={
          match.sample
            ? "This is a sample, so nothing is sent to a phone."
            : `The phone reports ${match.theirName} to ${appName} as a scam, then unmatches. Neither can be undone.`
        }
        confirmLabel="Report and unmatch"
        loading={busy === "report"}
        onConfirm={() => {
          void actions.report().then((ok) => ok && setReporting(false))
        }}
      />
    </>
  )
}
