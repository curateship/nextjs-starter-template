import { describe, expect, it } from "vitest"

import type { ProfileCheck } from "@/lib/social/options"
import type { PostingState } from "@/server/social/posting"

import {
  accountStatus,
  commentReadiness,
  detailsLine,
  missingDetails,
  missingLine,
  passwordKept,
  samePasswordLine,
  samePasswordNote,
  SIGNED_OUT_WARNING,
} from "./account-status"

const NOW = new Date("2099-06-15T12:00:00Z")
const DAY_MS = 86_400_000
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS)

const check = (patch: Partial<ProfileCheck>): ProfileCheck => ({
  handle: "a_persona",
  signedInStatus: 200,
  signedInFound: true,
  signedOutStatus: 200,
  signedOutFound: true,
  suspended: false,
  readAt: NOW.toISOString(),
  ...patch,
})

/** Tyler's four statuses, 12 Oct 2026, worked out from the account. */
describe("an account's status", () => {
  const base = {
    statusOverride: null,
    profileCheck: null,
    warmUpEndsAt: null,
    lastPromoCommentAt: null,
    now: NOW,
  }

  it("is Warming up while the warm-up runs", () => {
    expect(accountStatus({ ...base, warmUpEndsAt: new Date(NOW.getTime() + 2 * DAY_MS) }).status).toBe("warming_up")
  })

  it("is Working with a Promo comment in the last 7 days, Ready without", () => {
    expect(accountStatus({ ...base, lastPromoCommentAt: daysAgo(1) }).status).toBe("working")
    expect(accountStatus({ ...base, lastPromoCommentAt: daysAgo(8) }).status).toBe("ready")
    expect(accountStatus(base).status).toBe("ready")
  })

  it("is Banned when Reddit marks it suspended, whatever its age", () => {
    const view = accountStatus({
      ...base,
      warmUpEndsAt: new Date(NOW.getTime() + DAY_MS),
      profileCheck: check({ suspended: true }),
    })
    expect(view).toEqual({ status: "banned", byHand: false, warning: null })
  })

  it("says Not read yet when the age was never read", () => {
    expect(accountStatus({ ...base, warmUpEndsAt: undefined }).status).toBeNull()
  })

  it("warns, and never says Banned, when only a stranger cannot load the profile", () => {
    const view = accountStatus({
      ...base,
      profileCheck: check({ signedOutStatus: 404, signedOutFound: false }),
    })
    expect(view.status).toBe("ready")
    expect(view.warning).toContain("shadowbanned account looks like")
  })

  it("lets a status set by hand win, and says so", () => {
    const view = accountStatus({
      ...base,
      statusOverride: "ready",
      warmUpEndsAt: new Date(NOW.getTime() + DAY_MS),
    })
    expect(view).toMatchObject({ status: "ready", byHand: true })
  })
})

/** The Projects dashboard's order, best to comment from first. */
describe("how soon an account may comment", () => {
  const posting = (patch: Partial<PostingState>): Pick<PostingState, "awake" | "warmUp" | "limit"> => ({
    awake: true,
    warmUp: { endsAt: null, ageUnknown: false },
    limit: null,
    ...patch,
  })
  const ready = { status: "ready" as const }

  it("puts awake with room first, then awake with none, asleep, warming up, banned", () => {
    const ranks = [
      commentReadiness(ready, posting({}), NOW),
      commentReadiness(ready, posting({ limit: { limit: "day", nextAllowedAt: new Date(NOW.getTime() + DAY_MS) } }), NOW),
      commentReadiness(ready, posting({ awake: false }), NOW),
      commentReadiness({ status: "warming_up" }, posting({ warmUp: { endsAt: new Date(NOW.getTime() + DAY_MS), ageUnknown: false } }), NOW),
      commentReadiness({ status: "banned" }, posting({}), NOW),
    ]
    expect(ranks).toEqual([0, 1, 2, 3, 4])
  })
})

/** What an account has no copy of, and who shares its password (Features/16, Parts 10 and 12). */
describe("an account's missing details", () => {
  const whole = { platform: "reddit", hasPassword: true, hasAuthenticator: true, hasEmail: true, bought: false, passwordChanged: false }

  it("says each line alone, and two or more as one line", () => {
    expect(missingDetails(whole)).toEqual([])
    expect(missingLine(missingDetails({ ...whole, hasPassword: false }))).toBe("No password saved")
    expect(missingLine(missingDetails({ ...whole, hasAuthenticator: false }))).toBe("No authenticator")
    expect(missingLine(missingDetails({ ...whole, hasEmail: false }))).toBe("No email linked")
    expect(missingLine(missingDetails({ ...whole, bought: true }))).toBe("Still seller's password")
    expect(missingLine(missingDetails({ ...whole, hasPassword: false, hasAuthenticator: false }))).toBe("No password saved, no authenticator")
    expect(missingLine([])).toBeNull()
  })

  it("leaves a line out where it cannot apply", () => {
    // Medium has no password and no authenticator, so it is never missing either, and never a seller's.
    expect(missingDetails({ ...whole, platform: "medium", hasPassword: false, hasAuthenticator: false, bought: true })).toEqual([])
    expect(missingDetails({ ...whole, platform: "medium", hasEmail: false })).toEqual(["email"])
    // A YouTube channel's password is its Google email's: missing when the email has none, never a seller's.
    expect(missingDetails({ ...whole, platform: "youtube", hasPassword: false, bought: true })).toEqual(["password"])
    // A bought account with no password saved says that, and nothing about the seller.
    expect(missingDetails({ ...whole, hasPassword: false, bought: true })).toEqual(["password"])
    expect(missingDetails({ ...whole, bought: true, passwordChanged: true })).toEqual([])
    expect(passwordKept("instagram")).toBe("own")
  })

  it("names one other account, and counts two or more", () => {
    expect(samePasswordLine([])).toBeNull()
    expect(samePasswordLine(["u/sample_birch"])).toBe("Same password as u/sample_birch")
    expect(samePasswordLine(["u/sample_birch", "@sample_oak"])).toBe("Same password as 2 other accounts")
    expect(samePasswordNote(["u/sample_birch"])).toBe("u/sample_birch has the same password.")
    expect(samePasswordNote(["a Reddit account"])).toBe("A Reddit account has the same password.")
    expect(samePasswordNote(["u/sample_birch", "@sample_oak"])).toBe("2 other accounts have the same password.")
  })

  it("lets a more serious line win, then the same password, then what is missing", () => {
    const details = { stoppedByBan: false, samePassword: ["u/sample_birch"], missing: missingDetails({ ...whole, hasEmail: false }) }
    const ready = { status: "ready" as const, warning: null }
    expect(detailsLine(ready, details)).toBe("Same password as u/sample_birch")
    expect(detailsLine(ready, { ...details, samePassword: [] })).toBe("No email linked")
    expect(detailsLine(ready, { ...details, samePassword: [], missing: [] })).toBeNull()
    expect(detailsLine({ status: "banned", warning: null }, details)).toBeNull()
    expect(detailsLine(ready, { ...details, stoppedByBan: true })).toBeNull()
    expect(detailsLine({ status: "at_risk", warning: "Shadowbanned" }, details)).toBeNull()
    // At risk set by hand carries no warning of its own, and still comes first.
    expect(detailsLine({ status: "at_risk", warning: null }, details)).toBeNull()
    expect(detailsLine({ status: "ready", warning: SIGNED_OUT_WARNING }, details)).toBeNull()
    // An account the app cannot read yet still says what it is missing.
    expect(detailsLine({ status: null, warning: null }, { ...details, samePassword: [] })).toBe("No email linked")
  })
})
