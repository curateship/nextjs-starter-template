import * as React from "react"
import { BadgeCheckIcon, ChevronLeftIcon, ChevronRightIcon, HeartIcon, Loader2Icon, StarIcon, UserRoundIcon, XIcon } from "lucide-react"

import { EmptyRecord, FooterState } from "@/components/crm/record-frame"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { RightPanelCover, useRightCover } from "@/components/shared/notes/page-cover"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { MatchDetail, ProfileDetail } from "@/lib/api/dating/dashboard"
import type { ForgottenToo } from "@/lib/api/dating/leads"
import { CHAT_TREND_WORDS } from "@/lib/dating/chat-trend"
import { LEAD_STATUS_WORDS, leadApps, type LeadListItem } from "@/lib/dating/leads"
import { ANY_APPS, appName, CARD_FLAG_WORDS, isLike, isRepeat, MATCHED_SOURCES, type ChatApp, type DateOutcome } from "@/lib/dating/options"
import { bringBack, type Unsent } from "@/lib/dating/unsent-words"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { CatchUp, ChatPhotos, DateBriefCard, FactTags, JokeTags, type DeletedTag } from "./chat-cards"
import { KeyMark } from "./key-mark"
import { LeadAvatar } from "./lead-avatar"
import { LeadChat, type ChatView } from "./lead-chat"
import { LeadMenu } from "./lead-menu"
import type { OtherLead, QuestionActions, Stranger } from "./lead-questions"
import { StatusPill } from "./lead-status"
import type { MessageActions } from "./message-bubble"
import { hasNoDraftReason, NoDraftReason, type NoDraftActions } from "./no-draft-reason"
import { appNames } from "./phone-apps"
import { DatingPicture } from "./picture"
import type { OpenPicture } from "./picture-dialog"
import { ReplyBox, type ReplyActions, type ReplyBoxHandle } from "./reply-box"
import { longDayWords, SAMPLE_LINE, nameAndAge, onDayWords, swipeWords, whenWords } from "./words"

export type LeadActions = ReplyActions & NoDraftActions & QuestionActions & Omit<MessageActions, "undoSend"> & {
  swipe: (decision: "like" | "pass") => void
  /** Like on a Second Look card, which the AI passed: the phone likes them on Facebook's Second Look. */
  likeFromSecondLook: () => void
  readCardAgain: () => void
  refresh: () => void
  /** Resolves true when the unmatch was put on the phone's list. */
  unmatch: () => Promise<boolean>
  notOver: () => void
  /** Undo, or Cancel, on a message that has not gone: its words and photo, for the box, or null when it could not. */
  undoSend: (batchId: string) => Promise<Unsent | null>
  /** It's them, on the warning about who a chat app shows. */
  itsThem: () => void
  /** Start now: the AI writes again before tomorrow, after the member answered on their own phone. */
  startNow: () => void
  /** Resolves true when the block was put on the phone's list. */
  block: (app: ChatApp) => Promise<boolean>
  /** Catch me up: three lines on where the chat stands. Resolves true once they are there. */
  catchUp: () => Promise<boolean>
  /** Their time zone, or "" for the one Date works out. */
  pickZone: (zone: string) => void
  /** Empty words delete the joke. */
  saveJoke: (jokeId: string, text: string) => Promise<boolean>
  /** Undo on a deleted joke. */
  restoreJoke: (jokeId: string) => Promise<boolean>
  /** Deletes a photo of the chat for good. */
  deletePhoto: (messageId: string) => Promise<boolean>
  /** The person's other cards, which Forget this person deletes too. Null when they could not be read. */
  forgottenToo: () => Promise<ForgottenToo[] | null>
  /** Forget this person. Resolves true once they are gone from Date. */
  forget: () => Promise<boolean>
  /** In the chat the fact is from, which for a person on two apps may be the one not showing. */
  saveFact: (matchId: string, factId: string | null, text: string) => Promise<boolean>
  deleteFact: (matchId: string, factId: string) => Promise<boolean>
  /** Undo on a deleted fact. */
  restoreFact: (matchId: string, factId: string) => Promise<boolean>
  planDate: () => void
  /** How the date went, or a changed answer, and what to remember of it. Resolves true once saved. */
  outcome: (outcome: DateOutcome, note?: string) => Promise<boolean>
  /** The brief before a date, written again from the whole chat. */
  writeBriefAgain: () => void
  star: (on: boolean) => void
  /** Later, until the next morning, or back before then. */
  later: (off: boolean) => void
  /** The AI swiped this card wrong, or Right after all. */
  wrongCall: (wrong: boolean) => void
  openPicture: (picture: OpenPicture) => void
  /** Same person or Not the same person, on a card met on another app. */
  answerSame: (same: boolean) => void
  /** One person on two apps becomes two leads again. */
  separate: () => void
}

type LeadTab = "profile" | "ai" | "chat"

/** One of a lead's chats, as the switch above the chat names it. */
const placeKey = (matchId: string, chatId: string | null) => `${matchId}:${chatId ?? ""}`

/**
 * The Dating dashboard's right panel: the open lead (Tyler, 20 Oct 2026:
 * "right shows the profile and the chatbox is below it"), in the Admin 3
 * panel design (task "features/07-three-panel-design").
 *
 * - **Header:** the person (Tyler, 18 Nov 2026: "This needs to be in
 *   header", of the grey band with their photo, name and age, when the card
 *   was read and the status pill), then the star (task "features/10", part
 *   25), the lead's ⋮ and the collapse button. The left page's cover carries on behind it.
 * - **Under it, the tabs** ("and the tabs to be subheader"): Chat, for a lead
 *   with a chat, then Profile and AI analysis, drawn as Settings → Styling →
 *   Dashboard tabs says. Chat comes first and opens first (Tyler, 20 Oct
 *   2026: "chat tab first"); the tab picked stays while other leads open, and
 *   Chat picked on a lead with no chat shows Profile. In a panel too narrow
 *   for all three names, AI analysis is "AI".
 * - **A lead with more than one chat**, on two dating apps (task
 *   "features/09-one-dashboard-for-all-apps", part 15) or moved to a chat app
 *   (task "features/12", part 7), has a small switch over the chat. The reply
 *   box, the ⋮ and the date act on the chat showing; Like and Pass on
 *   the card not swiped yet, at the foot of the other two tabs. Beside the
 *   switch is Catch me up.
 * - **The ⋮** (`lead-menu.tsx`) is the design's tabbed menu: the lead's facts
 *   as grouped rows, the actions, then Unmatch, Block and Forget in red.
 * - **Footer:** the status and Pass and Like while the card is not swiped,
 *   or Like on a Second Look card. A chat's foot is its reply box instead.
 *
 * There is no ×: the right panel always shows something. A sample's buttons
 * reach no phone and no AI, and its foot says so in a grey line in place of
 * a red error on each click (task "features/08-dashboard-polish", part 35).
 */
export function LeadPanel({
  lead,
  loading,
  error,
  onRetry,
  profile,
  match,
  chat: shownChat,
  onChat,
  strangers,
  others,
  jumpTo = null,
  likeAbove,
  calendarConnected,
  swipeable,
  secondLook,
  busy,
  typeHere = false,
  sending,
  actions,
}: {
  lead: LeadListItem | null
  loading: boolean
  error: string | null
  /** Try again, on a lead that failed to open. */
  onRetry: () => void
  profile: ProfileDetail | null
  match: MatchDetail | null
  /** Which of their chats shows. */
  /** The one of the match's chats that shows, and that Send writes to. */
  chat: ChatView | undefined
  onChat: (matchId: string, chatId: string | null) => void
  /** The new numbers that may be this lead, and the other leads one may be. */
  strangers: Stranger[]
  others: OtherLead[]
  /** The message a search found, which the chat opens at. */
  jumpTo?: string | null
  /** Like at on the card's app, said beside its score. */
  likeAbove: number
  /** Whether a date's time goes to Google Calendar too, which names the button that sets it. */
  calendarConnected: boolean
  /** The card can be liked or passed now. */
  swipeable: boolean
  /** The card is on Second Look: the AI passed it by a few points. */
  secondLook: boolean
  busy: string | null
  /** The lead opened after a Send, so its reply box takes the cursor. */
  typeHere?: boolean
  /** The Send to the lead before this one, while Undo still can take it back. */
  sending?: React.ReactNode
  actions: LeadActions
}) {
  const [tab, setTab] = React.useState<LeadTab>("chat")
  const cover = useRightCover()
  const replyBox = React.useRef<ReplyBoxHandle | null>(null)
  // The facts and jokes deleted since this lead was opened, for Undo. Kept here, since the tags go with their tab.
  const [gone, setGone] = React.useState<{ leadId: string | undefined; facts: DeletedTag[]; jokes: DeletedTag[] }>({ leadId: lead?.id, facts: [], jokes: [] })
  if (gone.leadId !== lead?.id) setGone({ leadId: lead?.id, facts: [], jokes: [] })
  if (!lead) {
    return (
      <EmptyRecord
        title="Lead"
        icon={<UserRoundIcon />}
        line="Click a lead to see their profile and chat here."
        hideLabel="Hide the lead"
      />
    )
  }

  // Chat comes first and opens first (Tyler, 20 Oct 2026: "chat tab first"). It
  // is only there for a lead with a chat; on a card, Profile shows instead.
  // Asked of the lead, not the loaded chat, so the tabs never move while it loads.
  const hasChat = lead.matchId !== null
  const shownTab: LeadTab = tab === "chat" && !hasChat ? "profile" : tab
  // Inside a sentence, so "yesterday"; a month keeps its capital.
  const line = `${profile ? "read" : "matched"} ${whenWords(profile ? profile.readAt : lead.changedAt).replace("Yesterday", "yesterday")}`
  // Beside a chat, which has its reply box there, the foot is the other tabs' and names its app.
  const footer = (swipeable || secondLook) && !(match && shownTab === "chat")
  // In the apps' own order, so a chat that moves never swaps places with the one under the pointer.
  const places = [...lead.places].sort((a, b) => ANY_APPS.indexOf(a.app) - ANY_APPS.indexOf(b.app))
  const apps = appNames(leadApps(lead))
  const undoable = (kind: "facts" | "jokes", remove: (tag: DeletedTag) => Promise<boolean>, restore: (tag: DeletedTag) => Promise<boolean>): UndoableTags => ({
    deleted: gone[kind],
    onDelete: async (tag) => {
      const ok = await remove(tag)
      // Another lead may be open by now, whose own list this is not.
      if (ok) setGone((now) => (now.leadId === lead.id ? { ...now, [kind]: [...now[kind], tag] } : now))
      return ok
    },
    onRestore: async (tag) => {
      const ok = await restore(tag)
      if (ok) setGone((now) => ({ ...now, [kind]: now[kind].filter((item) => item.id !== tag.id) }))
      return ok
    },
  })
  /** Into the box of the chat it was written in, which by the time it comes back may not be the one on screen. */
  const putBack = (matchId: string, chatId: string | null, back: Unsent) => {
    const box = replyBox.current
    if (box?.matchId === matchId && box.chatId === chatId) box.putIn(back)
    else bringBack(matchId, chatId, back)
  }
  return (
    <div className="@container/lead relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <RightPanelCover />
      {/* Its own div, so the shell's table line under a header never matches it. */}
      <div>
        <DashboardCardHeader className={cn("gap-2", cover && "border-b-transparent")}>
          <LeadAvatar name={lead.name} photoId={lead.photoId} className="size-8 text-xs" />
          <span className="grid min-w-0 flex-1 leading-tight">
            <h2 className="font-heading truncate text-[0.891rem] font-medium">{nameAndAge(lead.name, lead.age ?? profile?.age ?? null)}</h2>
            <span className="truncate text-xs text-muted-foreground">
              {/* In a narrow panel the pill has given way to the name, so the status comes first, where a long app name cannot cut it off. When the card was read is in the ⋮. */}
              <span className="@xs/lead:hidden">
                {LEAD_STATUS_WORDS[lead.status]}, {apps}
              </span>
              <span className="hidden @xs/lead:inline">
                {apps}, {line}
                {lead.sample ? ", sample" : ""}
              </span>
            </span>
          </span>
          <span className="hidden shrink-0 @xs/lead:inline-flex">
            <StatusPill status={lead.status} />
          </span>
          {/* No gap between the three, so a name keeps its room in the narrowest panel. */}
          <span className="flex shrink-0 items-center">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button type="button" variant="ghost" size="icon" aria-label={`Star ${lead.name}`} aria-pressed={lead.starred} disabled={busy === "star"} onClick={() => actions.star(!lead.starred)}>
                  <StarIcon className={cn(lead.starred && "fill-amber-400 text-amber-500")} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{lead.starred ? "Take the star off" : "Star this lead. It goes on top, and nothing goes out to them without your Send."}</TooltipContent>
            </Tooltip>
            {/* A menu of its own for each lead, so a window asked for on one never opens on another, or later. */}
            <LeadMenu key={lead.id} lead={lead} profile={profile} match={match} chat={shownChat} busy={busy} actions={actions} />
            <SidePanelCollapseButton side="right" label="Hide the lead" />
          </span>
        </DashboardCardHeader>
      </div>
      <div className="flex h-12 shrink-0 items-stretch border-b px-4">
        <DashboardTabs
          className="my-0"
          value={shownTab}
          onValueChange={(next) => setTab(next === "ai" || next === "chat" ? next : "profile")}
          tabs={[
            ...(hasChat ? [{ value: "chat", label: "Chat" }] : []),
            { value: "profile", label: "Profile" },
            {
              value: "ai",
              // Its full name wherever the three tabs fit; a panel at its narrowest cut it to "AI anal".
              label: (
                <>
                  <span className="@2xs/lead:hidden">AI</span>
                  <span className="hidden @2xs/lead:inline">AI analysis</span>
                </>
              ),
              ariaLabel: "AI analysis",
            },
          ]}
        />
      </div>
      {error ? (
        <ErrorRow message={error} onRetry={onRetry} />
      ) : loading ? (
        // Nothing while a record opens, never a loading circle (the design's right panel).
        <div className="flex-1" aria-busy="true" aria-label={`Opening ${lead.name}`} />
      ) : (
        <>
          {shownTab === "chat" && match && shownChat && (places.length > 1 || match.messages.length) ? (
            <CatchUp key={`catch-up:${match.id}`} match={match} busy={busy} onAsk={actions.catchUp}>
              {places.length > 1 ? (
                <Tabs
                  value={placeKey(match.id, shownChat.id)}
                  onValueChange={(next) => {
                    const place = places.find((each) => placeKey(each.matchId, each.chatId) === next)
                    if (place) onChat(place.matchId, place.chatId)
                  }}
                >
                  <TabsList aria-label="Which chat">
                    {places.map((place) => (
                      <TabsTrigger key={placeKey(place.matchId, place.chatId)} value={placeKey(place.matchId, place.chatId)}>
                        {appName(place.app)}
                        {place.matchId === match.id && place.chatId !== shownChat.id && match.chats.some((each) => each.id === place.chatId && each.unread) ? (
                          <span className="size-1.5 shrink-0 rounded-full bg-foreground" role="img" aria-label="unread" />
                        ) : null}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              ) : null}
            </CatchUp>
          ) : null}
          <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
            {/* A side panel's body, so its first card follows Settings ->
                Styling -> Panel cards -> Opacity (UI standard, "A side
                panel's body"). */}
            <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
              {shownTab === "profile" ? (
                <>
                  {match ? (
                    <DateBriefCard
                      match={match}
                      calendarConnected={calendarConnected}
                      busy={busy}
                      onPlan={actions.planDate}
                      onOpenPhoto={(id, photos) => actions.openPicture({ id, title: `${match.theirName}'s photos`, set: photos })}
                      onOutcome={actions.outcome}
                      onWriteAgain={actions.writeBriefAgain}
                    />
                  ) : null}
                  <ProfileBox
                    key={lead.id}
                    lead={lead}
                    profile={profile}
                    match={match}
                    busy={busy}
                    actions={actions}
                    facts={undoable("facts", (fact) => actions.deleteFact(fact.matchId, fact.id), (fact) => actions.restoreFact(fact.matchId, fact.id))}
                    jokes={undoable("jokes", (joke) => actions.saveJoke(joke.id, ""), (joke) => actions.restoreJoke(joke.id))}
                  />
                </>
              ) : shownTab === "ai" ? (
                <AiAnalyzed profile={profile} match={match} likeAbove={likeAbove} busy={busy} actions={actions} />
              ) : match && shownChat ? (
                <LeadChat
                  key={placeKey(match.id, shownChat.id)}
                  match={match}
                  chat={shownChat}
                  strangers={strangers}
                  others={others}
                  jumpTo={jumpTo}
                  busy={busy}
                  actions={{ ...actions, undoSend: (batchId) => void actions.undoSend(batchId).then((back) => back && putBack(match.id, shownChat.id, back)) }}
                  onPutBack={(back) => putBack(match.id, shownChat.id, back)}
                />
              ) : null}
            </div>
          </ScrollArea>
          {sending}
          {match && shownChat ? (
            // Hidden rather than gone on the other tabs, so words typed but not sent are still there back on Chat.
            <div className={shownTab === "chat" ? undefined : "hidden"}>
              {hasNoDraftReason(match) && !match.gone ? (
                <div className="grid gap-3 border-t p-3">
                  <NoDraftReason key={match.id} match={match} busy={busy} actions={actions} />
                </div>
              ) : null}
              <ReplyBox
                ref={replyBox}
                key={placeKey(match.id, shownChat.id)}
                match={match}
                chat={shownChat}
                busy={busy}
                typeHere={typeHere}
                actions={actions}
                onChat={(chatId) => onChat(match.id, chatId)}
              />
            </div>
          ) : null}
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-t p-3.75">
              <FooterState>
                <span className="text-muted-foreground">
                  {lead.sample
                    ? SAMPLE_LINE
                    : !swipeable
                      ? `Passed by the AI${lead.halves.length && profile ? ` on ${appName(profile.app)}` : ""}, score ${profile?.score ?? "-"}`
                      : lead.halves.length && profile
                        ? `Not swiped on ${appName(profile.app)}`
                        : LEAD_STATUS_WORDS[lead.status]}
                </span>
              </FooterState>
              {swipeable ? (
                <>
                  <Button type="button" variant="outline" size="sm" disabled={busy === "swipe"} onClick={() => actions.swipe("pass")} aria-keyshortcuts="P">
                    <XIcon /> Pass <KeyMark>P</KeyMark>
                  </Button>
                  <Button type="button" size="sm" disabled={busy === "swipe"} onClick={() => actions.swipe("like")} aria-keyshortcuts="L">
                    {busy === "swipe" ? <Loader2Icon className="animate-spin" /> : <HeartIcon />} Like <KeyMark>L</KeyMark>
                  </Button>
                </>
              ) : (
                <Button type="button" size="sm" disabled={busy === `second-look:${profile?.id}`} onClick={actions.likeFromSecondLook}>
                  {busy === `second-look:${profile?.id}` ? <Loader2Icon className="animate-spin" /> : <HeartIcon />} Like
                </Button>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

/** Facts or jokes that say "Deleted" with Undo, and what each click does. */
type UndoableTags = { deleted: DeletedTag[]; onDelete: (tag: DeletedTag) => Promise<boolean>; onRestore: (tag: DeletedTag) => Promise<boolean> }

/** Why a chat has no card, and whether one is on its way: the phone reads a match's profile from the chat by itself (part 15 of "features/10"). */
function noCardWords(name: string, match: MatchDetail | null): string {
  // A lead added by hand has no dating app, so there is no card to read.
  if (match && !match.chats.some((chat) => chat.id === null)) return `You added ${name} by hand, so there is no card and no score. What you wrote about them is under Note, on the Chat tab.`
  const comes = match && !match.sample && !match.unmatchedAt && !match.endedAt && !match.movedToTextAt && !match.flagged && match.dateOutcome !== "no_spark"
  return comes
    ? `Date has not read ${name}'s card yet. The phone reads it from the chat by itself, and until then there is only the chat, on the Chat tab.`
    : `Date did not read ${name}'s card, so there is only the chat, on the Chat tab.`
}

/**
 * The Profile tab: photos, every line Tinder showed, and what they told you.
 * The profile has the tab to itself (Tyler, 20 Oct 2026: "put profile on its
 * own trab"), so it always shows whole.
 */
function ProfileBox({
  lead,
  profile,
  match,
  busy,
  actions,
  facts,
  jokes,
}: {
  lead: LeadListItem
  profile: ProfileDetail | null
  match: MatchDetail | null
  busy: string | null
  actions: LeadActions
  facts: UndoableTags
  jokes: UndoableTags
}) {
  const [index, setIndex] = React.useState(0)
  const photos = profile?.photoIds.length ? profile.photoIds : match?.profile?.photoIds.length ? match.profile.photoIds : match?.photoId ? [match.photoId] : []
  const count = photos.length
  const shown = Math.min(index, Math.max(count - 1, 0))
  const open = (photo: number) => actions.openPicture({ id: photos[photo], title: `${lead.name}'s photos`, set: photos })
  const lines = profile
    ? [
        profile.distance,
        profile.job,
        profile.school,
        profile.livesIn ? `Lives in ${profile.livesIn}` : "",
        profile.handles.instagram ? `Instagram ${profile.handles.instagram}` : "",
        profile.handles.anthem ? `Anthem: ${profile.handles.anthem}` : "",
        profile.handles.spotifyArtists?.length ? `Top Spotify artists: ${profile.handles.spotifyArtists.join(", ")}` : "",
      ].filter(Boolean)
    : []
  const sections = profile?.sections.filter((section) => section.heading !== "About me" && section.items.length) ?? []

  return (
    <Shrinks>
      {count ? (
        <div className="grid gap-2">
          <div className="relative">
            <button
              type="button"
              className={cn("block w-full overflow-hidden rounded-lg", focusRing)}
              onClick={() => open(shown)}
              aria-label={`Open ${lead.name}'s photo ${shown + 1} of ${count} full size`}
            >
              <DatingPicture pictureId={photos[shown]} alt={`${lead.name}, photo ${shown + 1}`} className="aspect-[3/4] w-full" />
            </button>
            {count > 1 ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="absolute top-1/2 left-2 -translate-y-1/2 bg-background/80"
                  aria-label="Previous photo"
                  onClick={() => setIndex((shown - 1 + count) % count)}
                >
                  <ChevronLeftIcon />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="absolute top-1/2 right-2 -translate-y-1/2 bg-background/80"
                  aria-label="Next photo"
                  onClick={() => setIndex((shown + 1) % count)}
                >
                  <ChevronRightIcon />
                </Button>
                <span className="absolute right-2 bottom-2 rounded-md bg-background/80 px-1.5 text-xs tabular-nums">
                  {shown + 1} of {count}
                </span>
              </>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{profile?.photosForgotten ? "Photos deleted after 30 days." : "No photos were kept."}</p>
      )}

      {profile ? (
        <div className="grid gap-2 text-sm">
          {profile.verified ? (
            <Badge variant="secondary" className="justify-self-start">
              <BadgeCheckIcon /> Photo verified
            </Badge>
          ) : null}
          {lines.length ? (
            <ul className="grid gap-1 text-muted-foreground">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          {profile.bio ? <p className="leading-relaxed whitespace-pre-line">{profile.bio}</p> : <p className="text-muted-foreground">No bio.</p>}
          {sections.length ? (
            <dl className="grid gap-3">
              {sections.map((section) => (
                <div key={section.heading} className="grid gap-0.5">
                  <dt className="text-xs font-medium text-muted-foreground">{section.heading}</dt>
                  <dd>{section.items.join(" · ")}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{noCardWords(lead.name, match)}</p>
      )}

      {profile?.before ? <p className="rounded-md border px-3 py-2 text-sm">{beforeWords(profile, profile.before)}</p> : null}

      {profile ? <SeenElsewhere name={lead.name} profile={profile} joined={lead.halves.length > 0} busy={busy} onAnswer={actions.answerSame} /> : null}

      {profile ? <FacebookExtras name={lead.name} profile={profile} onOpenPicture={actions.openPicture} /> : null}

      {match ? <FactTags key={`facts:${match.id}`} match={match} {...facts} onSave={actions.saveFact} /> : null}

      {/* A joke goes back to its own chat, and a person on two apps has jokes in each. */}
      {match ? <JokeTags key={`jokes:${match.id}`} match={match} {...jokes} deleted={jokes.deleted.filter((joke) => joke.matchId === match.id)} onSave={actions.saveJoke} /> : null}

      {match ? <ChatPhotos match={match} busy={busy} onOpenPicture={actions.openPicture} onDelete={actions.deletePhoto} /> : null}

      {profile ? <SwipeLine profile={profile} /> : null}
    </Shrinks>
  )
}

/** "You passed them here on December 3. Passed again.": what came of this person on this app before (part 5 of "features/14"). */
function beforeWords({ flags, swipe }: ProfileDetail, before: NonNullable<ProfileDetail["before"]>): string {
  const day = longDayWords(before.at)
  if (before.outcome === "passed") return `You passed them here on ${day}.${flags.includes("passed_here") && !isLike(swipe) ? " Passed again." : ""}`
  if (before.outcome === "liked") return `You liked them here on ${day}.${flags.includes("liked_here") && swipe !== "pass" ? " Liked again." : ""}`
  return `You matched with them here on ${day}${before.outcome === "chatted" ? " and chatted" : ""}.${swipe === "none" ? " Like or Pass is yours; the AI leaves it." : ""}`
}

/**
 * Somebody who looks the same on another of the member's apps (part 15 of
 * task "features/09-one-dashboard-for-all-apps"): what happened there, and
 * Same person or Not the same person. Date never joins two people by itself
 * (Tyler, 23 Dec 2026: "One row after you confirm"). Once they are one lead
 * the question is answered and only the line stays.
 */
function SeenElsewhere({
  name,
  profile,
  joined,
  busy,
  onAnswer,
}: {
  name: string
  profile: ProfileDetail
  joined: boolean
  busy: string | null
  onAnswer: (same: boolean) => void
}) {
  const seen = profile.seenOn
  if (!seen) return null
  const yours = seen.outcome === "matched" || seen.outcome === "chatted"
  return (
    <div className="grid gap-2 rounded-md border px-3 py-2 text-sm">
      <p className={cn(yours && profile.swipe === "none" && "font-medium")}>
        {`You met ${name} on ${appName(seen.app)}: ${SEEN_WORDS[seen.outcome]}.`}
        {yours ? (profile.swipe === "none" ? " Like or Pass is yours; the AI leaves it." : "") : seen.outcome === "passed" ? " The AI passes here too." : ""}
      </p>
      {joined ? null : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy === "same"} onClick={() => onAnswer(true)}>
            {busy === "same" ? <Loader2Icon className="animate-spin" /> : null}
            Same person
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy === "not-same"} onClick={() => onAnswer(false)}>
            {busy === "not-same" ? <Loader2Icon className="animate-spin" /> : null}
            Not the same person
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * What Facebook Dating shows beside the profile (task "facebook/01"): the
 * comment they sent with their like and the one ours carried, the weekly
 * match, a card read from the chat (either app's), Second Look, mutual friends and shared groups, and Instagram
 * pictures. Each line shows only when there is something to say, so a Tinder
 * card shows none.
 */
function FacebookExtras({
  name,
  profile,
  onOpenPicture,
}: {
  name: string
  profile: ProfileDetail
  onOpenPicture: LeadActions["openPicture"]
}) {
  const lines = [
    profile.source === "likes_you" ? (profile.theirComment ? `Liked you first, and wrote on your ${profile.theirCommentOn || "profile"}: "${profile.theirComment}"` : "Liked you first.") : "",
    profile.source === "weekly" ? `${appName(profile.app)}'s weekly surprise match.` : "",
    profile.source === "chat" ? "Read from your chat, after you matched." : "",
    profile.likeComment ? `Your like said: "${profile.likeComment}"${profile.likeCommentOn && profile.likeCommentOn !== "photo" ? `, on "${profile.likeCommentOn}"` : ", on a photo"}.` : "",
    profile.secondLookAt ? `Liked from Second Look ${whenWords(profile.secondLookAt)}, after the AI passed.` : "",
    profile.mutualFriends ? `${profile.mutualFriends} mutual friend${profile.mutualFriends === 1 ? "" : "s"}${profile.mutualNames.length ? `: ${profile.mutualNames.join(", ")}` : ""}.` : "",
    profile.sharedGroups.length ? `Groups you share: ${profile.sharedGroups.join(", ")}.` : "",
  ].filter(Boolean)
  if (!lines.length && !profile.instagramPhotoIds.length) return null
  return (
    <div className="grid gap-2 text-sm">
      {lines.length ? (
        <ul className="grid gap-1 text-muted-foreground">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
      {profile.instagramPhotoIds.length ? (
        <div className="grid gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">From their Instagram</p>
          <div className="grid grid-cols-3 gap-1.5">
            {profile.instagramPhotoIds.map((id, index) => (
              <button
                key={id}
                type="button"
                className={cn("block overflow-hidden rounded-md", focusRing)}
                aria-label={`Open ${name}'s Instagram picture ${index + 1} full size`}
                onClick={() => onOpenPicture({ id, title: `${name}'s Instagram pictures`, set: profile.instagramPhotoIds })}
              >
                <DatingPicture pictureId={id} alt="" className="aspect-square w-full" />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

const SEEN_WORDS = { passed: "you passed them there", liked: "you liked them there", matched: "you matched there", chatted: "you chatted there" } as const

/**
 * A box's contents in one column that may shrink. A grid grows to its
 * widest child, so a long line would otherwise push the box past the
 * panel's edge.
 */
function Shrinks({ children }: { children: React.ReactNode }) {
  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">{children}</div>
}

/** Who swiped the card and when, a swipe on its way, or that a sample's swipe sends nothing. */
function SwipeLine({ profile }: { profile: ProfileDetail }) {
  if (profile.swipe !== "none") {
    return (
      <p className="text-xs text-muted-foreground">
        {swipeWords(profile.swipe, profile.swipedBy)}
        {profile.swipedAt ? ` ${onDayWords(profile.swipedAt)}` : ""}.
      </p>
    )
  }
  if (profile.pendingSwipe) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2Icon className="size-3 animate-spin" />
        {profile.pendingSwipe === "super" ? "Super Like" : profile.pendingSwipe === "like" ? "Like" : "Pass"} sent to the phone. It swipes once it has checked {profile.name} is
        still in front.
      </p>
    )
  }
  // A match already, so there is nothing to swipe; and a sample's footer says nothing reaches a phone, so the card does not say it twice.
  if (profile.sample || MATCHED_SOURCES.includes(profile.source)) return null
  return <p className="text-xs text-muted-foreground">Not swiped. Pass and Like are at the foot of this panel, or use the P and L keys.</p>
}

/** The Ai analyzed tab: what the AI thinks of the card, and of the chat once there is one. */
function AiAnalyzed({
  profile,
  match,
  likeAbove,
  busy,
  actions,
}: {
  profile: ProfileDetail | null
  match: MatchDetail | null
  likeAbove: number
  busy: string | null
  actions: LeadActions
}) {
  const score = profile?.score ?? match?.profile?.score ?? null
  const read = profile?.read ?? match?.profile?.read ?? []
  const flags = profile?.flags ?? match?.profile?.flags ?? []
  return (
    <Shrinks>
      {score === null ? null : (
        <p className="text-2xl font-semibold tabular-nums">
          {score}
          <span className="text-sm font-normal text-muted-foreground">
            {" "}
            out of 100, you like at {likeAbove}
            {profile?.checkedTwice ? ", checked twice" : ""}
          </span>
        </p>
      )}
      {score === null ? (
        profile?.aiBusy ? (
          <p className="text-sm text-muted-foreground">
            <Loader2Icon className="mr-1.5 inline size-4 animate-spin" />
            The AI is reading this card.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {profile?.sample || match?.sample ? "A sample the AI has not read." : isRepeat({ aiFlags: flags }) ? "Swiped as you did the last time, before the AI had read them." : profile ? "Not read by the AI yet. It reads new cards on its next pass." : "The AI has only the chat."}
          </p>
        )
      ) : (
        <ul className="grid gap-1 text-sm leading-relaxed">
          {read.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {flags.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {flags.map((flag) => (
            <li key={flag} className="rounded-md border px-2 py-0.5 text-xs">
              {CARD_FLAG_WORDS[flag]}
            </li>
          ))}
        </ul>
      ) : null}
      {profile?.dealbreakers.length ? <p className="text-sm text-muted-foreground">Hits your dealbreakers: {profile.dealbreakers.join("; ")}.</p> : null}
      {profile?.aiError ? <p className="text-sm text-destructive">{profile.aiError}</p> : null}
      {match ? (
        <>
          <p className="text-sm text-muted-foreground">
            {match.messagesFromUs} sent by you, {match.messagesFromThem} by {match.theirName}.{" "}
            {match.dateProposedAt ? `A date was suggested ${whenWords(match.dateProposedAt)}.` : "No date suggested yet."}
          </p>
          <div className="grid gap-0.5 text-sm">
            <p className="font-medium">{CHAT_TREND_WORDS[match.trend.trend]}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {match.trend.reason.replace(/^[^:]+:\s*/, "")}
              {match.trend.trend === "too_early" ? "" : " Times are when Date saw each message."}
            </p>
          </div>
          <NoDraftReason match={match} busy={busy} actions={actions} />
        </>
      ) : null}
    </Shrinks>
  )
}
