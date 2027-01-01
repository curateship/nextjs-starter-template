import type {
  CandleInterval,
  NetworkId,
  ProtocolId,
} from "@/lib/protocols/contracts"
import type { DcaParams } from "@/lib/trade/dca"
import type { TradeGridSettings } from "@/lib/recipes/trade-grid"
import type { IndicatorSettings } from "@/lib/trade/indicators/registry"

/**
 * A flow that has been switched on to trade, in the app's own words.
 *
 * Browser-safe on purpose: the canvas draws from these shapes and the server
 * stores them, so neither has to translate the other. Nothing here reaches a
 * database or the exchange.
 */

export type TradeFlowRunStatus = "running" | "stopping" | "stopped"

/** The reason stored when Tyler clicked Stop. Any other reason, or none, is a bot that stopped itself. */
export const STOPPED_BY_HAND = "Switched off by hand."

/**
 * Everything a switched-on flow works from. The settings freeze when it
 * starts; a chosen folder's coin list keeps following that folder.
 *
 * **Frozen is the point.** A flow can be redrawn while it is trading, and what
 * is already in the market must not change underneath somebody. Every field
 * here is copied at the moment of the switch and never read from the drawing
 * again; changing a running flow means switching it off and on.
 */
/**
 * How a switched-on flow decides what to buy, frozen with everything else.
 *
 * A ladder waits for price to fall into a plan, Signals waits for an indicator
 * call, and Grid follows the 4-hour EMA. A flow drawn with more than one
 * strategy step is refused before it starts.
 */
export type TradeFlowStrategy =
  | {
      kind: "dca"
      /** The ladder settings, exactly as the DCA step held them. */
      params: DcaParams
      /** The candle size the ladder's own rules are measured on. */
      interval: CandleInterval
    }
  | {
      kind: "signals"
      /** Which indicators call the trades, and what each is set to. */
      indicators: IndicatorSettings
      /** The candle size the arrows are read on. */
      interval: CandleInterval
      /** What one buy signal spends, as a share of the wallet's sizing amount. */
      stakePct: number
      /** How far a buy may follow a price that runs, as a share of it. */
      chaseGiveUp: number
    }
  | {
      kind: "emaGrid"
      /** The clean-run and grid settings frozen when the flow starts. */
      settings: TradeGridSettings
      /** EMA Grid always reads closed four-hour candles. */
      interval: "4h"
    }

export type TradeFlowRunSpec = {
  /** The exchange and network every coin on the list belongs to. */
  protocol: ProtocolId
  network: NetworkId
  /** The folder kept in step with this run, or null for individually chosen coins. */
  folderId: string | null
  /** The coins this flow watches, as full market keys. */
  marketKeys: string[]
  /** Coins stopped by the owner stay excluded for this entire run. */
  stoppedMarkets?: Record<string, number>
  /** What it does about them. */
  strategy: TradeFlowStrategy
  /**
   * The wallet's fixed sizing baseline when this run started.
   *
   * Watched buys check the wallet's free money when their price arrives, so
   * this number is not a spending cap.
   */
  capUsd: number
  /** What the wallet was called when it started, for a sentence afterwards. */
  walletLabel: string
  /** True when this is real money. */
  real: boolean
}

/** One switched-on flow as a screen sees it. */
export type TradeFlowRunRow = {
  id: string
  automationId: string
  walletId: string
  status: TradeFlowRunStatus
  spec: TradeFlowRunSpec
  startedAt: number
  stoppedAt: number | null
  stoppedReason: string | null
  /** How many of its coins have a ladder working right now. */
  working: number
}

/** Whether a stored DCA plan still has a rung waiting to buy. */
export function hasWaitingDcaRung(kind: string, value: unknown): boolean {
  if (kind !== "dca") return false
  if (!value || typeof value !== "object" || !("rungs" in value)) return false
  const rungs = value.rungs
  return (
    Array.isArray(rungs) &&
    rungs.some(
      (rung) =>
        rung !== null &&
        typeof rung === "object" &&
        "status" in rung &&
        rung.status === "waiting"
    )
  )
}

/** The one rule for whether a flow-owned smart order counts as working. */
export function isWorkingFlowOrder(
  kind: string,
  hasWaitingRung: boolean
): boolean {
  return (
    kind === "signal" || kind === "grid" || (kind === "dca" && hasWaitingRung)
  )
}

/**
 * What stopping a flow did, said the way it will be read.
 *
 * Stop returns after saving the work for the engine. The answer says how much
 * remains and how many coins are already held, whose protection stays intact.
 */
export type FlowStopOutcome = {
  /** Coins still held, whose stops and targets were left alone. */
  held: number
  /** Waiting ladders the engine is still calling off. */
  remaining: number
}

export function describeFlowStop(outcome: FlowStopOutcome): string {
  if (outcome.remaining > 0) {
    return `Stopping: ${outcome.remaining} ${outcome.remaining === 1 ? "ladder" : "ladders"} left to call off.`
  }
  if (outcome.held > 0) {
    return `Stopped: ${outcome.held} ${outcome.held === 1 ? "coin is" : "coins are"} still held. Their stops and targets are untouched.`
  }
  return "Stopped. Nothing was in the market."
}
