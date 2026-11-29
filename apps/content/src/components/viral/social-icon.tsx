import { NETWORK_ICONS } from "@/lib/social/network-icons"
import type { CreatorPlatform } from "@/lib/viral/creators"
import type { Social } from "@/lib/viral/socials"

/**
 * A social's real logo, the same size as the text beside it, as Promote's
 * network marks are (`NETWORK_ICONS`): on its row in the project page's
 * Socials block and before a video's title in the right panel. Instagram
 * shows only for a pasted reel.
 */
export function SocialIcon({
  social,
  className = "size-4 shrink-0 text-muted-foreground",
}: {
  social: CreatorPlatform | Social
  className?: string
}) {
  const Mark = NETWORK_ICONS[social]
  return <Mark className={className} aria-hidden="true" />
}
