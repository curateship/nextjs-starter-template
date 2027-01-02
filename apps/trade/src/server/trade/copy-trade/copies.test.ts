import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  tradeCopies,
  tradeCopyFills,
  tradeCopyLegs,
  tradeCopyNotes,
  tradeTraderHeard,
  tradeWallets,
} from "@/server/trade/schema"

const writeTradeNotice = vi.fn()

vi.mock("@/server/protocols/market-catalog", () => ({
  loadRawMarketCatalog: async () => ({ rows: [{ marketId: "BTC" }, { marketId: "SOL" }, { marketId: "xyz:GOOGL" }] }),
}))
vi.mock("@/server/trade/notices", () => ({ writeTradeNotice }))

const copies = await import("@/server/trade/copy-trade/copies")
const sets = await import("@/server/trade/copy-trade/rule-sets")
const { setRealMoneyCopying } = await import("@/server/trade/copy-ledger")
const { getCopyTradeErrorMessage } = await import("@/lib/api/trade/copy-trade")

const ANN = `0x${"a".repeat(40)}`
const SOL = "hyperliquid:mainnet:SOL"

let client: PGlite
let database: CustomShellDb
let me: string

const choices = (extra: object = {}) => ({
  walletId: "mine",
  dollarsPerTrade: 200,
  percentPerTrade: null,
  adds: "again" as const,
  partSales: "share" as const,
  sellsPaused: false,
  maxOpenUsd: 1_000,
  maxLeverage: 5,
  coins: null,
  coinsOut: null,
  side: "both" as const,
  minTraderUsd: null,
  priceAllowance: 0.01,
  lossLimitUsd: null,
  tradesPerDay: null,
  practiceBell: false,
  ...extra,
})
/** The sentence the screen shows when a call is refused. */
const refusal = (work: Promise<unknown>) =>
  work.then(
    () => "it worked",
    (error: unknown) => getCopyTradeErrorMessage(error)
  )
const theCopy = async () => (await database.select().from(tradeCopies))[0]
const wallet = (id: string, extra: object = {}) =>
  database.insert(tradeWallets).values({
    userId: me,
    id,
    label: id,
    kind: "paper",
    protocol: "hyperliquid",
    network: "mainnet",
    startingBalance: 10_000,
    ...extra,
  })

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  writeTradeNotice.mockReset()
  writeTradeNotice.mockResolvedValue(undefined)
  await setRealMoneyCopying(false)
  me = (await insertUser(database, { role: "admin" })).id
})
afterEach(async () => {
  await client.close()
})

describe("starting a copy", () => {
  it("asks for the three notes once, and starts listening from that moment", async () => {
    await wallet("mine")
    expect(await refusal(copies.startCopying(me, ANN, choices()))).toBe(copies.COPY_ERRORS.consent)
    await copies.acceptCopyNotes(me)
    await copies.acceptCopyNotes(me)
    const before = Date.now()
    await copies.startCopying(me, ANN, choices())
    const [heard] = await database.select().from(tradeTraderHeard)
    expect(heard.heardUpTo).toBeGreaterThanOrEqual(before)
    expect(await theCopy()).toMatchObject({
      traderAddress: ANN,
      copierWalletId: "mine",
      status: "active",
      heardFrom: heard.heardUpTo,
    })
  })

  it("refuses a wallet that is somebody else's, taken, off, or the trader's own", async () => {
    await copies.acceptCopyNotes(me)
    const other = (await insertUser(database, { email: "other@example.com" })).id
    await database.insert(tradeWallets).values({
      userId: other,
      id: "theirs",
      label: "theirs",
      kind: "paper",
      protocol: "hyperliquid",
      network: "mainnet",
      startingBalance: 1,
    })
    expect(await refusal(copies.startCopying(me, ANN, choices({ walletId: "theirs" })))).toBe(
      copies.COPY_ERRORS.wallet
    )
    await wallet("mine")
    await copies.startCopying(me, ANN, choices())
    expect(await refusal(copies.startCopying(me, ANN, choices()))).toBe(copies.COPY_ERRORS.already)
    await wallet("off", { status: "inactive" })
    expect(await refusal(copies.startCopying(me, ANN, choices({ walletId: "off" })))).toBe(
      "This wallet is switched off."
    )
    await wallet("same", { address: ANN.toUpperCase().replace("0X", "0x") })
    expect(await refusal(copies.startCopying(me, ANN, choices({ walletId: "same" })))).toBe(
      copies.COPY_ERRORS.itself
    )
  })

  it("keeps real money out until the switch is on, and then asks for a key", async () => {
    await copies.acceptCopyNotes(me)
    await wallet("real", { kind: "live", startingBalance: 0, address: `0x${"c".repeat(40)}` })
    const start = () => refusal(copies.startCopying(me, ANN, choices({ walletId: "real" })))
    expect(await start()).toBe("Real-money copying is off. You switch it on in Copy trade's left ⋮.")
    await setRealMoneyCopying(true)
    expect(await start()).toBe("Save this wallet's trading key first.")
    expect(await database.select().from(tradeCopies)).toEqual([])
  })

  it("names a coin Hyperliquid does not have", async () => {
    await copies.acceptCopyNotes(me)
    await wallet("mine")
    expect(await refusal(copies.startCopying(me, ANN, choices({ coins: ["BTC", "SLO"] })))).toBe(
      "Hyperliquid has no coin called SLO. Check the spelling."
    )
    await copies.startCopying(me, ANN, choices({ coinsOut: ["sol", "SOL", "XYZ:googl"] }))
    expect((await theCopy()).coinsOut).toEqual(["SOL", "xyz:GOOGL"])
  })

  it("starts a practice copy with every choice of the set for new copies", async () => {
    const [first] = await sets.loadRuleSets(me)
    const rules = { ...first.rules, adds: "again" as const, side: "long" as const, coinsOut: ["btc"], minTraderUsd: 700 }
    await sets.saveRuleSet(me, first.id, { rules })
    await copies.tryWithPractice(me, ANN)
    expect(await theCopy()).toMatchObject({ ...rules, coinsOut: ["BTC"] })
  })

  it("tries with practice money with no form, no notes and no wallet", async () => {
    const { id } = await copies.tryWithPractice(me, ANN)
    const [made] = await database.select().from(tradeWallets)
    expect(made).toMatchObject({ label: "Copy practice", kind: "paper", startingBalance: 10_000 })
    expect(await theCopy()).toMatchObject({
      id,
      copierWalletId: made.id,
      dollarsPerTrade: 200,
      maxOpenUsd: 1_000,
      maxLeverage: 5,
    })
    expect((await copies.loadCopies(me)).rows[0].money).toBe("practice")
  })
})

describe("a running copy", () => {
  let id: string
  beforeEach(async () => {
    id = (await copies.tryWithPractice(me, ANN)).id
  })
  it("changes its choices and never its wallet", async () => {
    const { copierWalletId: walletId } = await theCopy()
    await copies.changeCopy(me, id, choices({ walletId, dollarsPerTrade: 50, side: "long" }))
    expect(await theCopy()).toMatchObject({ dollarsPerTrade: 50, side: "long" })
    expect(await refusal(copies.changeCopy(me, id, choices()))).toBe(copies.COPY_ERRORS.keepsWallet)
    expect(await refusal(copies.changeCopy(me, id, choices({ walletId, dollarsPerTrade: 1 })))).toBe(
      "Dollars per trade must be between $10 and $100,000."
    )
  })

  it("starts again from now, and leaves what it missed to the engine", async () => {
    await database.insert(tradeCopyLegs).values({ copyId: id, marketKey: SOL, traderSz: 10 })
    await copies.pauseCopying(me, id)
    expect((await copies.loadCopies(me)).rows[0]).toMatchObject({
      status: "paused",
      why: "You paused it.",
    })
    const before = Date.now()
    await copies.resumeCopying(me, id)
    expect(await theCopy()).toMatchObject({ status: "active", pausedReason: null })
    expect((await theCopy()).heardFrom).toBeGreaterThanOrEqual(before)
    expect((await database.select().from(tradeCopyLegs))[0].traderSz).toBe(10)
  })

  it("stops for good, and leaves the engine something to close only when asked to", async () => {
    const legs = () => database.select().from(tradeCopyLegs)
    const follows = () =>
      database.insert(tradeCopyLegs).values([
        { copyId: id, marketKey: SOL, traderSz: 10, owedFrom: 12, owedWaits: true, openedAt: 5 },
        { copyId: id, marketKey: "hyperliquid:mainnet:BTC", traderSz: 1, waiting: true },
      ])
    await follows()
    await copies.stopCopying(me, id, false)
    expect(await legs()).toEqual([])
    expect(await refusal(copies.stopCopying(me, id, true))).toBe(copies.COPY_ERRORS.gone)
    expect(await copies.countCopies(me)).toBe(0)

    id = (await copies.tryWithPractice(me, ANN)).id
    await follows()
    await copies.stopCopying(me, id, true)
    // Nothing was bought for the one that waits. The other is one to get out of.
    expect(await legs()).toMatchObject([
      { marketKey: SOL, traderSz: 0, owedFrom: null, owedWaits: false, openedAt: 5 },
    ])
  })

  it("pauses the copies into real wallets when real money is switched off, and no other", async () => {
    await wallet("real", { kind: "live", startingBalance: 0, address: `0x${"c".repeat(40)}` })
    await database.insert(tradeCopies).values({
      id: "real-copy",
      copierUserId: me,
      copierWalletId: "real",
      traderAddress: ANN,
      protocol: "hyperliquid",
      dollarsPerTrade: 200,
      maxOpenUsd: 1_000,
      maxLeverage: 5,
      priceAllowance: 0.01,
      status: "active",
    })
    await copies.switchRealMoneyCopies(true)
    const statuses = async () =>
      Object.fromEntries((await copies.loadCopies(me)).rows.map((row) => [row.money, row.status]))
    expect(await statuses()).toEqual({ practice: "active", real: "active" })
    await copies.switchRealMoneyCopies(false)
    expect(await statuses()).toEqual({ practice: "active", real: "paused" })
    expect(writeTradeNotice).toHaveBeenCalledOnce()
    expect(writeTradeNotice.mock.calls[0][0].body).toContain("Copying with real money is switched off.")
  })

  describe("going real", () => {
    const real = () => choices({ walletId: "real", dollarsPerTrade: 75, side: "long" })
    beforeEach(async () => {
      await copies.acceptCopyNotes(me)
      await wallet("real", { kind: "live", startingBalance: 0, address: `0x${"c".repeat(40)}` })
    })
    const rows = async () =>
      (await database.select().from(tradeCopies)).map((row) => [row.id === id ? "practice" : "real", row.status])

    it("leaves the practice copy running when the real one is refused", async () => {
      expect(await refusal(copies.goReal(me, id, real()))).toBe(
        "Real-money copying is off. You switch it on in Copy trade's left ⋮."
      )
      await setRealMoneyCopying(true)
      expect(await refusal(copies.goReal(me, id, real()))).toBe("Save this wallet's trading key first.")
      await wallet("other", {})
      expect(await refusal(copies.goReal(me, id, choices({ walletId: "other" })))).toBe(copies.COPY_ERRORS.notReal)
      expect(await rows()).toEqual([["practice", "active"]])
    })

    it("stops the practice copy once the real one has started, and has the engine close what it holds", async () => {
      await setRealMoneyCopying(true)
      await database.update(tradeWallets).set({ agentKeyEncrypted: "sealed" }).where(eq(tradeWallets.id, "real"))
      await database.insert(tradeCopyLegs).values({ copyId: id, marketKey: SOL, traderSz: 10, openedAt: 5 })
      const started = await copies.goReal(me, id, real())
      expect(started.practiceStopped).toBe(true)
      expect((await rows()).sort()).toEqual([
        ["practice", "stopped"],
        ["real", "active"],
      ])
      expect(await database.select().from(tradeCopyLegs)).toMatchObject([{ copyId: id, traderSz: 0 }])
      const made = (await copies.loadCopies(me)).rows.find((row) => row.id === started.id)
      expect(made).toMatchObject({ money: "real", settings: { dollarsPerTrade: 75, side: "long" } })
      // A real copy has nothing to go real from, and a stopped practice one does.
      expect(await refusal(copies.goReal(me, started.id, real()))).toBe(copies.COPY_ERRORS.noPractice)
      expect(await refusal(copies.goReal(me, id, real()))).toBe(copies.COPY_ERRORS.already)
    })
  })

  it("is nobody else's to change", async () => {
    const other = (await insertUser(database, { email: "other@example.com" })).id
    expect(await refusal(copies.stopCopying(other, id, false))).toBe(copies.COPY_ERRORS.gone)
    expect((await copies.loadCopies(other)).rows).toEqual([])
    expect(await copies.loadCopyTrades(other, id)).toEqual({ trades: [], skipped: [] })
  })

  it("shows what it copied beside the trader, and what it skipped", async () => {
    const at = Date.now() - 60_000
    const fill = (fillId: string, side: "buy" | "sell", px: number, traderPx: number, later: number, closedPnl: number) => ({
      copierUserId: me,
      copyId: id,
      walletId: "w",
      protocol: "hyperliquid" as const,
      real: false,
      fillId,
      marketKey: SOL,
      side,
      at: at + later,
      notionalUsd: px * 2,
      closedPnl,
      exchangeFee: 0,
      feeUsd: 0,
      traderShareUsd: 0,
      traderAddress: ANN,
      px,
      sz: 2,
      traderAt: at,
      traderPx,
    })
    await database
      .insert(tradeCopyFills)
      .values([fill("1", "buy", 101, 100, 3_000, 0), fill("2", "sell", 111, 110, 4_000, 20)])
    await database.insert(tradeCopyNotes).values({
      id: "note",
      userId: me,
      walletId: (await theCopy()).copierWalletId,
      copyId: id,
      traderHandle: "0xaaaa…aaaa",
      marketKey: SOL,
      note: "Too thin.",
    })
    const { rows, hearing } = await copies.loadCopies(me)
    expect(hearing).toBe("off")
    expect(rows[0]).toMatchObject({ copied: 1, skipped: 1, madeUsd: 20, made: 2, trader: 2 })
    expect(rows[0].laterMs).toBe(3_500)
    const { trades, skipped } = await copies.loadCopyTrades(me, id)
    expect(trades[0]).toMatchObject({ marketId: "SOL", direction: "long" })
    expect(skipped).toMatchObject([{ marketId: "SOL", why: "Too thin." }])
    const trader = await copies.loadTraderCopies(me, ANN, null)
    expect(trader).toMatchObject({
      running: [{ id, money: "practice", status: "active" }],
      speed: { laterMs: 3_500, trades: 1 },
      dollarsPerTrade: 200,
      had: null,
    })
  })
})

it("tells the dropdown which wallets can take a copy and why not", async () => {
  await wallet("mine")
  await wallet("real", { kind: "live", startingBalance: 0, address: `0x${"c".repeat(40)}` })
  await wallet("elsewhere", { protocol: "aster" })
  await wallet("test", { network: "testnet" })
  const start = await copies.loadCopyStart(me, ANN)
  expect(start.wallets.map(({ id, money, refusal: why }) => [id, money, why !== null])).toEqual(
    expect.arrayContaining([
      ["mine", "practice", false],
      ["real", "real", true],
    ])
  )
  expect(start.wallets).toHaveLength(2)
  expect(start).toMatchObject({ consented: false, hearing: "off", linked: 0 })
  await copies.acceptCopyNotes(me)
  expect((await copies.loadCopyStart(me, ANN)).consented).toBe(true)
  expect(await database.select().from(tradeCopies).where(eq(tradeCopies.copierUserId, me))).toEqual([])
})
