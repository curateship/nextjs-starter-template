import * as React from "react"
import { HourglassIcon, LandmarkIcon, UsersIcon, WalletIcon } from "lucide-react"

import { useTraderFiling } from "@/components/copy-trade/folder-cell"
import { HadYouCopiedCard } from "@/components/copy-trade/had-you-copied-card"
import { traderActions } from "@/components/copy-trade/trader-actions"
import {
  TraderDetails,
  TraderLinkedWallets,
  TraderMonths,
  TraderNotes,
  TraderPositions,
  TraderResults,
  resultsTab,
  useWarningsTab,
} from "@/components/copy-trade/trader-cards"
import { useTrader } from "@/components/copy-trade/use-trader"
import { useTraderCopies } from "@/components/copy-trade/use-trader-copies"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PropertyFact } from "@/components/shared/property-rows"
import { RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { ErrorRow } from "@/components/ui/error-row"
import { getCopyTradeErrorMessage } from "@/lib/api/trade/copy-trade"
import { DEFAULT_TRADER_PERIOD, type TraderPeriod } from "@/lib/copy-trade/rules"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import type { TraderFolder } from "@/lib/copy-trade/trader"
import { shortAddress, traderName } from "@/lib/copy-trade/trader-names"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { MADE_MONEY_DOT } from "@/lib/trade/money-tone"

const HIDE_LABEL = "Hide the trader"

/**
 * The trader on the right: who it is, what it did in the period picked, what
 * to watch out for, what it holds now, its other wallets, its months and
 * Tyler's own notes. Opening it reads only its open positions from
 * Hyperliquid; its trades are read when it opens in the middle.
 */
export function TraderPanel({
  address,
  period,
  refreshes,
  folders,
  day,
  onPickDay,
  onChanged,
  onOpenTrader,
  onOpenCopy,
}: {
  /** None while the table has no rows. */
  address: string | undefined
  period: TraderPeriod
  /** Changes when the list was read again, or this trader's trades were. */
  refreshes: unknown
  folders: readonly TraderFolder[]
  /** The day whose trades the middle lists. */
  day?: string
  /** Lists one day's trades in the middle, or every day's again. */
  onPickDay: (day: string | undefined) => void
  /** Reads the list again after a mark changed. */
  onChanged: () => Promise<unknown>
  /** Opens another wallet, such as a linked one. */
  onOpenTrader: (address: string) => void
  onOpenCopy: (id: string) => void
}) {
  const { detail, error, retry, positions, positionsError, retryPositions } = useTrader(address, refreshes)
  const warnings = useWarningsTab({ trader: detail, period, positions })
  const mine = useTraderCopies(address, refreshes)
  const { retry: readCopiesAgain } = mine
  const changed = React.useCallback(async () => {
    retry()
    readCopiesAgain()
    await onChanged()
  }, [onChanged, readCopiesAgain, retry])
  const filing = useTraderFiling(folders, changed)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const act = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work()
      await changed()
    })

  if (!address) {
    return (
      <EmptyRecord
        title="Trader"
        icon={<UsersIcon />}
        line="Pick a trader to see how they trade."
        hideLabel={HIDE_LABEL}
      />
    )
  }
  if (!detail) {
    return error ? (
      <RecordFrame
        avatar={<WalletIcon />}
        title={shortAddress(address)}
        hideLabel={HIDE_LABEL}
        body={<ErrorRow message={error} onRetry={retry} />}
      />
    ) : (
      <EmptyRecord title={shortAddress(address)} icon={<UsersIcon />} line="" loading hideLabel={HIDE_LABEL} />
    )
  }

  const name = traderName(detail)
  // Winners itself goes by 90 days, whatever period is picked in Filter.
  const leftWinners = detail.whyNot[DEFAULT_TRADER_PERIOD]
  const speed = mine.copies?.speed ?? null
  const actions = traderActions({
    trader: { address, name, following: detail.following, hidden: detail.hidden },
    running: mine.copies?.running ?? [],
    copiesUnread: mine.copies === null && mine.error === null,
    busy,
    act,
    onChanged: changed,
    onOpenCopy,
  })

  return (
    <>
      <RecordFrame
        avatar={detail.kind === "vault" ? <LandmarkIcon /> : <WalletIcon />}
        title={name}
        line={detail.name ? shortAddress(address) : null}
        status={{
          label: leftWinners ? "Not in Winners" : "In Winners",
          dot: leftWinners ? "bg-muted-foreground" : MADE_MONEY_DOT,
        }}
        hideLabel={HIDE_LABEL}
        body={
          <>
            {leftWinners && mine.copies?.running.length ? (
              <RecordNotice>{`You copy this trader, and they no longer pass Winners' rules. ${leftWinners}`}</RecordNotice>
            ) : null}
            <TraderDetails
              trader={detail}
              filing={filing}
              results={resultsTab(
                <TraderResults trader={detail} period={period}>
                  {speed ? (
                    <PropertyFact
                      icon={<HourglassIcon />}
                      label="Copy speed"
                      tip={`The typical of the ${speed.trades.toLocaleString("en-US")} ${speed.trades === 1 ? "trade" : "trades"} you copied: how long after the trader, and how far your price was from theirs. A plus is worse than theirs.`}
                      value={`${speedText(speed.laterMs)} later, ${awayText(speed.priceAway)}`}
                    />
                  ) : null}
                </TraderResults>
              )}
              warnings={warnings}
            />
            <HadYouCopiedCard copies={mine} />
            <TraderPositions positions={positions} error={positionsError} onRetry={retryPositions} />
            <TraderLinkedWallets trader={detail} onOpen={onOpenTrader} />
            <TraderMonths key={address} trader={detail} day={day} onPickDay={onPickDay} />
            <TraderNotes key={`notes:${address}`} trader={detail} />
          </>
        }
        footer={
          <RecordFooter kind="copy-trade-trader" defaults={["open-copy", "copy", "practice", "follow"]} label="More for this trader" actions={actions} />
        }
      />
      {filing.window}
    </>
  )
}
