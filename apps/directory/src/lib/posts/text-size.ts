/**
 * How large a reader has a post's words (task posts/01, Part 44). Three sizes,
 * kept in their browser and shared by every post on the site.
 */
const TEXT_SIZE_KEY = "directory.post-text-size"
const SCALES = [1, 1.15, 1.3] as const
export type TextSize = 0 | 1 | 2

/** The button says what the next click does. */
export const TEXT_SIZE_NEXT: Record<TextSize, string> = { 0: "Bigger text", 1: "Bigger still", 2: "Normal text" }

/** The words are drawn at this size times the site's own. On the page's root, so the script below can set it early. */
export const TEXT_SIZE_VAR = "--post-text-scale"

export function readTextSize(): TextSize {
  try {
    const saved = window.localStorage.getItem(TEXT_SIZE_KEY)
    return saved === "1" ? 1 : saved === "2" ? 2 : 0
  } catch {
    return 0
  }
}

function applyTextSize(size: TextSize): void {
  document.documentElement.style.setProperty(TEXT_SIZE_VAR, String(SCALES[size]))
}

export function saveTextSize(size: TextSize): void {
  applyTextSize(size)
  try {
    window.localStorage.setItem(TEXT_SIZE_KEY, String(size))
  } catch {
    // A browser that keeps nothing still shows the size until the page is left.
  }
}

/** Run as the page arrives, before its words are drawn, so a remembered size never makes them jump. */
export const textSizeScript = `try{var s=${JSON.stringify(SCALES)}[localStorage.getItem(${JSON.stringify(TEXT_SIZE_KEY)})];if(s)document.documentElement.style.setProperty(${JSON.stringify(TEXT_SIZE_VAR)},s)}catch(e){}`
