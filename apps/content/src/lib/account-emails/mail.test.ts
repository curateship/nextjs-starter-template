import { describe, expect, it } from "vitest"

import { codeIn, groupByDay, linkDomainsFor, networkOfSender, readMeaning } from "./mail"

const mail = (senderAddress: string, subject: string, preview = "", senderName = "") => ({ senderAddress, subject, preview, senderName })

describe("codes in mail (part 17)", () => {
  it.each([
    ["reddit", mail("noreply@reddit.com", "482913 is your Reddit verification code"), "482913"],
    ["reddit", mail("noreply@redditmail.com", "Verify your Reddit email", "Your verification code is: 482913. It works for ten minutes."), "482913"],
    ["x", mail("info@x.com", "Your X confirmation code is 719204"), "719204"],
    ["x", mail("info@x.com", "Your X confirmation code is k7f2m9qa"), "k7f2m9qa"],
    ["medium", mail("noreply@medium.com", "Sign in to Medium", "Your verification code is 330918", "Medium"), "330918"],
    ["youtube", mail("no-reply@accounts.google.com", "Google verification code", "Your verification code is 604417"), "604417"],
    ["youtube", mail("no-reply@accounts.google.com", "G-604417 is your Google code"), "604417"],
    ["linkedin", mail("security-noreply@linkedin.com", "Here's your verification code 771204", "", "LinkedIn"), "771204"],
  ])("%s", (network, row, code) => {
    expect(readMeaning(row, "outlook")).toMatchObject({ kind: "code", network, code })
  })

  it("says a code came when the row does not show it, and finds it in the message", () => {
    const row = mail("noreply@medium.com", "Your Medium verification code", "Use this to sign in")
    expect(readMeaning(row, "gmail")).toMatchObject({ kind: "code", code: "" })
    expect(readMeaning(row, "gmail", "Hello\n\nYour verification code is\n\n551902")).toMatchObject({ kind: "code", code: "551902" })
  })

  it("never takes a number that is not a code, or a code from somebody else", () => {
    expect(codeIn("Your order 482913 has shipped")).toBe("")
    expect(codeIn("Use promo code 482913 at checkout")).toBe("")
    expect(codeIn("Your verification code is 48291377")).toBe("")
    expect(codeIn("Your code is changeme")).toBe("")
    expect(readMeaning(mail("noreply@reddit.com.evil.example", "482913 is your Reddit code"), "gmail")).toBeNull()
    expect(readMeaning(mail("noreply@evil-reddit.com", "482913 is your Reddit code"), "gmail")).toBeNull()
  })
})

describe("ban emails (part 20)", () => {
  it.each([
    ["reddit", mail("noreply@reddit.com", "Your account has been permanently suspended", "For breaking the rules.")],
    ["reddit", mail("noreply@reddit.com", "You've been banned", "Your account has been banned for spam.")],
    ["x", mail("notify@x.com", "Your X account has been suspended")],
    ["linkedin", mail("security-noreply@linkedin.com", "Important notice", "We've temporarily restricted your LinkedIn account.")],
    ["youtube", mail("no-reply@youtube.com", "YouTube", "We have terminated your YouTube channel.")],
    ["medium", mail("trust@medium.com", "Your Medium account", "Your account was suspended.")],
  ])("%s", (network, row) => {
    expect(readMeaning(row, "gmail")).toMatchObject({ kind: "ban", network })
  })

  it("keeps the email's own sentence", () => {
    expect(readMeaning(mail("noreply@reddit.com", "A notice", "Hello. Your account has been permanently suspended. Read more."), "gmail")?.words).toBe(
      "Your account has been permanently suspended."
    )
  })

  it.each([
    ["one subreddit", mail("noreply@reddit.com", "You've been permanently banned from participating in r/startups")],
    ["a digest's story", mail("noreply@medium.com", "Why my X account was suspended, and what I learned", "Stories for you")],
    ["a post in a digest", mail("noreply@redditmail.com", "\"My brother's account got banned\"", "r/AskReddit")],
    ["a suspension lifted", mail("noreply@reddit.com", "Your account is no longer suspended")],
    ["a warning only", mail("notify@x.com", "Your account may be suspended if this happens again")],
    ["somebody else", mail("hello@example.com", "Your account has been suspended")],
  ])("not %s", (_what, row) => {
    expect(readMeaning(row, "gmail")?.kind).not.toBe("ban")
  })
})

describe("the provider's own warnings (part 21)", () => {
  it("reads its own provider's only", () => {
    const google = mail("no-reply@accounts.google.com", "Security alert", "A new sign-in on Windows")
    expect(readMeaning(google, "gmail")).toMatchObject({ kind: "warning", words: "A new sign-in on Windows." })
    expect(readMeaning(google, "outlook")).toBeNull()
    const microsoft = mail("account-security-noreply@accountprotection.microsoft.com", "Microsoft account unusual sign-in activity")
    expect(readMeaning(microsoft, "outlook")?.kind).toBe("warning")
    expect(readMeaning(mail("no-reply@accounts.google.com", "Verify it's you"), "gmail")?.kind).toBe("warning")
    expect(readMeaning(mail("no-reply@google.com", "Your Google storage is nearly full"), "gmail")).toBeNull()
  })
})

describe("confirm links and welcomes (parts 19 and 22)", () => {
  it("never takes an email about losing the account for a confirm email", () => {
    for (const [subject, preview] of [
      ["Confirm your account deletion", "Click to delete your Medium account."],
      ["Confirm your email", "Confirm your email address to deactivate your account."],
      ["Verify your account", "Verify it is yours before we close your Medium account."],
    ]) {
      expect(readMeaning(mail("noreply@medium.com", subject, preview), "gmail")).toBeNull()
    }
    expect(readMeaning(mail("noreply@medium.com", "Confirm your email", "Click to confirm your email address on Medium."), "gmail")).toMatchObject({ kind: "confirm" })
  })

  it("knows a network's confirm email, and one from a sender it does not know", () => {
    expect(readMeaning(mail("noreply@redditmail.com", "Verify your Reddit email address"), "gmail")).toMatchObject({ kind: "confirm", network: "reddit" })
    expect(readMeaning(mail("hello@mail.example.com", "Please confirm your email"), "gmail")).toMatchObject({ kind: "confirm", network: "" })
  })

  it("lets a link go to the sender's own site only", () => {
    expect(linkDomainsFor("reddit", "noreply@redditmail.com")).toEqual(["reddit.com", "redditmail.com"])
    expect(linkDomainsFor("", "hello@mail.example.com")).toEqual(["example.com"])
    expect(linkDomainsFor("", "hello@mail.example.co.uk")).toEqual(["example.co.uk"])
    expect(linkDomainsFor("", "nobody")).toEqual([])
  })

  it("reads a welcome from its subject alone", () => {
    expect(readMeaning(mail("welcome@medium.com", "Welcome to Medium"), "gmail")).toMatchObject({ kind: "welcome", network: "medium" })
    expect(readMeaning(mail("info@x.com", "Welcome to X!"), "gmail")).toMatchObject({ kind: "welcome", network: "x" })
    expect(readMeaning(mail("noreply@medium.com", "Welcome to the age of slow software", "", "Medium Daily Digest"), "gmail")).toBeNull()
  })

  it("knows a network by its own addresses only", () => {
    expect(networkOfSender("a@em.linkedin.com")).toBe("linkedin")
    expect(networkOfSender("linkedin.com")).toBeNull()
    expect(networkOfSender("a@notx.com")).toBeNull()
  })
})

it("groups messages by the day they came, leaves empty days out and puts one with no time last", () => {
  const now = new Date(2026, 11, 22, 15, 0)
  const at = (day: number, hour: number) => ({ receivedAt: new Date(2026, 11, day, hour) })
  const groups = groupByDay([at(22, 9), at(21, 23), at(17, 8), at(1, 8), { receivedAt: null }], now)
  expect(groups.map((group) => [group.label, group.rows.length])).toEqual([["Today", 1], ["Yesterday", 1], ["This week", 1], ["Earlier", 2]])
  expect(groupByDay([at(22, 9)], now).map((group) => group.label)).toEqual(["Today"])
})
