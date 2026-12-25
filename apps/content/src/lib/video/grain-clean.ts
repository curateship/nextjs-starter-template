/**
 * Clean up grain on a video clip (`workspace/docs/clean-up-grain.md`): how the
 * speckle of a night camera is taken out of the picture. The export and the
 * preview's copy both read their filter from here, so they cannot disagree.
 */

export const GRAIN_STRENGTHS = ["light", "medium", "strong"] as const
export type GrainStrength = (typeof GRAIN_STRENGTHS)[number]

export const GRAIN_OPTIONS: { id: GrainStrength; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "medium", label: "Medium" },
  { id: "strong", label: "Strong" },
]

/**
 * hqdn3d's four numbers: how far a pixel is evened out with its neighbours,
 * in light and in colour, then with the same pixel in the frames before.
 * Tried on a real night walk with speckle added (25 Dec 2026): Light takes
 * out about 40% of it, Medium 70% and Strong 80%.
 */
const SETTINGS: Record<GrainStrength, [number, number, number, number]> = {
  light: [6, 5, 9, 7],
  medium: [11, 8, 16, 12],
  strong: [15, 11, 22, 17],
}

export function grainFilter(strength: GrainStrength) {
  return `hqdn3d=${SETTINGS[strength].join(":")}`
}

/**
 * The filter learns from the frames before, so the first ones it sees keep
 * their speckle. An export opens the file this much earlier and drops what it
 * drew, so a cut, or a long export's next part, never starts speckled.
 */
export const GRAIN_WARM_UP_S = 0.5

/** The export's stage: cleaned, with `warmUpS` seconds of the file dropped from the front. */
export function grainStage(strength: GrainStrength, warmUpS: number) {
  if (!(warmUpS > 0)) return grainFilter(strength)
  // Half a millisecond early, so a frame that is exactly on the mark is not lost to rounding.
  return `${grainFilter(strength)},trim=start=${(warmUpS - 0.0005).toFixed(4)},setpts=PTS-${warmUpS}/TB`
}
