import { Loader2Icon, PlayIcon, TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { DATING_APP_WORDS, stopReasonWords, type DatingApp } from "@/lib/dating/options"
import { cn } from "@/lib/utils"

import { phoneOf } from "./phone-apps"
import type { OpenPicture } from "./picture-dialog"
import { comingWords } from "./words"

/**
 * One red line for each app one of its own screens stopped: why, what it
 * showed, and Resume. At the top of Overview, and of Leads, Matches and Dates
 * under the list's header.
 */
export function StoppedLines({
  data,
  apps,
  busy,
  className,
  gap,
  onResume,
  onOpenPicture,
}: {
  data: DatingDashboard
  /** The apps to speak for: the tab's, or all of them. */
  apps: DatingDashboard["apps"]
  busy: string | null
  className?: string
  /** Room under each line, where it stands apart from what is below. */
  gap?: string
  onResume: (app: DatingApp) => void
  onOpenPicture: (picture: OpenPicture) => void
}) {
  return apps.map((item) => {
    const { app, stopped } = item
    if (!stopped || !phoneOf(data, item)) return null
    const appName = DATING_APP_WORDS[app].name
    const why = stopReasonWords(stopped.reason, app)
    const pictureId = stopped.pictureId
    return (
      <div key={app} role="alert" className={cn("flex flex-wrap items-center gap-2 border-b bg-destructive/10 px-4 py-2 text-sm", className)} style={{ marginBottom: gap }}>
        <TriangleAlertIcon className="size-4 shrink-0 text-destructive" aria-hidden />
        <span className="min-w-56 flex-1">
          <span className="font-medium">{why}.</span>{" "}
          {stopped.lookAgainAt
            ? `Date looks at ${appName} again by itself ${comingWords(stopped.lookAgainAt)}. Resume looks now.`
            : `Nothing runs on ${appName} until you sort it out on the phone and click Resume.`}
        </span>
        {pictureId ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenPicture({ id: pictureId, title: `What ${appName} showed`, description: why })}>
            See what {appName} showed
          </Button>
        ) : null}
        <Button type="button" size="sm" disabled={busy === `resume:${app}`} onClick={() => onResume(app)}>
          {busy === `resume:${app}` ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
          Resume
        </Button>
      </div>
    )
  })
}
