/**
 * "Clean up the voice": taking hum, hiss and steady room noise out of a
 * clip's sound at one of three strengths.
 *
 * Two ffmpeg stages do it. `highpass` at 80 cycles a second drops mains hum
 * (50 or 60) and rumble, which sit below any voice. `afftdn` then learns the
 * steady noise as the file plays (`tn=1`) and takes it down by `nr` decibels,
 * treating anything under `nf` as noise.
 *
 * The numbers were measured, not heard: on a test file of a 220-cycle tone
 * over pink noise and a 60-cycle hum, the gap with no tone in it went from
 * -39.7 dB to -46.1 (Light), -49.0 (Medium) and -53.4 (Strong), while the
 * tone moved by 0.6 dB or less. A real voice is not a tone, so Strong is the
 * one to listen to before trusting it (workspace/docs/clean-up-the-voice.md).
 *
 * The export runs the same filter on the clip's sound, and the background
 * worker runs it on the whole file to make the copy the preview plays, so the
 * two sound alike.
 */

export const VOICE_CLEAN_STRENGTHS = ["light", "medium", "strong"] as const
export type VoiceCleanStrength = (typeof VOICE_CLEAN_STRENGTHS)[number]

export const DEFAULT_VOICE_CLEAN: VoiceCleanStrength = "medium"

export const VOICE_CLEAN_OPTIONS: { id: VoiceCleanStrength; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "medium", label: "Medium" },
  { id: "strong", label: "Strong" },
]

const SETTINGS: Record<VoiceCleanStrength, { nr: number; nf: number }> = {
  light: { nr: 12, nf: -40 },
  medium: { nr: 24, nf: -35 },
  strong: { nr: 40, nf: -30 },
}

export function isVoiceCleanStrength(value: unknown): value is VoiceCleanStrength {
  return (
    typeof value === "string" &&
    (VOICE_CLEAN_STRENGTHS as readonly string[]).includes(value)
  )
}

/** The ffmpeg stages for one strength, joined by commas. */
export function voiceCleanFilter(strength: VoiceCleanStrength) {
  const { nr, nf } = SETTINGS[strength]
  return `highpass=f=80,afftdn=nr=${nr}:nf=${nf}:tn=1`
}

/** The key one file's copy for one recipe (soundRecipe below) is kept under. */
export function cleanSoundKey(mediaId: string, recipe: string) {
  return `${mediaId}:${recipe}`
}

/**
 * Lower wind noise (`workspace/docs/lower-wind-noise.md`): a clip's own
 * switch in the Sound card at Light, Medium or Strong (Tyler, 8 Dec 2026:
 * "Sound card, per clip"). Wind on a walk is rumble well under a voice, so a
 * steep cut of the low end takes it down and leaves the voice.
 *
 * Measured on six seconds of brown noise under 150 cycles (the rumble) and a
 * 300-cycle tone: the rumble fell 8.4 dB (Light), 15.4 (Medium) and 25.0
 * (Strong), the tone 0.0, 0.4 and 2.1.
 */
const WIND: Record<VoiceCleanStrength, { f: number; times: number }> = {
  light: { f: 90, times: 2 },
  medium: { f: 130, times: 3 },
  strong: { f: 180, times: 4 },
}

/** The ffmpeg stages that lower wind at one strength, joined by commas. */
export function windFilter(strength: VoiceCleanStrength) {
  const { f, times } = WIND[strength]
  return Array.from({ length: times }, () => `highpass=f=${f}`).join(",")
}

/**
 * What a clip asks of its file's cleaned copy: the voice clean-up, the wind,
 * or both, written short so a copy's key fits its column ("medium", "w2",
 * "medium+w2"). Undefined when the clip's sound plays as recorded.
 */
export type SoundRecipe = string

const WIND_CODES: Record<VoiceCleanStrength, string> = { light: "w1", medium: "w2", strong: "w3" }

export function soundRecipe(clip: { voiceClean?: VoiceCleanStrength; wind?: VoiceCleanStrength }): SoundRecipe | undefined {
  const parts = [clip.voiceClean, clip.wind ? WIND_CODES[clip.wind] : undefined].filter(Boolean)
  return parts.length ? parts.join("+") : undefined
}

function readRecipe(recipe: string): { voice?: VoiceCleanStrength; wind?: VoiceCleanStrength } | null {
  const [first, second, ...rest] = recipe.split("+")
  if (rest.length) return null
  const windOf = (code: string | undefined) =>
    (Object.keys(WIND_CODES) as VoiceCleanStrength[]).find((strength) => WIND_CODES[strength] === code)
  if (second === undefined) {
    if (isVoiceCleanStrength(first)) return { voice: first }
    const wind = windOf(first)
    return wind ? { wind } : null
  }
  const wind = windOf(second)
  return isVoiceCleanStrength(first) && wind ? { voice: first, wind } : null
}

export function isSoundRecipe(value: unknown): value is SoundRecipe {
  return typeof value === "string" && readRecipe(value) !== null
}

/** The ffmpeg stages for a recipe: the wind first, on the sound as recorded, then the voice clean-up. */
export function soundRecipeFilter(recipe: SoundRecipe) {
  const read = readRecipe(recipe)
  if (!read) throw new Error(`Unknown sound recipe ${recipe}`)
  return [read.wind ? windFilter(read.wind) : null, read.voice ? voiceCleanFilter(read.voice) : null]
    .filter(Boolean)
    .join(",")
}
