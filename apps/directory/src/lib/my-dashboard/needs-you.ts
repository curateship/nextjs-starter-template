/**
 * Needs you on the member's Overview (task directory/52, Part 31). Browser-safe:
 * the server decides what is in it and the card draws it, from one shape.
 */

/** Which "send the link again" a row's button asks for. Each form has its own, with its own hourly limit. */
export type ConfirmAgain =
  | { kind: "claim" | "person-claim"; recordId: string }
  | { kind: "submission" | "suggestion" | "tip"; name: string }

export type MemberNeed = { id: string; title: string } & (
  | {
      do: "take-seat"
      signUpId: string
      href: string
      /** The row goes the moment this passes. */
      endsAt: Date
    }
  | { do: "show-code"; code: string; /** "2027-01-04" */ endDate: string }
  | { do: "confirm"; again: ConfirmAgain }
)

/** A code is in Needs you from this many days before its deal's last day, that day counted. */
export const CODE_ENDING_DAYS = 3

/** A code that can still be shown at the counter. Deal codes, its number in the left list, Needs you and Coming up all ask this. */
export const codeToUse = (code: { opens: boolean; usedAt: Date | null; ended: boolean }) => code.opens && !code.usedAt && !code.ended

/** What sends the confirm link of a claim or of something sent in again, or null for one that waits on no link. */
export function confirmAgainOf(
  row: { state: string; name: string } & ({ kind: "listing" | "event" | "person" | "tip" } | { kind: "listing" | "person"; recordId: string })
): ConfirmAgain | null {
  if (row.state !== "confirm") return null
  if ("recordId" in row) return { kind: row.kind === "listing" ? "claim" : "person-claim", recordId: row.recordId }
  switch (row.kind) {
    case "listing":
      return { kind: "submission", name: row.name }
    case "person":
      return { kind: "suggestion", name: row.name }
    case "tip":
      return { kind: "tip", name: row.name }
    // An event goes straight to the site. No email is confirmed first.
    case "event":
      return null
  }
}
