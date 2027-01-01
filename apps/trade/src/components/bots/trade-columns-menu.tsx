import { ColumnsMenu } from "@/components/trade/columns-menu"
import { showErrorToast } from "@/lib/toast/error-toast"
import { TRADES_POPOVER_COLUMNS, type TradesPopoverKind } from "@/lib/trade/trades-popover-columns"

/** The trades popover's ⋮, before its Pin (`ColumnsMenu`). */
export function TradeColumnsMenu({
  kind,
  hidden,
  onChange,
}: {
  kind: TradesPopoverKind
  hidden: readonly string[]
  onChange: (hidden: string[]) => void
}) {
  const columns = TRADES_POPOVER_COLUMNS[kind]
  return (
    <ColumnsMenu
      size="icon-sm"
      columns={columns}
      hidden={hidden}
      onToggle={(key) => {
        const isHidden = hidden.includes(key)
        // A backtest's table has no column that always shows, so the
        // last one showing stays and says why. (A bot's Closed always
        // shows, so it never gets here.)
        const showing = columns.filter((one) => !hidden.includes(one.key))
        if (!isHidden && kind === "backtest" && showing.length === 1) {
          showErrorToast("Keep at least one column showing.")
          return
        }
        onChange(isHidden ? hidden.filter((one) => one !== key) : [...hidden, key])
      }}
    />
  )
}
