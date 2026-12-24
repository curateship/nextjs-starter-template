import * as React from "react"
import {
  ArrowDownIcon,
  BadgeCheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  HeartIcon,
  ImageIcon,
  Loader2Icon,
  MessageSquareShareIcon,
  RefreshCwIcon,
  ScanSearchIcon,
  StarIcon,
  ThumbsDownIcon,
  Undo2Icon,
  UnlinkIcon,
  UserRoundIcon,
  UserRoundXIcon,
  XIcon,
} from "lucide-react"

import { EmptyRecord, FooterState } from "@/components/crm/record-frame"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { RightPanelCover, useRightCover } from "@/components/shared/notes/page-cover"
import { PickGroup, PickMenuRow, RowButton } from "@/components/shared/notes/pick-rows"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { MatchDetail, ProfileDetail } from "@/lib/api/dating/dashboard"
import { formatClockTime } from "@/lib/format/format-time"
import { CHAT_TREND_WORDS } from "@/lib/dating/chat-trend"
import { asksHowItWent, LEAD_STATUS_WORDS, type LeadListItem } from "@/lib/dating/leads"
import {
  CARD_FLAG_WORDS,
  DATE_OUTCOMES,
  DATE_OUTCOME_WORDS,
  DATING_APP_WORDS,
  MATCHED_SOURCES,
  MESSAGE_STATUS_WORDS,
  WALK_WORDS,
  type DateOutcome,
  type DatingApp,
} from "@/lib/dating/options"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { DateBriefCard, FactTags, OutcomeButtons, type DeletedFact } from "./chat-cards"
import { KeyMark } from "./key-mark"
import { LeadAvatar } from "./lead-avatar"
import { StatusPill } from "./lead-status"
import { hasNoDraftReason, NoDraftReason, type NoDraftActions } from "./no-draft-reason"
import { appNames } from "./phone-apps"
import { DatingPicture } from "./picture"
import type { OpenPicture } from "./picture-dialog"
import { ReplyBox, type ReplyActions, type ReplyBoxHandle } from "./reply-box"
import { SAMPLE_LINE, dateTimeWords, dayWords, nameAndAge, onDayWords, swipeWords, whenWords } from "./words"

export type LeadActions = ReplyActions & NoDraftActions & {
  swipe: (decision: "like" | "pass") => void
  /** Like on a Second Look card, which the AI passed: the phone likes them on Facebook's Second Look. */
  likeFromSecondLook: () => void
  readCardAgain: () => void
  refresh: () => void
  /** Resolves true when the unmatch was put on the phone's list. */
  unmatch: () => Promise<boolean>
  /** Moved to text, or its Undo. */
  movedToText: (moved: boolean) => void
  notOver: () => void
  /** In the chat the fact is from, which for a person on two apps may be the one not showing. */
  saveFact: (matchId: string, factId: string | null, text: string) => Promise<boolean>
  deleteFact: (matchId: string, factId: string) => Promise<boolean>
  /** Undo on a deleted fact. */
  restoreFact: (matchId: string, factId: string) => Promise<boolean>
  planDate: () => void
  /** How the date went, or a changed answer. */
  outcome: (outcome: DateOutcome) => void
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
 * - **A person on two apps** (task "features/09-one-dashboard-for-all-apps",
 *   part 15) has a small switch over the chat when both apps have one. The
 *   reply box, the ⋮ and the date act on the chat showing; Like and Pass on
 *   the card not swiped yet, at the foot of the other two tabs.
 * - **The ⋮** is the design's tabbed menu: the lead's facts as grouped rows,
 *   the actions, then Unmatch in red.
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
  chatApp,
  onChatApp,
  automate,
  likeAbove,
  calendarConnected,
  swipeable,
  secondLook,
  busy,
  typeHere = false,
  actions,
}: {
  lead: LeadListItem | null
  loading: boolean
  error: string | null
  /** Try again, on a lead that failed to open. */
  onRetry: () => void
  profile: ProfileDetail | null
  match: MatchDetail | null
  /** Whose chat shows, for a person with a chat on two apps. */
  chatApp: DatingApp | null
  onChatApp: (app: DatingApp) => void
  /** Whether the AI sends by itself on the chat's app. */
  automate: boolean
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
  actions: LeadActions
}) {
  const [tab, setTab] = React.useState<LeadTab>("chat")
  const cover = useRightCover()
  const replyBox = React.useRef<ReplyBoxHandle | null>(null)
  // What was deleted from "What they told you" since this lead was opened, for Undo. Kept here, since the tags go with their tab.
  const [gone, setGone] = React.useState<{ leadId: string | undefined; facts: DeletedFact[] }>({ leadId: lead?.id, facts: [] })
  if (gone.leadId !== lead?.id) setGone({ leadId: lead?.id, facts: [] })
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
  const chats = lead.halves.filter((half) => half.matchId)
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
                {LEAD_STATUS_WORDS[lead.status]}, {appNames(lead.apps)}
              </span>
              <span className="hidden @xs/lead:inline">
                {appNames(lead.apps)}, {line}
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
              <TooltipContent>{lead.starred ? "Take the star off" : "Star this lead. Filter can show only the starred ones."}</TooltipContent>
            </Tooltip>
            <LeadMenu lead={lead} profile={profile} match={match} busy={busy} actions={actions} />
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
          {shownTab === "chat" && chatApp && chats.length > 1 ? (
            <div className="flex shrink-0 justify-center border-b px-4 py-2">
              <Tabs value={chatApp} onValueChange={(next) => onChatApp(next as DatingApp)}>
                <TabsList aria-label="Which chat">
                  {chats.map((half) => (
                    <TabsTrigger key={half.app} value={half.app}>
                      {DATING_APP_WORDS[half.app].name}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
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
                    deleted={gone.facts}
                    onDeleteFact={async (fact) => {
                      const ok = await actions.deleteFact(fact.matchId, fact.id)
                      // Another lead may be open by now, whose own list this is not.
                      if (ok) setGone((now) => (now.leadId === lead.id ? { ...now, facts: [...now.facts, fact] } : now))
                      return ok
                    }}
                    onRestoreFact={async (fact) => {
                      const ok = await actions.restoreFact(fact.matchId, fact.id)
                      if (ok) setGone((now) => ({ ...now, facts: now.facts.filter((item) => item.id !== fact.id) }))
                      return ok
                    }}
                  />
                </>
              ) : shownTab === "ai" ? (
                <AiAnalyzed profile={profile} match={match} likeAbove={likeAbove} busy={busy} actions={actions} />
              ) : match ? (
                <Chat key={match.id} match={match} busy={busy} actions={actions} onPutBack={(words) => replyBox.current?.putIn(words)} />
              ) : null}
            </div>
          </ScrollArea>
          {match ? (
            // Hidden rather than gone on the other tabs, so words typed but not sent are still there back on Chat.
            <div className={shownTab === "chat" ? undefined : "hidden"}>
              {hasNoDraftReason(match) && !match.unmatchedAt ? (
                <div className="grid gap-3 border-t p-3">
                  <NoDraftReason key={match.id} match={match} busy={busy} actions={actions} />
                </div>
              ) : null}
              <ReplyBox ref={replyBox} key={match.id} match={match} automate={automate} busy={busy} typeHere={typeHere} actions={actions} />
            </div>
          ) : null}
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-t p-3.75">
              <FooterState>
                <span className="text-muted-foreground">
                  {lead.sample
                    ? SAMPLE_LINE
                    : !swipeable
                      ? `Passed by the AI${lead.halves.length && profile ? ` on ${DATING_APP_WORDS[profile.app].name}` : ""}, score ${profile?.score ?? "-"}`
                      : lead.halves.length && profile
                        ? `Not swiped on ${DATING_APP_WORDS[profile.app].name}`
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

/**
 * The lead's ⋮, the design's tabbed menu (20.4rem): the lead's facts as
 * grouped rows, then the actions, then Unmatch in red at its foot after the
 * shared confirm. It took the place of the "…" dropdown.
 */
function LeadMenu({
  lead,
  profile,
  match,
  busy,
  actions,
}: {
  lead: LeadListItem
  profile: ProfileDetail | null
  match: MatchDetail | null
  busy: string | null
  actions: LeadActions
}) {
  const [open, setOpen] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const live = Boolean(match && !match.unmatchedAt)
  const outcome = match?.dateOutcome ?? null
  const chatAppName = match ? DATING_APP_WORDS[match.app].name : ""
  const run = (work: () => void) => {
    setOpen(false)
    work()
  }
  return (
    <>
      <TabbedMenu
        label="Lead menu"
        align="end"
        width="20.4rem"
        hideLoneTab
        open={open}
        onOpenChange={setOpen}
        tabs={[
          {
            value: "general",
            label: "General",
            content: (
              <div className="grid gap-3 p-3">
                <PickGroup title="Lead">
                  <RowButton label={lead.apps.length > 1 ? "Apps" : "App"} value={appNames(lead.apps)} disabled open={false} />
                  <RowButton label="Status" value={LEAD_STATUS_WORDS[lead.status]} disabled open={false} />
                  <RowButton
                    label="Score"
                    value={lead.score === null ? "Not scored" : `${lead.score} out of 100`}
                    empty={lead.score === null}
                    disabled
                    open={false}
                  />
                  <RowButton
                    label="Swiped by"
                    value={lead.swipedBy === "ai" ? "The AI" : lead.swipedBy === "member" ? "You" : "Nobody yet"}
                    empty={!lead.swipedBy}
                    disabled
                    open={false}
                  />
                  {profile ? <RowButton label="Card read" value={whenWords(profile.readAt)} disabled open={false} /> : null}
                  <RowButton label="Last change" value={whenWords(lead.changedAt)} disabled open={false} />
                  {lead.laterUntil ? <RowButton label="Put off until" value={dateTimeWords(lead.laterUntil)} disabled open={false} /> : null}
                  {match && (outcome || asksHowItWent(match)) ? (
                    <PickMenuRow
                      label="The date"
                      value={outcome ? DATE_OUTCOME_WORDS[outcome] : "How did it go?"}
                      empty={!outcome}
                      options={DATE_OUTCOMES.map((value) => ({ value, label: DATE_OUTCOME_WORDS[value] }))}
                      selected={outcome ?? ""}
                      onPick={(value) => run(() => actions.outcome(value as DateOutcome))}
                    />
                  ) : null}
                </PickGroup>
                <div className="grid">
                  {lead.canPutOff || lead.laterUntil ? (
                    <>
                      <MenuFooterButton icon={<ClockIcon />} onClick={() => run(() => actions.later(!lead.laterUntil))}>
                        {lead.laterUntil ? "Bring back now" : "Later"}
                      </MenuFooterButton>
                      {lead.laterUntil ? null : <MenuLine>Off your list until 7:00 AM tomorrow, or until they write.</MenuLine>}
                    </>
                  ) : null}
                  {profile?.canBeWrongCall ? (
                    <>
                      <MenuFooterButton icon={<ThumbsDownIcon />} onClick={() => run(() => actions.wrongCall(!profile.wrongCall))}>
                        {profile.wrongCall ? "Right after all" : "Wrong call"}
                      </MenuFooterButton>
                      <MenuLine>
                        {profile.wrongCall
                          ? `The AI learns that this ${profile.swipe === "pass" ? "pass" : "like"} was wrong.`
                          : `The AI learns that you would have ${profile.swipe === "pass" ? "liked" : "passed"}. The swipe stays.`}
                      </MenuLine>
                    </>
                  ) : null}
                  {profile && !profile.sample ? (
                    <MenuFooterButton icon={<ScanSearchIcon />} onClick={() => run(actions.readCardAgain)}>
                      {profile.score === null ? "Have the AI read the card" : "Have the AI read the card again"}
                    </MenuFooterButton>
                  ) : null}
                  {match && !match.sample ? (
                    <MenuFooterButton icon={<RefreshCwIcon />} onClick={() => run(actions.refresh)}>
                      Read the chat again from the phone
                    </MenuFooterButton>
                  ) : null}
                  {live && match ? (
                    <>
                      <MenuFooterButton icon={<MessageSquareShareIcon />} onClick={() => run(() => actions.movedToText(!match.movedToTextAt))}>
                        {match.movedToTextAt ? `Back on ${chatAppName}` : "Moved to text"}
                      </MenuFooterButton>
                      {match.movedToTextAt ? null : <MenuLine>The AI stops writing here.</MenuLine>}
                    </>
                  ) : null}
                  {lead.halves.length ? (
                    <MenuFooterButton icon={<UnlinkIcon />} onClick={() => run(actions.separate)}>
                      Separate them
                    </MenuFooterButton>
                  ) : null}
                </div>
              </div>
            ),
            footer: live ? (
              <Button
                type="button"
                variant="ghost"
                className="w-full justify-start gap-2 px-2 font-normal text-destructive hover:text-destructive [&_svg]:size-4"
                onClick={() => run(() => setConfirming(true))}
              >
                <UserRoundXIcon />
                {lead.halves.length ? `Unmatch on ${chatAppName}` : "Unmatch"}
              </Button>
            ) : undefined,
          },
        ]}
      />
      {match ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Unmatch ${match.theirName}?`}
          description={
            match.sample
              ? "This is a sample, so nothing is sent to a phone."
              : `The phone opens your chat with ${match.theirName} and unmatches through ${chatAppName}'s own menu. It cannot undo an unmatch.`
          }
          confirmLabel="Unmatch"
          loading={busy === "unmatch"}
          onConfirm={() => {
            void actions.unmatch().then((ok) => ok && setConfirming(false))
          }}
        />
      ) : null}
    </>
  )
}

/** What a row of the ⋮ does, under the icon's column so it reads as the row's own second line. */
function MenuLine({ children }: { children: React.ReactNode }) {
  return <p className="px-2 pb-1.5 pl-8 text-xs text-muted-foreground">{children}</p>
}

/** Why a chat has no card, and whether one is on its way: the phone reads a match's profile from the chat by itself (part 15 of "features/10"). */
function noCardWords(name: string, match: MatchDetail | null): string {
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
  deleted,
  onDeleteFact,
  onRestoreFact,
}: {
  lead: LeadListItem
  profile: ProfileDetail | null
  match: MatchDetail | null
  busy: string | null
  actions: LeadActions
  deleted: DeletedFact[]
  onDeleteFact: (fact: DeletedFact) => Promise<boolean>
  onRestoreFact: (fact: DeletedFact) => Promise<boolean>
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

      {profile ? <SeenElsewhere name={lead.name} profile={profile} joined={lead.halves.length > 0} busy={busy} onAnswer={actions.answerSame} /> : null}

      {profile ? <FacebookExtras name={lead.name} profile={profile} onOpenPicture={actions.openPicture} /> : null}

      {match ? <FactTags key={`facts:${match.id}`} match={match} deleted={deleted} onSave={actions.saveFact} onDelete={onDeleteFact} onRestore={onRestoreFact} /> : null}

      {profile ? <SwipeLine profile={profile} /> : null}
    </Shrinks>
  )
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
        {`You met ${name} on ${DATING_APP_WORDS[seen.app].name}: ${SEEN_WORDS[seen.outcome]}.`}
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
    profile.source === "weekly" ? `${DATING_APP_WORDS[profile.app].name}'s weekly surprise match.` : "",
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
            {profile?.sample || match?.sample ? "A sample the AI has not read." : profile ? "Not read by the AI yet. It reads new cards on its next pass." : "The AI has only the chat."}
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

/**
 * The chat, as Tyler's mock of 20 Oct 2026 draws it: a line for each day,
 * theirs on the left with the time under it, ours on the right with "You" or
 * "AI" and the time, newest at the bottom.
 */
function Chat({
  match,
  busy,
  actions,
  onPutBack,
}: {
  match: MatchDetail
  busy: string | null
  actions: LeadActions
  /** The words of a message that did not go, back in the reply box. */
  onPutBack: (words: string) => void
}) {
  const section = React.useRef<HTMLElement | null>(null)
  const last = match.messages[match.messages.length - 1]
  const newest = last?.id ?? ""
  const mine = last?.direction === "out" && last.sentBy === "member"
  // The newest message when the member scrolled up from the bottom, or null while they are at it.
  const [leftAt, setLeftAt] = React.useState<string | null>(null)
  const following = React.useRef(true)
  const newestRef = React.useRef(newest)

  const toBottom = React.useCallback(() => {
    const box = scrollerOf(section.current)
    if (box) box.scrollTop = box.scrollHeight
  }, [])

  React.useEffect(() => {
    const box = scrollerOf(section.current)
    if (!box) return
    const onScroll = () => {
      following.current = box.scrollHeight - box.scrollTop - box.clientHeight < AT_BOTTOM_PX
      setLeftAt((now) => (following.current ? null : (now ?? newestRef.current)))
    }
    box.addEventListener("scroll", onScroll, { passive: true })
    return () => box.removeEventListener("scroll", onScroll)
  }, [])

  // The chat opens at its newest message, and follows a new one only from the
  // bottom, so somebody reading older ones is left where they are. The
  // member's own Send always goes down.
  React.useEffect(() => {
    newestRef.current = newest
    if (following.current || mine) toBottom()
  }, [newest, mine, toBottom])

  return (
    <section ref={section} className="grid gap-3" aria-label="Chat">
      {match.messages.length ? null : (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">No messages yet.</p>
          {/* Not on a chat that is gone from the app: there is nothing left to read. */}
          {match.unmatchedAt ? null : (
            <Button type="button" variant="outline" size="sm" disabled={busy === "refresh"} onClick={actions.refresh}>
              {busy === "refresh" ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
              Read the chat again
            </Button>
          )}
        </div>
      )}
      {match.messages.map((message, index) => {
        const ours = message.direction === "out"
        const at = message.sentAt ?? message.createdAt
        const before = match.messages[index - 1]
        const newDay = !before || chatDayWords(before.sentAt ?? before.createdAt) !== chatDayWords(at)
        return (
          <React.Fragment key={message.id}>
          {newDay ? <p className="text-center text-xs text-muted-foreground">{chatDayWords(at)}</p> : null}
          <div className={cn("flex flex-col gap-1", ours ? "items-end" : "items-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line",
                ours ? "bg-foreground text-background" : "bg-muted",
                ours && message.status !== "sent" && "opacity-70"
              )}
            >
              {message.kind === "text" ? (
                message.text
              ) : (
                // A photo, voice note and the like: Date keeps that one came, not what it was.
                <span className="flex items-center gap-1.5 italic">
                  <ImageIcon className="size-3.5 shrink-0" aria-hidden />
                  {message.text}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              <span>
                {ours ? `${message.sentBy === "ai" ? "AI" : "You"} · ` : ""}
                {formatClockTime(at)}
              </span>
              {ours && message.status !== "sent" ? (
                <span className={cn(message.status === "failed" && "text-destructive")}>
                  · {MESSAGE_STATUS_WORDS[message.status]}
                  {message.error ? `. ${message.error}` : ""}
                </span>
              ) : null}
            </div>
            {/* Never on one that may have gone: sending it again would write to them twice. */}
            {ours && message.status === "failed" && message.kind === "text" && !match.unmatchedAt ? (
              <Button type="button" variant="ghost" size="xs" onClick={() => onPutBack(message.text)}>
                <Undo2Icon /> Put it back in the box
              </Button>
            ) : null}
          </div>
          </React.Fragment>
        )
      })}
      {match.unmatchedAt ? (
        <p className="text-center text-sm text-muted-foreground">
          {match.unmatchedBy === "them"
            ? `${match.theirName} unmatched you: ${DATING_APP_WORDS[match.app].name} showed them gone by ${whenWords(match.unmatchedAt)}.`
            : `You unmatched ${match.theirName} ${whenWords(match.unmatchedAt)}.`}
        </p>
      ) : null}
      {asksHowItWent(match) ? (
        <div className="grid justify-items-center gap-2 rounded-md border bg-background px-3 py-3">
          <p className="text-sm font-medium">How did your date go?</p>
          <OutcomeButtons busy={busy} onOutcome={actions.outcome} />
        </div>
      ) : null}
      {match.endedAt && !match.unmatchedAt ? (
        <Notice
          words={`The AI read this chat as over ${whenWords(match.endedAt)}${match.endedLine ? `, from "${match.endedLine}"` : ""}. It writes nothing here. Unmatching stays yours.`}
          action={{ label: "Not over", busy: busy === "not-over", onClick: actions.notOver }}
        />
      ) : null}
      {match.movedToTextAt && !match.unmatchedAt ? (
        <Notice
          words={`Moved to text ${whenWords(match.movedToTextAt)}. The AI writes nothing here, and the chat stays.`}
          action={{ label: "Undo", busy: busy === "moved", onClick: () => actions.movedToText(false) }}
        />
      ) : null}
      {match.pending.length ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" />
          On the phone: {match.pending.map((kind) => WALK_WORDS[kind].toLowerCase()).join(", then ")}.
        </p>
      ) : null}
      {leftAt !== null && leftAt !== newest ? (
        // No height of its own, so the chat does not move as it comes and goes.
        <div className="sticky bottom-2 z-10 -mt-3 flex h-0 items-end justify-center">
          <Button type="button" variant="outline" size="sm" className="bg-background shadow-sm dark:bg-background" onClick={toBottom}>
            <ArrowDownIcon /> New message
          </Button>
        </div>
      ) : null}
    </section>
  )
}

/** This close to the end counts as the bottom of the chat. */
const AT_BOTTOM_PX = 24

/** The box a part of the panel scrolls in. */
function scrollerOf(part: HTMLElement | null): HTMLElement | null {
  return part?.closest<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null
}

/** "Sat, 18 Oct", the day a message came, in the reader's own time zone, with the year when it is not this one. */
function chatDayWords(value: Date): string {
  const at = new Date(value)
  return `${at.toLocaleDateString("en-GB", { weekday: "short" })}, ${dayWords(at)}`
}

/** A line in the chat about its state, with the one button that changes it. */
function Notice({ words, action }: { words: string; action: { label: string; busy: boolean; onClick: () => void } }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 rounded-md border bg-background px-3 py-2 text-center text-sm text-muted-foreground">
      <span>{words}</span>
      <Button type="button" variant="outline" size="sm" disabled={action.busy} onClick={action.onClick}>
        {action.busy ? <Loader2Icon className="animate-spin" /> : null}
        {action.label}
      </Button>
    </div>
  )
}
