import { CopyIcon, ExternalLinkIcon, EyeIcon, EyeOffIcon, PlayIcon, StarIcon, StarOffIcon } from "lucide-react"

import { CopyTraderView } from "@/components/copy-trade/copy-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { followTraderList, setTradersHidden, tryCopyOf } from "@/lib/api/trade/copy-trade"
import type { RunningCopy } from "@/lib/copy-trade/trader"

/** The star, where the thing it stars is already said. */
export const starWords = (following: boolean) => (following ? "Remove from favorites" : "Favorite")

/**
 * Everything that can be done to a trader, once: the footer of its record and
 * a right-click on its row both draw this list.
 */
export function traderActions({
  trader,
  running,
  copiesUnread = false,
  busy,
  act,
  onChanged,
  onOpenCopy,
}: {
  trader: { address: string; name: string; following: boolean; hidden: boolean }
  /** This account's copies of the trader that are not stopped. */
  running: readonly RunningCopy[]
  /** Until the copies are read it can't say whether one runs already. */
  copiesUnread?: boolean
  busy: boolean
  /** Runs a change, then reads what it changed again. */
  act: (work: () => Promise<unknown>) => void
  onChanged: () => Promise<unknown>
  onOpenCopy: (id: string) => void
}): RecordAction[] {
  const { address, name, following, hidden } = trader
  const real = running.find((copy) => copy.money === "real")
  const mine = real ?? running.find((copy) => copy.money === "practice")
  return [
    ...(mine
      ? [
          {
            tick: "open-copy",
            label: "Open your copy",
            short: "Your copy",
            icon: CopyIcon,
            primary: true,
            act: () => onOpenCopy(mine.id),
          },
        ]
      : []),
    // A practice copy doesn't stand in the way of a real one beside it.
    ...(real
      ? []
      : [
          {
            tick: "copy",
            label: "Copy",
            icon: CopyIcon,
            primary: !mine,
            busy: copiesUnread,
            view: (dropdown) => (
              <CopyTraderView dropdown={dropdown} address={address} name={name} onStarted={onChanged} />
            ),
          } satisfies RecordAction,
        ]),
    ...(mine
      ? []
      : [
          {
            tick: "practice",
            label: "Try with practice money",
            short: "Practice",
            icon: PlayIcon,
            busy,
            act: () =>
              act(async () => {
                const { id } = await tryCopyOf(address)
                onOpenCopy(id)
              }),
          },
        ]),
    {
      tick: "follow",
      label: starWords(following),
      short: following ? "Unfavorite" : "Favorite",
      icon: following ? StarOffIcon : StarIcon,
      busy,
      act: () => act(() => followTraderList([address], !following)),
    },
    {
      tick: "hide",
      label: hidden ? "Show this wallet again" : "Hide this wallet",
      short: hidden ? "Show" : "Hide",
      icon: hidden ? EyeIcon : EyeOffIcon,
      busy,
      act: () => act(() => setTradersHidden([address], !hidden)),
    },
    {
      tick: "hyperliquid",
      label: "Open on Hyperliquid",
      short: "Hyperliquid",
      icon: ExternalLinkIcon,
      act: () =>
        window.open(`https://app.hyperliquid.xyz/explorer/address/${address}`, "_blank", "noopener,noreferrer"),
    },
  ]
}
