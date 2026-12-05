/**
 * An actor's missing angles (`workspace/docs/actors.md`, "Missing angles";
 * Features task Part 9). Tyler, 4 Dec 2026: "Left and right side". One press
 * makes whichever of the two the sheet lacks, from the main picture.
 *
 * A sheet has an angle when one of its pictures is labelled with that side,
 * so a side view added by hand and labelled "Left" counts, and one left
 * unlabelled does not.
 */

export const SHEET_ANGLES = [
  {
    id: "left",
    label: "Left side",
    prompt:
      "Show this exact same person from their left side: a full profile, head and body turned 90 degrees so the camera sees the left side of the face.",
  },
  {
    id: "right",
    label: "Right side",
    prompt:
      "Show this exact same person from their right side: a full profile, head and body turned 90 degrees so the camera sees the right side of the face.",
  },
] as const

export type SheetAngle = (typeof SHEET_ANGLES)[number]

export const ANGLES_COMPLETE_MESSAGE = "This sheet has its left and right side already."

/** The angles no picture on the sheet is labelled with. */
export function missingAngles(labels: (string | null)[]): SheetAngle[] {
  const words = labels.map((label) => (label ?? "").toLowerCase())
  return SHEET_ANGLES.filter((angle) => !words.some((word) => new RegExp(`\\b${angle.id}\\b`).test(word)))
}

/** What the picture model is asked for one angle. */
export function anglePrompt(angle: SheetAngle, description: string) {
  return `${angle.prompt} Keep the face, hair, skin, clothing and build identical to the reference picture, with even light and a plain background. ${description}`.trim()
}

/** The button's words, its price on it. */
export function anglesButtonLabel(missing: SheetAngle[], price: string) {
  const what = missing.length === 2 ? "left and right side" : missing[0]?.label.toLowerCase() ?? ""
  return `Make ${what} · ${price}`
}
