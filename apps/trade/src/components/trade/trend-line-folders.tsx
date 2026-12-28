import type { useTrendLineFolders } from "@/components/trade/use-trend-line-folders"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { protocolLabel } from "@/lib/protocols/contracts"
import type { TrendLineFolder } from "@/lib/trade/trend-line-chart"

const exchangeOf = ({ protocol, network }: TrendLineFolder) =>
  `${protocolLabel(protocol)}${network === "testnet" ? " testnet" : ""}`

/** The foot of the Alerts card: which folders count, and how many coins. */
export function TrendLineFolders({
  coins,
  error,
  picked,
  pick,
  retry,
}: ReturnType<typeof useTrendLineFolders>) {
  if (error) return <ErrorRow message={error} onRetry={retry} />
  if (!coins) return <LoadingRow label="Loading your folders" />

  const exchanges = [...new Set(coins.folders.map(exchangeOf))]
  const { watching, wanted } = coins
  return (
    <div className="grid gap-3">
      <FieldLabel hint="Coins in Fav always send alerts. Coins in the folders you pick here do too.">
        Folders that send alerts
      </FieldLabel>
      {exchanges.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          You have no folders besides Fav.
        </p>
      ) : null}
      {exchanges.map((exchange) => (
        <div key={exchange} className="grid gap-2">
          <p className="text-xs text-muted-foreground">{exchange}</p>
          {coins.folders
            .filter((folder) => exchangeOf(folder) === exchange)
            .map((folder) => (
              <label
                key={folder.id}
                className="flex items-center gap-2 text-sm"
              >
                <Checkbox
                  checked={picked.includes(folder.id)}
                  onCheckedChange={(checked) =>
                    pick(
                      checked === true
                        ? [...picked, folder.id]
                        : picked.filter((id) => id !== folder.id)
                    )
                  }
                />
                <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {folder.coins}
                </span>
              </label>
            ))}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        {wanted > watching
          ? `Watching ${watching} of ${wanted} coins.`
          : `Watching ${watching} ${watching === 1 ? "coin" : "coins"}.`}
      </p>
    </div>
  )
}
