import * as React from "react"
import { Loader2Icon } from "lucide-react"
import { Popover as PopoverPrimitive } from "radix-ui"

import { usePointAnchor } from "@/components/trade/paint/point-anchor"
import { TouchOrderFrame } from "@/components/trade/touch-order-frame"
import { Button } from "@/components/ui/button"
import { DisabledReason } from "@/components/ui/disabled-reason"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
} from "@/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/**
 * The small window a clicked indicator line opens: what the line is, Keep to
 * make it your own, and for a trend line Swap for the next best one.
 *
 * It hangs off the spot that was clicked and stays there through a swap, so
 * Swap can be pressed again without moving the pointer. Below the 1280-pixel
 * layout it is a bottom sheet, like a drawn line's window.
 */
export function ChartLineWindow({
  title,
  facts,
  record,
  canSwap = false,
  canKeep,
  keepHint,
  svg,
  at,
  wide,
  autoFocus,
  onKeep,
  onSwap,
  onClose,
}: {
  title: string
  facts: { label: string; value: string }[]
  /** A sentence under the facts. */
  record?: string
  canSwap?: boolean
  /** False while drawings are hidden, when a kept line would vanish. */
  canKeep: boolean
  /** What Keep makes of the line. */
  keepHint: string
  svg: React.RefObject<SVGSVGElement | null>
  at: { x: number; y: number }
  wide: boolean
  /** Opened from the keyboard, so the keyboard follows it in. */
  autoFocus: boolean
  onKeep: () => Promise<void> | void
  /** Left out for a line that has nothing to swap with. */
  onSwap?: () => Promise<void>
  onClose: () => void
}) {
  const virtualRef = usePointAnchor(svg, at)
  const [busy, setBusy] = React.useState<"keep" | "swap" | null>(null)

  const run = async (what: "keep" | "swap", act: () => Promise<void> | void) => {
    setBusy(what)
    await act()
    setBusy(null)
  }

  const body = (
    <>
      <dl className="grid gap-1.5 text-sm">
        {facts.map((fact) => (
          <div key={fact.label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="text-right tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {record ? (
        <p className="text-xs text-muted-foreground">{record}</p>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        {!onSwap ? (
          <span />
        ) : canSwap ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                disabled={busy !== null}
                onClick={() => void run("swap", onSwap)}
              >
                {busy === "swap" ? (
                  <Loader2Icon className="animate-spin" />
                ) : null}
                Swap
              </Button>
            </TooltipTrigger>
            <TooltipContent>Draw the next best line instead</TooltipContent>
          </Tooltip>
        ) : (
          <p className="text-xs text-muted-foreground">
            No other line fits here.
          </p>
        )}
        <DisabledReason
          disabled={!canKeep}
          reason="Show your drawings in View options to keep a line."
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                disabled={!canKeep || busy !== null}
                onClick={() => void run("keep", onKeep)}
              >
                {busy === "keep" ? (
                  <Loader2Icon className="animate-spin" />
                ) : null}
                Keep
              </Button>
            </TooltipTrigger>
            <TooltipContent>{keepHint}</TooltipContent>
          </Tooltip>
        </DisabledReason>
      </div>
    </>
  )

  if (!wide) {
    return (
      <TouchOrderFrame
        label={title}
        wide={false}
        desktopClassName=""
        sheetClassName="p-4"
        onClose={onClose}
      >
        <div className="grid gap-2.5">
          <h2 className="-mx-4 border-b px-4 pb-2.5 text-sm font-medium">
            {title}
          </h2>
          {body}
        </div>
      </TouchOrderFrame>
    )
  }

  return (
    <Popover open onOpenChange={(open) => (open ? undefined : onClose())}>
      <PopoverPrimitive.Anchor virtualRef={virtualRef} />
      <PopoverContent
        className="w-72 gap-0 p-0"
        onOpenAutoFocus={(event) => {
          if (!autoFocus) event.preventDefault()
        }}
        // The layer puts the keyboard back on the line, because the anchor is
        // a point on the chart and not an element.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <PopoverHeader className="border-b p-2.5">
          <PopoverTitle>{title}</PopoverTitle>
        </PopoverHeader>
        <div className="grid gap-2.5 p-2.5">{body}</div>
      </PopoverContent>
    </Popover>
  )
}
