import { Loader2Icon, PlayIcon, TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { resume } from "@/lib/api/dating/phone"
import { appName, isChatApp, stopReasonWords } from "@/lib/dating/options"
import { cn } from "@/lib/utils"

import { phoneOf } from "./phone-apps"
import { useDating } from "./use-dating"
import { resumeWords } from "./words"

/** Any app that one of its own screens can stop. */
type StoppableApp = Pick<DatingDashboard["apps"][number] | DatingDashboard["chatApps"][number], "app" | "stopped" | "phoneId">

/**
 * The one notice for an app one of its own screens stopped (part 14 of
 * "Polish/01"): why, what it showed, and Resume. At the top of Overview, under
 * the lists' header, and in the open phone.
 */
export function StoppedLines({ apps, className, gap }: { /** The apps to speak for: the tab's or all of them, and the chat apps. */ apps: readonly StoppableApp[]; className?: string; /** Room under each line, where it stands apart from what is below. */ gap?: string }) {
  const { data, busy, act, openPicture } = useDating()
  return apps.map((item) => {
    const { app, stopped } = item
    if (!stopped || !phoneOf(data, item)) return null
    const onApp = appName(app)
    const why = stopReasonWords(stopped.reason, app)
    const pictureId = stopped.pictureId
    return (
      <div key={app} role="alert" data-answers="stopped" className={cn("flex shrink-0 flex-wrap items-center gap-2 border-b bg-destructive/10 px-4 py-2 text-sm", className)} style={{ marginBottom: gap }}>
        <TriangleAlertIcon className="size-4 shrink-0 text-destructive" aria-hidden />
        <span className="min-w-56 flex-1">
          <span className="font-medium">{why}.</span> {stopped.reason === "app_changed" && isChatApp(app) ? `${stopped.words}. ` : ""}
          {resumeWords(app, stopped)}
        </span>
        {pictureId ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => openPicture({ id: pictureId, title: `What ${onApp} showed`, description: why })}>
            See what {onApp} showed
          </Button>
        ) : null}
        <Button type="button" size="sm" disabled={busy === `resume:${app}`} onClick={() => void act(`resume:${app}`, () => resume(app))}>
          {busy === `resume:${app}` ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
          Resume
        </Button>
      </div>
    )
  })
}
