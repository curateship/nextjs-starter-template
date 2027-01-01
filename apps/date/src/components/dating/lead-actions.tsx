import * as React from "react"
import {
  BanIcon,
  CheckIcon,
  ClockIcon,
  EraserIcon,
  ExternalLinkIcon,
  HeartIcon,
  MessageSquareShareIcon,
  RefreshCwIcon,
  ScanSearchIcon,
  StarIcon,
  StarOffIcon,
  ThumbsDownIcon,
  Undo2Icon,
  UnlinkIcon,
  UserRoundXIcon,
  XIcon,
} from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { markLeadOver, markNotOver } from "@/lib/api/dating/chats"
import { likeFromSecondLook, readCardAgain, refreshConversation, separateThem, swipeCard, unmatchOnPhone } from "@/lib/api/dating/dashboard"
import { forgetLead, loadForgottenToo, putOffLead, setLeadStar, setWrongCall, type ForgottenToo } from "@/lib/api/dating/leads"
import { blockLead, moveLeadBack } from "@/lib/api/dating/moves"
import { chatLink, OPENS_ON_COMPUTER } from "@/lib/dating/chat-address"
import { datingErrorMessage } from "@/lib/dating/errors"
import { canUnmatch, halfToSwipe, leadApps, leadCard, leadHalves, type LeadHalf, type LeadListItem, type LeadPlace, type StatusChoice } from "@/lib/dating/leads"
import { appName, isChatApp, type ChatApp, type SwipeDecision } from "@/lib/dating/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { DatePlanView, OutcomeView } from "./date-views"
import { ForgetView } from "./forget-view"
import { MoveView } from "./move-view"
import { useDating, type Dating } from "./use-dating"
import { SAMPLE_LINE } from "./words"

/** Every card and chat of a lead, on each of its apps, for a mark that is the whole lead's. */
export function recordsOf(lead: LeadListItem) {
  return leadHalves(lead).map((half) => ({ cardId: half.profileId, matchId: half.matchId }))
}

/** What a button that reaches a phone or the AI opens on a sample, in place of doing it (part 31 of "Polish/01"). */
function sampleView(title: string) {
  return function SampleView({ back, onLeave }: ActionView) {
    return (
      <DropdownView title={title} back={back} onLeave={onLeave}>
        <p className="text-sm text-muted-foreground">{SAMPLE_LINE}</p>
      </DropdownView>
    )
  }
}

/** What Wrong call, or taking it back, does to what the AI does next. */
function wrongCallWords(swipe: SwipeDecision, { made, repeats }: NonNullable<LeadHalf["wrongCall"]>): string {
  if (repeats) return made ? "The AI goes back to repeating this swipe the next time it meets them." : "The AI stops repeating this, and reads them as new the next time. The swipe stays."
  if (made) return `The AI counts this ${swipe === "pass" ? "pass" : "like"} as right again.`
  return `The AI learns that you would have ${swipe === "pass" ? "liked" : "passed"}. The swipe stays.`
}

/** What an action needs of the dashboard beside the lead. */
export type LeadActionTools = {
  dating: Dating
  /** The lead is gone from Date, so the next row opens. */
  gone: (lead: LeadListItem, job: () => Promise<void>) => Promise<unknown>
  /** Its chat went to another app, so the one with the newest message shows. */
  moved: (lead: LeadListItem) => void
  /** A date's day was set, which the month turns to. */
  dateSet: (day: Date) => void
}

/** Like or Pass on a card, as the lead's own button and the L and P keys do it. */
export function swipeLead(dating: Dating, half: LeadHalf, decision: "like" | "pass") {
  const { profileId } = half
  if (half.sample || !profileId) return
  void dating.act(`swipe:${profileId}`, () => swipeCard(profileId, decision))
}

/** The card the lead opens can be liked or passed now. */
export function cardToSwipe(lead: LeadListItem): LeadHalf | undefined {
  const half = halfToSwipe(lead)
  return half && !half.swipeOnWay ? half : undefined
}

/**
 * Everything that can be done to a lead, for its row's right-click and its
 * footer. Each has the ids it works on in it, so one clicked on a row never
 * reaches the lead that happens to be open. `shown` is the chat on screen, for
 * the open lead; a row means the chat that moved last.
 */
export function leadActions(tools: LeadActionTools, lead: LeadListItem, shown?: LeadPlace | null): RecordAction[] {
  const { dating } = tools
  const { act, busy } = dating
  const { name, sample } = lead
  const halves = leadHalves(lead)
  const place = shown ?? lead.places[0]
  const chat = place && halves.find((half) => half.matchId === place.matchId)
  const own = chat?.places.find((each) => each.chatId === null)
  const card = halves.find((half) => half.profileId !== null && half.profileId === leadCard(lead))
  const toSwipe = cardToSwipe(lead)
  const secondLook = halves.find((half) => half.secondLook && !half.swipeOnWay)
  /** Names the app where the lead has more than one. */
  const several = leadApps(lead).length > 1
  const onApp = (app: LeadHalf["app"]) => (several ? ` on ${appName(app)}` : "")

  const actions: RecordAction[] = []
  if (toSwipe) {
    const key = `swipe:${toSwipe.profileId}`
    for (const decision of ["pass", "like"] as const) {
      const label = `${decision === "like" ? "Like" : "Pass"}${onApp(toSwipe.app)}`
      actions.push({
        tick: decision,
        label,
        short: decision === "like" ? "Like" : "Pass",
        icon: decision === "like" ? HeartIcon : XIcon,
        primary: decision === "like",
        pinned: true,
        busy: busy === key,
        ...(sample ? { view: sampleView(label) } : { act: () => swipeLead(dating, toSwipe, decision) }),
      })
    }
  } else if (secondLook?.profileId) {
    const id = secondLook.profileId
    actions.push({
      tick: "like",
      label: `Like${onApp(secondLook.app)}`,
      short: "Like",
      icon: HeartIcon,
      primary: true,
      pinned: true,
      busy: busy === `second-look:${id}`,
      ...(secondLook.sample ? { view: sampleView("Like") } : { act: () => void act(`second-look:${id}`, () => likeFromSecondLook(id)) }),
    })
  }
  actions.push({
    tick: "star",
    label: lead.starred ? "Take the star off" : "Star",
    short: "Star",
    icon: lead.starred ? StarOffIcon : StarIcon,
    busy: busy === `star:${lead.id}`,
    act: () => void act(`star:${lead.id}`, () => setLeadStar(recordsOf(lead), !lead.starred)),
  })
  if (lead.canPutOff || lead.laterUntil) {
    actions.push({
      tick: "later",
      label: lead.laterUntil ? "Bring back now" : "Later",
      short: lead.laterUntil ? "Bring back" : "Later",
      icon: ClockIcon,
      busy: busy === `later:${lead.id}`,
      act: () => void act(`later:${lead.id}`, () => putOffLead(recordsOf(lead), !lead.laterUntil)),
    })
  }
  if (chat?.matchId) {
    const { matchId } = chat
    if (chat.movedToText && own?.open) {
      actions.push({ tick: "back", label: `Back on ${appName(own.app)}`, short: "Back", icon: Undo2Icon, act: () => void act(`back:${matchId}`, () => moveLeadBack(matchId)).then((ok) => ok && tools.moved(lead)) })
    }
    if (canMoveChat(chat)) actions.push(moveAction(tools, lead, chat))
    if (place.open && isChatApp(place.app) && OPENS_ON_COMPUTER.includes(place.app)) {
      const href = chatLink(place.app, place.address)
      actions.push({ tick: "open-chat", label: `Open in ${appName(place.app)}`, short: "Open", icon: ExternalLinkIcon, act: () => void window.open(href, "_blank", "noopener,noreferrer") })
    }
    if (place.open && !chat.sample) {
      actions.push({ tick: "read-chat", label: `Read the chat again${onApp(place.app)}`, short: "Read chat", icon: RefreshCwIcon, act: () => void act(`refresh:${matchId}`, () => refreshConversation(matchId, place.chatId)) })
    }
  }
  if (card?.profileId && !card.sample) {
    const id = card.profileId
    actions.push({
      tick: "read-card",
      label: card.aiScore === null ? "Have the AI read the card" : "Have the AI read the card again",
      short: "Read card",
      icon: ScanSearchIcon,
      act: () => void act(`read-again:${id}`, () => readCardAgain(id)),
    })
  }
  if (card?.profileId && card.wrongCall) {
    const id = card.profileId
    const { wrongCall } = card
    const label = wrongCall.made ? "Undo wrong call" : "Wrong call"
    actions.push({
      tick: "wrong-call",
      label,
      icon: ThumbsDownIcon,
      view: card.sample
        ? sampleView(label)
        : (dropdown) => (
            <ActionQuestion
              {...dropdown}
              title={wrongCall.made ? "Undo wrong call?" : `Was ${card.swipe === "pass" ? "passing" : "liking"} ${name} a wrong call?`}
              description={wrongCallWords(card.swipe, wrongCall)}
              confirmLabel={label}
              destructive={false}
              describeError={datingErrorMessage}
              work={() => act(`wrong-call:${id}`, () => setWrongCall(id, !wrongCall.made))}
            />
          ),
    })
  }
  if (card?.profileId && lead.halves.length) {
    const id = card.profileId
    actions.push({
      tick: "split",
      label: "Split into two leads",
      short: "Split",
      icon: UnlinkIcon,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`Split ${name} into two leads?`}
          description={`${halves.map((half) => appName(half.app)).join(" and ")} each get a lead of their own again, with their own chat and score. Nothing changes in either app.`}
          confirmLabel="Split into two leads"
          destructive={false}
          describeError={datingErrorMessage}
          work={() => act(`split:${id}`, () => separateThem(id))}
        />
      ),
    })
  }
  if (chat?.matchId && own?.open) actions.push(unmatchAction(tools, lead, chat, onApp(own.app)))
  for (const each of chat?.places ?? []) {
    if (each.canBlock && isChatApp(each.app)) actions.push(blockAction(dating, { name, app: each.app, matchId: each.matchId, sample }))
  }
  actions.push(forgetAction(tools, lead))
  return actions
}

/** A chat that ended, or never moved, can go on in a chat app. One they are blocked in stays shut, and so does a lead with no spark. */
export const canMoveChat = (half: LeadHalf) => half.matchId !== null && half.overWhy !== "no-spark" && half.overWhy !== "blocked"

export function moveAction(tools: LeadActionTools, lead: LeadListItem, chat: LeadHalf): RecordAction {
  return {
    tick: "move",
    label: "Move to",
    icon: MessageSquareShareIcon,
    view: (dropdown) => <MoveView {...dropdown} name={lead.name} matchId={chat.matchId ?? ""} onMoved={() => tools.moved(lead)} />,
  }
}

const unmatchWords = (name: string, half: LeadHalf) => `The phone opens your chat with ${name} and unmatches through ${appName(half.app)}'s own menu. It cannot undo an unmatch.`

function unmatchAction({ dating }: LeadActionTools, lead: LeadListItem, chat: LeadHalf, onApp: string): RecordAction {
  const label = `Unmatch${onApp}`
  return {
    tick: "unmatch",
    label,
    short: "Unmatch",
    icon: UserRoundXIcon,
    destructive: true,
    view: chat.sample
      ? sampleView(label)
      : (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={`Unmatch ${lead.name}?`}
            description={unmatchWords(lead.name, chat)}
            confirmLabel="Unmatch"
            destructive
            describeError={datingErrorMessage}
            work={() => dating.act(`unmatch:${chat.matchId}`, () => unmatchOnPhone(chat.matchId ?? ""))}
          />
        ),
  }
}

/** Block on WhatsApp, from the lead's ⋮, beside a scam flag and under "Is this really Noor?". */
export function blockAction(dating: Dating, { name, app, matchId, sample }: { name: string; app: ChatApp; matchId: string; sample: boolean }): RecordAction {
  const label = `Block on ${appName(app)}`
  return {
    tick: `block-${app}`,
    label,
    short: "Block",
    icon: BanIcon,
    destructive: true,
    view: sample
      ? sampleView(label)
      : (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={`Block ${name} on ${appName(app)}?`}
            description={`The phone blocks them on ${appName(app)} and the lead becomes Over. The AI stops writing to them now, and what waits to be sent there is not sent. Date can't unblock them: that is in ${appName(app)}'s own settings on the phone.`}
            confirmLabel={label}
            destructive
            describeError={datingErrorMessage}
            work={() => dating.act(`block:${matchId}`, () => blockLead(matchId, app))}
          />
        ),
  }
}

/** The person's other cards are looked up before the question opens, since those go too. */
function forgetAction(tools: LeadActionTools, lead: LeadListItem): RecordAction {
  let others: ForgottenToo[] = []
  return {
    tick: "forget",
    label: "Forget this person",
    short: "Forget",
    icon: EraserIcon,
    destructive: true,
    before: async () => {
      const found = await tools.dating.fetchIt(`forgotten-too:${lead.id}`, () => loadForgottenToo(recordsOf(lead)))
      others = found ?? []
      return found !== null
    },
    view: (dropdown) => (
      <ForgetView
        {...dropdown}
        name={lead.name}
        others={others}
        onForget={() =>
          tools.gone(lead, async () => {
            const { left } = await forgetLead(recordsOf(lead))
            if (left.length) showErrorToast(left.join(" "))
          })
        }
      />
    ),
  }
}

const STATUS_CHOICE_WORDS: Record<StatusChoice["to"], string> = { liked: "Liked", passed: "Passed", date: "Date set", dated: "Dated", over: "Over", "not-over": "Not over" }

/** A status as the cell's list names it. */
export const statusChoiceWords = (choice: StatusChoice) => STATUS_CHOICE_WORDS[choice.to]

/** What a picked Status does (part 61 of "Polish/01"): the thing that leads to it. Whatever reaches an app asks first. */
export function statusAction(tools: LeadActionTools, lead: LeadListItem, { to, half }: StatusChoice): RecordAction {
  const { dating } = tools
  const { act } = dating
  const { name } = lead
  const base = { tick: "status", label: STATUS_CHOICE_WORDS[to], icon: CheckIcon }
  const matchId = half.matchId ?? ""
  if (to === "liked" || to === "passed") {
    const id = half.profileId ?? ""
    const like = to === "liked"
    const word = like ? "Like" : "Pass"
    return {
      ...base,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`${word} ${name}?`}
          description={half.secondLook ? `The phone likes them on ${appName(half.app)}'s Second Look.` : `The phone ${like ? "likes" : "passes"} them on ${appName(half.app)}, once it has checked ${name} is still in front.`}
          confirmLabel={word}
          destructive={false}
          describeError={datingErrorMessage}
          work={() => (half.secondLook ? act(`second-look:${id}`, () => likeFromSecondLook(id)) : act(`swipe:${id}`, () => swipeCard(id, like ? "like" : "pass")))}
        />
      ),
    }
  }
  if (to === "not-over") return { ...base, act: () => void act(`not-over:${matchId}`, () => markNotOver(matchId)) }
  if (to === "over") return { ...base, view: (dropdown) => <OverView {...dropdown} name={name} half={half} /> }
  if (to === "dated") return outcomeAction(lead, half)
  return planAction(tools, lead, half)
}

/** The date form, from Status, Needs, and the lead's own card. */
export function planAction({ dateSet }: Pick<LeadActionTools, "dateSet">, lead: LeadListItem, half: LeadHalf): RecordAction {
  return { tick: "status", label: "Date set", icon: CheckIcon, view: (dropdown) => <DatePlanView {...dropdown} name={lead.name} matchId={half.matchId ?? ""} onSaved={dateSet} /> }
}

/** "How did it go?", from Status and Needs. */
export function outcomeAction(lead: LeadListItem, half: LeadHalf): RecordAction {
  return { tick: "status", label: "Dated", icon: CheckIcon, view: (dropdown) => <OutcomeView {...dropdown} name={lead.name} matchId={half.matchId ?? ""} /> }
}

/** "Mark as over?", with Unmatch as a box where the phone can do it. */
function OverView({ name, half, back, onLeave, onClose }: ActionView & { name: string; half: LeadHalf }) {
  const { act, busy } = useDating()
  const [unmatch, setUnmatch] = React.useState(false)
  const id = React.useId()
  const matchId = half.matchId ?? ""
  const key = `over:${matchId}`
  return (
    <QuestionView
      title="Mark as over?"
      description={unmatch ? unmatchWords(name, half) : `The AI stops writing to ${name}, and a draft that waits is dropped. The chat stays, and Not over takes this back.`}
      confirmLabel={unmatch ? "Unmatch" : "Mark as over"}
      destructive={unmatch}
      back={back}
      busy={busy === key}
      onLeave={onLeave}
      onConfirm={() => void act(key, () => (unmatch ? unmatchOnPhone(matchId) : markLeadOver(matchId))).then((ok) => ok && onClose())}
    >
      {canUnmatch(half) ? (
        <div className="flex items-center gap-2">
          <Checkbox id={id} checked={unmatch} onCheckedChange={(on) => setUnmatch(on === true)} />
          <Label htmlFor={id} className="font-normal">
            Also unmatch on {appName(half.app)}
          </Label>
        </div>
      ) : null}
    </QuestionView>
  )
}
