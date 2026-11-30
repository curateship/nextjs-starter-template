/**
 * The plain sentences about AI providers that both sides need.
 *
 * They live here rather than beside the code that talks to a provider because
 * the browser has to recognise them to show them, and anything the browser
 * imports out of a server module drags that module's whole world — database
 * driver and all — into the page.
 */

export const GEMINI_KEY_MISSING_MESSAGE =
  "No Google Gemini key is saved - add one in Settings → AI"

/**
 * Being turned away for asking too often. Not a fault to report as one — a
 * thing to wait out, which is more use to know than a number.
 */
export const AI_TOO_BUSY_MESSAGE =
  "Google is turning requests away right now - wait a minute and try again"

/**
 * The free tier allows a couple of dozen requests a day, and waiting will not
 * bring them back. Saying so beats "try again in a minute", which is advice
 * that cannot work.
 */
export const AI_DAY_USED_UP_MESSAGE =
  "This key's free allowance for today is used up - it resets tomorrow, or add billing to the key"

export const OPENAI_KEY_MISSING_MESSAGE =
  "No OpenAI key is saved - add one in Settings → AI"

export const ELEVENLABS_KEY_MISSING_MESSAGE =
  "No ElevenLabs key is saved - add one in Settings → AI"

export const ANTHROPIC_KEY_MISSING_MESSAGE =
  "No Anthropic key is saved - add one in Settings → AI"

/** Every "add a key" sentence, so a tool can show whichever one it hit. */
export const AI_KEY_MISSING_MESSAGES: ReadonlySet<string> = new Set([
  GEMINI_KEY_MISSING_MESSAGE,
  OPENAI_KEY_MISSING_MESSAGE,
  ELEVENLABS_KEY_MISSING_MESSAGE,
  ANTHROPIC_KEY_MISSING_MESSAGE,
])

/**
 * The trouble a provider itself can hand back, in words already fit to read.
 *
 * These sentences are written by this app — they name the feature and say what
 * went wrong — so they are shown as they are rather than swallowed by a plain
 * "it did not work". A person who is told "Captions came back empty" can press
 * the button again; one who is told nothing cannot.
 */
const PROVIDER_PROBLEMS = [
  "came back empty",
  "came back as something other than an answer",
  "came back in an unexpected shape",
  "could not send the sound",
  "could not read the sound",
  "took too long",
  "account has no credit left",
  "is turning requests away right now",
]

/**
 * What a turned-away call to OpenAI or Claude means, in words, never the raw
 * reply. Both send 429 for "too many asks" and for "no credit", so the reply's
 * reason picks between them. Measured 6 Nov 2026: an OpenAI account with no
 * money left answers 429 with `credit_balance_exhausted`, which the screen
 * used to show as "The script failed (HTTP 429)". `settingsTab` is the tab
 * the writer that asked is picked on: "AI" for the editor's and Flow's,
 * "AI writer" for Research's.
 */
export function writerRefusalMessage(
  provider: "openai" | "anthropic",
  status: number,
  body: string,
  label: string,
  settingsTab: string
) {
  const name = provider === "openai" ? "OpenAI" : "Anthropic"
  if (/insufficient_quota|credit_balance|credit balance/i.test(body)) {
    const billing = provider === "openai" ? "platform.openai.com → Billing" : "console.anthropic.com → Billing"
    return `Your ${name} account has no credit left. Add some at ${billing}, or pick another writer in Settings → ${settingsTab}.`
  }
  if (status === 429 || status === 503 || status === 529) {
    return `${name} is turning requests away right now. Wait a minute and try again.`
  }
  return `${label} failed (HTTP ${status})`
}

export function isShowableProviderProblem(message: string) {
  if (message === AI_TOO_BUSY_MESSAGE) return true
  if (message === AI_DAY_USED_UP_MESSAGE) return true
  if (PROVIDER_PROBLEMS.some((problem) => message.includes(problem))) return true
  // "Captions failed (HTTP 503)" — the number is the useful part.
  return /\(HTTP \d{3}\)$/.test(message)
}
