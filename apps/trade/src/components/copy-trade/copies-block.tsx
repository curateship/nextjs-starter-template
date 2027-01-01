import { useNavigate } from "@tanstack/react-router"

import { useKeptFresh } from "@/components/copy-trade/use-kept-fresh"
import { SideRows } from "@/components/shared/notes/side-rows"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getCopyTradeErrorMessage, loadMyCopies } from "@/lib/api/trade/copy-trade"
import { copyStatus, unpricedWords } from "@/lib/copy-trade/copy-needs"
import { hearingWords } from "@/lib/copy-trade/listen-state"
import { traderName } from "@/lib/copy-trade/trader-names"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange } from "@/lib/trade/format"

/**
 * The Trade dashboard's Copies block, for an admin: each copy that runs or is
 * paused, with today's result. A row opens that copy in Copy trade.
 */
export function CopiesBlock() {
  const navigate = useNavigate()
  const { data: first, error, retry } = useLoad(loadMyCopies, getCopyTradeErrorMessage, { remember: "copies-block" })
  const data = useKeptFresh(first, loadMyCopies)
  if (!data) {
    return error ? <ErrorRow message={error} onRetry={retry} /> : <LoadingRow label="Reading your copies" />
  }
  const copies = data.rows.filter((copy) => copy.status !== "stopped")
  if (copies.length === 0) {
    return (
      <div className="grid justify-items-start gap-2 p-3 text-xs text-muted-foreground">
        You copy nobody yet.
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void navigate({ to: "/copy-trade", search: { view: "traders" } })}
        >
          Show traders
        </Button>
      </div>
    )
  }
  const quiet = hearingWords(data.hearing)
  return (
    <div className="grid min-h-0 gap-1 overflow-y-auto p-1.5">
      {quiet ? <p className="px-1.5 pt-1 text-xs text-amber-700 dark:text-amber-300">{quiet}</p> : null}
      <SideRows
        rows={copies.map((copy) => ({
          key: copy.id,
          name: traderName(copy),
          line: unpricedWords(copy) ?? (copy.money === "practice" ? "Practice" : undefined),
          dot: copyStatus(copy).dot,
          value: formatChange(copy.today / 100),
          onPress: () =>
            void navigate({ to: "/copy-trade", search: { view: "copying", open: copy.id, full: true } }),
        }))}
        empty=""
      />
    </div>
  )
}
