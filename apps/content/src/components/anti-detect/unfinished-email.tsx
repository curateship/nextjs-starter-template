import { MonitorIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useNow } from "@/components/video-assets/use-time-so-far"
import { EMAIL_PROVIDER_NAMES, EMAIL_TASK_LIFE_MS } from "@/lib/account-emails/tasks"
import type { UnfinishedEmail } from "@/lib/api/account-emails"
import { plural } from "@/lib/format/plural"

const HOUR_MS = 3_600_000

/**
 * Work on an email that somebody started in a profile's browser and left
 * (Polish/19 Part 31): on the profile's Email card, and on the email's Sign-in
 * card. It says how long is left before Content drops it, and goes by itself
 * once that time is up.
 */
export function UnfinishedEmailLine({ work, onShowBrowser }: { work: UnfinishedEmail; onShowBrowser?: () => void }) {
  const now = useNow(true)
  if (now === null) return null
  const left = new Date(work.createdAt).getTime() + EMAIL_TASK_LIFE_MS - now
  if (left <= 0) return null
  const what = work.kind === "sign_up" ? `${EMAIL_PROVIDER_NAMES[work.provider]} sign-up` : work.kind === "password" ? "new password" : "new recovery"
  const count = left >= HOUR_MS ? Math.floor(left / HOUR_MS) : Math.ceil(left / 60_000)
  return (
    <div className="grid gap-2">
      <p className="text-sm text-amber-600 dark:text-amber-400">
        A {what} is unfinished. Dropped in {count} {plural(count, left >= HOUR_MS ? "hour" : "minute")}.
      </p>
      {onShowBrowser ? (
        <Button type="button" variant="outline" size="sm" className="justify-self-start bg-background" onClick={onShowBrowser}>
          <MonitorIcon />
          Show browser
        </Button>
      ) : null}
    </div>
  )
}
