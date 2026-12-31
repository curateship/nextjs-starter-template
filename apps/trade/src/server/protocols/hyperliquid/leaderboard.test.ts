import { describe, expect, it } from "vitest"

import {
  cleanTraderName,
  readLeaderboardText,
  type ListedWallet,
} from "@/server/protocols/hyperliquid/leaderboard"

const address = (tail: string) => `0x${tail.padStart(40, "0")}`

function row(tail: string, change: Record<string, unknown> = {}) {
  const figures = { pnl: "1.5", roi: "0.25", vlm: "10.0" }
  return {
    ethAddress: address(tail),
    accountValue: "12000.5",
    windowPerformances: [
      ["day", figures],
      ["week", figures],
      ["month", figures],
      ["allTime", figures],
    ],
    prize: 0,
    displayName: null,
    ...change,
  }
}

async function read(text: string, pieceLength = text.length) {
  const wallets: ListedWallet[] = []
  async function* pieces() {
    for (let at = 0; at < text.length; at += pieceLength) {
      yield text.slice(at, at + pieceLength)
    }
  }
  const result = await readLeaderboardText(pieces(), async (batch) => {
    wallets.push(...batch)
  })
  return { ...result, wallets }
}

describe.each([
  // As it came on 31 Dec 2026, with line breaks and spaces.
  { layout: "spread over lines", space: 2 },
  { layout: "on one line", space: 0 },
])("Hyperliquid's leaderboard file, $layout", ({ space }) => {
  const file = (...rows: unknown[]) =>
    JSON.stringify({ leaderboardRows: rows }, null, space)

  it("reads every row, whatever size the pieces arrive in", async () => {
    const text = file(
      row("A1", { displayName: 'odd "name" }] { "ethAddress": "0x1"' }),
      row("b2", { displayName: "ethAddress" }),
      row("c3", { displayName: "last }]" })
    )
    for (const size of [1, 7, 64, text.length]) {
      const { wallets, skipped, complete } = await read(text, size)
      expect(wallets.map((one) => one.address)).toEqual(
        ["a1", "b2", "c3"].map(address)
      )
      expect([skipped, complete]).toEqual([0, true])
    }
  })

  it("turns Hyperliquid's fraction into a percent", async () => {
    const { wallets } = await read(file(row("a")))
    expect(wallets[0]).toMatchObject({
      accountValue: 12000.5,
      monthPercent: 25,
      allPnl: 1.5,
      monthVolume: 10,
    })
  })

  it("skips a row that does not fit and keeps the ones around it", async () => {
    const { wallets, skipped } = await read(
      file(
        row("a"),
        row("b", { accountValue: "lots" }),
        row("c", { windowPerformances: [] }),
        row("d", { accountValue: 5 }),
        row("e")
      )
    )
    expect(wallets.map((one) => one.address)).toEqual(["a", "e"].map(address))
    expect(skipped).toBe(3)
  })

  it("says a download that was cut short is not the whole list", async () => {
    const text = file(row("a"), row("b"))
    // Inside the second row, then after it but before the end of the list.
    for (const [end, whole] of [
      [text.lastIndexOf('"prize"'), 1],
      [text.lastIndexOf("]"), 1],
    ]) {
      const { wallets, complete } = await read(text.slice(0, end))
      expect(wallets).toHaveLength(whole)
      expect(complete).toBe(false)
    }
  })

  it("finds nothing in a page that is not the file", async () => {
    expect(await read("<html>moved</html>")).toMatchObject({
      read: 0,
      complete: false,
    })
  })

  it("cleans a name somebody typed", () => {
    expect(cleanTraderName("  a\u202Eb\n c ")).toBe("ab c")
    expect(cleanTraderName("\u200B")).toBeNull()
    expect(cleanTraderName("x".repeat(90))).toHaveLength(40)
  })
})
