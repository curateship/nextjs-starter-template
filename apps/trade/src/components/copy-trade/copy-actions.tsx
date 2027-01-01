import { BanknoteIcon, PauseIcon, PlayIcon, Settings2Icon, SquareIcon, UserIcon } from "lucide-react"

import { ChangeCopyView, GoRealView, StopCopiesView } from "@/components/copy-trade/copy-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { pauseCopy, resumeCopy } from "@/lib/api/trade/copy-trade"
import type { CopyListRow } from "@/lib/copy-trade/copies"

/**
 * Everything that can be done to a copy, once: the footer of its record and a
 * right-click on its row both draw this list. What is left to do with a
 * stopped copy is always a button, so the footer has no ⋮.
 */
export function copyActions({
  copy,
  busy,
  act,
  onChanged,
  onOpenTrader,
  onOpenCopy,
}: {
  copy: CopyListRow
  busy: boolean
  /** Runs a change, then reads what it changed again. */
  act: (work: () => Promise<unknown>) => void
  onChanged: () => Promise<unknown>
  onOpenTrader: (address: string) => void
  onOpenCopy: (id: string) => void
}): RecordAction[] {
  const stopped = copy.status === "stopped"
  const trader: RecordAction = {
    tick: "trader",
    label: "Open the trader",
    short: "Trader",
    icon: UserIcon,
    primary: stopped,
    pinned: stopped,
    act: () => onOpenTrader(copy.address),
  }
  const real: RecordAction[] =
    copy.money === "practice"
      ? [
          {
            tick: "real",
            label: "Go real",
            icon: BanknoteIcon,
            pinned: stopped,
            view: (dropdown) => (
              <GoRealView
                dropdown={dropdown}
                copy={copy}
                onStarted={async (id) => {
                  await onChanged()
                  onOpenCopy(id)
                }}
              />
            ),
          },
        ]
      : []
  if (stopped) return [trader, ...real]
  const paused = copy.status === "paused"
  return [
    {
      tick: "pause",
      label: paused ? "Resume" : "Pause",
      icon: paused ? PlayIcon : PauseIcon,
      primary: true,
      busy,
      act: () => act(() => (paused ? resumeCopy(copy.id) : pauseCopy(copy.id))),
    },
    {
      tick: "settings",
      label: "Change settings",
      short: "Settings",
      icon: Settings2Icon,
      view: (dropdown) => <ChangeCopyView dropdown={dropdown} copy={copy} onSaved={onChanged} />,
    },
    ...real,
    trader,
    {
      tick: "stop",
      label: "Stop copying",
      short: "Stop",
      icon: SquareIcon,
      destructive: true,
      view: (dropdown) => <StopCopiesView dropdown={dropdown} copies={[copy]} onDone={onChanged} />,
    },
  ]
}
