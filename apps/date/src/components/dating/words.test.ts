import { describe, expect, it } from "vitest"

import { comingWords, dateDayWords, dateTimeWords, dayWords, lastWeekWords, newsWords, onDayWords, whenWords } from "@/components/dating/words"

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
    expect(whenWords(new Date(2099, 4, 22, 9, 16), now)).toBe("22 May 9:16 AM")
    expect(whenWords(null, now)).toBe("")
  })

  it("shows the year when it is last year or next year, and not when it is this one", () => {
    expect(dayWords(new Date(2099, 9, 22), now)).toBe("22 Oct")
    expect(dayWords(new Date(2098, 9, 22), now)).toBe("22 Oct 2098")
    expect(dayWords(new Date(2100, 0, 3), now)).toBe("3 Jan 2100")
    expect(whenWords(new Date(2098, 9, 22, 9, 16), now)).toBe("22 Oct 2098 9:16 AM")
    expect(dateTimeWords(new Date(2099, 9, 22, 19, 0), now)).toBe("Thu 22 Oct, 7:00 PM")
    expect(dateTimeWords(new Date(2100, 0, 3, 19, 0), now)).toBe("Sun 3 Jan 2100, 7:00 PM")
  })

  it("reads inside a sentence: today at, yesterday at, on a day at", () => {
    expect(onDayWords(new Date(2099, 5, 15, 9, 16), now)).toBe("today at 9:16 AM")
    expect(onDayWords(new Date(2099, 5, 14, 9, 16), now)).toBe("yesterday at 9:16 AM")
    expect(onDayWords(new Date(2099, 4, 22, 9, 16), now)).toBe("on 22 May at 9:16 AM")
  })
})

describe("a time in the week around now (features/10)", () => {
  it("says when something comes: at, tomorrow at, on a day at", () => {
    expect(comingWords(new Date(2099, 5, 15, 21, 40), now)).toBe("at 9:40 PM")
    expect(comingWords(new Date(2099, 5, 16, 9, 0), now)).toBe("tomorrow at 9:00 AM")
    expect(comingWords(new Date(2099, 5, 19, 9, 0), now)).toBe("on Fri 19 Jun at 9:00 AM")
  })

  it("says a moment lately by its weekday, and one a week old by its day", () => {
    expect(lastWeekWords(new Date(2099, 5, 15, 9, 0), now)).toBe("9:00 AM")
    expect(lastWeekWords(new Date(2099, 5, 14, 23, 0), now)).toBe("Sun 11:00 PM")
    expect(lastWeekWords(new Date(2099, 5, 3, 9, 0), now)).toBe("3 Jun 9:00 AM")
  })

  it("counts only what came since the last look", () => {
    const since = new Date(2099, 5, 14, 23, 0)
    expect(newsWords({ since, matches: 2, replies: 1, dates: 0 }, now)).toBe("Since Sun 11:00 PM: 2 matches, 1 reply.")
    expect(newsWords({ since, matches: 0, replies: 0, dates: 2 }, now)).toBe("Since Sun 11:00 PM: 2 yeses to a date.")
  })
})

describe("a date's day in the list", () => {
  it("says a passed date was, a near one by its weekday and a later one by its day", () => {
    expect(dateDayWords(new Date(2099, 4, 25, 19, 0), now)).toBe("Was 25 May")
    // Friday 19 June 2099, four days on.
    expect(dateDayWords(new Date(2099, 5, 19, 19, 0), now)).toBe("Date Fri 7:00 PM")
    expect(dateDayWords(new Date(2099, 7, 3, 19, 0), now)).toBe("Date 3 Aug")
    expect(dateDayWords(new Date(2098, 9, 25, 19, 0), now)).toBe("Was 25 Oct 2098")
  })
})
