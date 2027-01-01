import { compareByWinRate, type RankFacts } from "@/lib/copy-trade/ranking"
import type { TraderRules } from "@/lib/copy-trade/rules"

/**
 * One number out of 100 for a trader, made of four parts.
 *
 * Tyler, 1 Jan 2027: "A new col called "Rating" this col calculates amounts of
 * trades, win rate, account age and average win/loss and gives it a rating. So
 * a trader with 20/20 win rate is not ranked higher than a 700/1000 win rate
 * because the trade amounts is much greator".
 *
 * It is worked out as the list is read and never saved, so a new weight counts
 * at once. Nothing here talks to a database or a clock.
 */

export type RatingFacts = Pick<RankFacts, "trades" | "won" | "averageWin" | "averageLoss"> & {
  ageDays: number | null
}

export type RatingPart = { label: string; points: number; most: number }

/** The four parts, in the order the setting lists them. */
export function ratingParts(facts: RatingFacts, rules: TraderRules): RatingPart[] {
  const part = (label: string, share: number, most: number) => ({ label, points: most * Math.min(1, share), most })
  return [
    part("Win rate", facts.trades > 0 ? facts.won / facts.trades : 0, rules.ratingWinRate),
    part("Trades", facts.trades / rules.fullMarksTrades, rules.ratingTrades),
    part(
      "Win against loss",
      // With nothing lost there is nothing to measure the wins against, so it gets half.
      facts.averageLoss === null ? 0.5 : facts.averageWin / facts.averageLoss / rules.fullMarksWinLoss,
      rules.ratingWinLoss
    ),
    part("Account age", (facts.ageDays ?? 0) / rules.fullMarksDays, rules.ratingAge),
  ]
}

/** The whole number on screen, or null with no finished trade that counts. */
export function ratingOf(facts: RatingFacts, rules: TraderRules): number | null {
  if (facts.trades === 0) return null
  return Math.round(ratingParts(facts, rules).reduce((sum, { points }) => sum + points, 0))
}

type Rated = Pick<RankFacts, "address" | "won" | "trades"> & { rating: number | null }

/** Best first. Two that read the same are a tie: the higher win rate, then more trades. */
export function compareByRating(left: Rated, right: Rated): number {
  return (right.rating ?? -1) - (left.rating ?? -1) || compareByWinRate(left, right)
}
