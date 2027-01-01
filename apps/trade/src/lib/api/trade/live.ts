import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  KNOWN_PROTOCOLS,
  parseMarketKey,
  protocolLabel,
  type PlaceOrderOutcome,
  type ProtocolId,
  type SwapQuote,
} from "@/lib/protocols/contracts"
import type { PollScope } from "@/lib/api/trade/paper"
import type { LiveRefusal } from "@/lib/trade/live"
import type { LiveFill, LiveTrade } from "@/lib/trade/live-trades"
import { orderIdSchema } from "@/lib/trade/order-id"
import type { SmartOrder, SmartWatch } from "@/lib/trade/smart-plan"
import type { TradeOrder, TradePosition } from "@/lib/trade/paper"
import { formatUsd } from "@/lib/trade/format"
import { slippageFraction } from "@/lib/trade/quick-order"
import { overrodeSchema } from "@/lib/trade/trading-rules"
import { userGet, userPost } from "@/server/guards"
import { getProtocol, ordersOf } from "@/server/protocols/registry"
import {
  cancelLiveOrder as cancelOrderRow,
  closeLivePosition as closePositionRow,
  liveWallet as liveWalletRow,
  loadLivePortfolio,
  placeLiveOrder as placeOrderRow,
  refuseWhatTheWalletCannotPayFor,
  moveLiveOrder as moveOrderRow,
  changeLiveLeverage as changeLeverageRow,
  changeLiveMargin as changeMarginRow,
  journalOverride,
} from "@/server/trade/live-orders"
import {
  hideLiveTrade as hideTradeRows,
  loadLiveHistoryBefore,
} from "@/server/trade/live-fills"
import { flipLivePosition as flipPositionRow } from "@/server/trade/flip-live-position"
import { closeLivePositions as closePositionRows } from "@/server/trade/close-live-positions"
import { loadOrderStyle } from "@/server/trade/prefs"
import { ORDER_STYLES } from "@/lib/trade/order-style"
import { runLiveOrderAction } from "@/server/trade/order-rate-limit"
import { setBracketsByHand } from "@/server/trade/hand-brackets"
import {
  listActiveSmartOrdersIfChanged,
  placeWatchOrder,
} from "@/server/trade/smart-orders"
import {
  findWallet,
  listWallets,
  listWalletsWithCredentials,
} from "@/server/trade/wallets"

import { describeAuthError } from "../error-message"

/**
 * Real trading: the poll that draws a live wallet's rows, and the four
 * actions that sign. Everything mutating is `userPost` — signed in AND from
 * this app's own pages — and every input is validated to the same shapes the
 * paper endpoints take, so the screens cannot tell the wallets apart.
 *
 * The error map is honest on purpose: where the exchange itself refused, its
 * (scrubbed) reason is shown rather than a vague sentence — with real money,
 * "Insufficient margin" is the answer, not a detail.
 */

const marketKeySchema = z
  .string()
  .max(120)
  .refine((key) => parseMarketKey(key) !== null, { message: "LIVE_MARKET" })

const placeSchema = z.object({
  walletId: z.string().max(36),
  marketKey: marketKeySchema,
  side: z.enum(["buy", "sell"]),
  px: z.number().positive().finite(),
  sz: z.number().positive().finite(),
  leverage: z.number().min(1).max(100),
  reduceOnly: z.boolean(),
  market: z.boolean().optional(),
  /**
   * Where this waiting order waits, chosen in the order window: `watch` keeps
   * the level in this app until the price is reached, `rest` puts a passive
   * limit on the exchange now. Left out, the account setting decides, which is
   * what an older browser tab still open through a deploy sends.
   */
  orderStyle: z.enum(ORDER_STYLES).optional(),
  /**
   * Sized by risking a share of the wallet. It travels with a watched level,
   * which is the only kind of order whose stop can be dragged; an order
   * resting on the exchange is cancelled and placed again instead.
   */
  riskSized: z.boolean().optional(),
  /**
   * Work this order from today's price rather than waiting for `px`.
   *
   * Adding to a position sets it: that window opens at whatever the chart was
   * showing rather than at a level anybody chose, so waiting there means
   * waiting for the market to come back to a price it may already have left.
   * It never turns the order into a market order — the post-only chase still
   * rests just off the price and follows it.
   */
  startNow: z.boolean().optional(),
  tpPx: z.number().positive().finite().nullable(),
  slPx: z.number().positive().finite().nullable(),
  /** The person's own rules this entry went out against, confirmed by them. */
  overrode: overrodeSchema.optional(),
})

/**
 * The price and size only go into the Journal line; the exchange cancels by
 * id. So a zero is let through. On 22 Sep 2026 Lighter listed a USELESS close
 * with nothing left on it, the chart drew it as "Sell $0.00", and a positive-
 * only size here turned down every press of its × before the exchange was
 * asked, leaving an order on the book that could not be taken off.
 */
export const cancelSchema = z.object({
  walletId: z.string().max(36),
  marketKey: marketKeySchema,
  orderId: orderIdSchema,
  side: z.enum(["buy", "sell"]).optional(),
  px: z.number().nonnegative().finite().optional(),
  sz: z.number().nonnegative().finite().optional(),
})

const targetSchema = z.object({
  px: z.number().positive().finite(),
  sz: z.number().positive().finite().nullable(),
})

/**
 * How many exits one request may carry.
 *
 * **Not three, although three is the rule.** The rule belongs in
 * `setLiveBrackets`, which can see what the position is already holding; this
 * number is only a bound on the size of the request. A chart drag sends back
 * every exit the position carries, and an exchange will hand back more than
 * three — six stood on one LIT position on 1 Oct 2026. Refused here, the
 * request died before a single line of the app ran, so nothing was journalled
 * and the screen could only say "That did not go through. Try it again." The
 * one way out of a pile of exits was the one thing this number blocked.
 *
 * Fifty, because that is the most conditional orders any venue here will hold
 * on one pair: KuCoin's stated batch limit, above Phemex's twenty. A pile no
 * exchange could have made is a bad request rather than something to untangle.
 */
const MAX_BRACKET_TARGETS = 50

const bracketsSchema = z.object({
  walletId: z.string().max(36),
  marketKey: marketKeySchema,
  targets: z.array(targetSchema).max(MAX_BRACKET_TARGETS),
  slPx: z.number().positive().finite().nullable(),
})

const positionSchema = z.object({
  walletId: z.string().max(36),
  marketKey: marketKeySchema,
})

/** The same scope the paper poll takes — see `PollScope` in `paper.ts`. */
const pollScopeSchema = z.object({
  protocol: z.enum(KNOWN_PROTOCOLS).optional(),
  /** The stamp of the Journal the browser holds — same idea, for fills. */
  journalStamp: z.string().max(200).optional(),
  /**
   * The stamp that came back with the smart orders the browser holds. When
   * nothing has changed since, the answer says so instead of carrying every
   * ladder's plan again — see `activeSmartOrdersStamp`.
   */
  smartOrdersStamp: z.string().max(200).optional(),
  /**
   * Whether the Journal is actually on screen.
   *
   * The Journal is history: it changes only when a fill lands, and nobody is
   * reading it while another tab is showing. Keeping it up to date anyway
   * meant asking the exchange for a trade history every half minute, forever,
   * on a venue that allows sixty requests a minute in total. When this is
   * false the sweep is skipped — except for a wallet that has just filled,
   * which is read whatever tab is open so the notice and the row agree.
   */
  journalOpen: z.boolean().optional(),
})

const loadLiveTradingFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(pollScopeSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      positions: TradePosition[]
      orders: TradeOrder[]
      /** Every visible fill, including entries for positions still open. */
      fills: LiveFill[]
      /** Finished round trips, newest first — what the Journal tab draws. */
      trades: LiveTrade[]
      nextBefore: number | null
      /** True when the Journal is the browser's own, unchanged. */
      journalUnchanged: boolean
      journalStamp: string
      /** `null` means "the ones you already hold" — see the stamp. */
      smartOrders: SmartOrder[] | null
      smartOrdersStamp: string
      /** Each live wallet's name, for the Wallet column. */
      wallets: { id: string; label: string }[]
      /** The last refusal on each market, so a stuck level can say why. */
      refusals: LiveRefusal[]
      unreachable: string[]
    }> => {
      const read = await listWalletsWithCredentials(context.user.id)
      const wallets = read.wallets.filter(
        (wallet) =>
          data.protocol === undefined || wallet.protocol === data.protocol
      )
      const liveWallets = wallets.filter((wallet) => wallet.kind === "live")
      // Read the smart orders first, then the exchange. A watched order can
      // finish while this request is running. Reading both at once let the
      // smart-order half see it gone while the exchange half still carried
      // the account from just before the fill, leaving neither row on screen.
      //
      // With this order, either the watch is still in `smart`, or a watch
      // already missing there gets the newer account read that follows it.
      const smart = await listActiveSmartOrdersIfChanged(
        context.user.id,
        liveWallets.map((wallet) => wallet.id),
        data.smartOrdersStamp
      )
      const portfolio = await loadLivePortfolio(context.user.id, wallets, {
        journalStamp: data.journalStamp,
        journalOpen: data.journalOpen ?? false,
        credentials: read.credentials,
      })
      return {
        ...portfolio,
        smartOrders: smart.smartOrders,
        smartOrdersStamp: smart.stamp,
        wallets: liveWallets.map((wallet) => ({
          id: wallet.id,
          label: wallet.label,
        })),
      }
    }
  )

const loadOlderLiveTradesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ before: z.number().int().positive() }))
  .handler(async ({ data, context }) => {
    const wallets = (await listWallets(context.user.id)).filter(
      (wallet) => wallet.kind === "live"
    )
    const { fills, trades, nextBefore } = await loadLiveHistoryBefore(
      context.user.id,
      wallets.map((wallet) => wallet.id),
      data.before
    )
    return { fills, trades, nextBefore }
  })

const placeLiveOrderFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(placeSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<{ outcome: PlaceOrderOutcome; watch?: SmartWatch }> => {
      // The order window names its own style, so most orders need no read at
      // all. When one does not name it — a market order, or a tab left open
      // through a deploy — the account setting is read, and started before the
      // rate-limit check rather than after it: the two reads do not depend on
      // each other, and one behind the other they were two waits where one
      // would do. The catch keeps a rate-limited request from leaving an
      // unhandled refusal behind; the await below still surfaces a real
      // failure.
      const style =
        data.market || data.orderStyle
          ? Promise.resolve(data.orderStyle ?? null)
          : loadOrderStyle(context.user.id)
      style.catch(() => undefined)
      return await runLiveOrderAction(context.user.id, "order", async () => {
        const { market = false, orderStyle: _style, ...order } = data
        const wallet = await findWallet(context.user.id, order.walletId)
        if (!wallet) throw new Error("LIVE_WALLET")
        // A swap venue has no book to rest in, so a plain order there is
        // always watched here and swapped when the price is reached,
        // whatever the account's resting choice says.
        const swaps = getProtocol(wallet.protocol).capabilities.ordersAreSwaps
        const watch = async () => {
          // A level waiting for a price commits no money and is never blocked
          // by today's cash. One that starts working immediately is a different
          // thing and is checked like any other order going out now.
          if (order.startNow) {
            const row = await liveWalletRow(context.user.id, order.walletId)
            await refuseWhatTheWalletCannotPayFor(row, {
              reduceOnly: order.reduceOnly,
              orderUsd: order.px * order.sz,
              leverage: order.leverage,
            })
          }
          const { watch: placed } = await placeWatchOrder(
            context.user.id,
            wallet,
            order
          )
          // A watched level writes no exchange row, so the rule it went out
          // against is written here, on its own row, the way a ladder's is.
          if (order.overrode) {
            void journalOverride(
              context.user.id,
              order.walletId,
              order.marketKey,
              order.side,
              order.overrode
            )
          }
          return {
            outcome: {
              status: "resting" as const,
              // No exchange order to name: there is not one yet, and the whole
              // point is that there will not be until the price is reached.
              orderId: null,
              avgPx: null,
              filledSz: null,
              // The stop and target travel with the watch and are handed to the
              // position it opens, so there is nothing to report on here.
              protection: null,
              protectionNote: null,
            },
            // The row that was just written, so the chart can draw the level
            // now rather than after another read of the whole account.
            watch: placed,
          }
        }
        if (market) {
          return {
            outcome: await placeOrderRow(context.user.id, {
              ...order,
              marketOnly: true,
              byHand: true,
              aimedPx: "sent",
            }),
          }
        }
        // Watched rather than rested, when that is what the account is set to.
        // Nothing reaches the exchange until the price is actually there, so the
        // answer here is "it is waiting", the same shape a resting order gives.
        if (swaps || (await style) === "watch") {
          return await watch()
        }
        // Rest mode may put a passive limit on the exchange, but an unchecked
        // Long or Short may never turn into a market order. A level already
        // through the price therefore falls back to the same local watch.
        try {
          return {
            outcome: await placeOrderRow(context.user.id, {
              ...order,
              restingOnly: true,
              byHand: true,
              aimedPx: "sent",
            }),
          }
        } catch (error) {
          if (
            !(error instanceof Error) ||
            error.message !== "LIVE_SMART_ORDER_NOT_RESTING"
          ) {
            throw error
          }
          return await watch()
        }
      })
    }
  )

const quoteSchema = z.object({
  walletId: z.string().max(36),
  marketKey: marketKeySchema,
  side: z.enum(["buy", "sell"]),
  sz: z.number().positive().finite(),
  px: z.number().positive().finite(),
  slippagePct: z.string().max(8),
})

/**
 * What a swap venue would do with this order right now, for the order
 * window to show before anything is placed. Only a venue whose orders are
 * swaps answers; the window asks only when the market's exchange says so.
 */
const loadSwapQuoteFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(quoteSchema)
  .handler(async ({ data, context }): Promise<{ quote: SwapQuote }> => {
    const row = await liveWalletRow(context.user.id, data.walletId)
    const ref = parseMarketKey(data.marketKey)
    if (!ref || ref.protocol !== row.protocol) throw new Error("LIVE_MARKET")
    if (ref.network !== row.network) throw new Error("LIVE_NETWORK_MISMATCH")
    const quote = ordersOf(getProtocol(row.protocol)).quote
    if (!quote) throw new Error("LIVE_NO_QUOTE")
    return {
      quote: await quote(row.network, row.address ?? "", {
        marketId: ref.marketId,
        side: data.side,
        sz: data.sz,
        px: data.px,
        slippage: slippageFraction(data.slippagePct),
      }),
    }
  })

export function loadSwapQuote(input: z.infer<typeof quoteSchema>) {
  return loadSwapQuoteFn({ data: input })
}

const moveSchema = z.object({
  walletId: z.string().max(36),
  marketKey: z.string().max(120),
  orderId: orderIdSchema,
  px: z.number().positive().finite(),
  // The rest of the order, from the row on screen — so the move is one
  // exchange call instead of a read and then a call. It is the user's own
  // order on their own account; the exchange checks the id belongs to them.
  side: z.enum(["buy", "sell"]),
  sz: z.number().positive().finite(),
  reduceOnly: z.boolean(),
})

const moveLiveOrderFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(moveSchema)
  .handler(async ({ data, context }): Promise<{ moved: true }> => {
    return await runLiveOrderAction(context.user.id, "order", async () => {
      await moveOrderRow(context.user.id, data)
      return { moved: true }
    })
  })

const cancelLiveOrderFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(cancelSchema)
  .handler(async ({ data, context }): Promise<{ cancelled: true }> => {
    return await runLiveOrderAction(context.user.id, "cancel", async () => {
      await cancelOrderRow(context.user.id, data)
      return { cancelled: true }
    })
  })

const setLiveBracketsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(bracketsSchema)
  .handler(async ({ data, context }): Promise<{ saved: true }> => {
    // Every route into here is a hand: the drag on the chart, the × on a pill,
    // the take-profit window. So the smart order working this coin is told what
    // was set, rather than being left to work it out from a later reading of
    // the exchange — see `setBracketsByHand`.
    const wallet = await findWallet(context.user.id, data.walletId)
    if (!wallet) throw new Error("LIVE_WALLET")
    return await runLiveOrderAction(context.user.id, "order", async () => {
      await setBracketsByHand(context.user.id, wallet, data)
      return { saved: true }
    })
  })

/**
 * Changes the leverage on a position that is already open.
 *
 * The exchange is asked and nothing is written here: the row's leverage,
 * margin and liquidation price all come from the next portfolio read, so what
 * is on screen afterwards is the venue's own answer rather than what was
 * asked for.
 */
const changeLiveLeverageFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    positionSchema.extend({
      leverage: z.number().int().min(1).max(200),
      positionSide: z.enum(["long", "short"]).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<{ asked: true }> => {
    return await runLiveOrderAction(context.user.id, "order", async () => {
      await changeLeverageRow(context.user.id, data)
      return { asked: true }
    })
  })

/**
 * Adds or takes back the cash behind one isolated position. Signed dollars:
 * negative takes margin out, which is refused when it would bring the
 * liquidation price inside the position's own stop.
 */
const changeLiveMarginFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    positionSchema.extend({
      dollars: z
        .number()
        .finite()
        .refine((value) => value !== 0, { message: "LIVE_MARGIN_NOTHING" }),
      positionSide: z.enum(["long", "short"]).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<{ asked: true }> => {
    return await runLiveOrderAction(context.user.id, "order", async () => {
      await changeMarginRow(context.user.id, data)
      return { asked: true }
    })
  })

const closeLivePositionFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(positionSchema)
  .handler(async ({ data, context }): Promise<{ closed: true }> => {
    return await runLiveOrderAction(context.user.id, "order", async () => {
      await closePositionRow(context.user.id, data)
      return { closed: true }
    })
  })

const flipLivePositionFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(positionSchema.extend({
    expectedSzi: z.number().finite().refine((value) => value !== 0),
  }))
  .handler(async ({ data, context }) =>
    runLiveOrderAction(context.user.id, "order", () =>
      flipPositionRow(context.user.id, data)
    )
  )

const closeLivePositionsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({ positions: z.array(positionSchema).min(1).max(50) })
  )
  .handler(
    async ({ data, context }): Promise<{ closed: number; refused: string[] }> =>
      await runLiveOrderAction(context.user.id, "order", () =>
        closePositionRows(context.user.id, data.positions)
      )
  )

/**
 * Takes one finished trade off the Journal, by hiding the fills behind it.
 *
 * The trade itself is not stored anywhere — it is worked out from its fills —
 * so its fill ids are what comes in. Hidden rather than deleted because the
 * sweep would fetch a deleted fill straight back.
 */
const hideLiveTradeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      walletId: z.string().max(36),
      fillIds: z.array(z.string().max(40)).min(1).max(200),
    })
  )
  .handler(async ({ data, context }): Promise<{ hidden: true }> => {
    await hideTradeRows(context.user.id, data.walletId, data.fillIds)
    return { hidden: true }
  })

export function moveLiveOrder(input: z.infer<typeof moveSchema>) {
  return moveLiveOrderFn({ data: input })
}

export function loadLiveTrading(scope: PollScope = {}) {
  return loadLiveTradingFn({ data: scope })
}

export function loadOlderLiveTrades(before: number) {
  return loadOlderLiveTradesFn({ data: { before } })
}

export function placeLiveOrder(input: z.infer<typeof placeSchema>) {
  return placeLiveOrderFn({ data: input })
}

export function cancelLiveOrder(input: z.infer<typeof cancelSchema>) {
  return cancelLiveOrderFn({ data: input })
}

export function setLiveBrackets(input: z.infer<typeof bracketsSchema>) {
  return setLiveBracketsFn({ data: input })
}

export function closeLivePosition(walletId: string, marketKey: string) {
  return closeLivePositionFn({ data: { walletId, marketKey } })
}

export function flipLivePosition(walletId: string, marketKey: string, expectedSzi: number) {
  return flipLivePositionFn({ data: { walletId, marketKey, expectedSzi } })
}

export function closeLivePositions(
  positions: { walletId: string; marketKey: string }[]
) {
  return closeLivePositionsFn({ data: { positions } })
}

export function changeLiveLeverage(input: {
  walletId: string
  marketKey: string
  leverage: number
  positionSide?: "long" | "short"
}) {
  return changeLiveLeverageFn({ data: input })
}

export function changeLiveMargin(input: {
  walletId: string
  marketKey: string
  dollars: number
  positionSide?: "long" | "short"
}) {
  return changeLiveMarginFn({ data: input })
}

const LIVE_SENTENCES: Record<string, string> = {
  TRADE_ORDER_RATE_LIMITED:
    "The app is sending orders too fast. Try again in a moment.",
  LIVE_WALLET_NOT_FOUND:
    "That wallet is not there any more. It may have been deleted in another tab.",
  SMART_ORDER_WRITE_BUSY:
    "Another action is still updating this wallet. Your change was not made. Try again in a moment.",
  LIVE_WALLET_KIND: "Only a live wallet trades this way.",
  LIVE_WALLET_KEY:
    "This wallet has no trading key saved. Open its settings and add one.",
  WALLET_INACTIVE: "Make this wallet active before placing a new order.",
  LIVE_MARKET: "That market is not one this wallet can trade.",
  SMART_LADDER_EXISTS:
    "This market already has a ladder, grid or watched price in that wallet. There can only be one of them per market. Cancel it before setting another.",
  LIVE_WALLET: "That wallet is not there any more.",
  LIVE_NETWORK_MISMATCH:
    "This wallet and this chart are on different networks. A test-network wallet cannot trade a real-money market, or the reverse.",
  LIVE_MAINNET_OFF:
    "Real-money trading is switched off on this server. Turn it on in Trade's left ⋮, Trading engine, before placing a live order.",
  LIVE_NO_PRICE:
    "The exchange would not give a price for that market, so nothing was sent.",
  LIVE_UNLISTED: "The exchange does not list that market for orders.",
  LIVE_NO_QUOTE: "This exchange does not quote an order before it is placed.",
  LIVE_TAKE_PROFIT_SIDE:
    "This exit will be at a loss.",
  LIVE_TAKE_PROFIT_SIZE:
    "The exit cannot sell more than the position holds.",
  LIVE_TAKE_PROFIT_COUNT: "A position can have no more than three exits.",
  LIVE_TAKE_PROFIT_LIST_SIZE:
    "Each exit needs its own size when a position has more than one exit.",
  LIVE_STOP_SIDE:
    "A stop must stay beyond the current price: below it on a long, above it on a short.",
  LIVE_STOP_SIZE: "The stop cannot sell more than the position holds.",
  LIVE_SIZED_STOP_UNSUPPORTED:
    "This exchange cannot hold a stop that sells only part of the position, so nothing was placed.",
  SMART_PAIR_LIVE_ONLY:
    "A grid and a ladder can share a coin on a live wallet only. A practice wallet can hold one stop per position and cannot play the handoff honestly.",
  SMART_PAIR_PROTOCOL:
    "This exchange cannot hold the grid's own part-size stop beside the ladder's, so the pairing is refused here. It works on Hyperliquid, Aster and KuCoin.",
  SMART_PAIR_GRID_STOP_REQUIRED:
    "To share a coin with a ladder the grid needs a stop. The stop is what hands the coin over to the ladder on the way down.",
  SMART_PAIR_GRID_STOP_BASE:
    "A stop riding the 4h base can move down later, below where the ladder starts buying. Give the grid a plain percent or fixed stop to pair it with a ladder.",
  SMART_HAND_STOP_BELOW_LADDER:
    "Your stop has to sit above the price where the ladder on this coin starts buying. Below it, the ladder's own stop would have sold everything first, so yours could never fire.",
  SMART_PAIR_STOP_BELOW_BASE:
    "The grid's stop must sit above the price where the ladder starts buying. That ordering is what makes the pairing safe, so it is refused, not warned about.",
  LIVE_SIZE: "That size is smaller than this market's smallest step.",
  LIVE_PRICE: "That price cannot be used. Pick a level on the chart again.",
  LIVE_ORDER_ID: "That order id is not one the exchange would recognise.",
  LIVE_ORDER_GONE:
    "That order is not on the exchange any more. It may have filled or been cancelled elsewhere.",
  LIVE_FLIP_OWNED: "This wallet owns coins outright and cannot open a short.",
  LIVE_FLIP_CHANGED: "The position changed. Refresh and check its direction and size before flipping again.",
  LIVE_FLIP_SMART_ORDER: "A smart order is still managing this market. Stop its remaining orders before flipping the position.",
  LIVE_FLIP_CLOSE_UNCONFIRMED: "The full close could not be confirmed. No opposite entry was sent. Check the remaining position and reset its stop and targets before trying again.",
  LIVE_FLIP_ENTRY_UNCONFIRMED: "The original position closed, but the opposite entry could not be confirmed. Check the position and orders before placing anything else. The old stop and targets were cleared.",
  LIVE_POSITION_GONE: "That position is not on the exchange any more.",
  LIVE_LEVERAGE_UNSUPPORTED:
    "This exchange cannot change leverage on a position that is already open.",
  LIVE_MARGIN_UNSUPPORTED:
    "This exchange cannot add or take back the cash behind one position.",
  LIVE_MARGIN_NOTHING:
    "Type how much margin to add or take back. Zero changes nothing.",
  LIVE_UNREADABLE:
    "The exchange answered with figures that could not be read, so nothing was done.",
  LIVE_PROTECTION_UNREADABLE:
    "The exchange would not list this position's stop and exits, so nothing was changed. Changing them without that list would leave the old ones on the position under the new ones. Try again in a moment.",
  SECRET_UNREADABLE:
    "The stored trading key could not be unlocked on this server. Open the wallet's settings and paste the key again.",
  ENCRYPTION_NOT_CONFIGURED:
    "Secret storage is not set up on this server. Set CUSTOM_SHELL_SECRET_ENCRYPTION_KEY first.",
}

/** A couple of exchange phrasings rewritten where the raw words mislead. */
function humanizeExchangeReason(reason: string): string {
  if (/insufficient margin/i.test(reason)) {
    return "Not enough free cash on the exchange for that order. Margin held by resting orders counts against it too."
  }
  return reason
}

/**
 * A journal row's note as the reader should see it. Refusals the rails wrote
 * are stored as bare codes; those become their sentences here. Everything
 * else — exchange prose, the app's own sentences — passes through untouched.
 */
export function hideLiveTrade(walletId: string, fillIds: string[]) {
  return hideLiveTradeFn({ data: { walletId, fillIds } })
}

export function getLiveErrorMessage(error: unknown): string {
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : ""
  const auth = describeAuthError(message)
  if (auth) return auth
  const busy = message.match(/EXCHANGE_BUSY(?::(.+))?$/s)
  if (busy) {
    const detail = busy[1]?.trim() ?? ""
    // A venue that wrote the whole sentence (Solana's refusals do) is
    // printed as written; the older "spent 3 of 5" figure keeps its frame.
    if (detail.startsWith("spent ")) {
      return `The exchange could not answer because Trade had ${detail}. Wait for the minute to roll over, then close again.`
    }
    if (/^[A-Z]/.test(detail) && /[.!]$/.test(detail)) return detail
    return "The exchange could not answer the close right now. Wait a moment, then close again."
  }
  const targetTotal = message.match(/LIVE_TAKE_PROFIT_TOTAL:([^:]+):([^:]+)/)
  if (targetTotal) {
    return `The targets add up to ${formatUsd(Number(targetTotal[1]))}, but the position holds ${formatUsd(Number(targetTotal[2]))}. Lower one or more target sizes.`
  }
  const stopTotal = message.match(/LIVE_STOP_TOTAL:([^:]+):([^:]+)/)
  if (stopTotal) {
    return `The stop would sell ${formatUsd(Number(stopTotal[1]))}, but the position holds ${formatUsd(Number(stopTotal[2]))}. Lower the stop's size.`
  }
  const bracketReplacement = message.match(
    /LIVE_BRACKET_REPLACE_(?:PARTIAL|DOUBLED):(.*)$/s
  )
  if (bracketReplacement) return bracketReplacement[1].trim()
  const known = Object.keys(LIVE_SENTENCES).find((code) =>
    message.includes(code)
  )
  if (known) return LIVE_SENTENCES[known]
  // A move on a venue with no amend command. Every ending carries its whole
  // sentence from the rails, because what to do next differs: one says the
  // order never moved, one says two of them are resting, and one (ApeX
  // Omni's cancel-then-place) says the old one came off and nothing replaced
  // it.
  // The venue did not answer an order in time, or answered with nothing
  // readable, so whether it went through is unknown. Its sentence says to
  // check before trying again; the generic "Try it again" below would be the
  // one piece of advice that can double a real order.
  const noAnswer = message.match(/LIVE_NO_ANSWER:(.*)$/s)
  if (noAnswer) return noAnswer[1].trim()
  const move = message.match(/LIVE_MOVE_(?:REFUSED|DOUBLED|HALF_DONE):(.*)$/s)
  if (move) return move[1].trim()
  const tooSmall = message.match(/LIVE_ORDER_TOO_SMALL:(.*)$/s)
  if (tooSmall) return tooSmall[1].trim()
  // Names both figures — what the order needs and what is free — so the next
  // step is arithmetic the person can do rather than a guess.
  const unaffordable = message.match(/LIVE_ORDER_UNAFFORDABLE:(.*)$/s)
  if (unaffordable) return unaffordable[1].trim()
  const setting = message.match(/LIVE_(?:LEVERAGE|MARGIN_MODE):(.*)$/s)
  if (setting) return setting[1].trim()
  // The rails' own refusals about leverage and margin on an open position.
  // Each carries its whole sentence because each names figures — the cap this
  // market allows, what the position is holding, where liquidation would land
  // against the stop — and a fixed sentence could not say any of them.
  const holding = message.match(
    /LIVE_(?:LEVERAGE_TOO_HIGH|MARGIN_TOO_MUCH|MARGIN_PAST_STOP):(.*)$/s
  )
  if (holding) return holding[1].trim()
  // The exchange's own refusal, already scrubbed server-side. Shown because
  // with real money the reason IS the answer.
  const exchange = message.match(/LIVE_(?:EXCHANGE|ORDER_REFUSED):(.*)$/s)
  if (exchange) return humanizeExchangeReason(exchange[1].trim())
  // The stop went on and only the target was refused. Said apart from the
  // sentence below because "UNPROTECTED" is the wrong word for a position
  // that is standing there with its stop.
  const targetGone = message.match(/LIVE_TARGET_GONE:(.*)$/s)
  if (targetGone) {
    return `The stop is on, but the new exit was refused (${humanizeExchangeReason(targetGone[1].trim())}). The position has no target. Set it again.`
  }
  const gone = message.match(/LIVE_BRACKETS_GONE:(.*)$/s)
  if (gone) {
    return `The old stop and target were removed but the new ones were refused (${humanizeExchangeReason(gone[1].trim())}). The position is UNPROTECTED. Set them again now.`
  }
  /**
   * An exchange this app can hold a wallet on but cannot yet trade.
   *
   * **"Try it again" is the wrong thing to say here**, because trying again
   * can never work, and it is said on a screen about real money. The venue is
   * named from the id the refusal carries rather than compared against, so
   * this stays true for whichever exchange is next.
   */
  const noOrders = message.match(/PROTOCOL_NO_ORDERS:([a-z]+)/)
  if (noOrders) {
    const id = noOrders[1] as ProtocolId
    const named = KNOWN_PROTOCOLS.includes(id)
      ? protocolLabel(id)
      : "This exchange"
    return `Trade cannot place ${named} orders yet. The wallet is connected and its positions are readable, but ordering is still being built. Use ${named}'s own site to trade for now.`
  }
  return "That did not go through. Try it again."
}
