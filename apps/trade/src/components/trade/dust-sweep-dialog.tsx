import * as React from "react"
import { Link } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { DropdownView } from "@/components/trade/dropdown-view"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { NumberField } from "@/components/ui/number-field"
import {
  loadDustSweepPreview,
  sweepDustCoinApi,
} from "@/lib/api/trade/dust-sweep"
import { marketSymbol, type MarketRow } from "@/lib/protocols/contracts"
import {
  DEFAULT_LEFTOVER_LIMIT_USD,
  MAX_LEFTOVER_LIMIT_USD,
  type DustSweepPreview,
  type LeftoverRow,
} from "@/lib/trade/dust-sweep"
import { formatUsd } from "@/lib/trade/format"
import { WARNING_SURFACE } from "@/lib/trade/money-tone"
import type { TradeWallet } from "@/lib/trade/wallets"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type Outcome =
  | { status: "running" }
  | { status: "swept"; backUsd: number | null }
  | { status: "skipped" | "refused"; reason: string }

type Preview =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: DustSweepPreview }

/** An answer, kept with the limit and try it answered. */
type Answer = Exclude<Preview, { status: "loading" }> & { asked: string }

/**
 * Sweep leftovers: the small coin balances in a Solana or BNB Chain wallet,
 * swapped back into its dollar coin. `workspace/docs/wallets/dust-sweeper.md`.
 *
 * The view is the preview and the confirm in one. It lists every leftover
 * with its worth, the fee and what comes back, then sweeps the ones marked to
 * go one at a time, each row saying how it went as soon as it is done. It
 * cannot be left while a sweep runs, so its results are seen.
 */
export function DustSweepView({
  wallet,
  markets,
  onClose,
  onSwept,
}: {
  wallet: TradeWallet
  markets: ReadonlyMap<string, MarketRow>
  onClose: () => void
  /** After a sweep that sold anything, so the wallet's figures reload. */
  onSwept: () => void
}) {
  const [limitUsd, setLimitUsd] = React.useState(DEFAULT_LEFTOVER_LIMIT_USD)
  const [answer, setAnswer] = React.useState<Answer | null>(null)
  const [outcomes, setOutcomes] = React.useState<ReadonlyMap<string, Outcome>>(
    new Map()
  )
  const [phase, setPhase] = React.useState<"preview" | "sweeping" | "done">(
    "preview"
  )
  const [attempt, setAttempt] = React.useState(0)

  // The limit reloads the preview a moment after the last keystroke, the
  // same wait a setting takes before it saves.
  // An answer for an older limit counts as still loading.
  const asked = `${limitUsd}:${attempt}`
  React.useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      loadDustSweepPreview({ walletId: wallet.id, limitUsd })
        .then((data) => {
          if (current) setAnswer({ status: "ready", data, asked })
        })
        .catch((error: unknown) => {
          if (current)
            setAnswer({
              status: "error",
              message:
                error instanceof Error && error.message
                  ? error.message
                  : "The wallet's leftovers could not be read.",
              asked,
            })
        })
    }, 500)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [wallet.id, limitUsd, asked])
  const preview: Preview =
    answer && answer.asked === asked ? answer : { status: "loading" }

  const data = preview.status === "ready" ? preview.data : null
  const rows = data?.rows ?? []
  const toSweep = rows.filter((row) => row.verdict === "sweep")
  const busy = phase === "sweeping"

  async function sweep() {
    if (!data) {
      showErrorToast("Wait for the preview to finish before sweeping.")
      return
    }
    if (!data.realMoneyOn) {
      showErrorToast(
        "Real-money trading is switched off, so nothing can be swept. Turn it on in Settings first."
      )
      return
    }
    if (toSweep.length === 0) {
      showErrorToast("There is nothing here worth sweeping.")
      return
    }
    setPhase("sweeping")
    let sold = false
    // One at a time, in the order shown. Each coin's answer lands on its row
    // before the next coin is asked, and a refusal never stops the rest.
    for (const row of toSweep) {
      setOutcomes((now) => new Map(now).set(row.marketKey, { status: "running" }))
      let outcome: Outcome
      try {
        outcome = await sweepDustCoinApi({
          walletId: wallet.id,
          marketKey: row.marketKey,
          limitUsd,
        })
      } catch (error) {
        outcome = {
          status: "refused",
          reason:
            error instanceof Error && error.message
              ? error.message
              : "The app could not reach the server for this coin.",
        }
      }
      if (outcome.status === "swept") sold = true
      setOutcomes((now) => new Map(now).set(row.marketKey, outcome))
    }
    setPhase("done")
    if (sold) onSwept()
  }

  const symbolOf = (key: string) => markets.get(key)?.symbol ?? marketSymbol(key)

  return (
    <DropdownView
      title="Sweep leftovers"
      label={`Back to ${wallet.label} from Sweep leftovers`}
      busy={busy}
      onLeave={onClose}
      footer={
        phase === "done" ? (
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => void sweep()}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
              {toSweep.length === 0
                ? "Sweep leftovers"
                : toSweep.length === 1
                  ? "Sweep 1 coin"
                  : `Sweep ${toSweep.length} coins`}
            </Button>
          </>
        )
      }
    >
      <p className="text-muted-foreground">
        Small balances in {wallet.label} are swapped back into{" "}
        {data?.dollarCoin ?? "the wallet's dollar coin"}, one coin at a time. A
        coin is left alone when the fee is more than half of what it is worth.
      </p>
      <NumberField
        id="dust-sweep-limit"
        label="Leftover limit in dollars"
        hint="A coin worth less than this counts as a leftover."
        value={limitUsd}
        min={1}
        max={MAX_LEFTOVER_LIMIT_USD}
        disabled={phase !== "preview"}
        onChange={setLimitUsd}
      />
      {preview.status === "loading" ? (
        <LoadingRow label="Quoting each leftover" />
      ) : preview.status === "error" ? (
        <ErrorRow
          message={preview.message}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Nothing in this wallet is worth less than {formatUsd(limitUsd)}, so
          there is nothing to sweep.
        </p>
      ) : (
        <>
          {data && !data.realMoneyOn ? (
            <p
              className={cn("rounded-md px-2.5 py-1.5 text-xs", WARNING_SURFACE)}
            >
              Real-money trading is switched off, so nothing will be sent. Turn
              it on in{" "}
              <Link
                to="/admin/settings/trading-engine"
                className="underline underline-offset-2"
              >
                Settings, Trading engine
              </Link>{" "}
              to sweep.
            </p>
          ) : null}
          <ul className="divide-y rounded-lg border">
            {rows.map((row) => (
              <LeftoverLine
                key={row.marketKey}
                row={row}
                symbol={symbolOf(row.marketKey)}
                outcome={outcomes.get(row.marketKey)}
              />
            ))}
          </ul>
          <SweepSummary
            rows={rows}
            outcomes={outcomes}
            dollarCoin={data?.dollarCoin ?? "USDC"}
            phase={phase}
          />
        </>
      )}
    </DropdownView>
  )
}

function money(value: number | null): string {
  if (value === null) return "-"
  if (value > 0 && value < 0.01) return "under $0.01"
  return formatUsd(value)
}

function LeftoverLine({
  row,
  symbol,
  outcome,
}: {
  row: LeftoverRow
  symbol: string
  outcome: Outcome | undefined
}) {
  return (
    <li className="grid gap-1 px-3 py-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium">{symbol}</span>
        <span className="shrink-0 font-mono tabular-nums">
          {money(row.valueUsd)}
        </span>
      </div>
      <div className="flex items-start justify-between gap-3 text-xs">
        <span className="min-w-0">
          <ResultText row={row} outcome={outcome} />
        </span>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          Fee {money(row.feeUsd)}, back {money(row.backUsd)}
        </span>
      </div>
    </li>
  )
}

function ResultText({
  row,
  outcome,
}: {
  row: LeftoverRow
  outcome: Outcome | undefined
}) {
  if (!outcome) {
    return row.verdict === "sweep" ? (
      <span>Will swap</span>
    ) : (
      <span className="text-muted-foreground">Skipped. {row.reason}</span>
    )
  }
  if (outcome.status === "running")
    return (
      <span className="flex items-center gap-1.5" role="status">
        <Loader2Icon className="size-3 animate-spin" />
        Swapping
      </span>
    )
  if (outcome.status === "swept")
    return (
      <span>
        Swapped
        {outcome.backUsd !== null
          ? `, ${money(outcome.backUsd)} came back`
          : ". The chain has not reported the fill yet, so check the wallet."}
      </span>
    )
  return (
    <span className="text-destructive">
      {outcome.status === "skipped" ? "Skipped. " : "Refused. "}
      {outcome.reason}
    </span>
  )
}

function SweepSummary({
  rows,
  outcomes,
  dollarCoin,
  phase,
}: {
  rows: readonly LeftoverRow[]
  outcomes: ReadonlyMap<string, Outcome>
  dollarCoin: string
  phase: "preview" | "sweeping" | "done"
}) {
  const toSweep = rows.filter((row) => row.verdict === "sweep")
  const skipped = rows.length - toSweep.length
  const sum = (values: (number | null)[]) =>
    values.reduce<number>((total, one) => total + (one ?? 0), 0)

  if (phase === "preview") {
    const worth = sum(toSweep.map((row) => row.valueUsd))
    const back = sum(toSweep.map((row) => row.backUsd))
    return (
      <p className="text-sm text-muted-foreground">
        {toSweep.length === 0
          ? "Every leftover here costs more than half its worth to swap, or cannot be swapped."
          : `${toSweep.length === 1 ? "1 coin" : `${toSweep.length} coins`} worth ${money(worth)} would bring back about ${money(back)} ${dollarCoin}.`}
        {skipped > 0 ? ` ${skipped} skipped.` : ""}
      </p>
    )
  }

  const swept = toSweep.filter(
    (row) => outcomes.get(row.marketKey)?.status === "swept"
  )
  const quoted = sum(swept.map((row) => row.backUsd))
  const came = swept.map((row) => {
    const outcome = outcomes.get(row.marketKey)
    return outcome?.status === "swept" ? outcome.backUsd : null
  })
  const unread = came.some((one) => one === null)
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {phase === "sweeping"
        ? `Swept ${swept.length} of ${toSweep.length} so far.`
        : `Swept ${swept.length} of ${toSweep.length}. ${money(sum(came))} ${dollarCoin} came back${unread ? " so far" : ""}, against ${money(quoted)} quoted.`}
    </p>
  )
}
