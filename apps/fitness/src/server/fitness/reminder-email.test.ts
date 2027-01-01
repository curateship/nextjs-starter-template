import { describe, expect, it } from "vitest"

import { composeReminderEmail } from "@/server/fitness/reminder-email"

describe("a reminder by email (pick 55)", () => {
  const email = composeReminderEmail({
    message: "Workout today: Push <b>",
    detail: "Open it when you get to the gym.",
    link: "https://fit.example.test/programs/p1?view=board&x=1",
    appName: "Liftbook",
  })

  it("names the site, and has a button to the program", () => {
    expect(email.html).toContain("Liftbook")
    expect(email.html).toMatch(/<a [^>]*href="https:\/\/fit\.example\.test\/programs\/p1\?view=board[^"]*"[^>]*>\s*Open the program/)
  })

  it("never lets a workout's name become part of the page", () => {
    expect(email.html).not.toContain("Push <b>")
    expect(email.subject).toBe("Workout today: Push <b>")
  })

  it("keeps the plain text", () => {
    expect(email.text).toBe(
      "Workout today: Push <b>\n\nOpen it when you get to the gym.\n\nhttps://fit.example.test/programs/p1?view=board&x=1"
    )
  })
})
