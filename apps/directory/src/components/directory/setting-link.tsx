import { Link } from "@tanstack/react-router"

import type { DASHBOARD_SETTINGS, DashboardSetting } from "@/lib/directory/setting-names"
import { cn } from "@/lib/utils"

type Dashboards = keyof typeof DASHBOARD_SETTINGS

/**
 * Opens one row of a dashboard's left ⋮, for words that send somebody to a
 * setting. With no `on` it is the dashboard on screen, and the list, its
 * filters and the open record stay as they are.
 */
export function SettingLink<On extends Dashboards>({
  on,
  setting,
  className,
  children,
}: {
  on?: On
  setting: DashboardSetting<On>
  className?: string
  children: React.ReactNode
}) {
  return (
    <Link
      to={(on ? `/admin/${on}` : ".") as "/admin/listings"}
      search={(on ? { setting } : (now: Record<string, unknown>) => ({ ...now, setting })) as never}
      className={cn("font-medium underline underline-offset-2", className)}
    >
      {children}
    </Link>
  )
}
