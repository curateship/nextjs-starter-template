import * as React from "react"
import { CheckIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { MatchDetail, ProfileDetail } from "@/lib/api/dating/dashboard"
import { LEAD_OVER_WORDS, LEAD_STATUS_WORDS, leadApps, leadHalves, type LeadListItem } from "@/lib/dating/leads"
import { ANY_APPS, appName, MATCH_FLAG_WORDS } from "@/lib/dating/options"
import { bringBack, type Unsent } from "@/lib/dating/unsent-words"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"

import { CatchUp } from "./catch-up"
import { goToAnswer, type AnswerCard } from "./chat-notice"
import { DatePlanView, OutcomeView } from "./date-views"
import { leadActions, moveAction, type LeadActionTools } from "./lead-actions"
import { LeadAnalysis } from "./lead-analysis"
import { LeadAvatar } from "./lead-avatar"
import { LeadChat } from "./lead-chat"
import { LeadProfile } from "./lead-profile"
import { strangersOf, type ChatAsks } from "./lead-questions"
import { LEAD_DOT } from "./lead-status-style"
import type { DeletedTag } from "./lead-tags"
import { hasNoDraftReason, NoDraftReason } from "./no-draft-reason"
import { appList, appNames } from "./phone-apps"
import { LEAD_FOOTER, ReplyBox, type ReplyBoxHandle } from "./reply-box"
import { SendingLine } from "./sending-line"
import { useDating } from "./use-dating"
import type { OpenLead } from "./use-open-lead"
import type { Sending } from "./use-sending"
import { nameAndAge, whenSaid } from "./words"

export type LeadTab = "chat" | "profile" | "ai"

/** One of a lead's chats, as the switch above the chat names it. */
const placeKey = (matchId: string, chatId: string | null) => `${matchId}:${chatId ?? ""}`

/** What makes the header's dot orange: the line it says, and the tab and card that answer it. */
function needsALook(lead: LeadListItem, profile: ProfileDetail | null, match: MatchDetail | null, strangers: number): Array<{ card: AnswerCard; tab: LeadTab; words: string }> {
  const seen = profile?.seenOn
  return [
    ...(match?.flagged ? [{ card: "flag" as const, tab: "chat" as const, words: match.flagged === "missing_fact" ? `The AI asks: ${match.askQuestion || "it needs a fact about you."}` : MATCH_FLAG_WORDS[match.flagged] }] : []),
    ...(strangers ? [{ card: "stranger" as const, tab: "chat" as const, words: `A new number may be ${lead.name}.` }] : []),
    ...(match?.unreachableOn.length ? [{ card: "unreachable" as const, tab: "chat" as const, words: `${lead.name} can't be reached on ${appList(match.unreachableOn)}.` }] : []),
    ...(seen && !lead.halves.length ? [{ card: "seen" as const, tab: "profile" as const, words: `You met ${lead.name} on ${appName(seen.app)}. Are they the same person?` }] : []),
    ...(match?.aiError ? [{ card: "draft-failed" as const, tab: "chat" as const, words: "The AI could not write a draft." }] : []),
  ]
}

/**
 * The open lead, in the shell's one record shape (section E of "Polish/01").
 *
 * - **Header:** their photo, name and age, and the dot that says how they
 *   stand. It turns orange while something needs a look, and a click on what it
 *   says goes to the card that answers it.
 * - **Tabs:** Chat, for a lead with a chat, then Profile and AI analysis. Chat
 *   comes first and opens first (Tyler, 20 Oct 2026: "chat tab first"). The tab
 *   picked stays while other leads open, and Chat picked on a lead with no chat
 *   shows Profile.
 * - **A lead with more than one chat**, on two dating apps or moved to a chat
 *   app, has a small switch over the chat. The reply box, the footer and the
 *   date act on the chat showing.
 * - **Footer:** one on every tab. On Chat it is under the reply box, with Send
 *   later and Send at its end.
 */
export function LeadRecord({ lead, open, tools, sending, tab, onTab }: { lead: LeadListItem; open: OpenLead; tools: LeadActionTools; sending: Sending; tab: LeadTab; onTab: (tab: LeadTab) => void }) {
  const { data, busy, reload } = useDating()
  const { start, asked } = useRowActions()
  const replyBox = React.useRef<ReplyBoxHandle | null>(null)
  // The facts and jokes deleted since this lead was opened, for Undo. Kept here, since the tags go with their tab.
  const [factsGone, setFactsGone] = React.useState<DeletedTag[]>([])
  const [jokesGone, setJokesGone] = React.useState<DeletedTag[]>([])
  const { profile, chat } = open
  // What the member calls them is what every card here says. The phone and the AI go by the app's own name, which the server has.
  const match = open.match && { ...open.match, theirName: lead.name }

  // Asked of the lead, not the loaded chat, so the tabs never move while it loads.
  const hasChat = lead.matchId !== null
  const shownTab: LeadTab = tab === "chat" && !hasChat ? "profile" : tab
  const onChat = shownTab === "chat"
  // In the apps' own order, so a chat that moves never swaps places with the one under the pointer.
  const places = [...lead.places].sort((a, b) => ANY_APPS.indexOf(a.app) - ANY_APPS.indexOf(b.app))
  const half = leadHalves(lead).find((each) => each.matchId !== null && each.matchId === match?.id)

  const view = (label: string, draw: NonNullable<RecordAction["view"]>): RecordAction => ({ tick: "date", label, icon: CheckIcon, view: draw })
  const asks: ChatAsks = {
    start,
    move: () => half && start(moveAction(tools, lead, half)),
    plan: () => match && start(view("The date", (dropdown) => <DatePlanView {...dropdown} name={lead.name} matchId={match.id} match={match} onSaved={tools.dateSet} />)),
    outcome: () => match && start(view("How did it go?", (dropdown) => <OutcomeView {...dropdown} name={lead.name} matchId={match.id} match={match} />)),
    moved: () => open.setPick(null),
  }

  /** Into the box of the chat it was written in, which by the time it comes back may not be the one on screen. */
  const putBack = (matchId: string, chatId: string | null, back: Unsent) => {
    const box = replyBox.current
    if (box?.matchId === matchId && box.chatId === chatId) box.putIn(back)
    else bringBack(matchId, chatId, back)
  }
  const goTo = (card: AnswerCard, on: LeadTab) => {
    onTab(on)
    // Once the tab has been drawn.
    requestAnimationFrame(() => requestAnimationFrame(() => goToAnswer(card)))
  }

  const actions = leadActions(tools, lead, open.place)
  const ready = !open.loading && !open.error
  const chatShows = ready && match && chat
  const read = profile ? `read ${whenSaid(profile.readAt)}` : `matched ${whenSaid(lead.changedAt)}`
  return (
    <>
      <RecordFrame
        avatar={{ picture: <LeadAvatar name={lead.name} photoId={lead.photoId} className="size-8 text-xs" /> }}
        title={nameAndAge(lead.name, lead.age ?? profile?.age ?? null)}
        line={`${appNames(leadApps(lead))}, ${read}${lead.sample ? ", sample" : ""}`}
        status={{ label: `${LEAD_STATUS_WORDS[lead.status]}${lead.overWhy ? `. ${LEAD_OVER_WORDS[lead.overWhy]}` : ""}`, dot: LEAD_DOT[lead.status] }}
        hideLabel="Hide the lead"
        tabs={
          <DashboardTabs
            className="my-0"
            value={shownTab}
            onValueChange={(next) => onTab(next === "ai" || next === "chat" ? next : "profile")}
            tabs={[
              ...(hasChat ? [{ value: "chat", label: "Chat" }] : []),
              { value: "profile", label: "Profile" },
              {
                value: "ai",
                // Its full name wherever the three tabs fit; a panel at its narrowest cut it to "AI anal".
                label: (
                  <>
                    <span className="@2xs:hidden">AI</span>
                    <span className="hidden @2xs:inline">AI analysis</span>
                  </>
                ),
                ariaLabel: "AI analysis",
              },
            ]}
          />
        }
        bare
        body={
          <>
            {ready
              ? needsALook(lead, profile, match, match ? strangersOf(data, match.id).length : 0).map(({ card, tab: on, words }) => (
                  <RecordNotice key={card} onClick={() => goTo(card, on)}>
                    {words}
                  </RecordNotice>
                ))
              : null}
            {open.error ? (
              <ErrorRow className="flex-1 content-start" message={open.error} onRetry={() => void reload().catch(() => {})} />
            ) : open.loading ? (
              // Nothing while a record opens, never a loading circle (the design's right panel).
              <div className="flex-1" aria-busy="true" aria-label={`Opening ${lead.name}`} />
            ) : (
              <>
                {onChat && chatShows && (places.length > 1 || match.messages.length) ? (
                  <CatchUp key={`catch-up:${match.id}`} match={match}>
                    {places.length > 1 ? (
                      <Tabs
                        value={placeKey(match.id, chat.id)}
                        onValueChange={(next) => {
                          const place = places.find((each) => placeKey(each.matchId, each.chatId) === next)
                          if (place) open.setPick({ leadId: lead.id, matchId: place.matchId, chatId: place.chatId, jumpTo: null })
                        }}
                      >
                        <TabsList aria-label="Which chat">
                          {places.map((place) => (
                            <TabsTrigger key={placeKey(place.matchId, place.chatId)} value={placeKey(place.matchId, place.chatId)}>
                              {appName(place.app)}
                              {place.matchId === match.id && place.chatId !== chat.id && match.chats.some((each) => each.id === place.chatId && each.unread) ? (
                                <span className="size-1.5 shrink-0 rounded-full bg-foreground" role="img" aria-label="unread" />
                              ) : null}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </Tabs>
                    ) : null}
                  </CatchUp>
                ) : null}
                {/* Its own box for each tab, so Profile never opens scrolled to where the chat was. */}
                <ScrollArea key={shownTab} className="min-h-0 flex-1" viewportClassName="h-full">
                  <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", onChat ? "gap-4 p-3.75" : PANEL_GUTTER)}>
                    {shownTab === "profile" ? (
                      <LeadProfile lead={lead} profile={profile} match={match} tools={tools} asks={asks} facts={{ deleted: factsGone, setDeleted: setFactsGone }} jokes={{ deleted: jokesGone, setDeleted: setJokesGone }} />
                    ) : shownTab === "ai" ? (
                      <LeadAnalysis profile={profile} match={match} start={start} />
                    ) : chatShows ? (
                      <LeadChat
                        key={placeKey(match.id, chat.id)}
                        match={match}
                        chat={chat}
                        asks={asks}
                        jumpTo={open.pick?.jumpTo}
                        onUndo={(batchId) => void sending.undoHere(batchId, match.id).then((back) => back && putBack(match.id, chat.id, back))}
                        onPutBack={(back) => putBack(match.id, chat.id, back)}
                      />
                    ) : null}
                    {onChat && chatShows && hasNoDraftReason(match) && !match.gone ? <NoDraftReason key={`reason:${match.id}`} match={match} start={start} /> : null}
                  </div>
                </ScrollArea>
              </>
            )}
            {sending.sentNow.filter((sent) => sent.to && sent.to.leadId !== lead.id).map((sent) => <SendingLine key={sent.batchId} sent={sent} busy={busy} className="border-t" onUndo={() => void sending.undo(sent)} />)}
            {chatShows ? (
              // Hidden rather than gone on the other tabs, so words typed but not sent are still there back on Chat.
              <ReplyBox
                ref={replyBox}
                key={placeKey(match.id, chat.id)}
                match={match}
                chat={chat}
                shown={onChat}
                typeHere={sending.typeHere}
                // Like and Pass on the same person's other card are the other tabs', or a click meant for this chat could like them there.
                actions={actions.filter((action) => action.tick !== "like" && action.tick !== "pass")}
                onMove={asks.move}
                onSend={(text, sendWith) => sending.send(match, text, sendWith)}
                onChat={(chatId) => open.setPick({ leadId: lead.id, matchId: match.id, chatId, jumpTo: null })}
              />
            ) : null}
          </>
        }
        footer={onChat && chatShows ? null : <RecordFooter {...LEAD_FOOTER} actions={actions} />}
      />
      {asked}
    </>
  )
}
