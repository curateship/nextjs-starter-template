import * as React from "react"
import { ArrowLeftIcon, ExternalLinkIcon, Loader2Icon, MonitorIcon, RefreshCwIcon, SquareIcon } from "lucide-react"

import { IconNameHint } from "@/components/content-app/icon-name-hint"
import { OUTLINED_TOOLBAR } from "@/components/content-app/list-header"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import {
  getProfileErrorMessage,
  loadProfileBrowser,
  profileJob,
  stopWaitingForBrowser,
  type ProfileBrowser,
  type ProfileRow,
} from "@/lib/api/browser/profiles"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** How often the panel reads the saved state. */
const POLL_MS = 2_000

/** A header button's words, dropped for its icon alone when the middle is narrow, as New profile's are. */
const WORDS = "@max-3xl:sr-only"

/**
 * A profile's browser in the middle panel of Anti Detect's Profiles, in place
 * of the list (Tyler, 22 Dec 2026: "Don't open this modal rather open it
 * within the middle panel itself"). Drawn with the profile's id as its key,
 * so another profile starts afresh.
 *
 * It frames Neko's own page with a name and a password already in its
 * address, so a person is let straight in and types neither. The address comes
 * from the session row and reaches only the signed-in admin who owns the
 * profile. A click on the picture takes the mouse and keyboard
 * (`containerEnv` in `src/server/browser/session.ts`).
 *
 * Opening, stopping and checking are jobs for the browser program; this panel
 * only reads the rows it writes. Going back to the list leaves the browser
 * running, so a sign-in is there the next time it is shown.
 *
 * An open waiting on a browser program that has stopped checking in says so,
 * with no spinner, and offers Stop waiting, which takes the open off the
 * queue (Polish/18 Part 4). Left alone, it opens when the program is back.
 *
 * On a Mac the address is the stream's own port on this computer. On the live
 * site it is `/browser-window/<session>/` under Content's own address, served
 * by Content Browser behind Content's sign-in, and the password in it is a
 * stand-in that the window's server swaps for the real one
 * (`src/server/browser/window-gateway.ts`).
 */
export function BrowserPanel({
  profile,
  backLabel = "Back to the profiles",
  onBack,
  onChanged,
  tools,
  strip,
}: {
  profile: ProfileRow
  /** Where the back arrow goes, in words: "Back to the email" when an email opened it. */
  backLabel?: string
  onBack: () => void
  /** The profiles have something new to show. */
  onChanged: () => Promise<void>
  /** More header buttons, drawn only while the picture shows: Type the code. Handed the class that drops a button's words when narrow. */
  tools?: (wordsClassName: string) => React.ReactNode
  /** Between the header and the picture: the email being made in this browser. */
  strip?: React.ReactNode
}) {
  const [browser, setBrowser] = React.useState<ProfileBrowser | null>(null)
  const [failure, setFailure] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState(false)
  const profileId = profile.id

  const read = React.useCallback(async () => {
    try {
      const next = await loadProfileBrowser(profileId)
      setBrowser(next)
      setFailure(null)
      return next
    } catch (error) {
      // Shown only before the first answer; after that the last one stays and the next read is two seconds away.
      setFailure(getProfileErrorMessage(error))
      return null
    }
  }, [profileId])

  // The profiles show the browser's state and the signed-in name, so they are
  // read again when the browser opens or stops by itself, and the moment a
  // check finishes. Kept in a ref so the timer is not restarted every time
  // the list hands down a new function.
  const onChangedRef = React.useRef(onChanged)
  React.useEffect(() => {
    onChangedRef.current = onChanged
  })

  React.useEffect(() => {
    let live = true
    let last: ProfileBrowser | null = null
    const tick = async () => {
      const next = await read()
      if (!live || !next) return
      const was = last
      last = next
      if (was && (was.state !== next.state || (was.checking && !next.checking))) void onChangedRef.current()
    }
    void tick()
    const timer = setInterval(tick, POLL_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [read])

  // The picture is a page of its own and keeps every pointer move over it, so
  // a side panel dragged wider stopped at its edge. A press that starts
  // outside the picture passes over it until it is let go.
  const [pressing, setPressing] = React.useState(false)
  React.useEffect(() => {
    const press = () => setPressing(true)
    const release = () => setPressing(false)
    window.addEventListener("pointerdown", press, true)
    window.addEventListener("pointerup", release, true)
    window.addEventListener("pointercancel", release, true)
    return () => {
      window.removeEventListener("pointerdown", press, true)
      window.removeEventListener("pointerup", release, true)
      window.removeEventListener("pointercancel", release, true)
    }
  }, [])

  async function ask(kind: "open" | "close" | "check" | "stop-waiting") {
    setAsking(true)
    try {
      if (kind === "stop-waiting") await stopWaitingForBrowser(profileId)
      else await profileJob(profileId, kind)
      await read()
      await onChanged()
    } catch (error) {
      showErrorToast(getProfileErrorMessage(error))
    } finally {
      setAsking(false)
    }
  }

  const state = browser?.state
  // Nothing is opening or stopping it: the browser program has stopped checking in, and there is no container.
  const programStopped = browser?.waitingFor === "program-stopped"
  // The picture goes as soon as a close is asked for, rather than the stream dying inside the frame.
  const closing = Boolean(browser?.closing) && state !== "stopped" && !programStopped
  const windowUrl = state === "open" && !closing ? browser?.windowUrl : null

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <DashboardCardHeader className={OUTLINED_TOOLBAR}>
        <PanelReopenButton side="left" label="Show the page" />
        <Hint label={backLabel}>
          <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={backLabel} onClick={onBack}>
            <ArrowLeftIcon />
          </Button>
        </Hint>
        <h2 className={cn("min-w-0 flex-1 truncate", dashboardCardHeadingClassName)}>{profile.name}</h2>
        {/* Not while the browser program is stopped: a stop would only wait behind the open. Stop waiting is below. */}
        {state && state !== "stopped" && !closing && !programStopped ? (
          <IconNameHint label="Stop the browser">
            <DashboardToolbarButton
              type="button"
              variant="outline"
              disabled={asking}
              onClick={() => void ask("close")}
            >
              <SquareIcon />
              <span className={WORDS}>Stop the browser</span>
            </DashboardToolbarButton>
          </IconNameHint>
        ) : null}
        {windowUrl ? (
          <>
            {tools?.(WORDS)}
            <IconNameHint label="Open in a new tab">
              <DashboardToolbarButton variant="outline" asChild>
                <a href={windowUrl} target="_blank" rel="noreferrer">
                  <ExternalLinkIcon />
                  <span className={WORDS}>Open in a new tab</span>
                </a>
              </DashboardToolbarButton>
            </IconNameHint>
            <Hint label="Visits each site this profile has an account on">
              <DashboardToolbarButton
                type="button"
                variant="outline"
                disabled={asking || browser?.checking}
                onClick={() => void ask("check")}
              >
                {browser?.checking ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
                <span className={WORDS}>Check who is signed in</span>
              </DashboardToolbarButton>
            </Hint>
          </>
        ) : null}
        <PanelReopenButton side="right" label="Show the profile" />
      </DashboardCardHeader>
      {strip}
      {windowUrl ? (
        <iframe
          title={`${profile.name} browser`}
          src={windowUrl}
          allow="autoplay; clipboard-read; clipboard-write; fullscreen"
          className={cn("min-h-0 w-full flex-1", pressing && "pointer-events-none")}
        />
      ) : !browser && failure ? (
        <ErrorRow message={failure} onRetry={() => void read()} />
      ) : (
        <div role="status" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm">
          {state === "stopped" ? (
            <>
              <p className="max-w-md text-muted-foreground">
                {browser?.lastError ? `The browser did not open. ${browser.lastError}` : "The browser is not running."}
              </p>
              <Button type="button" disabled={asking} onClick={() => void ask("open")}>
                <MonitorIcon />
                Open browser
              </Button>
            </>
          ) : programStopped ? (
            <>
              <p className="max-w-md text-muted-foreground">The browser program is not running. The browser opens when it is back.</p>
              <Button type="button" variant="outline" disabled={asking} onClick={() => void ask("stop-waiting")}>
                <SquareIcon />
                Stop waiting
              </Button>
            </>
          ) : (
            <>
              <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
              <p className="max-w-md text-muted-foreground">{waitingWords(browser, closing)}</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** What the panel is waiting for, in words. */
function waitingWords(browser: ProfileBrowser | null, closing: boolean): string {
  if (closing) return "Stopping the browser. It gets ten seconds to save its cookies first."
  if (!browser) return "Looking at the browser."
  if (browser.waitingFor === "container") {
    return "Starting the browser. The container comes up, then its screen, then Firefox. That takes 30 to 90 seconds."
  }
  if (browser.waitingFor === "image") {
    return "The server is building the browser after an update. That takes about ten minutes, once, and the browser opens by itself when it is done."
  }
  // A browser program that has stopped checking in has its own line and no spinner, above.
  return "Waiting for the browser program to pick this up."
}
