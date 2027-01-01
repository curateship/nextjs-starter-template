import { TextLink } from "@/components/pomodoro/text-link"
import { SETTINGS_TABS, type SettingsTab } from "@/lib/pomodoro/settings-tabs"

/** "Settings › Profile": a link to one Settings tab, naming it, so nobody opens the wrong one. */
export function SettingsLink({ tab, onClick }: { tab: SettingsTab; onClick?: () => void }) {
  return (
    <TextLink to="/settings" search={{ tab }} onClick={onClick}>
      Settings &rsaquo; {SETTINGS_TABS.find((entry) => entry.key === tab)?.label}
    </TextLink>
  )
}
