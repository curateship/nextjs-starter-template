import * as React from "react"
import { BanIcon, FlagIcon, Loader2Icon, ShieldAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { appName, isChatApp, MATCH_FLAG_WORDS, type ChatApp } from "@/lib/dating/options"

import { BlockDialog } from "./block-dialog"
import { useKeptWords } from "./use-kept-words"
import { whenWords } from "./words"

export type NoDraftActions = {
  answer: (answer: string) => Promise<boolean>
  letDraft: () => void
  /** Resolves true when the report was put on the phone's list. */
  report: () => Promise<boolean>
  /** Resolves true when the block was put on the phone's list. */
  block: (app: ChatApp) => Promise<boolean>
}

/** Whether there is anything for `NoDraftReason` to say. */
export function hasNoDraftReason(match: MatchDetail): boolean {
  return Boolean(match.flagged || match.reportedAt)
}

/**
 * Why the AI drafts nothing in this chat, with what to do about it: its
 * question and an Answer box, or the reason with Let the AI draft here again,
 * Report and unmatch on a scam, and Block in the chat app a scam moved to. One piece for the Chat tab, above the
 * reply box, and the AI analysis tab, so the two always say the same.
 */
export function NoDraftReason({ match, busy, actions }: { match: MatchDetail; busy: string | null; actions: NoDraftActions }) {
  // The question is on two tabs, with the same words in both boxes. Another question starts empty.
  const [answer, setAnswer] = useKeptWords(`date-unsent-answer:${match.id}:${match.askQuestion}`, "")
  const [reporting, setReporting] = React.useState(false)
  const [blocking, setBlocking] = React.useState<ChatApp | null>(null)
  const answerId = React.useId()
  if (!hasNoDraftReason(match)) return null
  const onApp = appName(match.app)
  const toBlock = match.flagged === "scam" ? match.chats.flatMap((chat) => (isChatApp(chat.app) && chat.id !== null && !chat.blocked && !chat.unreachable ? [chat.app] : [])) : []
  return (
    <>
      {match.flagged === "missing_fact" ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void actions.answer(answer).then((ok) => ok && setAnswer(null))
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
            {toBlock.map((app) => (
              <Button key={app} type="button" variant="destructive" size="sm" onClick={() => setBlocking(app)}>
                <BanIcon /> Block on {appName(app)}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {match.reportedAt ? (
        <p className="text-sm text-muted-foreground">
          Reported to {onApp} as a scam {whenWords(match.reportedAt)}.
        </p>
      ) : null}
      {toBlock.map((app) => (
        <BlockDialog key={app} name={match.theirName} app={app} sample={match.sample} open={blocking === app} loading={busy === "block"} onClose={() => setBlocking(null)} onBlock={() => actions.block(app)} />
      ))}
      <ConfirmDialog
        open={reporting}
        onOpenChange={setReporting}
        title={`Report ${match.theirName} as a scam?`}
        description={
          match.sample
            ? "This is a sample, so nothing is sent to a phone."
            : `The phone reports ${match.theirName} to ${onApp} as a scam, then unmatches. Neither can be undone.`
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
