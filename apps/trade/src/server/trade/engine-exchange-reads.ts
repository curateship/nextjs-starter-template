import { parseMarketKey, type WalletPortfolio } from "@/lib/protocols/contracts"
import type { TradeWallet } from "@/lib/trade/wallets"
import { rememberUsedVenue } from "@/server/protocols/hyperliquid/orders"
import { walletFeedHasSpoken } from "@/server/protocols/hyperliquid/user-markets"
import { accountOf, getProtocol, ordersOf } from "@/server/protocols/registry"

/** One answer covers the one-second engine passes that arrive just after it. */
const ENGINE_EXCHANGE_READ_HOLD_MS = 5_000

type WalletRef = Pick<TradeWallet, "protocol" | "network" | "address">
type Credential = () => string | null
type AccountAnswer = Awaited<ReturnType<ReturnType<typeof accountOf>["fetch"]>>
type Held<T> = { startedAt: number; answer: Promise<T> }

const heldAccounts = new Map<string, Held<AccountAnswer>>()
const heldPortfolios = new Map<string, Held<WalletPortfolio>>()

function readKey(wallet: WalletRef): string {
  return `${wallet.protocol}:${wallet.network}:${wallet.address?.toLowerCase() ?? ""}`
}

function heldRead<T>(
  cache: Map<string, Held<T>>,
  key: string,
  read: () => Promise<T>
): Promise<T> {
  const cached = cache.get(key)
  if (cached && Date.now() - cached.startedAt < ENGINE_EXCHANGE_READ_HOLD_MS) {
    return cached.answer
  }

  const startedAt = Date.now()
  const answer = Promise.resolve().then(read)
  answer.catch(() => {
    if (cache.get(key)?.answer === answer) cache.delete(key)
  })
  cache.set(key, { startedAt, answer })
  setTimeout(() => {
    if (cache.get(key)?.answer === answer) cache.delete(key)
  }, ENGINE_EXCHANGE_READ_HOLD_MS).unref?.()
  return answer
}

export function heldEngineAccount(
  wallet: WalletRef,
  credential: Credential
): Promise<AccountAnswer> {
  const protocol = getProtocol(wallet.protocol)
  return heldRead(heldAccounts, readKey(wallet), () =>
    accountOf(protocol).fetch(wallet.network, wallet.address ?? "", credential)
  )
}

export function heldEnginePortfolio(
  wallet: WalletRef,
  credential: Credential
): Promise<WalletPortfolio> {
  const protocol = getProtocol(wallet.protocol)
  return heldRead(heldPortfolios, readKey(wallet), () =>
    ordersOf(protocol).portfolio(
      wallet.network,
      wallet.address ?? "",
      credential
    )
  )
}

/**
 * Says which markets Trade has something on, before asking what a wallet
 * holds. Hyperliquid is asked group by group, and only about the groups Trade
 * knows the wallet uses. Just after a restart that is the main market alone,
 * so a position on a hosted one would read as sold and its resting order as
 * gone, and a second sale would go out beside the first.
 */
export function nameMarketsInUse(wallet: WalletRef, marketKeys: Iterable<string>): void {
  let isNew = false
  for (const key of marketKeys) {
    const ref = parseMarketKey(key)
    if (ref?.protocol !== "hyperliquid") continue
    isNew = rememberUsedVenue(ref.network, wallet.address, ref.marketId) || isNew
  }
  if (isNew) dropEngineExchangeReads(wallet)
}

/**
 * The same for the orders the engine is working, until Hyperliquid has said by
 * itself which groups the wallet uses, seconds after a start. Named on every
 * pass, an order still waiting for its price would have its group asked about
 * all day with nothing there.
 */
export function nameMarketsAfterStart(wallet: WalletRef, marketKeys: Iterable<string>): void {
  if (wallet.protocol !== "hyperliquid" || !wallet.address) return
  if (!walletFeedHasSpoken(wallet.network, wallet.address)) nameMarketsInUse(wallet, marketKeys)
}

/** A successful exchange mutation makes every earlier account answer obsolete. */
export function dropEngineExchangeReads(wallet: WalletRef): void {
  const key = readKey(wallet)
  heldAccounts.delete(key)
  heldPortfolios.delete(key)
}
