import { FilmIcon, LightbulbIcon } from "lucide-react"

import { SocialIcon } from "@/components/viral/social-icon"
import type { VaultItem } from "@/lib/api/viral/viral-vault"

/**
 * What stands in for an idea's cover when it has none: a film for a video,
 * the network's mark for a post, a light bulb for one you typed.
 */
export function VaultIdeaIcon({ item }: { item: Pick<VaultItem, "kind" | "platform"> }) {
  return (
    <span className="grid size-full place-items-center">
      {item.kind === "own" || !item.platform ? (
        <LightbulbIcon className="size-3.5 text-muted-foreground" />
      ) : item.kind === "post" ? (
        <SocialIcon social={item.platform} />
      ) : (
        <FilmIcon className="size-3.5 text-muted-foreground" />
      )}
    </span>
  )
}
