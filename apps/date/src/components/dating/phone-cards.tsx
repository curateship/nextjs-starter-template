import * as React from "react"
import { ActivityIcon, BatteryMediumIcon, CircleAlertIcon, CoffeeIcon, GaugeIcon, GraduationCapIcon, HeartIcon, HistoryIcon, MapPinIcon, MessageSquareIcon, OctagonPauseIcon, PlugIcon, SmartphoneIcon, SparklesIcon, ToggleRightIcon, WalletIcon } from "lucide-react"

import { EmptyRow } from "@/components/shared/feed-card"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyLong, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import type { PhoneActionView, PhoneScreenData, PhoneView, PhoneWalkView, StopView } from "@/lib/api/dating/phone"
import { ACTION_STATUS_WORDS, ACTION_WORDS, appName, FACEBOOK_PACE, isChatApp, WALK_WORDS, type AnyApp, type DatingApp, type WalkKind } from "@/lib/dating/options"
import { swipeWindowWords } from "@/lib/dating/settings"
import { formatClockTime, formatDuration } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { slowerWords, type AppOnDashboard } from "./phone-apps"
import { DatingPicture } from "./picture"
import { useDating } from "./use-dating"
import { dollars, lastedWords, lastWeekWords, phoneReadWords, whenSaid, whenWords } from "./words"

/** The open phone's cards, from its facts to what it did. */

/** Every switch over a phone says the same two things, so which of them is off can be told (part 55 of "Polish/01"). */
export const controlWords = (on: boolean) => (on ? "Date is in control" : "Date is not in control")

const CONTROL_TIP = "Not in control, the phone is handed nothing, everything waiting for it is cancelled and swiping stops. Back in control, nothing restarts by itself."

export const CONTROL_CHOICES = [true, false].map((on) => ({ value: on ? "on" : "off", label: controlWords(on) }))

/** The version line each dating app on the phone gets. Hinge has none: Date does not run it yet. A chat app's is on its own list. */
const VERSION_ROWS: Partial<Record<AnyApp, { label: string; version: (phone: PhoneView) => string; inFront: (phone: PhoneView) => boolean }>> = {
  tinder: { label: "Tinder", version: (phone) => phone.tinderVersion, inFront: (phone) => phone.tinderInFront },
  facebook: { label: "Facebook", version: (phone) => phone.facebookVersion, inFront: (phone) => phone.facebookInFront },
}

/** Whether the phone is here, for its list and its header. */
export function whereWords(phone: PhoneView): string {
  if (!phone.paired) return "Not paired"
  if (phone.here) return "Here"
  return phone.lastSeenAt ? `Away since ${whenSaid(phone.lastSeenAt)}` : "Not heard from yet"
}

/** Details: the phone itself, each app on it, and both switches. */
export function PhoneDetails({ phone, apps, chatApps, walks, paused, onControl }: { phone: PhoneView; apps: AppOnDashboard[]; chatApps: DatingDashboard["chatApps"]; walks: PhoneScreenData["walks"] | null; /** Pause everything is on. */ paused: boolean; onControl: (on: boolean) => void }) {
  const { busy } = useDating()
  const slower = phone.paired ? slowerWords(phone, chatApps) : null
  const facebook = apps.find((app) => app.app === "facebook")
  const fact = (icon: React.ReactNode, label: string, value: string) => <PropertyFact key={label} icon={icon} label={label} value={value || "-"} tone={value ? "plain" : "empty"} />
  const version = (app: AnyApp) => {
    const none = phone.lastSeenAt ? "Not installed" : ""
    if (isChatApp(app)) return fact(<SmartphoneIcon />, app === "text" ? "Texting app" : appName(app), phone.chatAppVersions[app] || none)
    const row = VERSION_ROWS[app]
    if (!row) return null
    const number = row.version(phone)
    return fact(<SmartphoneIcon />, row.label, number ? `${number}${row.inFront(phone) ? ", in front now" : ""}` : none)
  }
  return (
    <>
      <PropertyRows>
        <PropertyFact icon={<PlugIcon />} label="Phone" value={whereWords(phone)} tip="It dials out to Date. Nothing on the phone is reachable from outside." />
        {phone.paired ? (
          <PropertyMenuRow
            icon={<ToggleRightIcon />}
            label="On the dashboard"
            tip={CONTROL_TIP}
            value={controlWords(phone.inControl)}
            options={CONTROL_CHOICES}
            selected={phone.inControl ? "on" : "off"}
            busy={busy === "control"}
            onPick={(next) => onControl(next === "on")}
          />
        ) : null}
        <PropertyFact icon={<ToggleRightIcon />} label="On the phone itself" value={controlWords(phone.phoneSwitchOn)} tip="The switch in the Date app on the phone. Only the phone can change it." />
        {fact(<SmartphoneIcon />, "Model", [phone.model, phone.androidVersion ? `Android ${phone.androidVersion}` : ""].filter(Boolean).join(", "))}
        {fact(<BatteryMediumIcon />, "Battery", phone.batteryPercent === null ? "" : `${phone.batteryPercent}%`)}
        {[...apps, ...chatApps].map((app) => version(app.app))}
        {fact(<SmartphoneIcon />, "Date app", phone.appVersion)}
        <PropertyFact icon={<PlugIcon />} label="Paired" value={phone.pairedAt ? <PropertyDate value={phone.pairedAt} time /> : "-"} tone={phone.pairedAt ? "plain" : "empty"} />
        {facebook ? <BreakLine app={facebook} walks={walks?.facebook ?? []} paused={paused || facebook.paused} /> : null}
      </PropertyRows>
      {/* A warning, so it is never behind an "i". */}
      {slower ? <p className="text-sm text-muted-foreground">{slower}</p> : null}
    </>
  )
}

/**
 * Facebook Dating's own break, which Pause turns on and Resume turns off
 * (Tyler, 22 Oct 2026: "Yes, both ways"). A set that failed says so, because
 * then the profile may still be hidden, or still showing. Pause everything
 * is a pause like any other here.
 */
function BreakLine({ app, walks, paused }: { app: AppOnDashboard; walks: PhoneWalkView[]; paused: boolean }) {
  const last = walks.find((walk) => walk.kind === "set-break")
  const { on, at } = app.appBreak
  const state = on === null ? "Not read by the phone yet" : on ? "On, so nobody sees your profile" : "Off, so your profile shows"
  return (
    <PropertyLong icon={<CoffeeIcon />} label="Facebook's break" tip="Pausing Facebook Dating here turns its break on, and Resume turns it off.">
      <span>
        {state}
        {at ? `, ${whenSaid(at)}` : ""}
      </span>
      {last && (last.status === "waiting" || last.status === "running") ? (
        <span className="text-muted-foreground">The phone is turning it {paused ? "on" : "off"}.</span>
      ) : on !== paused && (paused || on !== null) ? (
        // Pause asks for the break on and Resume for it off; anything else means the phone did not get there.
        <span className="text-destructive">
          It should be {paused ? "on" : "off"}, but the phone {last?.status === "failed" ? `could not set it: ${last.error}` : "was not able to set it"}.{" "}
          {paused ? "Resume and Pause again once the phone runs, to try once more." : "Pause and Resume again once the phone runs, to try once more."}
        </span>
      ) : null}
    </PropertyLong>
  )
}

/** "Swiping starts at 7:13 PM", or tomorrow at it, in the reader's own time zone. */
function startWords(at: Date | string): string {
  const starts = new Date(at)
  return `Swiping starts ${starts.toDateString() === new Date().toDateString() ? "" : "tomorrow "}at ${formatClockTime(starts)}.`
}

function discoveryWords({ discovery, app: which }: AppOnDashboard, filters: DatingDashboard["filters"]): string {
  const app = appName(which)
  const wanted = `${filters.maxDistanceKm} km, ages ${filters.ageMin} to ${filters.ageMax}`
  if (discovery.state === "setting") return `Setting ${app} to ${wanted}.`
  if (discovery.state === "owed") return `${app} is set to ${wanted} once the phone is free.`
  if (discovery.state === "set") return `${discovery.distance}, ages ${discovery.ageMin} to ${discovery.ageMax}${discovery.at ? `, set ${whenSaid(discovery.at)}` : ""}`
  if (discovery.state === "failed") return `Setting ${app}'s distance and ages failed${discovery.at ? ` ${whenSaid(discovery.at)}` : ""}: ${discovery.error} Change a setting or click Resume to try again.`
  return `Not set on ${app} yet. The phone sets ${wanted} once it is paired.`
}

/** One app's Swiping, its state beside the title. */
export function SwipingCard({ app, named, onFillIn }: { app: AppOnDashboard; /** With two apps on the phone each card says whose it is. */ named: boolean; /** Opens You in the left ⋮, where Looking for is. */ onFillIn: () => void }) {
  const { data } = useDating()
  return (
    <PanelCard
      icon={<HeartIcon />}
      storageId={`date-phone-swiping-${app.app}`}
      title={named ? `Swiping on ${appName(app.app)}` : "Swiping"}
      meta={app.running ? (app.hold ? (app.hold.why === "leads" ? "waiting" : "on a break") : "running") : "stopped"}
      tip={
        app.app === "facebook"
          ? `Facebook Dating's pace: at most ${FACEBOOK_PACE.swipesPerDay} swipes a day and ${FACEBOOK_PACE.swipesPerHour} an hour, ${FACEBOOK_PACE.gapMs.min / 1000} to ${FACEBOOK_PACE.gapMs.max / 1000} seconds apart, because a ban there loses your whole Facebook account.`
          : undefined
      }
    >
      <SwipingDetails data={data} app={app} onFillIn={onFillIn} />
    </PanelCard>
  )
}

/**
 * One app's Swiping: whether the loop runs and why it stopped, this hour's
 * swipes and messages against their limits, what the app's own distance and
 * ages were set to, and what the phone is doing there. The rules themselves
 * live in the left ⋮.
 */
export function SwipingDetails({ data, app, onFillIn }: { data: DatingDashboard; app: AppOnDashboard; onFillIn: () => void }) {
  const { rules, hour, walks } = app
  const current = walks.current
  const lastFailed = walks.recent.find((walk) => walk.status === "failed")
  const count = (icon: React.ReactNode, label: string, now: number, limit: number) => <PropertyFact icon={icon} label={label} value={`${now} of ${limit}`} />
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 text-sm">
      <p className="text-muted-foreground">
        {app.running
          ? `Running since ${whenSaid(app.runningSince)}${app.startedBy === "schedule" ? ", started by the schedule" : ""}. The AI swipes and drafts with the phone in your pocket until ${
              app.startedBy === "schedule" && rules.windows.length ? `its hours end (${swipeWindowWords(rules.windows)}), Stop or a limit` : "Stop or a limit"
            }.`
          : app.stopWhy
            ? `Stopped${app.stopWhyAt ? ` ${whenSaid(app.stopWhyAt)}` : ""}: ${app.stopWhy}${app.swipesAgain ? " Swiping starts again by itself once the likes are back. Stop swiping calls that off." : ""}`
            : "Start swiping, at the top of the list of leads, lets the AI read cards and like or pass them, at a person's pace, until Stop or a limit."}
      </p>
      {app.hold ? (
        <p>
          {app.hold.why === "break"
            ? `On a break until ${formatClockTime(app.hold.until)}.`
            : `Waiting: ${app.hold.leads} ${plural(app.hold.leads, "lead needs", "leads need")} you. Swiping goes on at ${app.hold.goesOnAt}.`}
        </p>
      ) : null}
      {app.startsAt ? <p>{startWords(app.startsAt)}</p> : null}
      {!app.running && !data.filledIn.lookingFor ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-destructive">{rules.windows.length ? "The schedule can't start swiping" : "Swiping can't start"} while Looking for is empty.</p>
          <Button type="button" variant="outline" size="sm" onClick={onFillIn}>
            Fill it in
          </Button>
        </div>
      ) : null}
      <PropertyRows>
        {count(<HeartIcon />, "Swipes today", hour.swipesToday, rules.swipesPerDay)}
        {rules.likesPerDay === null ? null : count(<HeartIcon />, "Likes today", hour.likesToday, rules.likesPerDay)}
        {count(<GaugeIcon />, "Swipes this hour", hour.swipes, rules.swipesPerHour)}
        {count(<MessageSquareIcon />, "Messages this hour", hour.messages, rules.messagesPerHour)}
        <PropertyLong icon={<MapPinIcon />} label="Distance, ages">
          {discoveryWords(app, data.filters)}
        </PropertyLong>
        {current || walks.waiting ? (
          <PropertyLong icon={<ActivityIcon />} label="Doing">
            <span>
              {phoneReadWords({ running: Boolean(current) })}
              {current ? `: ${WALK_WORDS[current.kind].toLowerCase()}${walks.waiting ? `, then ${walks.waiting} more` : ""}` : `: ${walks.waiting} ${plural(walks.waiting, "job")}`}
            </span>
          </PropertyLong>
        ) : null}
        {lastFailed && !current ? (
          <PropertyLong icon={<CircleAlertIcon />} label="Last problem">
            {`${WALK_WORDS[lastFailed.kind]} failed, ${whenSaid(lastFailed.finishedAt)}. ${lastFailed.error}`}
          </PropertyLong>
        ) : null}
      </PropertyRows>
    </div>
  )
}

/**
 * What stopped one app's swiping in the last seven days, newest first, with
 * how long each stop lasted (part 33 of "features/10"). One still open is
 * listed however old it is.
 */
export function StopsCard({ app, named, stops }: { app: DatingApp; named: boolean; stops: StopView[] }) {
  return (
    <PanelCard icon={<OctagonPauseIcon />} storageId={`date-phone-stops-${app}`} title={named ? `Stops in the last 7 days on ${appName(app)}` : "Stops in the last 7 days"} meta={stops.length}>
      {stops.length ? (
        <ul className="grid divide-y rounded-lg border text-sm">
          {stops.map((stop) => (
            <li key={stop.id} className="grid gap-0.5 px-3 py-2">
              <span>{stop.why}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {lastWeekWords(stop.at)}, {lastedWords(stop.at, stop.startedAt)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing stopped swiping in the last 7 days.</p>
      )}
    </PanelCard>
  )
}

/** What the AI cost this month against the one cap, and how many of the member's swipes it learns from. Both count every app. */
export function AiCard() {
  const { data } = useDating()
  return (
    <PanelCard icon={<SparklesIcon />} storageId="date-phone-ai" title="AI">
      <AiDetails data={data} />
    </PanelCard>
  )
}

export function AiDetails({ data }: { data: DatingDashboard }) {
  return (
    <PropertyRows>
      <PropertyFact icon={<WalletIcon />} label="Spent this month" value={`${dollars(data.spend.dollars)} of $${data.spend.capDollars}`} tip={data.apps.length > 1 ? "On every app together, against the one cap." : undefined} />
      <PropertyFact
        icon={<GraduationCapIcon />}
        label="Learning from"
        value={data.learningFrom ? `${data.learningFrom} of your swipes` : "None of your swipes yet"}
        tone={data.learningFrom ? "plain" : "empty"}
        tip={
          data.learningFrom
            ? "The cards where you liked or passed against the AI's score, or clicked Wrong call."
            : "Like or pass a card against the AI's score and it is shown as an example next time."
        }
      />
    </PropertyRows>
  )
}

/** One phone's jobs newest first, then each plain step. */
export function PhoneLog({ apps, actions, walks }: { /** Every app on the phone. */ apps: AnyApp[]; actions: PhoneActionView[]; walks: PhoneScreenData["walks"] }) {
  const { openPicture } = useDating()
  const all = apps
    .flatMap((app) => (walks[app] ?? []).map((walk) => ({ ...walk, app })))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  return (
    <PanelCard
      icon={<HistoryIcon />}
      storageId="date-phone-log"
      title="What the phone did"
      meta={all.length}
      tip="Jobs newest first, then each single step. One that failed always shows, and a failed step keeps a picture of where it stopped."
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 text-sm">
        {all.length ? (
          <NewestFive items={all} noun="jobs">
            {(walk) => (
              <li key={walk.id} className="grid gap-0.5 px-3 py-2">
                <span className="font-medium">{WALK_WORDS[walk.kind as WalkKind] ?? walk.kind}</span>
                <span className={cn("text-xs", walk.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                  {[...(apps.length > 1 ? [appName(walk.app)] : []), ACTION_STATUS_WORDS[walk.status], `asked by ${walk.askedBy === "ai" ? "the AI" : "you"}`, whenWords(walk.createdAt)].join(", ")}
                </span>
                {walk.error ? <span className="text-xs text-muted-foreground">{walk.error}</span> : null}
              </li>
            )}
          </NewestFive>
        ) : (
          <EmptyRow>No jobs yet.</EmptyRow>
        )}
        {actions.length ? (
          <NewestFive items={actions} noun="steps">
            {(action) => (
              <li key={action.id} className="flex items-start gap-3 px-3 py-2">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="font-medium">{ACTION_WORDS[action.kind]}</span>
                  <span className={cn("text-xs", action.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                    {[
                      ACTION_STATUS_WORDS[action.status],
                      whenWords(action.createdAt),
                      ...(action.startedAt && action.finishedAt ? [`took ${formatDuration(action.finishedAt.getTime() - action.startedAt.getTime())}`] : []),
                    ].join(", ")}
                  </span>
                  {action.error ? <span className="text-xs text-muted-foreground">{action.error}</span> : null}
                </span>
                {action.pictureIds.length ? (
                  <span className="flex shrink-0 gap-1">
                    {action.pictureIds.map((id, index) => (
                      <button
                        key={id}
                        type="button"
                        className={cn("cursor-pointer overflow-hidden rounded border", focusRing)}
                        aria-label={`Open picture ${index + 1} of ${ACTION_WORDS[action.kind].toLowerCase()}`}
                        onClick={() => openPicture({ id, title: `${ACTION_WORDS[action.kind]}, ${whenSaid(action.createdAt)}` })}
                      >
                        <DatingPicture pictureId={id} alt="" className="h-12 w-7" />
                      </button>
                    ))}
                  </span>
                ) : null}
              </li>
            )}
          </NewestFive>
        ) : null}
      </div>
    </PanelCard>
  )
}

/** What a list of the phone's work shows before Show all. */
const NEWEST = 5

/** The newest five, and any older one that failed, until Show all. */
export function NewestFive<T extends { id: string; status: string }>({ items, noun, children }: { items: T[]; noun: string; children: (item: T) => React.ReactNode }) {
  const [all, setAll] = React.useState(false)
  const short = items.filter((item, index) => index < NEWEST || item.status === "failed")
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-2">
      <ul className="grid w-full divide-y rounded-lg border">{(all ? items : short).map(children)}</ul>
      {short.length < items.length ? (
        <Button type="button" variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length} ${noun}`}
        </Button>
      ) : null}
    </div>
  )
}
