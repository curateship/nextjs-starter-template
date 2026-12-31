import * as React from "react"
import {
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  HourglassIcon,
  LandmarkIcon,
  PlayIcon,
  StarIcon,
  StarOffIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react"

import { COPY_DROPDOWN_WIDTH, CopyTraderView } from "@/components/copy-trade/copy-dropdown"
import { useTraderFiling } from "@/components/copy-trade/folder-cell"
import { HadYouCopiedCard } from "@/components/copy-trade/had-you-copied-card"
import {
  TraderDetails,
  TraderLinkedWallets,
  TraderMonths,
  TraderNotes,
  TraderPositions,
  TraderResults,
  TraderWarnings,
} from "@/components/copy-trade/trader-cards"
import { useTrader } from "@/components/copy-trade/use-trader"
import { useTraderCopies } from "@/components/copy-trade/use-trader-copies"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PropertyFact } from "@/components/shared/property-rows"
import { RecordFooter, type ActionView, type RecordAction } from "@/components/shared/record-footer"
import { ErrorRow } from "@/components/ui/error-row"
import { followTraderList, getCopyTradeErrorMessage, setTradersHidden, tryCopyOf } from "@/lib/api/trade/copy-trade"
import type { TraderPeriod } from "@/lib/copy-trade/rules"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import type { TraderFolder } from "@/lib/copy-trade/trader"
import { shortAddress, traderName } from "@/lib/copy-trade/trader-names"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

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
  /** Reads the list again after a mark changed. */
  onChanged: () => Promise<unknown>
  /** Opens another wallet, such as a linked one. */
  onOpenTrader: (address: string) => void
  onOpenCopy: (id: string) => void
}) {
  const { detail, error, retry, positions, positionsError, retryPositions } = useTrader(address, refreshes)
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
  const running = mine.copies?.running ?? []
  const real = running.find((copy) => copy.money === "real")
  const practice = running.find((copy) => copy.money === "practice")
  const speed = mine.copies?.speed ?? null
  const openCopy = real ?? practice
  const actions: RecordAction[] = [
    ...(openCopy
      ? [
          {
            tick: "open-copy",
            label: "Open your copy",
            short: "Your copy",
            icon: CopyIcon,
            primary: true,
            act: () => onOpenCopy(openCopy.id),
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
            primary: !openCopy,
            // Until the copies are read it can't say whether one runs already.
            busy: mine.copies === null && mine.error === null,
            width: COPY_DROPDOWN_WIDTH,
            view: (dropdown: ActionView) => (
              <CopyTraderView dropdown={dropdown} address={address} name={name} onStarted={changed} />
            ),
          },
        ]),
    ...(openCopy
      ? []
      : [
          {
            tick: "practice",
            label: "Try with practice money",
            short: "Practice",
            icon: PlayIcon,
            busy,
            act: () => act(() => tryCopyOf(address)),
          },
        ]),
    detail.following
      ? {
          tick: "follow",
          label: "Stop following",
          short: "Unfollow",
          icon: StarOffIcon,
          busy,
          act: () => act(() => followTraderList([address], false)),
        }
      : {
          tick: "follow",
          label: "Follow",
          icon: StarIcon,
          busy,
          act: () => act(() => followTraderList([address], true)),
        },
    {
      tick: "hide",
      label: detail.hidden ? "Show this wallet again" : "Hide this wallet",
      short: detail.hidden ? "Show" : "Hide",
      icon: detail.hidden ? EyeIcon : EyeOffIcon,
      busy,
      act: () => act(() => setTradersHidden([address], !detail.hidden)),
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

  return (
    <>
      <RecordFrame
        avatar={detail.kind === "vault" ? <LandmarkIcon /> : <WalletIcon />}
        title={name}
        line={detail.name ? shortAddress(address) : null}
        hideLabel={HIDE_LABEL}
        body={
          <>
            <TraderDetails trader={detail} filing={filing} />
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
            <HadYouCopiedCard copies={mine} />
            <TraderWarnings trader={detail} period={period} positions={positions} />
            <TraderPositions positions={positions} error={positionsError} onRetry={retryPositions} />
            <TraderLinkedWallets trader={detail} onOpen={onOpenTrader} />
            <TraderMonths key={address} trader={detail} />
            <TraderNotes key={`notes:${address}`} trader={detail} onSaved={retry} />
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
