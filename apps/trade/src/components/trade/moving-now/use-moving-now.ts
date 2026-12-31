import * as React from "react"

import {
  loadMovingNow,
  type MovingNowOpening,
  type MovingNowVenue,
} from "@/lib/api/trade/moving-now"
import type { ProtocolId } from "@/lib/protocols/contracts"
import {
  clearLiveCatalog,
  retainMarketHistory,
  startLiveMarketData,
} from "@/lib/trade/live-market"

/** Each exchange's market list, asked for again once a minute. */
export function useMovingNowVenues(opening: MovingNowOpening) {
  const [answers, setAnswers] = React.useState<
    Partial<Record<ProtocolId, MovingNowVenue>>
  >({})
  const pending = React.useRef(new Set<ProtocolId>())
  const [retrying, setRetrying] = React.useState(new Set<ProtocolId>())
  const accept = React.useCallback((answer: MovingNowVenue) => {
    setAnswers((current) =>
      current[answer.protocol]
        ? current
        : { ...current, [answer.protocol]: answer }
    )
  }, [])
  const retry = React.useCallback(
    async (protocol: ProtocolId) => {
      if (pending.current.has(protocol) || document.hidden) return
      pending.current.add(protocol)
      setRetrying(new Set(pending.current))
      try {
        const fresh = await loadMovingNow(protocol)
        for (const venue of fresh.venues) {
          const answer = await venue.answer
          setAnswers((current) => ({ ...current, [answer.protocol]: answer }))
        }
      } catch {
        const known = opening.venues.find((venue) => venue.protocol === protocol)
        if (known)
          setAnswers((current) => ({
            ...current,
            [protocol]: {
              protocol,
              protocolLabel: known.protocolLabel,
              catalog: null,
              message: "The market list could not be refreshed.",
            },
          }))
      } finally {
        pending.current.delete(protocol)
        setRetrying(new Set(pending.current))
      }
    },
    [opening.venues]
  )
  React.useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden)
        for (const venue of opening.venues) void retry(venue.protocol)
    }, 60_000)
    return () => clearInterval(timer)
  }, [opening.venues, retry])
  const venues = opening.venues
    .map((venue) => answers[venue.protocol])
    .filter((venue): venue is MovingNowVenue => !!venue)
  return {
    venues,
    accept,
    retry,
    retrying,
    pending: opening.venues.length - venues.length,
  }
}

/** Watches every list that arrived, and lets go while the tab is hidden. */
export function useMovingNowLive(
  venues: readonly MovingNowVenue[],
  retry: (protocol: ProtocolId) => void
) {
  const catalogs = venues.flatMap((venue) =>
    venue.catalog ? [venue.catalog] : []
  )
  const signature = catalogs
    .map((catalog) => `${catalog.protocol}:${catalog.network}`)
    .sort()
    .join("|")
  const latest = React.useRef(catalogs)
  React.useEffect(() => {
    for (const previous of latest.current) {
      if (
        !catalogs.some(
          (catalog) =>
            catalog.protocol === previous.protocol &&
            catalog.network === previous.network
        )
      )
        clearLiveCatalog(previous)
    }
    latest.current = catalogs
  })
  React.useEffect(() => retainMarketHistory(), [])
  React.useEffect(() => {
    let stop: (() => void) | undefined
    const change = () => {
      stop?.()
      if (document.hidden) {
        latest.current.forEach(clearLiveCatalog)
        stop = undefined
      } else {
        stop = startLiveMarketData(latest.current, () => {
          for (const catalog of latest.current) retry(catalog.protocol)
        })
      }
    }
    change()
    document.addEventListener("visibilitychange", change)
    return () => {
      stop?.()
      document.removeEventListener("visibilitychange", change)
    }
  }, [signature, retry])
}

export function useMovingNowClock() {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setNow(Date.now())
    }, 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}
