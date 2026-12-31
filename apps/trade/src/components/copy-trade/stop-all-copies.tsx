import * as React from "react"

import { StopButtons } from "@/components/copy-trade/copy-dropdown"
import { DropdownView, DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import type { ShownView } from "@/components/shared/use-dropdown-at"
import { PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { getCopyTradeErrorMessage, stopCopy } from "@/lib/api/trade/copy-trade"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import { traderName } from "@/lib/copy-trade/trader-names"

type Failed = { id: string; name: string; why: string }

/**
 * Stop all: the one question a single copy asks, for every copy at once. They
 * stop one after another, so the closes go out inside Hyperliquid's limits,
 * and one that can't be stopped is named with its reason and holds up nobody.
 */
export function StopAllCopies({
  copies,
  trigger,
  onDone,
}: {
  /** The copies still running or paused. */
  copies: readonly CopyListRow[]
  trigger: React.ReactNode
  onDone: () => Promise<unknown>
}) {
  const [open, setOpen] = React.useState(false)
  const [closing, setClosing] = React.useState(false)
  const [at, setAt] = React.useState<{ nth: number; of: number; name: string } | null>(null)
  const [failed, setFailed] = React.useState<Failed[] | null>(null)
  const viewRef = React.useRef<ShownView | null>(null)
  const leave = () => {
    setOpen(false)
    setFailed(null)
  }

  const stop = async (list: readonly { id: string; name: string }[], closePositions: boolean) => {
    setClosing(closePositions)
    const left: Failed[] = []
    for (const [index, { id, name }] of list.entries()) {
      setAt({ nth: index + 1, of: list.length, name })
      try {
        await stopCopy(id, closePositions)
      } catch (error) {
        left.push({ id, name, why: getCopyTradeErrorMessage(error) })
      }
    }
    await onDone().catch(() => undefined)
    setAt(null)
    if (left.length) setFailed(left)
    else leave()
  }

  const title = failed
    ? `${failed.length} ${failed.length === 1 ? "copy" : "copies"} could not be stopped`
    : copies.length === 1
      ? "Stop the one copy"
      : `Stop all ${copies.length} copies`
  return (
    <DropdownViews open={open} onOpenChange={(next) => (next ? setOpen(true) : leave())} viewRef={viewRef}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <DropdownViewsContent align="end" aria-label="Stop all copies">
        <DropdownView
          title={title}
          back={false}
          busy={at !== null}
          onLeave={leave}
          footer={
            failed ? (
              <>
                <Button type="button" variant="outline" size="sm" disabled={at !== null} onClick={leave}>
                  Done
                </Button>
                <Button type="button" size="sm" disabled={at !== null} onClick={() => void stop(failed, closing)}>
                  Try again
                </Button>
              </>
            ) : (
              <StopButtons
                busy={at !== null}
                closing={closing}
                onStop={(closePositions) =>
                  void stop(
                    copies.map((copy) => ({ id: copy.id, name: traderName(copy) })),
                    closePositions
                  )
                }
              />
            )
          }
        >
          {at ? (
            <p role="status" className="text-sm">
              {`Stopping ${at.nth} of ${at.of}. ${at.name}`}
            </p>
          ) : failed ? (
            <ul className="grid gap-2 text-sm">
              {failed.map((one) => (
                <li key={one.id} className="grid gap-0.5">
                  <span className="font-medium">{one.name}</span>
                  <span className="text-muted-foreground">{one.why}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              New trades stop being copied either way. What should happen to the positions these copies hold?
            </p>
          )}
        </DropdownView>
      </DropdownViewsContent>
    </DropdownViews>
  )
}
