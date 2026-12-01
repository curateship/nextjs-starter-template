import { Link } from "@tanstack/react-router"

import { settingsMention } from "@/lib/content-app/settings-words"

/**
 * A message that names a Settings tab, with the name as a link to it, so "No
 * Google Gemini key is saved - add one in Settings → AI" on a failed run is
 * one press from the key's box (polish batch 9, 30 Nov 2026; Assets' voice
 * note links the same way). The link takes the colour of the words round it.
 * Words that name no tab are drawn as they are.
 */
export function SettingsWords({ words }: { words: string }) {
  const found = settingsMention(words)
  if (!found) return <>{words}</>
  return (
    <>
      {found.before}
      <Link to="/admin/settings/$tab" params={{ tab: found.tab }} className="font-medium underline underline-offset-2">
        {found.name}
      </Link>
      {found.after}
    </>
  )
}
