import * as React from "react"
import { CameraIcon, KeyRoundIcon, Loader2Icon, MonitorSmartphoneIcon, MousePointerClickIcon, SmartphoneIcon, Trash2Icon, UnplugIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { ActionQuestion } from "@/components/shared/action-question"
import { DropdownView } from "@/components/shared/dropdown-view"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type ActionView, type RecordAction } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { forgetAppButton, loadPhoneScreen, switchDateInControl, takePicture, unpair, type PhoneScreenData, type PhoneView } from "@/lib/api/dating/phone"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, stopReasonWords } from "@/lib/dating/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { goToAnswer } from "./chat-notice"
import { MissingButtons } from "./missing-buttons"
import { PairCodeView } from "./pair-phone"
import { appList, appNames, appsOnPhone, chatAppsOnPhone } from "./phone-apps"
import { AiCard, PhoneDetails, PhoneLog, StopsCard, SwipingCard, whereWords } from "./phone-cards"
import { ScreenWindow } from "./screen-window"
import { StoppedLines } from "./stopped-lines"
import { useDating } from "./use-dating"
import { useVisiblePolling } from "./use-visible-polling"

/** The phone is read again this often while it is open, so a check-in or a finished step shows by itself. */
const EVERY_MS = 4_000

/** What only the open phone shows: its steps and jobs, its stops, and the buttons Date knows or misses. */
export function usePhoneScreen() {
  const [screen, setScreen] = React.useState<PhoneScreenData | null>(null)
  // Why the first read failed. A later one keeps what is shown.
  const [error, setError] = React.useState<string | null>(null)
  /** None yet, or whether the last read worked or failed. */
  const reads = React.useRef<"none" | "work" | "fail">("none")
  const read = React.useCallback(
    (live: () => boolean) =>
      loadPhoneScreen().then(
        (next) => {
          reads.current = "work"
          if (!live()) return
          setScreen(next)
          setError(null)
        },
        (failure: unknown) => {
          if (!live()) return
          // With nothing to show yet, the panel itself says it. After that it is said once, until a read works again.
          if (reads.current === "none") setError(datingErrorMessage(failure))
          else if (reads.current === "work") {
            reads.current = "fail"
            showErrorToast(datingErrorMessage(failure))
          }
        }
      ),
    []
  )
  useVisiblePolling(read, EVERY_MS)
  return { screen, error, readAgain: React.useCallback(() => read(() => true), [read]) }
}

/**
 * An open phone (section F of "Polish/01"): Details first, then for each app on
 * it Swiping and its stops, then the AI and what the phone did. An app one of
 * its own screens stopped turns the header's dot orange, and the notice with
 * Resume is at the top. What can be done to the phone is in its footer.
 */
export function PhoneRecord({ phone }: { phone: PhoneView }) {
  const { data, busy, act, openMenu } = useDating()
  const { screen, error, readAgain } = usePhoneScreen()
  const { start, asked } = useRowActions()
  const [watching, setWatching] = React.useState(false)
  const apps = appsOnPhone(data, phone.id)
  const chatApps = chatAppsOnPhone(data, phone.id)
  const every = [...apps, ...chatApps]
  const names = every.map((app) => app.app)
  const stopped = phone.paired ? every.filter((app) => app.stopped) : []
  const missing = phone.paired ? apps.filter((app) => screen?.buttons[app.app]?.missing.length) : []
  const named = apps.length > 1

  /** Does it, then reads the phone again with the dashboard. */
  const change = (key: string, work: () => Promise<unknown>) =>
    act(key, async () => {
      await work()
      await readAgain()
    })

  // A code made for any app on the phone pairs the phone again for all of them.
  const newCode: RecordAction = { tick: "code", label: phone.paired ? "New code" : "Pair it again", short: phone.paired ? "Code" : "Pair", icon: KeyRoundIcon, view: (dropdown) => <PairCodeView {...dropdown} app={names[0]} /> }
  const learned = apps.some((app) => screen?.buttons[app.app]?.learned.length)
  const actions: RecordAction[] = phone.paired
    ? [
        { tick: "screen", label: "Screen window", short: "Screen", icon: MonitorSmartphoneIcon, primary: true, act: () => setWatching(true) },
        { tick: "picture", label: "Picture of the screen", short: "Picture", icon: CameraIcon, busy: busy === `picture:${phone.id}`, act: () => void change(`picture:${phone.id}`, () => takePicture(phone.id)) },
        ...(names.length ? [newCode] : []),
        ...(learned
          ? [{ tick: "buttons", label: "Delete buttons", short: "Buttons", icon: MousePointerClickIcon, view: (dropdown: ActionView) => <LearnedButtons {...dropdown} apps={apps.map((app) => app.app)} change={change} /> }]
          : []),
        {
          tick: "unpair",
          label: "Unpair",
          icon: UnplugIcon,
          destructive: true,
          view: (dropdown) => (
            <ActionQuestion
              {...dropdown}
              title={`Unpair ${phone.name}?`}
              description={`Its key stops working at once and everything waiting for it is cancelled${names.length > 1 ? `, on ${appList(names)}` : ""}. What it read stays. Pair it again with a new code to use it.`}
              confirmLabel="Unpair"
              destructive
              describeError={datingErrorMessage}
              work={() => change("unpair", () => unpair(phone.id))}
            />
          ),
        },
      ]
    : names.length
      ? [{ ...newCode, primary: true }]
      : []

  return (
    <>
      <RecordFrame
        avatar={<SmartphoneIcon />}
        title={phone.name}
        line={appNames(names) || "No app on it"}
        status={{ label: whereWords(phone), dot: phone.here ? "bg-emerald-500" : "bg-muted-foreground/50" }}
        hideLabel="Hide the phone"
        footer={actions.length ? <RecordFooter kind="dating-phone" defaults={["screen", "picture", "code"]} label="More for this phone" actions={actions} /> : null}
        body={
          <>
            {stopped.map((app) => (
              <RecordNotice key={app.app} onClick={() => goToAnswer("stopped")}>
                {appName(app.app)} stopped. {stopReasonWords(app.stopped!.reason, app.app)}.
              </RecordNotice>
            ))}
            {missing.map((app) => (
              <RecordNotice key={app.app} onClick={() => goToAnswer("missing-button")}>
                Date can't find a button on {appName(app.app)}.
              </RecordNotice>
            ))}
            {stopped.length ? <StoppedLines apps={stopped} className="rounded-lg border" /> : null}
            {missing.map((app) => (
              <MissingButtons key={app.app} app={app.app} missing={screen!.buttons[app.app]!.missing} stopped={app.stopped !== null} start={start} change={change} />
            ))}
            <RecordDetails storageId="date-phone-details">
              <PhoneDetails phone={phone} apps={apps} chatApps={chatApps} walks={screen?.walks ?? null} paused={data.everythingPaused} onControl={(on) => void change("control", () => switchDateInControl(phone.id, on))} />
            </RecordDetails>
            {apps.map((app) => (
              <React.Fragment key={app.app}>
                <SwipingCard app={app} named={named} onFillIn={() => openMenu("you")} />
                {screen ? <StopsCard app={app.app} named={named} stops={screen.stops[app.app] ?? []} /> : null}
              </React.Fragment>
            ))}
            {apps.length ? <AiCard /> : null}
            {screen ? <PhoneLog apps={names} actions={screen.phones.find((each) => each.phone.id === phone.id)?.actions ?? []} walks={screen.walks} /> : error ? <ErrorRow message={error} onRetry={() => void readAgain()} /> : null}
          </>
        }
      />
      {asked}
      {watching ? <ScreenWindow phone={phone} onClose={() => setWatching(false)} /> : null}
    </>
  )
}

/** The buttons the member showed Date on a picture, for the apps on one phone, each with Delete (part 32 of "features/10"). */
function LearnedButtons({ apps, change, back, onLeave }: ActionView & { apps: ReturnType<typeof appsOnPhone>[number]["app"][]; change: (key: string, work: () => Promise<unknown>) => Promise<boolean> }) {
  const { busy } = useDating()
  const { screen, error, readAgain } = usePhoneScreen()
  const learned = apps.flatMap((app) => (screen?.buttons[app]?.learned ?? []).map((button) => ({ ...button, app })))
  return (
    <DropdownView title="Buttons you showed Date" tip="Delete one and Date looks for the app's own button again." back={back} onLeave={onLeave} flush>
      {!screen ? (
        error ? <ErrorRow message={error} onRetry={() => void readAgain()} /> : <div className="min-h-11" aria-busy="true" />
      ) : learned.length ? (
        <ul className="grid p-1.5">
          {learned.map(({ app, button, name, words }) => {
            const key = `forget:${app}:${button}`
            return (
              <li key={key} className="flex min-h-11 items-center gap-3 px-1.5 text-sm">
                <span className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate">{apps.length > 1 ? `${appName(app)}: ${name}` : name}</span>
                  <span className="truncate text-xs text-muted-foreground">"{words}"</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive"
                  aria-label={`Delete ${appName(app)}'s ${name}`}
                  disabled={busy === key}
                  onClick={() =>
                    void change(key, async () => {
                      await forgetAppButton(app, button)
                      await readAgain()
                    })
                  }
                >
                  {busy === key ? <Loader2Icon className="animate-spin" /> : <Trash2Icon />}
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="p-3 text-sm text-muted-foreground">None left.</p>
      )}
    </DropdownView>
  )
}
