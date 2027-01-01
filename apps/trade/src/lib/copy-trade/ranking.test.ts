import { describe, expect, it } from "vitest"

import {
  compareByWinRate,
  whyNotRanked,
  type RankFacts,
} from "@/lib/copy-trade/ranking"
import { DEFAULT_TRADER_RULES, readTraderRules } from "@/lib/copy-trade/rules"

const DAY = 86_400_000
const now = Date.parse("2026-12-31T17:00:00Z")
const rules = DEFAULT_TRADER_RULES

const good: RankFacts = {
  address: "0xa",
  readAt: now,
  accountValue: 25_000,
  monthVolume: 1,
  allPnl: 1,
  firstDay: now - 180 * DAY,
  recordStart: null,
  allTrades: 100,
  trades: 20,
  won: 13,
  averageWin: 1,
  averageLoss: 1,
  pnl: 0.01,
  made: 0.01,
}

describe("whyNotRanked", () => {
  const why = (change: Partial<RankFacts>, period: "30" | "90" | "all" = "90") =>
    whyNotRanked({ ...good, ...change }, rules, period, now)

  it("ranks a wallet that sits exactly on every line", () => {
    expect(why({})).toBeNull()
  })

  it("says why, with the number that falls short", () => {
    expect(why({ firstDay: now - 40 * DAY })).toBe(
      "Account is 40 days old. Ranking needs 180."
    )
    expect(why({ allTrades: 99 })).toBe("Finished 99 trades of $100 or more. Ranking needs 100.")
    expect(why({ trades: 1 })).toBe(
      "Finished 1 trade of $100 or more in the last 90 days. Ranking needs 20."
    )
    expect(why({ accountValue: 4_200.9 })).toBe(
      "Account holds $4,200. Ranking needs $10,000."
    )
    expect(why({ allTrades: 100, trades: 100, won: 91, pnl: -5 })).toBe(
      "Won 91 of 100 trades and lost money overall."
    )
    expect(why({ readAt: null })).toBe("Trade has not read this wallet yet.")
  })

  it("does not rank a period the record does not cover", () => {
    const cut = { recordStart: now - 60 * DAY }
    expect(why(cut, "90")).toContain("its record covers only 60 days")
    expect(why(cut, "30")).toBeNull()
    // A few busy weeks never sit beside years of somebody else.
    expect(why(cut, "all")).toContain("Ranking here needs 90")
    expect(why({ recordStart: now - 91 * DAY }, "all")).toBeNull()
  })

  it("does not rank a trader whose whole account is not up, whatever they closed", () => {
    const winner = { trades: 100, won: 87, pnl: 58_000 }
    expect(why({ ...winner, made: -32.33 })).toBe(
      "Won 87 of 100 trades, but the whole account is down 32.3% in the last 90 days."
    )
    expect(why({ ...winner, made: -32.33 }, "all")).toBe(
      "Won 87 of 100 trades, but the whole account is down 32.3% since it began."
    )
    expect(why({ ...winner, made: 0 })).toContain("made nothing")
    expect(why({ ...winner, made: null })).toBe(
      "What the whole account made in the last 90 days is not known."
    )
  })

  it("does not rank trades that only broke even", () => {
    expect(why({ pnl: 0 })).toContain("lost money overall")
  })
})

it("orders by win rate, then by number of trades", () => {
  const rows = [
    { address: "0xc", won: 620, trades: 1000 },
    { address: "0xa", won: 9, trades: 10 },
    // 61.9 and 62 both read "62 of 100", so the trades decide.
    { address: "0xb", won: 1238, trades: 2000 },
  ]
  expect(rows.sort(compareByWinRate).map((row) => row.address)).toEqual([
    "0xa",
    "0xb",
    "0xc",
  ])
})

it("keeps the readable rules when one saved number is not", () => {
  expect(readTraderRules({ tradesNeeded: 50, daysOldNeeded: "x" })).toEqual({
    ...DEFAULT_TRADER_RULES,
    tradesNeeded: 50,
  })
  expect(readTraderRules(null)).toEqual(DEFAULT_TRADER_RULES)
})
