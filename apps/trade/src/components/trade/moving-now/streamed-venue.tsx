import * as React from "react"
import type {
  MovingNowOpening,
  MovingNowVenue,
} from "@/lib/api/trade/moving-now"
import { useStreamed } from "@/lib/trade/use-streamed"

export function StreamedVenue({
  venue,
  accept,
}: {
  venue: MovingNowOpening["venues"][number]
  accept: (venue: MovingNowVenue) => void
}) {
  const promise = React.useMemo(
    () =>
      venue.answer.catch((): MovingNowVenue => ({
        protocol: venue.protocol,
        protocolLabel: venue.protocolLabel,
        catalog: null,
        message: "The market list did not arrive. Try again.",
      })),
    [venue.answer, venue.protocol, venue.protocolLabel]
  )
  const answer = useStreamed(promise)
  React.useEffect(() => {
    if (answer) accept(answer)
  }, [answer, accept])
  return null
}
