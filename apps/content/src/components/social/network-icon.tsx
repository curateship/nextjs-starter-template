import { NETWORK_ICONS } from "@/lib/social/network-icons"
import type { Network } from "@/lib/social/networks"

/** A network's mark, the same size as the text beside it. Drawn before its card's name in the project's left column and before its name in the middle column's header. */
export function NetworkIcon({ network }: { network: Network }) {
  const Icon = NETWORK_ICONS[network]
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
}
