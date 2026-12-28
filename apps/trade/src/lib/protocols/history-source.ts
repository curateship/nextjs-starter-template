import { coinNameFor, binanceSymbolFor } from "@/lib/protocols/binance/translate"
import {
  marketKey,
  parseMarketKey,
  type MarketKey,
} from "@/lib/protocols/contracts"
import { dukascopyInstrumentFor } from "@/lib/protocols/dukascopy/instruments"
import { edgexBaseName } from "@/lib/protocols/edgex/translate"
import { bnbBorrowedCoin } from "@/lib/protocols/bnb/history"
import {
  robinhoodBorrowedCoin,
  robinhoodBorrowedStock,
} from "@/lib/protocols/robinhood/history"
import { solanaBorrowedCoin } from "@/lib/protocols/solana/history"

/**
 * Where a market's older candles come from.
 *
 * Every exchange remembers a different amount: Hyperliquid about 5,000 bars,
 * Lighter a few months of a stock that has traded for years. A candle from
 * last Tuesday is finished and the same everywhere, so the store keeps each
 * market's history once, under the key of the source with the longest memory.
 * Binance supplies the coins. Dukascopy supplies the stocks, indices, metals
 * and currency pairs. Binance and Dukascopy map to themselves.
 *
 * Tyler, 2 Sep 2026: "Dukascopy is for the stocks, Binance is for cryptos."
 *
 * Null is an answer: the market keeps its own key, its chart shows what the
 * venue has, and the backtest picker says "history from the exchange only".
 * Nothing is guessed. Browser-safe like `contracts.ts`, and protocol-aware
 * on purpose, which is why it lives in this folder.
 */

/** A source key is a market that maps to itself. */
export function isHistorySource(key: MarketKey): boolean {
  return historySourceFor(key) === key
}

/**
 * Hyperliquid's `xyz` markets: its stocks, indices, metals and currency pairs.
 *
 * Trend lines, and the closes a drawn line's alert waits for, read these from
 * Hyperliquid itself. Dukascopy has no match for most of them and publishes a
 * day late. Charts' older bars and backtests still use the source below.
 *
 * Tyler, 28 Dec 2026, picked "Use Hyperliquid's own candles for stock trend
 * lines".
 */
export function isHyperliquidStockMarket(key: MarketKey): boolean {
  const ref = parseMarketKey(key)
  return ref?.protocol === "hyperliquid" && ref.marketId.startsWith("xyz:")
}

export function historySourceFor(key: MarketKey): MarketKey | null {
  const ref = parseMarketKey(key)
  if (!ref) return null

  switch (ref.protocol) {
    case "binance":
    case "dukascopy":
      return ref.network === "mainnet" ? key : null
    case "hyperliquid": {
      const colon = ref.marketId.indexOf(":")
      if (colon === -1) return coinSource(ref.marketId)
      // The `xyz` sub-exchange is Hyperliquid's stocks, indices, metals and
      // currency pairs. Its other sub-exchanges list coins under their own
      // rules, and Binance's history for the same letters is not theirs.
      const venue = ref.marketId.slice(0, colon)
      const name = ref.marketId.slice(colon + 1)
      return venue === "xyz" ? dukascopySource(name, true) : null
    }
    case "aster":
      return bareNameSource(ref.marketId.replace(/USDT$/, ""))
    case "lighter":
      // Lighter's spot pairs carry a slash and are not perpetuals.
      if (ref.marketId.includes("/")) return null
      return bareNameSource(ref.marketId)
    case "apex":
      // Stock contracts and coins are both spelled NAMEUSDT and the key does
      // not say which is which, so the name decides, as on Lighter. The
      // server then checks the source really lists it (`resolveHistorySource`).
      return bareNameSource(ref.marketId.replace(/USDT$/, ""))
    case "edgex":
      // edgeX's own bars start in May 2026. Its ids are contract names such
      // as `BTCUSDC` and `SPYUSDC`; the key does not say which are stocks, so
      // the name decides, as on ApeX, and the server checks the source
      // really lists it (`resolveHistorySource`).
      return bareNameSource(edgexBaseName(ref.marketId))
    case "kucoin":
      // KuCoin calls Bitcoin XBT in its ids and lists coins only.
      return coinSource(
        ref.marketId.replace(/USDTM?$/, "").replace(/^XBT$/, "BTC")
      )
    case "phemex":
      return coinSource(ref.marketId.replace(/USDT$/, ""))
    case "bnb": {
      if (ref.network !== "mainnet") return null
      const coin = bnbBorrowedCoin(ref.marketId)
      return coin === null ? null : coinSource(coin)
    }
    case "solana":
      // **By mint address, never by name.** Anyone can mint a coin on Solana
      // and call it BTC, so the naming rule every other venue uses would
      // draw the wrong chart here. `solana/history.ts` holds the pinned list
      // and the four checks each entry passed. A coin that is not on it
      // borrows nothing and shows what the app recorded instead.
      {
        const coin = solanaBorrowedCoin(ref.marketId)
        return coin === null ? null : coinSource(coin)
      }
    case "robinhood": {
      // **By contract address, never by name**, as on Solana: 18 tokens on
      // this chain call themselves NVDA. `robinhood/history.ts` holds the
      // stock tokens Robinhood's factory made that Dukascopy also carries,
      // and the one coin, wrapped ETH, that borrows Binance. The rest keep
      // the pool's own bars.
      if (ref.network !== "mainnet") return null
      const stock = robinhoodBorrowedStock(ref.marketId)
      if (stock !== null) return dukascopySource(stock, true)
      const coin = robinhoodBorrowedCoin(ref.marketId)
      return coin === null ? null : coinSource(coin)
    }
  }
}

/**
 * A name from a venue that says nothing about what kind of market it is.
 *
 * A name Dukascopy knows as a stock, metal, index or pair goes there. The
 * rest are coins. The one trap is a coin whose letters spell a stock, and
 * `COINS_THAT_SPELL_A_US_STOCK` holds those.
 */
function bareNameSource(name: string): MarketKey | null {
  return dukascopySource(name, false) ?? coinSource(name)
}

function dukascopySource(name: string, knownNotACoin: boolean): MarketKey | null {
  const instrument = dukascopyInstrumentFor(name, knownNotACoin)
  return instrument
    ? marketKey({ protocol: "dukascopy", network: "mainnet", marketId: instrument })
    : null
}

/** The Binance market for a coin name, or null when Binance could not have it. */
function coinSource(name: string): MarketKey | null {
  // Venues that write "a thousand of them" as `1000PEPE` mean the same coin
  // this app calls `kPEPE`, which is how Binance's own catalogue names it.
  const coin = coinNameFor(`${name}USDT`)
  if (!coin || binanceSymbolFor(coin) === null) return null
  return marketKey({ protocol: "binance", network: "mainnet", marketId: coin })
}
