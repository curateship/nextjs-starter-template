import { Tip } from "@/components/trade/tip"
import { TradeBadge } from "@/components/trade/trade-badge"
import type { MarketRow } from "@/lib/protocols/contracts"

/**
 * The word beside a coin the venue itself warns about, in the shared badge.
 *
 * Neutral on purpose: the badge says what the venue said and passes no
 * judgement of its own. The coin is never hidden — "all of Solana" was the
 * point — but it must never look like a vetted one either. The longer
 * sentence is a tooltip for anyone who wants to know what the word means.
 */
const WORDS: Record<NonNullable<MarketRow["caution"]>, { word: string; why: string }> =
  {
    unverified: {
      word: "Unverified",
      why: "Nobody has vouched for this coin. Anyone can mint one and give it any name.",
    },
    suspicious: {
      word: "Suspicious",
      why: "An audit flagged this coin. Treat it as a likely trap.",
    },
  }

export function CautionBadge({
  caution,
  className,
  inButton = false,
}: {
  caution: NonNullable<MarketRow["caution"]>
  /**
   * Inside a row that is itself a button, which can hold nothing else the
   * keyboard stops on. The sentence is then read out with the row.
   */
  inButton?: boolean
  className?: string
}) {
  const { word, why } = WORDS[caution]
  return (
    <TradeBadge tone="neutral" className={className}>
      {inButton ? (
        <>
          {word}
          <span className="sr-only">. {why}</span>
        </>
      ) : (
        <Tip tip={why}>{word}</Tip>
      )}
    </TradeBadge>
  )
}
