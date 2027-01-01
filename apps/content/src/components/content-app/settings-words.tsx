import { Link } from "@tanstack/react-router"

import { SettingLink } from "@/components/content-app/app-settings/open-setting"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { textLinkClassName } from "@/components/content-app/text-link"
import { settingsMention } from "@/lib/content-app/settings-words"

/**
 * A message that names a setting, with the name as a link to it, so "No
 * Google Gemini key is saved - add one in Settings → AI" on a failed run is
 * one click from the key's box (polish batch 9, 30 Nov 2026; Assets' voice
 * note links the same way). The link takes the colour of the words round it.
 * Words that name none are drawn as they are.
 */
export function SettingsWords({ words }: { words: string }) {
  // A guest has no settings to go to.
  const guest = usePromoGuest()
  const found = guest ? null : settingsMention(words)
  if (!found) return <>{words}</>
  return (
    <>
      {found.before}
      {found.setting === "ai" ? (
        <Link to="/admin/settings/$tab" params={{ tab: "ai" }} className={textLinkClassName}>
          {found.name}
        </Link>
      ) : (
        <SettingLink setting={found.setting}>{found.name}</SettingLink>
      )}
      {found.after}
    </>
  )
}
