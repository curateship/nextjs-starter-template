import { describe, expect, it } from "vitest"

import { changedJobParts, jobDraft, readJobDraft } from "@/lib/jobs/job-draft"
import {
  cleanApplyUrl,
  emptyJobDetails,
  payRangeIsWide,
  payText,
  readPayAmount,
  shiftsText,
  type JobDetails,
} from "@/lib/jobs/job-fields"

const pay = (payFromCents: number | null, payToCents: number | null, payPer: "hour" | "day" | "year", payTips = false) => ({
  payFromCents,
  payToCents,
  payPer,
  payTips,
})

describe("pay", () => {
  it("reads the way a person says it", () => {
    expect(payText(pay(1800, 2200, "hour", true))).toBe("$18 to $22 an hour, plus tips")
    expect(payText(pay(5_200_000, null, "year"))).toBe("$52,000 a year")
    expect(payText(pay(1850, null, "hour"))).toBe("$18.50 an hour")
    expect(payText(pay(null, null, "hour", true))).toBe("")
  })

  it("warns about a range wider than $50,000 a year, and leaves small ones alone", () => {
    expect(payRangeIsWide(pay(6_000_000, 11_000_000, "year"))).toBe(false)
    expect(payRangeIsWide(pay(6_000_000, 11_000_100, "year"))).toBe(true)
    expect(payRangeIsWide(pay(2000, 2400, "hour"))).toBe(false)
    expect(payRangeIsWide(pay(2000, 4500, "hour"))).toBe(true)
  })

  it("is read from what people type", () => {
    expect(["18", "$18.50", "52,000", ""].map(readPayAmount)).toEqual([1800, 1850, 5_200_000, null])
    expect(() => readPayAmount("lots")).toThrow()
  })
})

describe("a job being typed", () => {
  const draft = jobDraft({ ...emptyJobDetails(), payFromCents: 1800, payToCents: 2200 })

  it("saves both halves of a pair when one changes, and nothing that did not", () => {
    const was: JobDetails = { ...emptyJobDetails(), payFromCents: 1800 }
    const sent = (change: Partial<JobDetails>) => changedJobParts(was, { ...was, ...change })
    expect(sent({})).toEqual({})
    expect(sent({ experience: "years" })).toEqual({ experience: "years", experienceYears: null })
    expect(sent({ experienceYears: 3 })).toEqual({ experience: null, experienceYears: 3 })
    expect(sent({ question: "Weekends?" })).toEqual({ question: "Weekends?", questionRequired: false })
    expect(sent({ title: "Cook" })).toEqual({ title: "Cook" })
  })

  it("comes back as the same job", () => {
    expect(draft).toMatchObject({ payFrom: "18", payTo: "22" })
    expect(readJobDraft(draft)).toMatchObject({ problem: null, details: { payFromCents: 1800, payToCents: 2200 } })
  })

  it("says which box is wrong", () => {
    expect(readJobDraft({ ...draft, payTo: "12" })).toMatchObject({ details: null, field: "pay" })
    expect(readJobDraft({ ...draft, applyEmail: "not an email" })).toMatchObject({ details: null, field: "apply" })
    expect(readJobDraft({ ...draft, applyUrl: "javascript:alert(1)" })).toMatchObject({ details: null, field: "apply" })
  })
})

it("takes only full https links", () => {
  expect(cleanApplyUrl("harbour.test/jobs")).toBe("https://harbour.test/jobs")
  expect(() => cleanApplyUrl("http://harbour.test")).toThrow()
  expect(() => cleanApplyUrl("https://user:pass@harbour.test")).toThrow()
})

it("joins shifts in the order of the day", () => {
  expect(shiftsText(["weekends", "evenings"])).toBe("Evenings and weekends")
})
