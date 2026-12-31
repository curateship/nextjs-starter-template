import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  KNOWN_PROTOCOLS,
  type MarketCatalog,
  type ProtocolId,
} from "@/lib/protocols/contracts"
import { getMarketsErrorMessage } from "@/lib/api/trade/markets"
import { filterMarketsByVolume } from "@/lib/trade/market-volume"
import { userGet } from "@/server/guards"
import { loadRawMarketCatalog } from "@/server/protocols/market-catalog"
import { listProtocols } from "@/server/protocols/registry"
import { loadMinimumMarketVolume } from "@/server/trade/prefs"

export type MovingNowVenue = {
  protocol: ProtocolId
  protocolLabel: string
  catalog: MarketCatalog | null
  message: string | null
}

/** Each exchange answers on its own, so a slow one holds up no other. */
const loadMovingNowFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ protocol: z.enum(KNOWN_PROTOCOLS).optional() }))
  .handler(async ({ context, data }) => {
    const minimumVolume = await loadMinimumMarketVolume(context.user.id)
    return {
      venues: listProtocols()
        .filter(
          (protocol) =>
            protocol.capabilities.markets &&
            protocol.networks.includes("mainnet") &&
            (!data.protocol || protocol.id === data.protocol)
        )
        .map((protocol) => ({
          protocol: protocol.id,
          protocolLabel: protocol.label,
          answer: loadRawMarketCatalog(protocol.id, "mainnet")
            .then((raw): MovingNowVenue => {
              const { hiddenByVolumeRows: _hidden, ...catalog } =
                filterMarketsByVolume(raw, minimumVolume)
              return {
                protocol: protocol.id,
                protocolLabel: protocol.label,
                catalog,
                message: null,
              }
            })
            .catch((error: unknown): MovingNowVenue => ({
              protocol: protocol.id,
              protocolLabel: protocol.label,
              catalog: null,
              message: getMarketsErrorMessage(error),
            })),
        })),
    }
  })

/** Every mainnet exchange, or only the one named, for a retry or a refresh. */
export function loadMovingNow(protocol?: ProtocolId) {
  return loadMovingNowFn({ data: { protocol } })
}
export type MovingNowOpening = Awaited<ReturnType<typeof loadMovingNow>>
