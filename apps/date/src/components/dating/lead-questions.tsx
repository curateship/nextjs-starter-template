import * as React from "react"
import { ChevronDownIcon, XIcon } from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { sayYesToMeeting } from "@/lib/api/dating/chats"
import type { DatingDashboard, MatchDetail } from "@/lib/api/dating/dashboard"
import { answerStranger, keepLeadHere, moveLeadBack, strangerIsNoLead } from "@/lib/api/dating/moves"
import { addressWords, checkedAddress } from "@/lib/dating/chat-address"
import { datingErrorMessage } from "@/lib/dating/errors"
import { findLead, leadHalves } from "@/lib/dating/leads"
import { appName, type ChatApp } from "@/lib/dating/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { addressHint, addressLabel } from "./chat-app-words"
import { LeadCard, NoticeButtons, type NoticeAction } from "./chat-notice"
import { appList } from "./phone-apps"
import { useDating } from "./use-dating"
import { whenSaid } from "./words"

type Stranger = DatingDashboard["strangers"][number]

/** What the cards of an open chat can open, each hung from the button clicked. */
export type ChatAsks = {
  start: (action: RecordAction) => void
  /** Move to, and the date's form, on this chat. */
  move: () => void
  plan: () => void
  /** "How did it go?", for an answer already given. */
  outcome: () => void
  /** The chat went to another app, so the one with the newest message shows. */
  moved: () => void
}

/** The new numbers that this lead is the likeliest to be. */
export function strangersOf(data: DatingDashboard, matchId: string): Stranger[] {
  return data.strangers.filter((stranger) => stranger.couldBe[0]?.matchId === matchId)
}

/**
 * What this lead asks the member in the chat (task "features/12"), each with
 * its buttons: whether a new number is them, that they want to move or the
 * move is the member's to suggest, that no app reaches them, that they asked
 * the member out, and that they want another day.
 */
export function LeadQuestions({ match, asks }: { match: MatchDetail; asks: ChatAsks }) {
  const { data, busy, act } = useDating()
  const own = match.chats.find((chat) => chat.id === null)
  const name = match.theirName
  const move: NoticeAction = { label: "Move to", onClick: asks.move }
  const stay: NoticeAction = { label: own ? `Stay on ${appName(own.app)}` : "Stay here", busy: busy === "stay", onClick: () => void act("stay", () => keepLeadHere(match.id)) }
  const tried = match.chats.find((chat) => chat.unreachable)
  return (
    <>
      {strangersOf(data, match.id).map((stranger) => (
        <StrangerQuestion key={stranger.id} stranger={stranger} match={match} asks={asks} />
      ))}
      {match.wantsMove !== null ? <LeadCard title={`${name} wants to move`} line={match.wantsMove} words="The AI writes nothing until you pick." actions={[move, stay]} /> : null}
      {match.askMove ? (
        <LeadCard title="Move them over?" words={`${name} said yes to a date. The AI has no score for them, so it does not suggest another app by itself.`} actions={[move, stay]} />
      ) : null}
      {match.unreachableOn.length ? (
        <LeadCard
          answers="unreachable"
          title={`Can't reach ${name}`}
          words={`${tried ? addressWords(tried.app as ChatApp, tried.address) : "Their number"} is not on ${appList(match.unreachableOn)}, and there is no other app to try.`}
          actions={[
            move,
            ...(own?.open ? [{ label: `Back on ${appName(own.app)}`, busy: busy === `back:${match.id}`, onClick: () => void act(`back:${match.id}`, () => moveLeadBack(match.id)).then((ok) => ok && asks.moved()) }] : []),
          ]}
        />
      ) : null}
      {match.askedOut !== null ? (
        <LeadCard
          title={`${name} asked you out`}
          line={match.askedOut}
          words="The draft names no day. Your yes makes it a date, and the AI then offers your free evenings."
          actions={[{ label: "Yes, let's meet", busy: busy === "lets-meet", onClick: () => !match.sample && void act("lets-meet", () => sayYesToMeeting(match.id)) }]}
        />
      ) : null}
      {match.otherDay !== null ? (
        <LeadCard
          title={`${name} wants another day`}
          line={match.otherDay}
          words={`${match.draft && match.draftHeld ? "The draft offers other times and waits for your Send. " : ""}The AI never agrees a new time. Set it here and it writes the confirmation.`}
          actions={[{ label: "Set a new time", onClick: asks.plan }]}
        />
      ) : null}
    </>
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
function StrangerQuestion({ stranger, match, asks }: { stranger: Stranger; match: MatchDetail; asks: ChatAsks }) {
  const { data, busy, act, openLead } = useDating()
  const id = React.useId()
  const { app } = stranger
  const shown = shownAddress(app, stranger.sender)
  const [typed, setTyped] = React.useState(match.reach[app] ?? "")
  const from = stranger.couldBe.find((lead) => lead.matchId === match.id)?.from
  const likely = stranger.couldBe.filter((lead) => lead.matchId !== match.id).map((lead) => ({ ...lead, name: findLead(data.leads, lead.matchId)?.name ?? lead.name }))
  const others = data.leads.flatMap((item) => leadHalves(item).flatMap((half) => (half.matchId && !half.sample && half.status !== "over" ? [{ matchId: half.matchId, name: item.name, from: appName(half.app) }] : [])))
  const rest = [...likely, ...others.filter((lead) => lead.matchId !== match.id && !likely.some((each) => each.matchId === lead.matchId))]
  const key = `stranger:${stranger.id}`
  const answering = busy === key
  const answer = (matchId: string) => {
    if (!shown && !typed.trim()) return showErrorToast(`${appName(app)} shows only a name. Type ${addressLabel(app).toLowerCase()} first, such as ${addressHint(app)}.`)
    void act(key, () => answerStranger(stranger.id, matchId, shown ? "" : typed)).then((ok) => {
      if (!ok) return
      asks.moved()
      const other = matchId === match.id ? undefined : findLead(data.leads, matchId)
      if (other) openLead(other.id)
    })
  }
  const notALead: RecordAction = {
    tick: "not-a-lead",
    label: "Not a lead",
    icon: XIcon,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title="Not a lead?"
        description={`Date deletes what ${stranger.sender} wrote for good, and never asks about them again. The chat on the phone stays.`}
        confirmLabel="Not a lead"
        destructive
        describeError={datingErrorMessage}
        work={() => act(`no-lead:${stranger.id}`, () => strangerIsNoLead(stranger.id))}
      />
    ),
  }
  return (
    <LeadCard answers="stranger" title={`Is this ${match.theirName}${from ? ` from ${from}` : ""}?`} line={stranger.words} words={`${stranger.sender} wrote on ${appName(app)}, ${whenSaid(stranger.at)}.`}>
      {shown ? null : (
        <div className="grid max-w-64 gap-1.5">
          <Label htmlFor={id}>{addressLabel(app)}</Label>
          <Input id={id} value={typed} maxLength={120} autoComplete="off" placeholder={addressHint(app)} onChange={(event) => setTyped(event.target.value)} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <NoticeButtons actions={[{ label: `Yes, it's ${match.theirName}`, busy: answering, onClick: () => answer(match.id) }]} />
        {rest.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" disabled={answering}>
                Somebody else on the list <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" collisionPadding={16} className="max-h-[min(60vh,24rem)] min-w-48">
              {rest.map((lead) => (
                <DropdownMenuItem key={lead.matchId} onSelect={() => answer(lead.matchId)}>
                  <span className="min-w-0 truncate">{lead.name}</span>
                  <span className="ml-auto pl-3 text-xs text-muted-foreground">{lead.from}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <NoticeButtons actions={[{ label: "Not a lead", onClick: () => asks.start(notALead) }]} />
      </div>
    </LeadCard>
  )
}
