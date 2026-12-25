import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { DatingDashboard, MatchDetail } from "@/lib/api/dating/dashboard"
import { addressWords, checkedAddress } from "@/lib/dating/chat-address"
import { appName, type ChatApp } from "@/lib/dating/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { NoticeButtons, type NoticeAction } from "./chat-notice"
import { addressHint, addressLabel } from "./move-dialog"
import { appList } from "./phone-apps"
import { whenWords } from "./words"

export type Stranger = DatingDashboard["strangers"][number]

/** Another lead a new number may be. */
export type OtherLead = { matchId: string; name: string; from: string }

export type QuestionActions = {
  /** Opens Move to. */
  moveTo: () => void
  backOnDatingApp: () => void
  /** Stay on Tinder: the AI answers, and the chat stays where it is. */
  stayHere: () => void
  planDate: () => void
  /** Yes, let's meet: they asked the member out, and this is the yes. */
  yesLetsMeet: () => void
  answerStranger: (strangerId: string, matchId: string, address: string) => void
  /** Resolves true once their words are deleted. */
  notALead: (strangerId: string) => Promise<boolean>
}

/**
 * What this lead asks the member in the chat (task "features/12"), each with
 * its buttons: whether a new number is them, that they want to move or the
 * move is the member's to suggest, that no app reaches them, that they asked
 * the member out, and that they want another day.
 */
export function LeadQuestions({
  match,
  strangers,
  others,
  busy,
  actions,
}: {
  match: MatchDetail
  /** The new numbers this lead is the likeliest to be. */
  strangers: Stranger[]
  others: OtherLead[]
  busy: string | null
  actions: QuestionActions
}) {
  const own = match.chats.find((chat) => chat.id === null)
  const name = match.theirName
  const move: NoticeAction = { label: "Move to", onClick: actions.moveTo }
  const stay: NoticeAction = { label: own ? `Stay on ${appName(own.app)}` : "Stay here", busy: busy === "stay", onClick: actions.stayHere }
  const tried = match.chats.find((chat) => chat.unreachable)
  return (
    <>
      {strangers.map((stranger) => (
        <StrangerQuestion key={stranger.id} stranger={stranger} match={match} others={others} busy={busy} actions={actions} />
      ))}
      {match.wantsMove !== null ? (
        <Question title={`${name} wants to move`} line={match.wantsMove} words="The AI writes nothing until you pick." actions={[move, stay]} />
      ) : null}
      {match.askMove ? (
        <Question title="Move them over?" words={`${name} said yes to a date. The AI has no score for them, so it does not suggest another app by itself.`} actions={[move, stay]} />
      ) : null}
      {match.unreachableOn.length ? (
        <Question
          title={`Can't reach ${name}`}
          words={`${tried ? addressWords(tried.app as ChatApp, tried.address) : "Their number"} is not on ${appList(match.unreachableOn)}, and there is no other app to try.`}
          actions={[move, ...(own?.open ? [{ label: `Back on ${appName(own.app)}`, busy: busy === "back", onClick: actions.backOnDatingApp }] : [])]}
        />
      ) : null}
      {match.askedOut !== null ? (
        <Question
          title={`${name} asked you out`}
          line={match.askedOut}
          words="The draft names no day. Your yes makes it a date, and the AI then offers your free evenings."
          actions={[{ label: "Yes, let's meet", busy: busy === "lets-meet", onClick: actions.yesLetsMeet }]}
        />
      ) : null}
      {match.otherDay !== null ? (
        <Question
          title={`${name} wants another day`}
          line={match.otherDay}
          words={`${match.draft && match.draftHeld ? "The draft offers other times and waits for your Send. " : ""}The AI never agrees a new time. Set it here and it writes the confirmation.`}
          actions={[{ label: "Set a new time", onClick: actions.planDate }]}
        />
      ) : null}
    </>
  )
}

function Question({ title, line, words, actions, children }: { title: string; /** What they wrote, in their words. */ line?: string; words?: string; actions?: NoticeAction[]; children?: React.ReactNode }) {
  return (
    <div className="grid min-w-0 justify-items-center gap-2 rounded-md border bg-background px-3 py-3 text-center text-sm">
      <p className="font-medium">{title}</p>
      {line ? <p className="max-w-full wrap-anywhere">&ldquo;{line}&rdquo;</p> : null}
      {words ? <p className="text-muted-foreground">{words}</p> : null}
      {children}
      {actions ? (
        <div className="flex flex-wrap justify-center gap-2">
          <NoticeButtons actions={actions} />
        </div>
      ) : null}
    </div>
  )
}

/** The number or username on the message, or "" when the app shows only the name they gave themselves. */
function shownAddress(app: ChatApp, sender: string): string {
  try {
    return checkedAddress(app, sender)
  } catch {
    return ""
  }
}

/** "Is this Noor from Tinder?" (part 14). Date never joins a new number to a lead by itself. */
function StrangerQuestion({ stranger, match, others, busy, actions }: { stranger: Stranger; match: MatchDetail; others: OtherLead[]; busy: string | null; actions: QuestionActions }) {
  const id = React.useId()
  const { app } = stranger
  const shown = shownAddress(app, stranger.sender)
  const [typed, setTyped] = React.useState(match.reach[app] ?? "")
  const [dropping, setDropping] = React.useState(false)
  const from = stranger.couldBe.find((lead) => lead.matchId === match.id)?.from
  const likely = stranger.couldBe.filter((lead) => lead.matchId !== match.id)
  const rest = [...likely, ...others.filter((lead) => lead.matchId !== match.id && !likely.some((each) => each.matchId === lead.matchId))]
  const answer = (matchId: string) => {
    if (!shown && !typed.trim()) return showErrorToast(`${appName(app)} shows only a name. Type ${addressLabel(app).toLowerCase()} first, such as ${addressHint(app)}.`)
    actions.answerStranger(stranger.id, matchId, shown ? "" : typed)
  }
  const answering = busy === `stranger:${stranger.id}`
  return (
    <Question title={`Is this ${match.theirName}${from ? ` from ${from}` : ""}?`} line={stranger.words}>
      <p className="max-w-full wrap-anywhere text-muted-foreground">
        {stranger.sender} wrote on {appName(app)}, {whenWords(stranger.at)}.
      </p>
      {shown ? null : (
        <div className="grid w-full max-w-64 gap-1.5 text-left">
          <Label htmlFor={id}>{addressLabel(app)}</Label>
          <Input id={id} value={typed} maxLength={120} autoComplete="off" placeholder={addressHint(app)} onChange={(event) => setTyped(event.target.value)} />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <NoticeButtons actions={[{ label: `Yes, it's ${match.theirName}`, busy: answering, onClick: () => answer(match.id) }]} />
        {rest.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" disabled={answering}>
                Somebody else on the list <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" collisionPadding={16} className="max-h-[min(60vh,24rem)] min-w-48">
              {rest.map((lead) => (
                <DropdownMenuItem key={lead.matchId} onSelect={() => answer(lead.matchId)}>
                  <span className="min-w-0 truncate">{lead.name}</span>
                  <span className="ml-auto pl-3 text-xs text-muted-foreground">{lead.from}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <NoticeButtons actions={[{ label: "Not a lead", onClick: () => setDropping(true) }]} />
      </div>
      <ConfirmDialog
        open={dropping}
        onOpenChange={setDropping}
        title="Not a lead?"
        description={`Date deletes what ${stranger.sender} wrote for good, and never asks about them again. The chat on the phone stays.`}
        confirmLabel="Not a lead"
        loading={busy === `no-lead:${stranger.id}`}
        onConfirm={() => void actions.notALead(stranger.id).then((ok) => ok && setDropping(false))}
      />
    </Question>
  )
}
