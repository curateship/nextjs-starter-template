import { describe, expect, it } from "vitest"

import { hearingNow, readListenState } from "@/lib/copy-trade/listen-state"

const now = 1_000_000_000
const said = (extra: object) => readListenState({ at: now - 5_000, startedAt: now - 10_000, ...extra })

describe("whether trades are being heard", () => {
  it("is starting, not down, until the line has had time to open", () => {
    expect(hearingNow(true, said({}), now)).toBe("starting")
    expect(hearingNow(true, said({ openSince: now - 8_000 }), now)).toBe("hearing")
  })

  it("is down when the line dropped, or never opened in a minute", () => {
    expect(hearingNow(true, said({ drops: 1 }), now)).toBe("down")
    expect(hearingNow(true, said({ startedAt: now - 61_000 }), now)).toBe("down")
  })
})
