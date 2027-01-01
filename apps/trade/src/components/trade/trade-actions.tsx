import {
  ChartCandlestickIcon,
  ImageDownIcon,
  ListXIcon,
  PlusIcon,
  ShieldIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import type { RecordAction } from "@/components/shared/record-footer"

/**
 * One order at a time goes to the exchange, and everything else waits for its
 * answer. The Positions rows say the same words.
 */
export const WAITING_ON_EXCHANGE = "Waiting on the exchange."

/**
 * Everything that can be done to an open trade and a finished one, each list
 * once: the right panel's footer and a right-click on the row both draw it.
 */
export function positionActions({
  owned,
  busy,
  onClose,
  onCloseAll,
  onAdd,
  onExits,
  onShare,
}: {
  /** A coin held outright, which is sold and has no stop or target. */
  owned: boolean
  busy: boolean
  onClose: () => void
  onCloseAll: () => void
  onAdd: () => void
  onExits: () => void
  onShare: () => void
}): RecordAction[] {
  const refusal = busy ? WAITING_ON_EXCHANGE : null
  return [
    { tick: "add", label: "Add to position", short: "Add", icon: PlusIcon, refusal, act: onAdd },
    ...(owned
      ? []
      : [{ tick: "exits", label: "Stop and exit", short: "Stop", icon: ShieldIcon, refusal, act: onExits }]),
    { tick: "share", label: "Share as a picture", short: "Share", icon: ImageDownIcon, act: onShare },
    {
      tick: "close",
      label: owned ? "Sell all" : "Close trade",
      short: owned ? "Sell" : "Close",
      icon: XIcon,
      primary: true,
      refusal,
      act: onClose,
    },
    { tick: "close-all", label: "Close all trades", short: "Close all", icon: ListXIcon, refusal, act: onCloseAll },
  ]
}

export function journalActions({
  busy,
  onShowOnChart,
  onShare,
  onDelete,
}: {
  busy: boolean
  /** These two are for a whole trade: fills that never paired have neither. */
  onShowOnChart?: () => void
  onShare?: () => void
  onDelete: () => void
}): RecordAction[] {
  return [
    ...(onShowOnChart
      ? [
          {
            tick: "chart",
            label: "Show on chart",
            short: "Chart",
            icon: ChartCandlestickIcon,
            primary: true,
            act: onShowOnChart,
          },
        ]
      : []),
    ...(onShare
      ? [{ tick: "share", label: "Share as a picture", short: "Share", icon: ImageDownIcon, act: onShare }]
      : []),
    {
      tick: "delete",
      label: "Delete",
      icon: Trash2Icon,
      destructive: true,
      refusal: busy ? WAITING_ON_EXCHANGE : null,
      act: onDelete,
    },
  ]
}
