import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/** What the exchange refuses, and what it was asked for. */
const refuses = new Set<string>()
const asked: string[] = []
let listenTo: ((event: { detail: unknown }) => void) | null = null

vi.mock("@nktkas/hyperliquid", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  WebSocketTransport: class {
    async subscribe(_channel: string, { coin }: { coin: string }, listener: (event: { detail: unknown }) => void) {
      asked.push(coin)
      if (refuses.has(coin)) throw new Error("timed out")
      if (!coin.includes(":")) listenTo = listener
      return { unsubscribe: async () => undefined }
    }
    close() {}
  },
}))
vi.mock("@/server/protocols/hyperliquid/markets", () => ({
  fetchHyperliquidMarkets: async () => ({ rows: ["SOL", "xyz:GOOGL", "io:GOOGL"].map((marketId) => ({ marketId })) }),
}))

const { listenToEveryTrade, stopListeningToTrades, tradesFeedState } = await import("@/server/protocols/hyperliquid/trades-feed")

const onLine = vi.fn()
const onDrop = vi.fn()
const start = async () => {
  listenToEveryTrade({ wants: () => false, onPiece: vi.fn(), onLine, onDrop })
  await vi.advanceTimersByTimeAsync(0)
}
/** Trades keep coming on the main market, so the line never counts as quiet. */
const pass = async (seconds: number) => {
  for (let i = 0; i < seconds; i += 1) {
    await vi.advanceTimersByTimeAsync(1_000)
    listenTo?.({ detail: [] })
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
  refuses.clear()
  asked.length = 0
  onLine.mockReset()
  onDrop.mockReset()
})
afterEach(() => {
  stopListeningToTrades()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("listening to every market", () => {
  it("hears the hosted ones with the main ones", async () => {
    await start()
    expect(tradesFeedState()).toMatchObject({ coins: 3, unheard: 0, hosts: ["", "xyz", "io"] })
    await pass(60)
    expect(asked).toHaveLength(3)
    expect(onLine).toHaveBeenCalledTimes(1)
  })

  it("keeps the line when hosted ones are refused, and asks for those again", async () => {
    refuses.add("xyz:GOOGL").add("io:GOOGL")
    await start()
    expect(tradesFeedState()).toMatchObject({ coins: 1, unheard: 2, hosts: [""], problem: null })
    await pass(36)
    // Refused again, so nothing new to catch up with.
    expect(asked).toHaveLength(5)
    expect(onLine).toHaveBeenCalledTimes(1)
    refuses.delete("xyz:GOOGL")
    await pass(36)
    expect(tradesFeedState()).toMatchObject({ coins: 2, unheard: 1, hosts: ["", "xyz"] })
    expect(onLine).toHaveBeenCalledTimes(2)
    expect(onDrop).not.toHaveBeenCalled()
  })

  it("opens the line again when a main one is refused", async () => {
    refuses.add("SOL")
    await start()
    expect(tradesFeedState()).toMatchObject({ openSince: null, problem: "timed out" })
    refuses.clear()
    await pass(12)
    expect(tradesFeedState()).toMatchObject({ coins: 3, unheard: 0, problem: null })
  })
})
