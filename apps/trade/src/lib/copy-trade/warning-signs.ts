import type { PeriodFigures } from "@/lib/copy-trade/day-totals"
import { marketSymbolOf } from "@/lib/copy-trade/trader-names"
import { accountAgeDays } from "@/lib/copy-trade/ranking"

/**
 * The warning signs in a trader's right panel. Every line is something that
 * was counted, with its numbers in the sentence, and never a guess about the
 * person behind the wallet.
 *
 * Nothing here talks to a database or a clock; `now` is handed in.
 */

const DAY_MS = 86_400_000

/** One position the wallet holds now, as Hyperliquid reports it. */
export type TraderPosition = {
  marketId: string
  direction: "long" | "short"
  leverage: number
  /** Dollars the position is worth at the price now. */
  usd: number
  /** Up or down from where they got in, in percent of the price paid. */
  percent: number | null
  /** How far the price is from being closed by force, in percent of it. */
  liquidationPercent: number | null
}

export type WarningSign = { key: string; title: string; text: string }

export type WarningFacts = {
  figures: PeriodFigures
  firstDay: number | null
  lastTradeAt: number | null
  /** Null while they are being read, or when the read failed. */
  positions: readonly TraderPosition[] | null
  youngUnderDays: number
  now: number
}

const usd = (value: number) =>
  `$${Math.round(Math.abs(value)).toLocaleString("en-US")}`

export function warningSigns(facts: WarningFacts): WarningSign[] {
  const { figures, now } = facts
  const signs: WarningSign[] = []
  const age = accountAgeDays(facts.firstDay, now)

  if (figures.pnl > 0 && figures.bestTrade > figures.pnl / 2) {
    const share = Math.round((figures.bestTrade / figures.pnl) * 100)
    signs.push({
      key: "one-trade",
      title: "One trade made most of the money",
      text:
        share > 100
          ? `One trade made ${usd(figures.bestTrade)}. All the others together lost ${usd(figures.bestTrade - figures.pnl)}.`
          : `$${share} of every $100 came from one trade.`,
    })
  }
  if (figures.everyTrade > 0) {
    const per100 = Math.round((figures.addedWhileLosing / figures.everyTrade) * 100)
    if (per100 >= 30) {
      signs.push({
        key: "adds-to-losers",
        title: "Adds to losing trades",
        text: `Bought more while down 1% or more in ${per100} of 100 trades.`,
      })
    }
  }
  if (figures.won > 0 && -figures.worstTrade > 10 * figures.averageWin) {
    const wins = Math.round(-figures.worstTrade / figures.averageWin)
    signs.push({
      key: "one-loss",
      title: "One loss ate many wins",
      text: `The biggest loss was ${usd(figures.worstTrade)}, as much as ${wins} average winning trades made.`,
    })
  }
  const best = figures.bestCoin
  if (best && figures.coinCount > 1 && figures.pnl > 0) {
    const share = Math.round((best.pnl / figures.pnl) * 100)
    if (share >= 80) {
      signs.push({
        key: "one-coin",
        title: "Mostly one coin",
        text:
          share > 100
            ? `${marketSymbolOf(best.marketId)} made ${usd(best.pnl)}. All the other coins together lost ${usd(best.pnl - figures.pnl)}.`
            : `$${share} of every $100 made came from ${marketSymbolOf(best.marketId)}.`,
      })
    }
  }
  if (age !== null && age < facts.youngUnderDays) {
    signs.push({
      key: "young",
      title: "Young account",
      text: `The account is ${age} ${age === 1 ? "day" : "days"} old.`,
    })
  }
  if (facts.lastTradeAt !== null && now - facts.lastTradeAt >= 14 * DAY_MS) {
    const days = Math.floor((now - facts.lastTradeAt) / DAY_MS)
    signs.push({
      key: "quiet",
      title: "Gone quiet",
      text: `The last trade was ${days} days ago.`,
    })
  }
  for (const held of facts.positions ?? []) {
    const name = `${marketSymbolOf(held.marketId)} ${held.direction}`
    if (held.liquidationPercent !== null && held.liquidationPercent <= 10) {
      signs.push({
        key: `liquidation:${held.marketId}`,
        title: "Near liquidation now",
        text: `The ${name} gets closed by force if the price moves ${held.liquidationPercent.toFixed(1)}% against it.`,
      })
    }
    if (held.leverage >= 20) {
      signs.push({
        key: `leverage:${held.marketId}`,
        title: "High leverage now",
        text: `The ${name} uses ${held.leverage}x.`,
      })
    }
  }
  return signs
}
