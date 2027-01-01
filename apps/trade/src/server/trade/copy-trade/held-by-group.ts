import {
  hostOf,
  readTraderHoldings,
  type TraderHolding,
  type TraderHoldings,
} from "@/server/protocols/hyperliquid/trader-reads"
import { recordEngineError } from "@/server/trade/engine-errors"

/**
 * What a trader holds, group by group: "" is Hyperliquid's main market, and
 * every group that hosts its own, such as `xyz` with its stocks, is a question
 * by itself.
 *
 * A group that could not be read is left out. That is not the same as holding
 * nothing there, and nobody may take it for that.
 */
export type HeldByGroup = Map<string, TraderHoldings>

/** A hosted group that can't be read is left out. Without the main market there is no answer at all. */
export async function readGroups(address: string, hosts: Iterable<string>): Promise<HeldByGroup> {
  const groups: HeldByGroup = new Map()
  await Promise.all(
    [...new Set(hosts)].map(async (host) => {
      try {
        groups.set(host, await readTraderHoldings(address, host))
      } catch (error) {
        if (host === "") throw error
        recordEngineError("copy-trade", `Reading what trader ${address} holds on ${host} failed`, error)
      }
    })
  )
  return groups
}

/** What the trader holds of a coin, null when they hold none, and undefined when its group was not read. */
export function holdingIn(groups: HeldByGroup, marketId: string): TraderHolding | null | undefined {
  const group = groups.get(hostOf(marketId))
  return group && (group.held.get(marketId) ?? null)
}
