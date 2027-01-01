import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"

import { textLinkClassName } from "@/components/content-app/text-link"
import { useShowLeftPanel } from "@/components/shared/three-panels"
import { settingPlace, type AppSetting, type SettingsDashboard, type YoutubeFailure } from "@/lib/content-app/app-settings"

/** What the left ⋮ is asked to open on. */
export type SettingAsk = { setting: AppSetting; youtubeFailure?: YoutubeFailure }

/** The dashboard on screen whose ⋮ can be opened from anywhere on it. Only one shows at a time. */
let opener: { dashboard: SettingsDashboard; open: (ask: SettingAsk) => void } | null = null

/** Opens the ⋮ here at a setting. False when the page has no left panel holding it. */
export function openSettingHere(setting: AppSetting): boolean {
  const here = opener
  if (here?.dashboard !== settingPlace(setting).dashboard) return false
  // After the click: with the ⋮ already open, the same click is one outside it, which shuts it.
  setTimeout(() => here.open({ setting }))
  return true
}

/**
 * Lets links anywhere on a dashboard, and its address (`?settings=behaviour`),
 * open its left ⋮ at one setting (`workspace/docs/where-settings-live.md`).
 * Drawn inside the left panel, since only there can a shut panel be opened
 * first. The address forgets the setting as it opens, so a reload, or coming
 * back to Projects, doesn't open it again.
 */
export function SettingsOpener({
  dashboard,
  asked,
  failure,
  onAsk,
}: {
  dashboard: SettingsDashboard
  /** The setting the address asks for. */
  asked: AppSetting | undefined
  failure?: YoutubeFailure
  onAsk: (ask: SettingAsk) => void
}) {
  const showLeft = useShowLeftPanel()
  const navigate = useNavigate()
  const openRef = React.useRef<(ask: SettingAsk) => void>(() => {})
  React.useEffect(() => {
    openRef.current = (ask) => {
      showLeft?.()
      onAsk(ask)
    }
  })
  React.useEffect(() => {
    const mine = { dashboard, open: (ask: SettingAsk) => openRef.current(ask) }
    opener = mine
    return () => {
      if (opener === mine) opener = null
    }
  }, [dashboard])
  React.useEffect(() => {
    if (!asked) return
    openRef.current({ setting: asked, youtubeFailure: failure })
    void navigate({
      to: ".",
      replace: true,
      search: (previous: Record<string, unknown>) => ({ ...previous, settings: undefined, youtube_error: undefined }),
    })
  }, [asked, failure, navigate])
  return null
}

/**
 * A link to one of Content's own settings. On the dashboard that holds it, the
 * left ⋮ opens there and the page stays as it is. Anywhere else it goes to that
 * dashboard first.
 */
export const SettingLink = React.forwardRef<
  HTMLAnchorElement,
  { setting: AppSetting; className?: string; children: React.ReactNode } & Omit<React.ComponentProps<"a">, "href" | "onClick" | "ref">
>(function SettingLink({ setting, className = textLinkClassName, children, ...props }, ref) {
  return (
    <Link
      ref={ref}
      to={settingPlace(setting).dashboard === "projects" ? "/admin/projects" : "/admin/anti-detect"}
      search={{ settings: setting }}
      className={className}
      onClick={(event) => {
        // Opened in a tab of its own, it goes by its address.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        if (openSettingHere(setting)) event.preventDefault()
      }}
      {...props}
    >
      {children}
    </Link>
  )
})
