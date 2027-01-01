import * as React from "react"
import { BanIcon, Loader2Icon, ShieldAlertIcon } from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { answerAiQuestion, letAiDraftAgain, reportScam, type MatchDetail } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, isChatApp, MATCH_FLAG_WORDS } from "@/lib/dating/options"

import { LeadCard } from "./chat-notice"
import { blockAction } from "./lead-actions"
import { useDating, type Dating } from "./use-dating"
import { useKeptWords } from "./use-kept-words"
import { SAMPLE_LINE, whenSaid } from "./words"

/** Whether there is anything for `NoDraftReason` to say. */
export function hasNoDraftReason(match: MatchDetail): boolean {
  return Boolean(match.flagged || match.reportedAt)
}

/** Report and unmatch, on a Facebook Dating chat flagged as a scam. */
function reportAction(dating: Dating, match: MatchDetail): RecordAction {
  return {
    tick: "report",
    label: "Report and unmatch",
    icon: ShieldAlertIcon,
    destructive: true,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title={`Report ${match.theirName} as a scam?`}
        description={match.sample ? SAMPLE_LINE : `The phone reports ${match.theirName} to ${appName(match.app)} as a scam, then unmatches. Neither can be undone.`}
        confirmLabel="Report and unmatch"
        destructive
        describeError={datingErrorMessage}
        work={async () => match.sample || dating.act("report", () => reportScam(match.id))}
      />
    ),
  }
}

/**
 * Why the AI drafts nothing in this chat, with what to do about it: its
 * question and an Answer box, or the reason with Let the AI draft here again,
 * Report and unmatch on a scam, and Block in the chat app a scam moved to. One
 * piece for the Chat tab, above the reply box, and the AI analysis tab, so the
 * two always say the same.
 */
export function NoDraftReason({ match, start }: { match: MatchDetail; start: (action: RecordAction) => void }) {
  const dating = useDating()
  const { busy, act } = dating
  // The question is on two tabs, with the same words in both boxes. Another question starts empty.
  const [answer, setAnswer] = useKeptWords(`date-unsent-answer:${match.id}:${match.askQuestion}`, "")
  const answerId = React.useId()
  if (!hasNoDraftReason(match)) return null
  const toBlock = match.flagged === "scam" ? match.chats.flatMap((chat) => (isChatApp(chat.app) && chat.id !== null && !chat.blocked && !chat.unreachable ? [chat.app] : [])) : []
  const reported = match.reportedAt ? `Reported to ${appName(match.app)} as a scam ${whenSaid(match.reportedAt)}.` : ""
  if (match.flagged === "missing_fact") {
    return (
      <LeadCard answers="flag">
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (!match.sample) void act("answer", () => answerAiQuestion(match.id, answer)).then((ok) => ok && setAnswer(null))
          }}
        >
          <Label htmlFor={answerId}>{match.askQuestion || "The AI needs a fact about you."}</Label>
          <Textarea id={answerId} value={answer} onChange={(event) => setAnswer(event.target.value)} rows={1} />
          <p className="text-xs text-muted-foreground">Your answer is added to About me, in the left ⋮ under You, then the AI drafts again.</p>
          <Button type="submit" variant="outline" size="sm" className="justify-self-start" disabled={busy === "answer"}>
            {busy === "answer" ? <Loader2Icon className="animate-spin" /> : null}
            Answer
          </Button>
        </form>
      </LeadCard>
    )
  }
  return (
    <LeadCard
      answers="flag"
      words={[match.flagged ? MATCH_FLAG_WORDS[match.flagged] : "", reported].filter(Boolean).join(" ")}
      actions={
        match.flagged
          ? [
              { label: "Let the AI draft here again", busy: busy === "let-draft", onClick: () => void act("let-draft", () => letAiDraftAgain(match.id)) },
              ...(match.canReport ? [{ label: "Report and unmatch", icon: <ShieldAlertIcon />, onClick: () => start(reportAction(dating, match)) }] : []),
              ...toBlock.map((app) => {
                const block = blockAction(dating, { name: match.theirName, app, matchId: match.id, sample: match.sample })
                return { label: block.label, icon: <BanIcon />, destructive: true, onClick: () => start(block) }
              }),
            ]
          : []
      }
    />
  )
}
