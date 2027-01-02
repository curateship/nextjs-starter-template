import { describe, expect, it } from "vitest"

import { copyChoicesOf, newCopyForm, rulesFormOf, rulesOf, rulesProblem, typedNumber } from "@/lib/copy-trade/copy-form"
import type { CopyListRow, CopyWallet } from "@/lib/copy-trade/copies"
import {
  BUDGET_SETTING,
  LIST_SETTINGS,
  readNumber,
  shownNumber,
  STYLE_SETTINGS,
} from "@/lib/copy-trade/settings-fields"
import { awayText, FIRST_COPY_ORDER, filterCopies, nextCopyOrder, sortCopies, speedText } from "@/lib/copy-trade/sort-copies"
import { COPY_RULES, readCopyRules, type CopyRules } from "@/lib/copy-trade/rule-sets"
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
    stillSells: false,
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
  const found = [...LIST_SETTINGS, ...STYLE_SETTINGS, BUDGET_SETTING].find((one) => one.key === key)
  if (!found) throw new Error(`No setting called ${key}.`)
  return found
}

describe("the Copy dropdown's form", () => {
  it("starts on a real wallet that can take it, else a practice one", () => {
    const practice = wallet({ id: "p", money: "practice" })
    expect(newCopyForm(COPY_RULES, [practice, wallet({ id: "r" })]).walletId).toBe("r")
    expect(newCopyForm(COPY_RULES, [wallet({ id: "r", refusal: "Real-money copying is off." }), practice]).walletId).toBe("p")
  })

  it("reads what a person types, and gives the choices back as numbers", () => {
    expect(typedNumber("$1,250.5")).toBe(1250.5)
    expect(typedNumber("ten")).toBeNaN()
    const form = newCopyForm(COPY_RULES, [wallet({})])
    expect(copyChoicesOf(form)).toMatchObject({ walletId: "w", dollarsPerTrade: COPY_RULES.dollarsPerTrade })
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
  })

  it("refuses a number out of range, a part of one, and an empty box", () => {
    expect(readNumber(setting("oneSidePer100"), "40")).toEqual({ problem: "A whole number from 51 to 100." })
    expect(readNumber(setting("tradesNeeded"), "1.5")).toHaveProperty("problem")
    expect(readNumber(setting("tradesNeeded"), "")).toHaveProperty("problem")
  })

  it("takes an empty box as no limit where there may be none", () => {
    expect(readNumber(setting("budgetUsd"), "")).toEqual({ value: null })
  })
})

describe("a set of trade rules", () => {
  const everyChoice: CopyRules = {
    dollarsPerTrade: 150,
    percentPerTrade: 2.5,
    adds: "again",
    partSales: "keep",
    sellsPaused: true,
    maxOpenUsd: 900,
    maxLeverage: 12,
    coins: null,
    coinsOut: ["DOGE", "xyz:GOOGL"],
    side: "short",
    minTraderUsd: 5_000,
    priceAllowance: 0.005,
    lossLimitUsd: 300,
    tradesPerDay: 5,
    practiceBell: true,
  }

  it("fills the boxes and reads back the same, every choice of it", () => {
    for (const rules of [COPY_RULES, everyChoice]) expect(rulesOf(rulesFormOf(rules))).toEqual(rules)
  })

  it("starts from the six numbers saved before there were sets, and stays the same on an add", () => {
    const saved = { dollarsPerTrade: 75, maxOpenUsd: 600, maxLeverage: 3, priceAllowance: 0.02, lossLimitUsd: 50, budgetUsd: 2_000 }
    const { budgetUsd: _budget, ...six } = saved
    expect(readCopyRules(saved)).toEqual({ ...COPY_RULES, ...six })
    expect(COPY_RULES).toMatchObject({ adds: "same", partSales: "share", percentPerTrade: null, sellsPaused: false, tradesPerDay: null, practiceBell: false })
  })

  it("keeps the other fields when one of them can't be read", () => {
    expect(readCopyRules({ ...everyChoice, adds: "sometimes", coinsOut: [] })).toEqual({
      ...everyChoice,
      adds: "same",
      coinsOut: null,
    })
  })

  it("refuses rules that could never make a trade, and a percent that is none", () => {
    expect(rulesProblem(COPY_RULES)).toBeNull()
    expect(rulesProblem({ ...COPY_RULES, dollarsPerTrade: 500, maxOpenUsd: 100 })?.field).toBe("maxOpenUsd")
    // A percent is no number of dollars to hold the most at once against.
    expect(rulesProblem({ ...COPY_RULES, dollarsPerTrade: 500, maxOpenUsd: 100, percentPerTrade: 2 })).toBeNull()
    expect(rulesProblem({ ...COPY_RULES, percentPerTrade: 0 })?.field).toBe("percentPerTrade")
  })

  it("never refuses the dollars box while the size is a percent", () => {
    const form = { ...rulesFormOf(COPY_RULES), sizeIn: "percent" as const, percent: "2", dollars: "" }
    expect(rulesOf(form)).toMatchObject({ percentPerTrade: 2, dollarsPerTrade: COPY_RULES.dollarsPerTrade })
  })
})
