import * as React from "react"
import { BanIcon, ClockIcon, EraserIcon, ExternalLinkIcon, MessageSquareShareIcon, RefreshCwIcon, ScanSearchIcon, ThumbsDownIcon, UnlinkIcon, UserRoundXIcon } from "lucide-react"

import { PickGroup, PickMenuRow, RowButton } from "@/components/shared/notes/pick-rows"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import type { MatchDetail, ProfileDetail } from "@/lib/api/dating/dashboard"
import { chatLink, OPENS_ON_COMPUTER } from "@/lib/dating/chat-address"
import { asksHowItWent, LEAD_STATUS_WORDS, leadApps, type LeadListItem } from "@/lib/dating/leads"
import { appName, DATE_OUTCOME_WORDS, DATE_OUTCOMES, isChatApp, type ChatApp, type DateOutcome } from "@/lib/dating/options"
import { ZONE_CHOICES, ZONE_FROM_WORDS, zoneCity } from "@/lib/dating/their-zone"

import { datingChatOf, type ChatView } from "./lead-chat"
import type { LeadActions } from "./lead-panel"
import { appNames } from "./phone-apps"
import { dateTimeWords, whenWords } from "./words"

/** The clock where they are, "Toronto, 9:41 PM". */
function clockThere(zone: string): string {
  return `${zoneCity(zone)}, ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone })}`
}

/** In the time zone row, the pick that lets Date work it out again. */
const WORKED_OUT = "auto"

type Confirming = "unmatch" | "forget" | ChatApp

/**
 * The lead's ⋮, the design's tabbed menu (20.4rem): the lead's facts as
 * grouped rows, then the actions, then what can't be undone in red at its
 * foot, each after the shared confirm: Unmatch, Block in a chat app (part 17
 * of "features/12") and Forget this person (part 61).
 */
export function LeadMenu({
  lead,
  profile,
  match,
  chat,
  busy,
  actions,
}: {
  lead: LeadListItem
  profile: ProfileDetail | null
  match: MatchDetail | null
  /** The chat showing, which Open in WhatsApp opens. */
  chat: ChatView | undefined
  busy: string | null
  actions: LeadActions
}) {
  const [open, setOpen] = React.useState(false)
  const [confirming, setConfirming] = React.useState<Confirming | null>(null)
  const own = match ? datingChatOf(match) : undefined
  const live = Boolean(own?.open)
  const outcome = match?.dateOutcome ?? null
  const datingName = own ? appName(own.app) : ""
  const apps = leadApps(lead)
  const toBlock = match?.chats.flatMap((each) => (isChatApp(each.app) && each.id !== null && !each.blocked && !each.unreachable ? [each.app] : [])) ?? []
  const openHere = chat && isChatApp(chat.app) && chat.open && OPENS_ON_COMPUTER.includes(chat.app) ? { name: appName(chat.app), href: chatLink(chat.app, chat.address) } : null
  // A chat that ended, or never moved, can go on in a chat app. One they are blocked in stays shut, and so does a lead with no spark.
  const canMove = Boolean(match && outcome !== "no_spark" && !match.chats.some((each) => each.blocked))
  const run = (work: () => void) => {
    setOpen(false)
    work()
  }
  const name = match?.theirName ?? lead.name
  const zones = match && !ZONE_CHOICES.includes(match.zone.zone) ? [match.zone.zone, ...ZONE_CHOICES] : ZONE_CHOICES
  const closed = () => setConfirming(null)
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
                <PickGroup title="Lead" after={match ? <p className="px-0.5 text-xs text-muted-foreground">Their time: {lowerFirst(ZONE_FROM_WORDS[match.zone.from])}. Nothing goes out by itself from 10:00 PM to 8:00 AM there.</p> : undefined}>
                  <RowButton label={apps.length > 1 ? "Apps" : "App"} value={appNames(apps)} disabled open={false} />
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
                  {match ? (
                    <PickMenuRow
                      label="Their time"
                      value={clockThere(match.zone.zone)}
                      options={[...(match.zone.from === "picked" ? [{ value: WORKED_OUT, label: "Let Date work it out" }] : []), ...zones.map((zone) => ({ value: zone, label: zoneCity(zone) }))]}
                      selected={match.zone.zone}
                      onPick={(zone) => actions.pickZone(zone === WORKED_OUT ? "" : zone)}
                    />
                  ) : null}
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
                  {canMove ? (
                    <MenuFooterButton icon={<MessageSquareShareIcon />} onClick={() => run(actions.moveTo)}>
                      Move to
                    </MenuFooterButton>
                  ) : null}
                  {openHere ? (
                    <Button type="button" variant="ghost" className="w-full justify-start gap-2 px-2 font-normal [&_svg]:size-4" asChild>
                      <a href={openHere.href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
                        <ExternalLinkIcon />
                        Open in {openHere.name}
                      </a>
                    </Button>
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
                  {match && !match.sample && chat?.open ? (
                    <MenuFooterButton icon={<RefreshCwIcon />} onClick={() => run(actions.refresh)}>
                      Read the chat again from the phone
                    </MenuFooterButton>
                  ) : null}
                  {lead.halves.length ? (
                    <MenuFooterButton icon={<UnlinkIcon />} onClick={() => run(actions.separate)}>
                      Separate them
                    </MenuFooterButton>
                  ) : null}
                </div>
              </div>
            ),
            footer: (
              <div className="grid">
                {live ? (
                  <RedButton icon={<UserRoundXIcon />} onClick={() => run(() => setConfirming("unmatch"))}>
                    {apps.length > 1 ? `Unmatch on ${datingName}` : "Unmatch"}
                  </RedButton>
                ) : null}
                {toBlock.map((app) => (
                  <RedButton key={app} icon={<BanIcon />} onClick={() => run(() => setConfirming(app))}>
                    Block on {appName(app)}
                  </RedButton>
                ))}
                <RedButton icon={<EraserIcon />} onClick={() => run(() => setConfirming("forget"))}>
                  Forget this person
                </RedButton>
              </div>
            ),
          },
        ]}
      />
      <ConfirmDialog
        open={confirming === "unmatch"}
        onOpenChange={(next) => !next && closed()}
        title={`Unmatch ${name}?`}
        description={
          lead.sample ? "This is a sample, so nothing is sent to a phone." : `The phone opens your chat with ${name} and unmatches through ${datingName}'s own menu. It cannot undo an unmatch.`
        }
        confirmLabel="Unmatch"
        loading={busy === "unmatch"}
        onConfirm={() => void actions.unmatch().then((ok) => ok && closed())}
      />
      {toBlock.map((app) => (
        <BlockDialog key={app} name={name} app={app} sample={lead.sample} open={confirming === app} loading={busy === "block"} onClose={closed} onBlock={() => actions.block(app)} />
      ))}
      <ConfirmDialog
        open={confirming === "forget"}
        onOpenChange={(next) => !next && closed()}
        title={`Forget ${name}?`}
        description={`Date deletes everything it has about ${name}: photos, number, every chat kept here, facts, jokes, a date you set and its calendar event, and the contact Date saved on the phone. It does not unmatch or block them, and the chats on the phone stay. This can't be undone.`}
        confirmLabel="Forget this person"
        loading={busy === "forget"}
        onConfirm={() => void actions.forget().then((ok) => ok && closed())}
      />
    </>
  )
}

/** Block on WhatsApp, from the lead's ⋮ and beside a scam flag. */
export function BlockDialog({ name, app, sample, open, loading, onClose, onBlock }: { name: string; app: ChatApp; sample: boolean; open: boolean; loading: boolean; onClose: () => void; onBlock: () => Promise<boolean> }) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={`Block ${name} on ${appName(app)}?`}
      description={
        sample
          ? "This is a sample, so nothing is sent to a phone."
          : `The phone blocks them on ${appName(app)} and the lead becomes Over. The AI stops writing to them now, and what waits to be sent there is not sent. Date can't unblock them: that is in ${appName(app)}'s own settings on the phone.`
      }
      confirmLabel={`Block on ${appName(app)}`}
      loading={loading}
      onConfirm={() => void onBlock().then((ok) => ok && onClose())}
    />
  )
}

function RedButton({ icon, onClick, children }: { icon: React.ReactNode; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" variant="ghost" className="w-full justify-start gap-2 px-2 font-normal text-destructive hover:text-destructive [&_svg]:size-4" onClick={onClick}>
      {icon}
      {children}
    </Button>
  )
}

/** What a row of the ⋮ does, under the icon's column so it reads as the row's own second line. */
function MenuLine({ children }: { children: React.ReactNode }) {
  return <p className="px-2 pb-1.5 pl-8 text-xs text-muted-foreground">{children}</p>
}

const lowerFirst = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)
