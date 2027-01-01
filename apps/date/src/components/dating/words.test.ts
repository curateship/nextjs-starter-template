import { describe, expect, it } from "vitest"

import { chatDayWords, comingWords, dateDayWords, dateTimeWords, lastWeekWords, whenWords } from "@/components/dating/words"

/**
 * How the Dating dashboard says a day and a time (task
 * "features/08-dashboard-polish", parts 5, 13 and 36). `now` is handed in, so
 * the words do not depend on the day the test runs.
 */

const now = new Date(2099, 5, 15, 12, 0)

describe("a time in words", () => {
  it("is the clock today, Yesterday and the clock, then the day and month", () => {
    expect(whenWords(new Date(2099, 5, 15, 9, 16), now)).toBe("9:16 AM")
    expect(whenWords(new Date(2099, 5, 14, 9, 16), now)).toBe("Yesterday 9:16 AM")
    expect(whenWords(new Date(2099, 4, 22, 9, 16), now)).toBe("May 22, 9:16 AM")
    expect(whenWords(null, now)).toBe("")
  })

  it("shows the year when it is last year or next year, and not when it is this one", () => {
    expect(whenWords(new Date(2098, 9, 22, 9, 16), now)).toBe("Oct 22, 2098, 9:16 AM")
    expect(dateTimeWords(new Date(2099, 9, 22, 19, 0), now)).toBe("Thu, Oct 22, 7:00 PM")
    expect(dateTimeWords(new Date(2100, 0, 3, 19, 0), now)).toBe("Sun, Jan 3, 2100, 7:00 PM")
  })

  it("heads a day of the chat with Today, Yesterday or its day", () => {
    expect(chatDayWords(new Date(2099, 5, 15, 9, 16), now)).toBe("Today")
    expect(chatDayWords(new Date(2099, 5, 14, 23, 59), now)).toBe("Yesterday")
    expect(chatDayWords(new Date(2099, 4, 22, 9, 16), now)).toBe("Fri, May 22")
    expect(chatDayWords(new Date(2098, 9, 22, 9, 16), now)).toBe("Wed, Oct 22, 2098")
  })
})

describe("a time in the week around now (features/10)", () => {
  it("says when something comes: at, tomorrow at, on a day at", () => {
    expect(comingWords(new Date(2099, 5, 15, 21, 40), now)).toBe("at 9:40 PM")
    expect(comingWords(new Date(2099, 5, 16, 9, 0), now)).toBe("tomorrow at 9:00 AM")
    expect(comingWords(new Date(2099, 5, 19, 9, 0), now)).toBe("on Fri, Jun 19 at 9:00 AM")
  })

  it("says a moment lately by its weekday, and one a week old by its day", () => {
    expect(lastWeekWords(new Date(2099, 5, 15, 9, 0), now)).toBe("9:00 AM")
    expect(lastWeekWords(new Date(2099, 5, 14, 23, 0), now)).toBe("Sun 11:00 PM")
    expect(lastWeekWords(new Date(2099, 5, 3, 9, 0), now)).toBe("Jun 3, 9:00 AM")
  })
})

describe("a date's day in the list", () => {
  it("says a passed date was, a near one by its weekday and a later one by its day", () => {
    expect(dateDayWords(new Date(2099, 4, 25, 19, 0), now)).toBe("Was May 25")
    // Friday 19 June 2099, four days on.
    expect(dateDayWords(new Date(2099, 5, 19, 19, 0), now)).toBe("Date Fri 7:00 PM")
    expect(dateDayWords(new Date(2099, 7, 3, 19, 0), now)).toBe("Date Aug 3")
    expect(dateDayWords(new Date(2098, 9, 25, 19, 0), now)).toBe("Was Oct 25, 2098")
  })
})
