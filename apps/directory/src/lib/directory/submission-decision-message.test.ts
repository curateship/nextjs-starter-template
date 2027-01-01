import { describe, expect, it } from "vitest"

import { eventSubmissionDecisionMessage } from "@/lib/directory/submission-decision-message"

/**
 * The failure this guards against is the screen telling an admin the sender was
 * emailed when the send failed. The admin then has no reason to follow up and
 * the applicant never finds out. So the two cases have to read differently, and
 * neither may suggest the decision itself did not happen.
 */
describe("what the admin is told after deciding a suggested event", () => {
  it("says the event is a draft, and whether the sender heard", () => {
    expect(eventSubmissionDecisionMessage("approve", true)).toBe(
      "Approved. The event is saved as a draft and the sender has been emailed."
    )
    expect(eventSubmissionDecisionMessage("approve", false)).toBe(
      "Approved. The event is saved as a draft, but the email to the sender could not be sent."
    )
    expect(eventSubmissionDecisionMessage("reject", false)).toBe(
      "Rejected, but the email to the sender could not be sent."
    )
  })

  it("says the sender was emailed only when they were", () => {
    expect(eventSubmissionDecisionMessage("reject", true)).toBe("Rejected. The sender has been emailed.")
  })

  it("says a listing owner's event is live, because approving publishes it", () => {
    expect(eventSubmissionDecisionMessage("approve", true, true)).toBe(
      "Approved. The event is live and the sender has been emailed."
    )
  })
})
