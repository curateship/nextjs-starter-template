import { describe, expect, it } from "vitest"

import { botsNeedingYou, botStatus, botStoppedItself } from "@/lib/bots/bot-needs"
import { STOPPED_BY_HAND } from "@/lib/trade/flow-run"
import { WARNING_DOT } from "@/lib/trade/money-tone"

const run = (over: Partial<Parameters<typeof botsNeedingYou>[0][number]>) => ({
  id: "one",
  automationId: "recipe",
  status: "stopped" as const,
  paused: false,
  holding: false,
  startedAt: 1,
  stoppedReason: "The wallet was deleted.",
  ...over,
})

describe("a bot that needs Tyler", () => {
  it("is one that stopped by itself, not one he stopped", () => {
    expect(botStoppedItself(run({}))).toBe(true)
    expect(botStoppedItself(run({ stoppedReason: null }))).toBe(true)
    expect(botStoppedItself(run({ stoppedReason: STOPPED_BY_HAND }))).toBe(false)
    expect(botStoppedItself(run({ status: "running" }))).toBe(false)
  })

  it("leaves once its recipe runs again, whatever became of that run", () => {
    expect([...botsNeedingYou([run({})])]).toEqual(["one"])
    expect(botsNeedingYou([run({}), run({ id: "two", startedAt: 2, status: "running" })]).size).toBe(0)
    expect(botsNeedingYou([run({ id: "two", startedAt: 2, stoppedReason: STOPPED_BY_HAND }), run({})]).size).toBe(0)
    // Another recipe's run changes nothing.
    expect([...botsNeedingYou([run({}), run({ id: "two", automationId: "other", startedAt: 2, status: "running" })])]).toEqual(["one"])
  })

  it("has an orange dot only while it does", () => {
    expect(botStatus(run({}), true)).toEqual({ label: "Stopped", dot: WARNING_DOT })
    expect(botStatus(run({}), false).dot).not.toBe(WARNING_DOT)
    expect(botStatus(run({ status: "running", paused: true }), false).label).toBe("Paused")
  })
})
