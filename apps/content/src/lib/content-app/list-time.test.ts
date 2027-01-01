import { describe, expect, it } from "vitest"

import { listTimeText } from "@/lib/content-app/list-time"

const now = new Date(2099, 5, 10, 12, 0)
const ago = (ms: number) => new Date(now.getTime() - ms)
const DAY = 24 * 60 * 60 * 1000

describe("when something happened", () => {
  it("names the days inside a week, then gives the date", () => {
    expect(listTimeText(ago(DAY), now)).toBe("Yesterday")
    expect(listTimeText(ago(2 * DAY), now)).toBe("2 days ago")
    expect(listTimeText(ago(6 * DAY), now)).toBe("6 days ago")
    expect(listTimeText(ago(8 * DAY), now)).toBe("Jun 2")
    expect(listTimeText(ago(365 * DAY), now)).toBe("Jun 10, 2098")
  })

  it("counts whole days, so an hour either side of midnight is a day apart", () => {
    expect(listTimeText(new Date(2099, 5, 9, 23, 30), new Date(2099, 5, 10, 0, 30))).toBe("Yesterday")
  })

  it("says None for a time it can't read", () => {
    expect(listTimeText("", now)).toBe("None")
  })
})
