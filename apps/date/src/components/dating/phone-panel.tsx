import * as React from "react"
import { CameraIcon, KeyRoundIcon, Loader2Icon, MonitorSmartphoneIcon, PlayIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Switch } from "@/components/ui/switch"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import {
  addSampleData,
  loadPhoneScreen,
  makePairCode,
  removeSampleData,
  resume,
  sharePhone,
  switchDateInControl,
  takePicture,
  unpair,
  type PhoneScreenData,
  type PhoneView,
} from "@/lib/api/dating/phone"
import { datingErrorMessage } from "@/lib/dating/errors"
import { ACTION_STATUS_WORDS, ACTION_WORDS, DATING_APP_WORDS, FACEBOOK_PACE, stopReasonWords, WALK_WORDS, type WalkKind } from "@/lib/dating/options"
import { formatDuration } from "@/lib/format/format-time"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { DatingPicture } from "./picture"
import { PictureDialog } from "./picture-dialog"
import { ScreenWindow } from "./screen-window"
import { useVisiblePolling } from "./use-visible-polling"
import { PHONE_APP_ROWS, appsOnPhone, type PhoneApp } from "./phone-apps"
import { dollars, whenWords } from "./words"

/** The panel looks again this often while it is open, so a check-in or a finished step shows by itself. */
const EVERY_MS = 4_000

/**
 * The phone, in the Dating dashboard's right panel (`?open=phone`), opened
 * from the Phone block on the left page. It was the Phone screen until
 * Tyler's "We dont need 4 seperate pages. Condense them all into the 3 col
 * dashboard" (20 Oct 2026). In the shell's record frame since task
 * "features/07-three-panel-design": its ⋮ holds the screen window, a
 * picture, a new code and Unpair; its cards are the phone itself (here or
 * away, Resume after a Tinder screen stopped it, the "Date is in control"
 * switch, pairing), Swiping, what the phone did, and the sample data.
 *
 * A profile with no phone can use one already paired for another profile,
 * such as a Facebook profile on the Tinder phone (part 2 of "facebook/01").
 * A Facebook profile also shows Facebook Dating's own break as the phone last
 * read it, and a break the phone could not set (part 22).
 */
export function PhonePanel({ data, onChanged }: { data: DatingDashboard; onChanged: () => void }) {
  const [screen, setScreen] = React.useState<PhoneScreenData | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [code, setCode] = React.useState<{ code: string; expiresAt: Date } | null>(null)
  const [confirm, setConfirm] = React.useState<"unpair" | "samples" | null>(null)
  const [screenOpen, setScreenOpen] = React.useState(false)
  const [picture, setPicture] = React.useState<{ id: string; title: string } | null>(null)
  const phone = screen?.phone ?? null
  const appName = DATING_APP_WORDS[data.profile.app].name

  useVisiblePolling(
    React.useCallback(
      (live) =>
        loadPhoneScreen()
          .then((next) => {
            if (live()) setScreen(next)
          })
          .catch((error: unknown) => {
            if (live()) showErrorToast(datingErrorMessage(error))
          }),
      []
    ),
    EVERY_MS
  )

  async function act(key: string, work: () => Promise<unknown>): Promise<boolean> {
    setBusy(key)
    dismissErrorToast()
    try {
      await work()
      setScreen(await loadPhoneScreen())
      onChanged()
      return true
    } catch (error) {
      showErrorToast(datingErrorMessage(error))
      return false
    } finally {
      setBusy(null)
    }
  }

  const [menuOpen, setMenuOpen] = React.useState(false)
  const fromMenu = (work: () => void) => {
    setMenuOpen(false)
    work()
  }
  const where = !phone?.paired ? "Not paired" : phone.here ? "Here" : phone.lastSeenAt ? `Away since ${whenWords(phone.lastSeenAt)}` : "Not heard from yet"
  return (
    <>
      <RecordFrame
        avatar={<MonitorSmartphoneIcon />}
        title={phone ? phone.name : "Phone"}
        line={where}
        hideLabel="Hide the phone"
        // 14px, as a lead's panel: the frame sets no size of its own, and the cards took the page's 16px.
        bodyClassName="text-sm"
        actions={
          phone?.paired ? (
            // The phone's own actions, in the design's tabbed ⋮ (task "features/07-three-panel-design").
            <TabbedMenu
              label="Phone menu"
              align="end"
              width="20.4rem"
              hideLoneTab
              open={menuOpen}
              onOpenChange={setMenuOpen}
              tabs={[
                {
                  value: "general",
                  label: "General",
                  content: (
                    <div className="grid p-1.5">
                      <MenuFooterButton icon={<MonitorSmartphoneIcon />} onClick={() => fromMenu(() => setScreenOpen(true))}>
                        Screen window
                      </MenuFooterButton>
                      <MenuFooterButton
                        icon={busy === "picture" ? <Loader2Icon className="animate-spin" /> : <CameraIcon />}
                        disabled={busy === "picture"}
                        onClick={() => fromMenu(() => void act("picture", () => takePicture(phone.id)))}
                      >
                        Picture of the screen
                      </MenuFooterButton>
                      <MenuFooterButton
                        icon={busy === "code" ? <Loader2Icon className="animate-spin" /> : <KeyRoundIcon />}
                        disabled={busy === "code"}
                        onClick={() => fromMenu(() => void act("code", async () => setCode(await makePairCode())))}
                      >
                        New code
                      </MenuFooterButton>
                    </div>
                  ),
                  footer: (
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full justify-start gap-2 px-2 font-normal text-destructive hover:text-destructive [&_svg]:size-4"
                      onClick={() => fromMenu(() => setConfirm("unpair"))}
                    >
                      <Trash2Icon />
                      Unpair
                    </Button>
                  ),
                },
              ]}
            />
          ) : null
        }
        body={
          !screen ? (
            <LoadingRow label="Opening the phone" />
          ) : (
          <>
            <PanelCard storageId="date-phone-phone" title="Phone" meta={phone?.paired ? (phone.here ? "here" : "away") : "not paired"}>
              <p className="text-muted-foreground">
                {phone
                  ? `The Android phone the AI runs ${appName} on. It dials out to Date; nothing on the phone is reachable from outside.`
                  : `Date runs ${appName} from an Android phone with the Date app on it. Pair one to start.`}
              </p>
              {phone ? <PhoneFacts phone={phone} apps={appsOnPhone(data, phone.id)} /> : null}
              {phone?.stoppedReason ? (
                <div className="grid gap-2 rounded-lg border p-3">
                  <p className="flex gap-2 font-medium">
                    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                    {stopReasonWords(phone.stoppedReason, data.profile.app)} ({whenWords(phone.stoppedAt)}).
                  </p>
                  {phone.stoppedWords ? <p className="text-muted-foreground">{phone.stoppedWords}</p> : null}
                  {phone.stoppedPictureId ? (
                    <button
                      type="button"
                      className="justify-self-start overflow-hidden rounded-md border"
                      aria-label={`See what ${appName} showed`}
                      onClick={() => setPicture({ id: phone.stoppedPictureId as string, title: `What ${appName} showed` })}
                    >
                      <DatingPicture pictureId={phone.stoppedPictureId} alt="" className="h-32 w-20" />
                    </button>
                  ) : null}
                  <p className="text-muted-foreground">Nothing runs for this profile until you sort it out on the phone itself and click Resume.</p>
                  <Button type="button" size="sm" className="justify-self-start" disabled={busy === "resume"} onClick={() => void act("resume", () => resume())}>
                    {busy === "resume" ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
                    Resume
                  </Button>
                </div>
              ) : null}
              {phone?.paired ? (
                <div className="flex items-start gap-3">
                  <Switch
                    id="date-phone-in-control"
                    checked={phone.inControl}
                    onCheckedChange={(on) =>
                      void act("control", () => switchDateInControl(phone.id, on))
                    }
                  />
                  <div className="grid gap-0.5">
                    <Label htmlFor="date-phone-in-control">Date is in control of this phone</Label>
                    <p className="text-xs text-muted-foreground">Off, the phone is handed nothing, everything waiting for it is cancelled and swiping stops. On again, nothing restarts by itself.</p>
                  </div>
                </div>
              ) : null}
              {phone?.paired ? null : (
                <Button type="button" size="sm" className="justify-self-start" disabled={busy === "code"} onClick={() => void act("code", async () => setCode(await makePairCode()))}>
                  {busy === "code" ? <Loader2Icon className="animate-spin" /> : <KeyRoundIcon />}
                  {phone ? "Pair it again" : "Pair a phone"}
                </Button>
              )}
              {code ? <PairingSteps code={code} /> : null}
              {!phone && screen.shareable.length ? (
                <div className="grid gap-2">
                  <p className="text-muted-foreground">Or run this profile on a phone you already paired. The phone runs one app at a time, each profile in its own swiping hours.</p>
                  <ul className="grid gap-1.5">
                    {screen.shareable.map((item) => (
                      <li key={item.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate">{item.name}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy === `share:${item.id}`}
                          onClick={() => void act(`share:${item.id}`, () => sharePhone(item.id))}
                        >
                          {busy === `share:${item.id}` ? <Loader2Icon className="animate-spin" /> : null}
                          Use this phone
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {phone && data.profile.app === "facebook" ? <BreakLine screen={screen} paused={data.profile.paused} /> : null}
            </PanelCard>

            {phone ? (
              <PanelCard storageId="date-phone-swiping" title="Swiping" meta={phone.running ? "running" : "stopped"}>
                <SwipingDetails data={data} />
              </PanelCard>
            ) : null}

            {phone ? (
              <PanelCard storageId="date-phone-log" title="What the phone did" meta={screen.walks.length}>
                <p className="text-xs text-muted-foreground">{appName} walks newest first, then each plain step. A step that failed keeps a picture of where it stopped.</p>
                {screen.walks.length ? (
                  <ul className="grid divide-y rounded-lg border">
                    {screen.walks.map((walk) => (
                      <li key={walk.id} className="grid gap-0.5 px-3 py-2">
                        <span className="font-medium">{WALK_WORDS[walk.kind as WalkKind] ?? walk.kind}</span>
                        <span className={cn("text-xs", walk.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                          {walk.status === "running" ? "on the phone now" : walk.status} · asked by {walk.askedBy === "ai" ? "the AI" : "you"} · {whenWords(walk.createdAt)}
                        </span>
                        {walk.error ? <span className="text-xs text-muted-foreground">{walk.error}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No walks yet.</p>
                )}
                {screen.actions.length ? (
                  <ul className="grid divide-y rounded-lg border">
                    {screen.actions.map((action) => (
                      <li key={action.id} className="flex items-start gap-3 px-3 py-2">
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <span className="font-medium">{ACTION_WORDS[action.kind]}</span>
                          <span className={cn("text-xs", action.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                            {ACTION_STATUS_WORDS[action.status]} · {whenWords(action.createdAt)}
                            {action.startedAt && action.finishedAt ? ` · took ${formatDuration(action.finishedAt.getTime() - action.startedAt.getTime())}` : ""}
                          </span>
                          {action.error ? <span className="text-xs text-muted-foreground">{action.error}</span> : null}
                        </span>
                        {action.pictureIds.length ? (
                          <span className="flex shrink-0 gap-1">
                            {action.pictureIds.map((id, index) => (
                              <button
                                key={id}
                                type="button"
                                className="overflow-hidden rounded border"
                                aria-label={`Open picture ${index + 1} of ${ACTION_WORDS[action.kind].toLowerCase()}`}
                                onClick={() => setPicture({ id, title: `${ACTION_WORDS[action.kind]}, ${whenWords(action.createdAt)}` })}
                              >
                                <DatingPicture pictureId={id} alt="" className="h-12 w-7" />
                              </button>
                            ))}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </PanelCard>
            ) : null}

            <PanelCard storageId="date-phone-samples" title="Sample data">
              <p className="text-muted-foreground">
                Twelve sample cards and seven chats, to look around before a phone is paired. The AI never reads them and no button on one reaches a phone.
                {screen.hasSamples ? " Reset puts them back as new, so tags and notes you added to a sample are lost." : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={busy === "samples"} onClick={() => void act("samples", addSampleData)}>
                  {busy === "samples" ? <Loader2Icon className="animate-spin" /> : null}
                  {screen.hasSamples ? "Reset sample data" : "Add sample data"}
                </Button>
                {screen.hasSamples ? (
                  <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirm("samples")}>
                    <Trash2Icon /> Remove sample data
                  </Button>
                ) : null}
              </div>
            </PanelCard>
          </>
          )
        }
      />

      <ConfirmDialog
        open={confirm === "unpair"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Unpair ${phone?.name ?? "the phone"}?`}
        description="Its key stops working at once and everything waiting for it is cancelled. What it read stays. Pair it again with a new code to use it."
        confirmLabel="Unpair"
        loading={busy === "unpair"}
        onConfirm={() => {
          if (!phone) return
          void act("unpair", () => unpair(phone.id)).then((ok) => ok && setConfirm(null))
        }}
      />
      <ConfirmDialog
        open={confirm === "samples"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Remove the sample data?"
        description="The sample cards and chats are deleted. Nothing a phone read is touched."
        confirmLabel="Remove sample data"
        loading={busy === "remove-samples"}
        onConfirm={() => void act("remove-samples", removeSampleData).then((ok) => ok && setConfirm(null))}
      />
      <PictureDialog picture={picture} onClose={() => setPicture(null)} />
      {screenOpen && phone ? <ScreenWindow phone={phone} onClose={() => setScreenOpen(false)} /> : null}
    </>
  )
}

function PhoneFacts({ phone, apps }: { phone: PhoneView; apps: PhoneApp[] }) {
  const versions: Record<PhoneApp, { version: string; inFront: boolean }> = {
    tinder: { version: phone.tinderVersion, inFront: phone.tinderInFront },
    facebook: { version: phone.facebookVersion, inFront: phone.facebookInFront },
  }
  const rows: Array<[string, string]> = [
    ["Here", !phone.paired ? "Unpaired" : phone.here ? "Yes, checking in" : phone.lastSeenAt ? `Away since ${whenWords(phone.lastSeenAt)}` : "Not heard from yet"],
    ["Model", [phone.model, phone.androidVersion ? `Android ${phone.androidVersion}` : ""].filter(Boolean).join(", ") || "Not known yet"],
    ["Battery", phone.batteryPercent === null ? "Not known yet" : `${phone.batteryPercent}%`],
    ...apps.map((app): [string, string] => {
      const { version, inFront } = versions[app]
      return [PHONE_APP_ROWS[app], version ? `${version}${inFront ? ", in front now" : ""}` : phone.lastSeenAt ? "Not installed" : "Not known yet"]
    }),
    ["On the phone itself", phone.phoneSwitchOn ? "Date is switched on" : "Date is switched off in the app"],
    ["Date app", phone.appVersion || "Not known yet"],
    ["Paired", phone.pairedAt ? whenWords(phone.pairedAt) : "Not paired"],
  ]
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
      {rows.map(([label, value]) => (
        <React.Fragment key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

/** The pair code and the four steps on the phone, here and in New profile. */
export function PairingSteps({ code }: { code: { code: string; expiresAt: Date } }) {
  const origin = typeof window === "undefined" ? "" : window.location.origin
  const local = /localhost|127\.0\.0\.1/.test(origin)
  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <p className="text-3xl font-semibold tracking-[0.3em] tabular-nums" aria-label={`Pairing code ${code.code.split("").join(" ")}`}>
        {code.code.slice(0, 3)} {code.code.slice(3)}
      </p>
      <p className="text-muted-foreground">Works once, until {whenWords(code.expiresAt)}.</p>
      <ol className="grid list-decimal gap-1.5 pl-5">
        <li>Install the Date app on the phone. How is in the Android folder's README in the code.</li>
        <li>
          Open it and type this server's address:{" "}
          {local ? (
            <>
              this Mac's Wi-Fi address with <span className="font-medium">:3023</span> on the end, such as <span className="font-medium">http://192.168.1.20:3023</span>. A phone
              cannot reach "localhost", and it has to be on the same Wi-Fi.
            </>
          ) : (
            <span className="font-medium">{origin}</span>
          )}
        </li>
        <li>Type the code above and tap Pair.</li>
        <li>Switch Date on in the phone's Accessibility settings when it asks, and allow its notification.</li>
      </ol>
    </div>
  )
}

function discoveryWords(data: DatingDashboard): string {
  const { discovery, settings } = data
  const app = DATING_APP_WORDS[data.profile.app].name
  const wanted = `${settings.maxDistanceKm} km, ages ${settings.ageMin} to ${settings.ageMax}`
  if (discovery.state === "setting") return `Setting ${app} to ${wanted} now.`
  if (discovery.state === "owed") return `${app} is set to ${wanted} once the phone is free.`
  if (discovery.state === "set") return `${app} set to ${discovery.distance}, ages ${discovery.ageMin} to ${discovery.ageMax}${discovery.at ? `, ${whenWords(discovery.at)}` : ""}.`
  if (discovery.state === "failed") return `Setting ${app}'s distance and ages failed${discovery.at ? ` ${whenWords(discovery.at)}` : ""}: ${discovery.error} Change a setting or click Resume to try again.`
  return `Not set on ${app} yet. The phone sets ${wanted} once it is paired.`
}

/**
 * Facebook Dating's own break, which Pause turns on and Resume turns off
 * (Tyler, 22 Oct 2026: "Yes, both ways"). A set that failed says so, because
 * then the profile may still be hidden, or still showing.
 */
function BreakLine({ screen, paused }: { screen: PhoneScreenData; paused: boolean }) {
  const last = screen.walks.find((walk) => walk.kind === "set-break")
  const { on, at } = screen.appBreak
  const state = on === null ? "not read by the phone yet" : on ? "on, so nobody sees your profile" : "off, so your profile shows"
  return (
    <div className="grid gap-0.5">
      <p>
        Facebook Dating's break: {state}
        {at ? ` (${whenWords(at)})` : ""}.
      </p>
      {last && (last.status === "waiting" || last.status === "running") ? (
        <p className="text-muted-foreground">The phone is turning it {paused ? "on" : "off"} now.</p>
      ) : on !== paused && (paused || on !== null) ? (
        // Pause asks for the break on and Resume for it off; anything else means the phone did not get there.
        <p className="text-destructive">
          It should be {paused ? "on" : "off"}, but the phone {last?.status === "failed" ? `could not set it: ${last.error}` : "was not able to set it"}.{" "}
          {paused ? "Resume and Pause again once the phone runs, to try once more." : "Pause and Resume again once the phone runs, to try once more."}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Swiping: whether the loop runs and why it stopped, this hour's swipes and
 * messages and the AI spend against their limits, how many of the member's
 * swipes the AI learns from, what Tinder's own distance and ages were set
 * to, and what the phone is doing now. The rules themselves live in
 * the Dating settings.
 */
export function SwipingDetails({ data }: { data: DatingDashboard }) {
  const phone = data.phone
  const { settings, hour } = data
  const current = data.walks.current
  const lastFailed = data.walks.recent.find((walk) => walk.status === "failed")
  return (
    <>
      <p className="text-muted-foreground">
        {phone?.running
          ? `Running since ${whenWords(phone.runningSince)}${phone.startedBy === "schedule" ? ", started by the schedule" : ""}. The AI swipes and drafts with the phone in your pocket until ${
              phone.startedBy === "schedule" && settings.scheduleEnd !== null ? `${settings.scheduleEnd}:00, Stop or a limit` : "Stop or a limit"
            }.`
          : phone?.stopWhy
            ? `Stopped${phone.stopWhyAt ? ` at ${whenWords(phone.stopWhyAt)}` : ""}: ${phone.stopWhy}`
            : "Start swiping, at the top of the list of leads, lets the AI read cards and like or pass them, at a person's pace, until Stop or a limit."}
      </p>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Swipes today</dt>
        <dd className="text-right tabular-nums">
          {hour.swipesToday} of {settings.swipesPerDay}
        </dd>
        <dt className="text-muted-foreground">Swipes this hour</dt>
        <dd className="text-right tabular-nums">
          {hour.swipes} of {settings.swipesPerHour}
        </dd>
        <dt className="text-muted-foreground">Messages this hour</dt>
        <dd className="text-right tabular-nums">
          {hour.messages} of {settings.messagesPerHour}
        </dd>
        <dt className="text-muted-foreground">AI spend this month</dt>
        <dd className="text-right tabular-nums">
          {dollars(data.spendDollars)} of ${settings.spendCapDollars}
        </dd>
      </dl>
      <p className="text-muted-foreground">
        {data.learningFrom
          ? `Learning from ${data.learningFrom} of your swipes: the cards where you liked or passed against the AI's score.`
          : "Not learning from your swipes yet. Like or pass a card against the AI's score and it is shown as an example next time."}
      </p>
      <p className="text-muted-foreground">{discoveryWords(data)}</p>
      {data.profile.app === "facebook" ? (
        <p className="text-muted-foreground">
          Facebook Dating's pace: at most {FACEBOOK_PACE.swipesPerDay} swipes a day and {FACEBOOK_PACE.swipesPerHour} an hour, {FACEBOOK_PACE.gapMs.min / 1000} to {FACEBOOK_PACE.gapMs.max / 1000} seconds apart, because a ban there loses your whole Facebook account.
        </p>
      ) : null}
      {current ? (
        <p className="text-muted-foreground">
          <Loader2Icon className="mr-1.5 inline size-4 animate-spin" />
          On the phone now: {WALK_WORDS[current.kind].toLowerCase()}
          {data.walks.waiting ? `, then ${data.walks.waiting} more` : ""}.
        </p>
      ) : data.walks.waiting ? (
        <p className="text-muted-foreground">{data.walks.waiting} waiting for the phone.</p>
      ) : null}
      {lastFailed && !current ? (
        <p className="text-muted-foreground">
          Last problem, {whenWords(lastFailed.finishedAt)}: {WALK_WORDS[lastFailed.kind].toLowerCase()} failed. {lastFailed.error}
        </p>
      ) : null}
    </>
  )
}
