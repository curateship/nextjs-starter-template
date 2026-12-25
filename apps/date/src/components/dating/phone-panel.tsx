import * as React from "react"
import { CameraIcon, KeyRoundIcon, Loader2Icon, MonitorSmartphoneIcon, PlayIcon, PlusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Switch } from "@/components/ui/switch"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import {
  addSampleData,
  forgetAppButton,
  loadPhoneScreen,
  makePairCode,
  removeSampleData,
  resume,
  sharePhone,
  switchDateInControl,
  takePicture,
  unpair,
  type PhoneActionView,
  type PhoneScreenData,
  type PhoneView,
  type PhoneWalkView,
  type StopView,
} from "@/lib/api/dating/phone"
import { datingErrorMessage } from "@/lib/dating/errors"
import { ACTION_STATUS_WORDS, ACTION_WORDS, appName, FACEBOOK_PACE, isChatApp, PAIR_CODE_MINUTES, stopReasonWords, WALK_WORDS, type AnyApp, type DatingApp, type WalkKind } from "@/lib/dating/options"
import { swipeWindowWords } from "@/lib/dating/settings"
import { formatClockTime, formatDuration } from "@/lib/format/format-time"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { MissingButtons } from "./missing-buttons"
import { DatingPicture } from "./picture"
import { PictureDialog } from "./picture-dialog"
import { ScreenWindow } from "./screen-window"
import { useNow } from "./use-now"
import { useVisiblePolling } from "./use-visible-polling"
import { appList, appsOnPhone, appsToAdd, chatAppsOnPhone, slowerWords, type AppOnDashboard } from "./phone-apps"
import { dollars, lastedWords, resumeWords, lastWeekWords, whenWords } from "./words"

/** The panel looks again this often while it is open, so a check-in or a finished step shows by itself. */
const EVERY_MS = 4_000

type PairCode = { code: string; expiresAt: Date }

/** What the panel's cards do, each named for the busy mark its button shows. */
export type PhoneActs = {
  busy: string | null
  act: (key: string, work: () => Promise<unknown>) => Promise<boolean>
  /** Makes a pair code for an app and shows it in that app's card. */
  pair: (app: AnyApp) => void
  /** The code made last, and the app it is for. */
  code: (PairCode & { app: AnyApp }) | null
  openPicture: (picture: { id: string; title: string }) => void
}

/**
 * The phones, in the Dating dashboard's right panel (`?open=phone`), opened
 * from the left panel's ⋮. It was the Phone screen until
 * Tyler's "We dont need 4 seperate pages. Condense them all into the 3 col
 * dashboard" (20 Oct 2026). In the shell's record frame since task
 * "features/07-three-panel-design".
 *
 * It shows every phone and every app at once (Tyler, 23 Dec 2026, who picked
 * one dashboard for all apps). A card per phone: here or away, the apps on it
 * and the chat apps on it with Resume after a screen stopped one, why a chat
 * app's messages come late when the phone does not tell Date about them, and
 * the "Date is in control" switch. An app with no phone has a card to pair one, or to run on a phone
 * already paired for another app (part 2 of "facebook/01"). Then each app's
 * Swiping and its Stops this week, what the AI cost and learned, what each
 * phone did, and the sample data. The ⋮ has a tab per phone: the screen
 * window, a picture, a new code, the buttons the member showed Date, each with
 * Forget, and Unpair.
 */
export function PhonePanel({ data, onChanged, onAddApp, onFillIn }: { data: DatingDashboard; onChanged: () => void; onAddApp: () => void; /** Opens You in the left ⋮, where Looking for is. */ onFillIn: () => void }) {
  const [screen, setScreen] = React.useState<PhoneScreenData | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [code, setCode] = React.useState<PhoneActs["code"]>(null)
  const [unpairing, setUnpairing] = React.useState<PhoneView | null>(null)
  const [clearing, setClearing] = React.useState(false)
  const [watching, setWatching] = React.useState<PhoneView | null>(null)
  const [resetting, setResetting] = React.useState(false)
  // Why the first read failed. A later one keeps what is shown.
  const [loadError, setLoadError] = React.useState<string | null>(null)
  /** None yet, or whether the last read worked or failed. */
  const reads = React.useRef<"none" | "work" | "fail">("none")
  const [picture, setPicture] = React.useState<{ id: string; title: string } | null>(null)
  const phones = screen?.phones ?? []
  const paired = phones.filter(({ phone }) => phone.paired)
  const hasPhone = (app: { phoneId: string | null }) => phones.some(({ phone }) => phone.id === app.phoneId)
  const withPhone = data.apps.filter(hasPhone)
  const phoneless = [...data.apps, ...data.chatApps].filter((app) => !hasPhone(app)).map((app) => app.app)

  const read = React.useCallback(
    (live: () => boolean) =>
      loadPhoneScreen().then(
        (next) => {
          reads.current = "work"
          if (!live()) return
          setScreen(next)
          setLoadError(null)
        },
        (error: unknown) => {
          if (!live()) return
          // With nothing to show yet, the panel itself says it. After that it is said once, until a read works again.
          if (reads.current === "none") setLoadError("The phone's page could not be loaded.")
          else if (reads.current === "work") {
            reads.current = "fail"
            showErrorToast(datingErrorMessage(error))
          }
        }
      ),
    []
  )
  useVisiblePolling(read, EVERY_MS)
  const tryAgain = React.useCallback(() => {
    setLoadError(null)
    void read(() => true)
  }, [read])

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

  const acts: PhoneActs = {
    busy,
    act,
    pair: (app) => void act(`code:${app}`, async () => setCode({ app, ...(await makePairCode(app)) })),
    code,
    openPicture: setPicture,
  }

  const [menuOpen, setMenuOpen] = React.useState(false)
  const fromMenu = (work: () => void) => {
    setMenuOpen(false)
    work()
  }
  // A code made for any app on the phone pairs the phone again for all of them.
  const newCode = (phone: PhoneView) => {
    const [first] = [...appsOnPhone(data, phone.id), ...chatAppsOnPhone(data, phone.id)]
    if (first) acts.pair(first.app)
  }
  const only = phones.length === 1 ? phones[0].phone : null
  return (
    <>
      <RecordFrame
        avatar={<MonitorSmartphoneIcon />}
        title={only ? only.name : phones.length ? `${phones.length} phones` : "Phone"}
        line={only ? whereWords(only) : phones.length ? `${paired.filter(({ phone }) => phone.here).length} here now` : "Not paired"}
        hideLabel="Hide the phone"
        // 14px, as a lead's panel: the frame sets no size of its own, and the cards took the page's 16px.
        bodyClassName="text-sm"
        actions={
          paired.length ? (
            // Each phone's own actions, in the design's tabbed ⋮ (task "features/07-three-panel-design").
            <TabbedMenu
              label="Phone menu"
              align="end"
              width="20.4rem"
              hideLoneTab
              open={menuOpen}
              onOpenChange={setMenuOpen}
              tabs={paired.map(({ phone }) => ({
                value: phone.id,
                label: phone.name,
                content: (
                  <div className="grid p-1.5">
                    <MenuFooterButton icon={<MonitorSmartphoneIcon />} onClick={() => fromMenu(() => setWatching(phone))}>
                      Screen window
                    </MenuFooterButton>
                    <MenuFooterButton
                      icon={busy === `picture:${phone.id}` ? <Loader2Icon className="animate-spin" /> : <CameraIcon />}
                      disabled={busy === `picture:${phone.id}`}
                      onClick={() => fromMenu(() => void act(`picture:${phone.id}`, () => takePicture(phone.id)))}
                    >
                      Picture of the screen
                    </MenuFooterButton>
                    <MenuFooterButton icon={<KeyRoundIcon />} onClick={() => fromMenu(() => newCode(phone))}>
                      New code
                    </MenuFooterButton>
                    {screen ? <LearnedButtons data={data} phone={phone} buttons={screen.buttons} acts={acts} /> : null}
                  </div>
                ),
                footer: (
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full justify-start gap-2 px-2 font-normal text-destructive hover:text-destructive [&_svg]:size-4"
                    onClick={() => fromMenu(() => setUnpairing(phone))}
                  >
                    <Trash2Icon />
                    Unpair
                  </Button>
                ),
              }))}
            />
          ) : null
        }
        body={
          !screen && loadError ? (
            <ErrorRow message={loadError} onRetry={tryAgain} />
          ) : !screen ? (
            <LoadingRow label="Opening the phone" />
          ) : (
            <>
              {phones.map(({ phone }) => (
                <PhoneCard key={phone.id} data={data} phone={phone} screen={screen} acts={acts} />
              ))}
              {phoneless.length || !data.apps.length ? <NoPhoneCard data={data} apps={phoneless} paired={paired.map(({ phone }) => phone)} acts={acts} onAddApp={onAddApp} /> : null}

              {withPhone.map((app) => (
                <React.Fragment key={app.app}>
                  <PanelCard
                    storageId={`date-phone-swiping-${app.app}`}
                    title={withPhone.length > 1 ? `Swiping on ${appName(app.app)}` : "Swiping"}
                    meta={app.running ? (app.hold ? (app.hold.why === "leads" ? "waiting" : "on a break") : "running") : "stopped"}
                  >
                    <SwipingDetails data={data} app={app} onFillIn={onFillIn} />
                  </PanelCard>
                  <StopsCard app={app.app} named={withPhone.length > 1} stops={screen.stops[app.app] ?? []} />
                </React.Fragment>
              ))}
              {withPhone.length ? (
                <PanelCard storageId="date-phone-ai" title="AI">
                  <AiDetails data={data} />
                </PanelCard>
              ) : null}

              {phones.map(({ phone, actions }) => (
                <PhoneLog key={phone.id} data={data} phone={phone} actions={actions} walks={screen.walks} named={phones.length > 1} openPicture={setPicture} />
              ))}

              {data.apps.length ? (
                <PanelCard storageId="date-phone-samples" title="Sample data">
                  <p className="text-muted-foreground">
                    Sample cards and chats on {appList(data.apps.map((app) => app.app))}, to look around before a phone is paired. The AI never reads them and no button on one
                    reaches a phone.{" "}
                    {data.chatApps.length ? "" : "Set up a chat app under Rules first, and one of the chats has moved there. "}
                    {screen.hasSamples ? " Reset puts them back as new, so tags and notes you added to a sample are lost." : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={busy === "samples"} onClick={() => (screen.hasSamples ? setResetting(true) : void act("samples", addSampleData))}>
                      {busy === "samples" ? <Loader2Icon className="animate-spin" /> : null}
                      {screen.hasSamples ? "Reset sample data" : "Add sample data"}
                    </Button>
                    {screen.hasSamples ? (
                      <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setClearing(true)}>
                        <Trash2Icon /> Remove sample data
                      </Button>
                    ) : null}
                  </div>
                </PanelCard>
              ) : null}
            </>
          )
        }
      />

      <ConfirmDialog
        open={unpairing !== null}
        onOpenChange={(open) => !open && setUnpairing(null)}
        title={`Unpair ${unpairing?.name ?? "the phone"}?`}
        description={`Its key stops working at once and everything waiting for it is cancelled${
          unpairing && namesOn(data, unpairing.id).length > 1 ? `, on ${appList(namesOn(data, unpairing.id))}` : ""
        }. What it read stays. Pair it again with a new code to use it.`}
        confirmLabel="Unpair"
        loading={busy === "unpair"}
        onConfirm={() => {
          if (!unpairing) return
          void act("unpair", () => unpair(unpairing.id)).then((ok) => ok && setUnpairing(null))
        }}
      />
      <ConfirmDialog
        open={clearing}
        onOpenChange={(open) => !open && setClearing(false)}
        title="Remove the sample data?"
        description={`The sample cards and chats are deleted${data.apps.length > 1 ? ", on every app" : ""}. Nothing a phone read is touched.`}
        confirmLabel="Remove sample data"
        loading={busy === "remove-samples"}
        onConfirm={() => void act("remove-samples", removeSampleData).then((ok) => ok && setClearing(false))}
      />
      <ConfirmDialog
        open={resetting}
        onOpenChange={setResetting}
        title="Reset the sample data?"
        description={`The sample cards and chats go back to new${data.apps.length > 1 ? " on every app" : ""}, so what you changed on them is lost: tags, notes, stars and dates. Nothing a phone read is touched.`}
        confirmLabel="Reset sample data"
        loading={busy === "samples"}
        onConfirm={() => void act("samples", addSampleData).then((ok) => ok && setResetting(false))}
      />
      <PictureDialog picture={picture} onClose={() => setPicture(null)} />
      {watching ? <ScreenWindow phone={watching} onClose={() => setWatching(null)} /> : null}
    </>
  )
}

/** Every app on one phone, the dating apps first. */
function namesOn(data: DatingDashboard, phoneId: string): AnyApp[] {
  return [...appsOnPhone(data, phoneId), ...chatAppsOnPhone(data, phoneId)].map((app) => app.app)
}

function whereWords(phone: PhoneView): string {
  if (!phone.paired) return "Not paired"
  if (phone.here) return "Here"
  return phone.lastSeenAt ? `Away since ${whenWords(phone.lastSeenAt)}` : "Not heard from yet"
}

/** One phone: how it is, the apps on it that a screen stopped, and whether Date is in control of it. */
function PhoneCard({ data, phone, screen, acts }: { data: DatingDashboard; phone: PhoneView; screen: PhoneScreenData; acts: PhoneActs }) {
  const id = React.useId()
  const apps = appsOnPhone(data, phone.id)
  const chatApps = chatAppsOnPhone(data, phone.id)
  const every = [...apps, ...chatApps]
  const names = appList(every.map((app) => app.app))
  const first = every[0]?.app
  const code = acts.code && every.some((app) => app.app === acts.code?.app) ? acts.code : null
  const slower = phone.paired ? slowerWords(phone, chatApps) : null
  const facebook = apps.find((app) => app.app === "facebook")
  return (
    <PanelCard storageId={`date-phone-${phone.id}`} title={phone.name} meta={phone.paired ? (phone.here ? "here" : "away") : "not paired"}>
      <p className="text-muted-foreground">The Android phone the AI runs {names} on. It dials out to Date; nothing on the phone is reachable from outside.</p>
      <PhoneFacts phone={phone} apps={every.map((app) => app.app)} />
      {slower ? <p className="text-muted-foreground">{slower}</p> : null}
      {every.map((app) => (app.stopped ? <StoppedBox key={app.app} app={app.app} stopped={app.stopped} acts={acts} /> : null))}
      {apps.map((app) => (phone.paired && screen.buttons[app.app]?.missing.length ? <MissingButtons key={app.app} app={app.app} missing={screen.buttons[app.app]!.missing} stopped={app.stopped !== null} acts={acts} /> : null))}
      {phone.paired ? (
        <div className="flex items-start gap-3">
          <Switch
            id={`${id}-control`}
            checked={phone.inControl}
            onCheckedChange={(on) => void acts.act("control", () => switchDateInControl(phone.id, on))}
          />
          <div className="grid gap-0.5">
            <Label htmlFor={`${id}-control`}>Date is in control of this phone</Label>
            <p className="text-xs text-muted-foreground">Off, the phone is handed nothing, everything waiting for it is cancelled and swiping stops. On again, nothing restarts by itself.</p>
          </div>
        </div>
      ) : first ? (
        <Button type="button" size="sm" className="justify-self-start" disabled={acts.busy === `code:${first}`} onClick={() => acts.pair(first)}>
          {acts.busy === `code:${first}` ? <Loader2Icon className="animate-spin" /> : <KeyRoundIcon />}
          Pair it again
        </Button>
      ) : null}
      {code && !usedBy(code, phone) && first ? <PairingSteps code={code} busy={acts.busy === `code:${code.app}`} onNew={() => acts.pair(code.app)} /> : null}
      {facebook ? <BreakLine app={facebook} walks={screen.walks.facebook ?? []} paused={data.everythingPaused || facebook.paused} /> : null}
    </PanelCard>
  )
}

/** A screen stopped this app: what it was, its picture, and Resume. */
function StoppedBox({ app, stopped, acts }: { app: AnyApp; stopped: NonNullable<AppOnDashboard["stopped"]>; acts: PhoneActs }) {
  const onApp = appName(app)
  const { pictureId } = stopped
  return (
    <div className="grid gap-2 rounded-lg border p-3">
      <p className="flex gap-2 font-medium">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        {stopReasonWords(stopped.reason, app)} ({whenWords(stopped.at)}).
      </p>
      {stopped.words ? <p className="text-muted-foreground">{stopped.words}</p> : null}
      {pictureId ? (
        <button
          type="button"
          className="justify-self-start overflow-hidden rounded-md border"
          aria-label={`See what ${onApp} showed`}
          onClick={() => acts.openPicture({ id: pictureId, title: `What ${onApp} showed` })}
        >
          <DatingPicture pictureId={pictureId} alt="" className="h-32 w-20" />
        </button>
      ) : null}
      <p className="text-muted-foreground">{resumeWords(app, stopped)}</p>
      <Button type="button" size="sm" className="justify-self-start" disabled={acts.busy === `resume:${app}`} onClick={() => void acts.act(`resume:${app}`, () => resume(app))}>
        {acts.busy === `resume:${app}` ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
        Resume
      </Button>
    </div>
  )
}

/**
 * The apps with no phone, each with Pair a phone, and Use this phone for one
 * already paired: a phone runs one app at a time, each in its own swiping
 * hours. With no app set up yet it says so, and offers Add an app.
 */
function NoPhoneCard({
  data,
  apps,
  paired,
  acts,
  onAddApp,
}: {
  data: DatingDashboard
  apps: AnyApp[]
  paired: PhoneView[]
  acts: PhoneActs
  onAddApp: () => void
}) {
  if (!data.apps.length) {
    return (
      <PanelCard storageId="date-phone-none" title="Phone" meta="not paired">
        <p className="text-muted-foreground">Date runs {appList(appsToAdd(data))} from an Android phone with the Date app on it. Add an app, then pair its phone.</p>
        <Button type="button" size="sm" className="justify-self-start" onClick={onAddApp}>
          <PlusIcon /> Add an app
        </Button>
      </PanelCard>
    )
  }
  return (
    <PanelCard storageId="date-phone-none" title="No phone yet" meta={apps.length}>
      <p className="text-muted-foreground">
        Date runs {appList(apps)} from an Android phone with the Date app on it. Pair one to start.
        {paired.length ? " A phone you already paired can run more than one app: one at a time, each in its own swiping hours." : ""}
      </p>
      <ul className="grid gap-3">
        {apps.map((app) => (
          <li key={app} className="grid gap-2">
            {apps.length > 1 || paired.length ? <span className="font-medium">{appName(app)}</span> : null}
            <span className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={acts.busy === `code:${app}`} onClick={() => acts.pair(app)}>
                {acts.busy === `code:${app}` ? <Loader2Icon className="animate-spin" /> : <KeyRoundIcon />}
                Pair a phone
              </Button>
              {paired.map((phone) => {
                const key = `share:${app}:${phone.id}`
                return (
                  <Button key={phone.id} type="button" variant="outline" size="sm" disabled={acts.busy === key} onClick={() => void acts.act(key, () => sharePhone(app, phone.id))}>
                    {acts.busy === key ? <Loader2Icon className="animate-spin" /> : null}
                    Use {phone.name}
                  </Button>
                )
              })}
            </span>
            {acts.code?.app === app ? <PairingSteps code={acts.code} busy={acts.busy === `code:${app}`} onNew={() => acts.pair(app)} /> : null}
          </li>
        ))}
      </ul>
    </PanelCard>
  )
}

/**
 * What stopped one app's swiping in the last seven days, newest first, with
 * how long each stop lasted (part 33 of "features/10"). One still open is
 * listed however old it is.
 */
export function StopsCard({ app, named, stops }: { app: DatingApp; named: boolean; stops: StopView[] }) {
  return (
    <PanelCard storageId={`date-phone-stops-${app}`} title={named ? `Stops this week on ${appName(app)}` : "Stops this week"} meta={stops.length}>
      {stops.length ? (
        <ul className="grid divide-y rounded-lg border">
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
        <p className="text-muted-foreground">Nothing stopped swiping in the last 7 days.</p>
      )}
    </PanelCard>
  )
}

/** The buttons the member showed Date on a picture, for the apps on one phone, each with Forget (part 32 of "features/10"). */
function LearnedButtons({ data, phone, buttons, acts }: { data: DatingDashboard; phone: PhoneView; buttons: PhoneScreenData["buttons"]; acts: PhoneActs }) {
  const apps = appsOnPhone(data, phone.id).map((app) => app.app)
  const learned = apps.flatMap((app) => (buttons[app]?.learned ?? []).map((button) => ({ ...button, app })))
  if (!learned.length) return null
  return (
    <div className="p-1.5">
      <PickGroup title="Buttons you showed Date">
        {learned.map(({ app, button, name, words }) => {
          const key = `forget:${app}:${button}`
          return (
            <div key={key} className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
              <span className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate">{apps.length > 1 ? `${appName(app)}: ${name}` : name}</span>
                <span className="truncate text-xs text-muted-foreground">"{words}"</span>
              </span>
              <Button type="button" variant="outline" size="sm" disabled={acts.busy === key} onClick={() => void acts.act(key, () => forgetAppButton(app, button))}>
                {acts.busy === key ? <Loader2Icon className="animate-spin" /> : null}
                Forget
              </Button>
            </div>
          )
        })}
      </PickGroup>
    </div>
  )
}

/** One phone's walks newest first, then each plain step. */
function PhoneLog({
  data,
  phone,
  actions,
  walks,
  named,
  openPicture,
}: {
  data: DatingDashboard
  phone: PhoneView
  actions: PhoneActionView[]
  walks: PhoneScreenData["walks"]
  /** With two phones each card says whose it is. */
  named: boolean
  openPicture: PhoneActs["openPicture"]
}) {
  const apps = namesOn(data, phone.id)
  const all = apps
    .flatMap((app) => (walks[app] ?? []).map((walk) => ({ ...walk, app })))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  return (
    <PanelCard storageId={`date-phone-log-${phone.id}`} title={named ? `What ${phone.name} did` : "What the phone did"} meta={all.length}>
      <p className="text-xs text-muted-foreground">
        {appList(apps)} jobs newest first, then each single step. One that failed always shows, and a failed step keeps a picture of where it stopped.
      </p>
      {all.length ? (
        <NewestFive items={all} noun="jobs">
          {(walk) => (
            <li key={walk.id} className="grid gap-0.5 px-3 py-2">
              <span className="font-medium">{WALK_WORDS[walk.kind as WalkKind] ?? walk.kind}</span>
              <span className={cn("text-xs", walk.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                {apps.length > 1 ? `${appName(walk.app)} · ` : ""}
                {ACTION_STATUS_WORDS[walk.status]} · asked by {walk.askedBy === "ai" ? "the AI" : "you"} · {whenWords(walk.createdAt)}
              </span>
              {walk.error ? <span className="text-xs text-muted-foreground">{walk.error}</span> : null}
            </li>
          )}
        </NewestFive>
      ) : (
        <p className="text-muted-foreground">No jobs yet.</p>
      )}
      {actions.length ? (
        <NewestFive items={actions} noun="steps">
          {(action) => (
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
                      onClick={() => openPicture({ id, title: `${ACTION_WORDS[action.kind]}, ${whenWords(action.createdAt)}` })}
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
    <div className="grid justify-items-start gap-2">
      <ul className="grid w-full divide-y rounded-lg border">{(all ? items : short).map(children)}</ul>
      {short.length < items.length ? (
        <Button type="button" variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length} ${noun}`}
        </Button>
      ) : null}
    </div>
  )
}

/** The version line each dating app on the phone gets. Hinge has none: Date does not run it yet. A chat app's is on its own list. */
const VERSION_ROWS: Partial<Record<AnyApp, { label: string; version: (phone: PhoneView) => string; inFront: (phone: PhoneView) => boolean }>> = {
  tinder: { label: "Tinder", version: (phone) => phone.tinderVersion, inFront: (phone) => phone.tinderInFront },
  facebook: { label: "Facebook", version: (phone) => phone.facebookVersion, inFront: (phone) => phone.facebookInFront },
}

function PhoneFacts({ phone, apps }: { phone: PhoneView; apps: AnyApp[] }) {
  const rows: Array<[string, string]> = [
    ["Here", !phone.paired ? "Unpaired" : phone.here ? "Yes, checking in" : phone.lastSeenAt ? `Away since ${whenWords(phone.lastSeenAt)}` : "Not heard from yet"],
    ["Model", [phone.model, phone.androidVersion ? `Android ${phone.androidVersion}` : ""].filter(Boolean).join(", ") || "Not known yet"],
    ["Battery", phone.batteryPercent === null ? "Not known yet" : `${phone.batteryPercent}%`],
    ...apps.flatMap((app): [string, string][] => {
      const none = phone.lastSeenAt ? "Not installed" : "Not known yet"
      if (isChatApp(app)) return [[app === "text" ? "Texting app" : appName(app), phone.chatAppVersions[app] || none]]
      const row = VERSION_ROWS[app]
      if (!row) return []
      const version = row.version(phone)
      return [[row.label, version ? `${version}${row.inFront(phone) ? ", in front now" : ""}` : none]]
    }),
    ["On the phone itself", phone.phoneSwitchOn ? "Date is switched on" : "Date is switched off in the app"],
    ["Date app", phone.appVersion || "Not known yet"],
    ["Paired", phone.pairedAt ? whenWords(phone.pairedAt) : "Not paired"],
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 break-words">
      {rows.map(([label, value]) => (
        <React.Fragment key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

/** Whether a phone paired since this code was made, so there is no code left to type or to call expired. */
function usedBy(code: PairCode, phone: PhoneView): boolean {
  return phone.paired && phone.pairedAt !== null && new Date(phone.pairedAt).getTime() > new Date(code.expiresAt).getTime() - PAIR_CODE_MINUTES * 60_000
}

/** The pair code and the four steps on the phone, here and in Add an app. Once its time is up it says so, with New code in its place. */
export function PairingSteps({ code, busy, onNew }: { code: PairCode; busy: boolean; onNew: () => void }) {
  const now = useNow(1_000)
  if (new Date(code.expiresAt) <= now) {
    return (
      <div className="grid justify-items-start gap-2 rounded-lg border p-3" role="status">
        <p>This code has expired.</p>
        <Button type="button" size="sm" disabled={busy} onClick={onNew}>
          {busy ? <Loader2Icon className="animate-spin" /> : <KeyRoundIcon />}
          New code
        </Button>
      </div>
    )
  }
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

/** "Swiping starts at 7:13 PM", or tomorrow at it, in the reader's own time zone. */
function startWords(at: Date | string): string {
  const starts = new Date(at)
  return `Swiping starts ${starts.toDateString() === new Date().toDateString() ? "" : "tomorrow "}at ${formatClockTime(starts)}.`
}

function discoveryWords({ discovery, app: which }: AppOnDashboard, filters: DatingDashboard["filters"]): string {
  const app = appName(which)
  const wanted = `${filters.maxDistanceKm} km, ages ${filters.ageMin} to ${filters.ageMax}`
  if (discovery.state === "setting") return `Setting ${app} to ${wanted} now.`
  if (discovery.state === "owed") return `${app} is set to ${wanted} once the phone is free.`
  if (discovery.state === "set") return `${app} set to ${discovery.distance}, ages ${discovery.ageMin} to ${discovery.ageMax}${discovery.at ? `, ${whenWords(discovery.at)}` : ""}.`
  if (discovery.state === "failed") return `Setting ${app}'s distance and ages failed${discovery.at ? ` ${whenWords(discovery.at)}` : ""}: ${discovery.error} Change a setting or click Resume to try again.`
  return `Not set on ${app} yet. The phone sets ${wanted} once it is paired.`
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
 * One app's Swiping: whether the loop runs and why it stopped, this hour's
 * swipes and messages against their limits, what the app's own distance and
 * ages were set to, and what the phone is doing there now. The rules
 * themselves live in the Dating settings.
 */
export function SwipingDetails({ data, app, onFillIn }: { data: DatingDashboard; app: AppOnDashboard; onFillIn: () => void }) {
  const { rules, hour, walks } = app
  const current = walks.current
  const lastFailed = walks.recent.find((walk) => walk.status === "failed")
  return (
    <>
      <p className="text-muted-foreground">
        {app.running
          ? `Running since ${whenWords(app.runningSince)}${app.startedBy === "schedule" ? ", started by the schedule" : ""}. The AI swipes and drafts with the phone in your pocket until ${
              app.startedBy === "schedule" && rules.windows.length ? `its hours end (${swipeWindowWords(rules.windows)}), Stop or a limit` : "Stop or a limit"
            }.`
          : app.stopWhy
            ? `Stopped${app.stopWhyAt ? ` at ${whenWords(app.stopWhyAt)}` : ""}: ${app.stopWhy}${app.swipesAgain ? " Swiping starts again by itself once the likes are back. Stop swiping calls that off." : ""}`
            : "Start swiping, at the top of the list of leads, lets the AI read cards and like or pass them, at a person's pace, until Stop or a limit."}
      </p>
      {app.hold ? (
        <p>
          {app.hold.why === "break"
            ? `On a break until ${formatClockTime(app.hold.until)}.`
            : `Waiting: ${app.hold.leads === 1 ? "1 lead needs" : `${app.hold.leads} leads need`} you. Swiping goes on at ${app.hold.goesOnAt}.`}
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
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Swipes today</dt>
        <dd className="text-right tabular-nums">
          {hour.swipesToday} of {rules.swipesPerDay}
        </dd>
        {rules.likesPerDay === null ? null : (
          <>
            <dt className="text-muted-foreground">Likes today</dt>
            <dd className="text-right tabular-nums">
              {hour.likesToday} of {rules.likesPerDay}
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">Swipes this hour</dt>
        <dd className="text-right tabular-nums">
          {hour.swipes} of {rules.swipesPerHour}
        </dd>
        <dt className="text-muted-foreground">Messages this hour</dt>
        <dd className="text-right tabular-nums">
          {hour.messages} of {rules.messagesPerHour}
        </dd>
      </dl>
      <p className="text-muted-foreground">{discoveryWords(app, data.filters)}</p>
      {app.app === "facebook" ? (
        <p className="text-muted-foreground">
          Facebook Dating's pace: at most {FACEBOOK_PACE.swipesPerDay} swipes a day and {FACEBOOK_PACE.swipesPerHour} an hour, {FACEBOOK_PACE.gapMs.min / 1000} to {FACEBOOK_PACE.gapMs.max / 1000} seconds apart, because a ban there loses your whole Facebook account.
        </p>
      ) : null}
      {current ? (
        <p className="text-muted-foreground">
          <Loader2Icon className="mr-1.5 inline size-4 animate-spin" />
          On the phone now: {WALK_WORDS[current.kind].toLowerCase()}
          {walks.waiting ? `, then ${walks.waiting} more` : ""}.
        </p>
      ) : walks.waiting ? (
        <p className="text-muted-foreground">{walks.waiting} waiting for the phone.</p>
      ) : null}
      {lastFailed && !current ? (
        <p className="text-muted-foreground">
          Last problem, {whenWords(lastFailed.finishedAt)}: {WALK_WORDS[lastFailed.kind].toLowerCase()} failed. {lastFailed.error}
        </p>
      ) : null}
    </>
  )
}

/** What the AI cost this month against the one cap, and how many of the member's swipes it learns from. Both count every app. */
export function AiDetails({ data }: { data: DatingDashboard }) {
  return (
    <>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Spent this month{data.apps.length > 1 ? ", on every app" : ""}</dt>
        <dd className="text-right tabular-nums">
          {dollars(data.spend.dollars)} of ${data.spend.capDollars}
        </dd>
      </dl>
      <p className="text-muted-foreground">
        {data.learningFrom
          ? `Learning from ${data.learningFrom} of your swipes: the cards where you liked or passed against the AI's score, or clicked Wrong call.`
          : "Not learning from your swipes yet. Like or pass a card against the AI's score and it is shown as an example next time."}
      </p>
    </>
  )
}
