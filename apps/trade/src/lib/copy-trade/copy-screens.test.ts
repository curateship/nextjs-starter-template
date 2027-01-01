import { describe, expect, it } from "vitest"

import { COPY_DEFAULTS } from "@/lib/copy-trade/copy-defaults"
import { copyChoicesOf, newCopyForm, typedNumber } from "@/lib/copy-trade/copy-form"
import type { CopyListRow, CopyWallet } from "@/lib/copy-trade/copies"
import {
  NEW_COPY_SETTINGS,
  LIST_SETTINGS,
  newCopyProblem,
  readNumber,
  shownNumber,
  STYLE_SETTINGS,
} from "@/lib/copy-trade/settings-fields"
import { awayText, FIRST_COPY_ORDER, filterCopies, nextCopyOrder, sortCopies, speedText } from "@/lib/copy-trade/sort-copies"
import { DEFAULT_TRADER_RULES } from "@/lib/copy-trade/rules"

const wallet = (over: Partial<CopyWallet>): CopyWallet => ({ id: "w", label: "W", money: "real", refusal: null, ...over })

const copy = (over: Partial<CopyListRow>): CopyListRow =>
  ({
    id: "c",
    address: `0x${"a".repeat(40)}`,
    name: null,
    status: "active",
    why: null,
    pausedItself: false,
    traderLeft: null,
    walletLabel: "Main",
    money: "real",
    copied: 1,
    skipped: 0,
    made: 0,
    madeUsd: 0,
    trader: 0,
    laterMs: null,
    priceAway: null,
    startedAt: 0,
    today: 0,
    ...over,
  }) as CopyListRow

const setting = (key: string) => {
  const found = [...LIST_SETTINGS, ...STYLE_SETTINGS, ...NEW_COPY_SETTINGS].find((one) => one.key === key)
  if (!found) throw new Error(`No setting called ${key}.`)
  return found
}

describe("the Copy dropdown's form", () => {
  it("starts on a real wallet that can take it, else a practice one", () => {
    const practice = wallet({ id: "p", money: "practice" })
    expect(newCopyForm(COPY_DEFAULTS, [practice, wallet({ id: "r" })]).walletId).toBe("r")
    expect(newCopyForm(COPY_DEFAULTS, [wallet({ id: "r", refusal: "Real-money copying is off." }), practice]).walletId).toBe("p")
  })

  it("reads what a person types, and gives the choices back as numbers", () => {
    expect(typedNumber("$1,250.5")).toBe(1250.5)
    expect(typedNumber("ten")).toBeNaN()
    const form = newCopyForm(COPY_DEFAULTS, [wallet({})])
    expect(copyChoicesOf(form)).toMatchObject({ walletId: "w", dollarsPerTrade: COPY_DEFAULTS.dollarsPerTrade })
  })
})

describe("the Copying table", () => {
  const rows = [
    copy({ id: "a", made: 2, laterMs: 3_000, name: "Zed" }),
    copy({ id: "b", made: -1, laterMs: null, status: "paused", money: "practice", name: "Amy" }),
    copy({ id: "c", made: 9, laterMs: 1_000, status: "stopped", name: "Moe" }),
  ]

  it("puts a copy with no speed last both ways round", () => {
    const by = nextCopyOrder(FIRST_COPY_ORDER, "speed")
    const other = nextCopyOrder(by, "speed")
    expect(sortCopies(rows, by).at(-1)?.id).toBe("b")
    expect(sortCopies(rows, other).at(-1)?.id).toBe("b")
    expect(sortCopies(rows, by)[0].id).not.toBe(sortCopies(rows, other)[0].id)
  })

  it("filters by one choice and by words", () => {
    const ids = (filters: Parameters<typeof filterCopies>[1]) => filterCopies(rows, filters).map((row) => row.id)
    expect(ids({ show: "practice" })).toEqual(["b"])
    expect(ids({ show: "stopped" })).toEqual(["c"])
    expect(ids({ q: "zed" })).toEqual(["a"])
    expect(ids({ show: "active", q: "amy" })).toEqual([])
  })

  it("opens on the copies still running or paused, and shows stopped ones when asked", () => {
    const ids = (filters: Parameters<typeof filterCopies>[1]) => filterCopies(rows, filters).map((row) => row.id)
    expect(ids({})).toEqual(["a", "b"])
    expect(ids({ show: "real" })).toEqual(["a"])
    expect(ids({ show: "every" })).toEqual(["a", "b", "c"])
  })

  it("lists only the copies that paused themselves under Needs you", () => {
    const paused = [...rows, copy({ id: "d", status: "paused", pausedItself: true })]
    expect(filterCopies(paused, { needs: true }).map((row) => row.id)).toEqual(["d"])
  })

  it("says how late and how far, and a dash for neither", () => {
    expect(speedText(null)).toBe("-")
    expect(speedText(3_000)).toBe("3 sec")
    expect(awayText(null)).toBe("-")
    expect(awayText(0.0004)).toContain("0.04%")
  })
})

describe("the numbers in Settings", () => {
  it("shows every saved number so that it reads back the same", () => {
    for (const one of [...LIST_SETTINGS, ...STYLE_SETTINGS]) {
      const saved = DEFAULT_TRADER_RULES[one.key]
      expect(readNumber(one, shownNumber(one, saved))).toEqual({ value: saved })
    }
    for (const one of NEW_COPY_SETTINGS) {
      const saved = COPY_DEFAULTS[one.key]
      expect(readNumber(one, shownNumber(one, saved))).toEqual({ value: saved })
    }
  })

  it("takes the price move in dollars of every 100, and saves a share", () => {
    expect(readNumber(setting("priceAllowance"), "0.5")).toEqual({ value: 0.005 })
  })

  it("refuses a number out of range, a part of one, and an empty box", () => {
    expect(readNumber(setting("oneSidePer100"), "40")).toEqual({ problem: "A whole number from 51 to 100." })
    expect(readNumber(setting("tradesNeeded"), "1.5")).toHaveProperty("problem")
    expect(readNumber(setting("tradesNeeded"), "")).toHaveProperty("problem")
  })

  it("takes an empty box as no limit where there may be none", () => {
    expect(readNumber(setting("budgetUsd"), "")).toEqual({ value: null })
  })

  it("won't save a new copy that could never make a trade", () => {
    expect(newCopyProblem(COPY_DEFAULTS)).toBeNull()
    expect(newCopyProblem({ ...COPY_DEFAULTS, dollarsPerTrade: 500, maxOpenUsd: 100 })).toEqual(expect.any(String))
  })
})
