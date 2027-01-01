/**
 * What the admin is told after approving or rejecting a suggested event.
 * Approving the public's makes a draft, and approving a listing owner's
 * publishes it.
 *
 * The decision and the email to the sender are two separate things, and the
 * email is the one that can fail on its own. So the message always states the
 * decision first, in the same words either way, and only then says whether the
 * sender heard about it.
 */
export function eventSubmissionDecisionMessage(decision: "approve" | "reject", emailed: boolean, fromOwner = false): string {
  if (decision === "reject") {
    return emailed ? "Rejected. The sender has been emailed." : "Rejected, but the email to the sender could not be sent."
  }
  const made = fromOwner ? "The event is live" : "The event is saved as a draft"
  return emailed ? `Approved. ${made} and the sender has been emailed.` : `Approved. ${made}, but the email to the sender could not be sent.`
}
