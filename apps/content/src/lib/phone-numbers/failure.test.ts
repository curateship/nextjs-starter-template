import { describe, expect, it } from "vitest"

import { getNumbersErrorMessage, numbersFailure } from "@/lib/phone-numbers/failure"

/** What a Numbers failure is: a no with its reason, or a read worth asking for again (Polish/18 Part 9). */
describe("a Numbers failure", () => {
  it("is refused, in the server's own words, when the server said why", () => {
    const words = "Paste your TextVerified API key first, in the ⋮ of Anti Detect, under Numbers."
    expect(numbersFailure(new Error(words))).toEqual({ kind: "refused", message: words })
    expect(numbersFailure(new Error("EMPTY_KEY"))).toEqual({ kind: "refused", message: "Paste a key first." })
    expect(numbersFailure(new Error("FORBIDDEN")).kind).toBe("refused")
    // A refusal the whole app shares passes through too.
    expect(numbersFailure(new Error("This number was used by a banned account.")).kind).toBe("refused")
  })

  it("is failed when nothing said why, with the one general sentence", () => {
    for (const error of [new Error("fetch failed"), new Error(""), "Failed to fetch", null, undefined]) {
      expect(numbersFailure(error)).toEqual({ kind: "failed", message: "Something went wrong with the numbers. Check your connection and try again." })
    }
  })

  it("is failed, in the service's own words, when the service faltered", () => {
    for (const words of [
      "TextVerified would not sign in (it answered 502). Try again in a moment.",
      "TextVerified signed in but sent no token. Try again in a moment.",
      "TextVerified is asking Content to slow down. Try again in a minute.",
      "SMSPool sent an answer Content can't read (it answered 502).",
    ]) {
      expect(numbersFailure(new Error(words))).toEqual({ kind: "failed", message: words })
    }
    // A key the service would not take is a no, though it names the service.
    expect(numbersFailure(new Error("SMSPool did not accept the API key. Check it in the ⋮ of Anti Detect, under Numbers.")).kind).toBe("refused")
  })

  it("says the same words through the lookup every Numbers screen uses", () => {
    expect(getNumbersErrorMessage(new Error("fetch failed"))).toBe("Something went wrong with the numbers. Check your connection and try again.")
    expect(getNumbersErrorMessage(new Error("ENCRYPTION_NOT_CONFIGURED"))).toContain("no encryption key")
  })
})
