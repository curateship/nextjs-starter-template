import * as React from "react"

import { getCopyTradeErrorMessage, loadCopiesOfTrader } from "@/lib/api/trade/copy-trade"
import { typedNumber } from "@/lib/copy-trade/copy-form"
import { useLoad } from "@/lib/hooks/use-load"

/** The same wait as the search boxes, so a number is read once it is typed. */
const SETTLE_MS = 300

/**
 * This account's copies of one trader, how fast they filled, and what copying
 * the last month would have made with the dollars typed in the card.
 */
export function useTraderCopies(address: string | undefined, refreshes: unknown) {
  // Null until something is typed: a new copy's own dollars per trade.
  const [typed, setTyped] = React.useState<{ address: string | undefined; text: string } | null>(null)
  const text = typed && typed.address === address ? typed.text : null
  const [dollars, setDollars] = React.useState<number | null>(null)
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const number = text === null ? Number.NaN : typedNumber(text)
      setDollars(number > 0 && number <= 1e9 ? number : null)
    }, SETTLE_MS)
    return () => window.clearTimeout(timer)
  }, [text])
  const { data, error, retry } = useLoad(
    async () => (address ? { address, answer: await loadCopiesOfTrader(address, dollars) } : null),
    getCopyTradeErrorMessage,
    { keys: [address, dollars, refreshes] }
  )
  const copies = data && data.address === address ? data.answer : null
  return {
    copies,
    error,
    retry,
    typed: text ?? (copies ? String(copies.dollarsPerTrade) : ""),
    onType: (next: string) => setTyped({ address, text: next }),
  }
}
