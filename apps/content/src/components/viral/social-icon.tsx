import { NETWORK_ICONS } from "@/lib/social/network-icons"
import type { CreatorPlatform } from "@/lib/viral/creators"
import type { TextSocial } from "@/lib/viral/socials"

/**
 * A network's real logo, the same size as the text beside it, as Promote's
 * network marks are (`NETWORK_ICONS`): before a find's title on the right,
 * and on a Vault idea, which may have come from YouTube, X, Reddit or
 * LinkedIn before Research read Instagram alone.
 */
export function SocialIcon({
  social,
  className = "size-4 shrink-0 text-muted-foreground",
}: {
  social: CreatorPlatform | TextSocial
  className?: string
}) {
  const Mark = NETWORK_ICONS[social]
  return <Mark className={className} aria-hidden="true" />
}
