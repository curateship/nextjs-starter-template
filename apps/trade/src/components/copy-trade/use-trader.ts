import * as React from "react"

import {
  getCopyTradeErrorMessage,
  loadHeldNow,
  loadTraderDetail,
  readTraderNow,
} from "@/lib/api/trade/copy-trade"
import type { TraderReading } from "@/lib/copy-trade/trader"
import { useLoad } from "@/lib/hooks/use-load"

/** One trader's figures and marks, and what it holds this minute, read apart so neither waits for the other. */
export function useTrader(address: string | undefined, refreshes: unknown) {
  const detail = useLoad(
    async () => (address ? loadTraderDetail(address) : null),
    getCopyTradeErrorMessage,
    { keys: [address, refreshes] }
  )
  const held = useLoad(
    async () => (address ? { address, positions: await loadHeldNow(address) } : null),
    getCopyTradeErrorMessage,
    { keys: [address] }
  )
  return {
    // While another trader's answer is on its way, the last one's is never shown under this name.
    detail: detail.data?.address === address ? detail.data : null,
    error: detail.error,
    retry: detail.retry,
    positions: held.data && held.data.address === address ? held.data.positions : null,
    positionsError: held.error,
    retryPositions: held.retry,
  }
}

/**
 * Reads an opened trader's trades. A busy wallet takes minutes, so the server
 * answers "reading" after a while and this asks again until it is done.
 * `finished` goes up when a read ends, for whatever has to load again.
 */
export function useTraderReading(address: string) {
  const [state, setState] = React.useState<TraderReading>("reading")
  const [finished, setFinished] = React.useState(0)
  const [attempt, setAttempt] = React.useState(0)
  React.useEffect(() => {
    let stopped = false
    const read = async () => {
      let answer: TraderReading = "reading"
      while (!stopped && answer === "reading") answer = await readTraderNow(address)
      if (stopped) return
      setState(answer)
      setFinished((count) => count + 1)
    }
    read().catch(() => {
      if (!stopped) setState("failed")
    })
    return () => {
      stopped = true
    }
  }, [address, attempt])
  const again = React.useCallback(() => {
    setState("reading")
    setAttempt((count) => count + 1)
  }, [])
  return { state, finished, again }
}
