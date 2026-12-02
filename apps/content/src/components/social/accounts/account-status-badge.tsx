import { Badge } from "@/components/ui/badge"
import { accountStatusText, SIGNED_OUT_WARNING, UNKNOWN_STATUS_LABEL, type AccountStatusView } from "@/lib/social/account-status"

/**
 * An account's status as a badge, the same on the Reddit accounts dashboard
 * and the Projects dashboard. Said in words, so the colour is never the only
 * thing telling them apart. Banned is red; "Not read yet", when the app cannot
 * tell, is plain grey text rather than a status it does not have. At risk is
 * amber (Bans task, part 21), its words saying so as well as its colour.
 */
export function AccountStatusBadge({ view }: { view: AccountStatusView }) {
  if (!view.status) {
    return <span className="text-xs whitespace-nowrap text-muted-foreground">{UNKNOWN_STATUS_LABEL}</span>
  }
  const badge = (
    <Badge
      variant={
        view.status === "banned" ? "destructive" : view.status === "warming_up" || view.status === "at_risk" ? "outline" : "secondary"
      }
      className={view.status === "at_risk" ? "w-fit border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400" : "w-fit"}
    >
      {accountStatusText(view)}
    </Badge>
  )
  // Ready with nobody signed in says so beside it (polish batch 16); other warnings stay on the right panel.
  if (view.warning !== SIGNED_OUT_WARNING) return badge
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      {badge}
      <span className="text-xs text-amber-600 dark:text-amber-400">{SIGNED_OUT_WARNING}</span>
    </span>
  )
}
