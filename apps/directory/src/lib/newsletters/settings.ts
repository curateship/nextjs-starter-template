import { AI_MODEL_OPTIONS, isAiTextProvider, type AiTextProvider } from "@/lib/ai/ai-models"

/**
 * The newsletters' settings, in the left ⋮ of Newsletters (task newsletters/01, Parts 10, 23, 31, 35, 43, 46 and
 * 54 to 56). Browser-safe: the ⋮, the server and the public pages
 * read the same answers.
 */

/** The longest name a template takes. */
export const NEWSLETTER_TEMPLATE_NAME_MAX = 255

/** The CRM tag that makes somebody a newsletter subscriber. Every sign-up box gives it. */
export const NEWSLETTER_TAG = "Newsletter"

export const PROMPT_KEYS = ["main", "intro", "subject", "line"] as const
export type PromptKey = (typeof PROMPT_KEYS)[number]

export const PROMPT_LABELS: Record<PromptKey, string> = {
  main: "The main prompt",
  intro: "The Intro's prompt",
  subject: "The subject's prompt",
  line: "The prompt for a place's line",
}

/** What each prompt starts as (Part 35). Tyler replaces them, and one click puts these back. */
export const STARTING_PROMPTS: Record<PromptKey, string> = {
  main: "You write the newsletter of a city's website, for people who live there. Write short, plain sentences. Use only the facts you are given. Never make up a date, a price, a name or a detail. Do not sell. Say what a thing is and why somebody might go.",
  intro: "Greet the reader by the city's name. Then say in one or two short paragraphs what is worth knowing this week. End with a line that leads into the list of highlights.",
  subject: "Write a subject of at most nine words that names one or two things in this issue. Then write a first line of at most fifteen words that names something else in it.",
  line: "Write one sentence about each place. Do not repeat its name, its date or its price, because they are printed above the sentence.",
}

/**
 * What the banned words list starts with (Part 43): the promotional words, the
 * AI vocabulary and the puffery phrases of Tyler's writing rules. "landscape"
 * and "features" are left off, because a city newsletter uses both plainly.
 */
const STARTING_BANNED_WORDS: readonly string[] = [
  "nestled",
  "vibrant",
  "breathtaking",
  "groundbreaking",
  "renowned",
  "stunning",
  "must-visit",
  "additionally",
  "crucial",
  "delve",
  "enduring",
  "enhance",
  "fostering",
  "garner",
  "interplay",
  "intricate",
  "pivotal",
  "showcase",
  "tapestry",
  "testament",
  "underscore",
  "evolving landscape",
  "setting the stage for",
  "indelible mark",
  "deeply rooted",
]

/** The pages a sign-up box can show on. The home page's box is a home page row of its own (Part 55). */
export const BOX_PLACES = ["events", "posts", "tracker", "deals", "real-estate", "jobs", "people", "footer"] as const
export type BoxPlace = (typeof BOX_PLACES)[number]

export const BOX_LABELS: Record<BoxPlace, string> = {
  events: "Events page",
  posts: "End of every post",
  tracker: "City tracker page",
  deals: "Deals page",
  "real-estate": "Real estate page",
  jobs: "Jobs page",
  people: "People page",
  footer: "Footer of every page",
}

export type SignUpBox = {
  on: boolean
  heading: string
  /** The line under the heading. Empty shows the one built from the main template (Part 56). */
  line: string
}

export type NewsletterSettings = {
  /** "anthropic/claude-sonnet-5". */
  model: string
  prompts: Record<PromptKey, string>
  banned: string[]
  /** Dollars a calendar month, or null for no cap (Part 46). */
  cap: number | null
  /** How many sent newsletters a place stays out of after being in one (Part 31). */
  neverRepeat: number
  businessName: string
  address: string
  boxes: Record<BoxPlace, SignUpBox>
}

export const NEWSLETTER_LIMITS = {
  prompt: 4_000,
  word: 60,
  words: 200,
  cap: 10_000,
  neverRepeat: 12,
  businessName: 255,
  address: 500,
  heading: 120,
  line: 200,
} as const

const box = (on: boolean, heading: string): SignUpBox => ({ on, heading, line: "" })

/** The boxes that are on the site today stay as they are. The new ones start off, for Tyler to switch on. */
export const NEWSLETTER_DEFAULTS: NewsletterSettings = {
  model: "anthropic/claude-sonnet-5",
  prompts: STARTING_PROMPTS,
  banned: [...STARTING_BANNED_WORDS],
  cap: 25,
  neverRepeat: 2,
  businessName: "",
  address: "",
  boxes: {
    events: box(false, "Get what's on by email"),
    posts: box(true, "Get the next post by email"),
    tracker: box(true, "Get city news by email"),
    deals: box(false, "Get new deals by email"),
    "real-estate": box(false, "Get new places to live by email"),
    jobs: box(false, "Get new jobs by email"),
    people: box(false, "Get the newsletter"),
    footer: box(false, "Get the newsletter"),
  },
}

/** Some of the answers. A prompt and a box are each an answer of their own. */
export type NewsletterSettingsPatch = Partial<Omit<NewsletterSettings, "prompts" | "boxes">> & {
  prompts?: Partial<Record<PromptKey, string>>
  boxes?: Partial<Record<BoxPlace, Partial<SignUpBox>>>
}

/** The settings with only what was sent changed. */
export function withNewsletterAnswers(settings: NewsletterSettings, patch: NewsletterSettingsPatch): NewsletterSettings {
  return {
    ...settings,
    ...patch,
    prompts: { ...settings.prompts, ...patch.prompts },
    boxes: Object.fromEntries(
      BOX_PLACES.map((place) => [place, { ...settings.boxes[place], ...patch.boxes?.[place] }])
    ) as NewsletterSettings["boxes"],
  }
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

const words = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : null)

/** One word a list, each once whatever its capitals. */
export function cleanBannedWords(value: readonly unknown[]): string[] {
  const seen = new Map<string, string>()
  for (const each of value) {
    const word = words(each, NEWSLETTER_LIMITS.word)?.toLowerCase()
    if (word && !seen.has(word)) seen.set(word, word)
  }
  return [...seen.values()].slice(0, NEWSLETTER_LIMITS.words)
}

/** Saved settings read safely: anything missing or unknown is the starting answer. */
export function cleanNewsletterSettings(value: unknown): NewsletterSettings {
  const raw = record(value)
  const prompts = record(raw.prompts)
  const boxes = record(raw.boxes)
  const start = NEWSLETTER_DEFAULTS
  const prompt = (key: PromptKey) => {
    const typed = prompts[key]
    return typeof typed === "string" ? typed.slice(0, NEWSLETTER_LIMITS.prompt) : start.prompts[key]
  }
  return {
    model: readModel(raw.model) ? (raw.model as string) : start.model,
    prompts: Object.fromEntries(PROMPT_KEYS.map((key) => [key, prompt(key)])) as NewsletterSettings["prompts"],
    banned: Array.isArray(raw.banned) ? cleanBannedWords(raw.banned) : start.banned,
    cap:
      raw.cap === null
        ? null
        : typeof raw.cap === "number" && Number.isFinite(raw.cap) && raw.cap >= 0
          ? Math.min(NEWSLETTER_LIMITS.cap, Math.round(raw.cap * 100) / 100)
          : start.cap,
    neverRepeat:
      typeof raw.neverRepeat === "number" && Number.isFinite(raw.neverRepeat)
        ? Math.min(NEWSLETTER_LIMITS.neverRepeat, Math.max(0, Math.round(raw.neverRepeat)))
        : start.neverRepeat,
    businessName: words(raw.businessName, NEWSLETTER_LIMITS.businessName) ?? "",
    address: words(raw.address, NEWSLETTER_LIMITS.address) ?? "",
    boxes: Object.fromEntries(
      BOX_PLACES.map((place) => {
        const saved = record(boxes[place])
        const first = start.boxes[place]
        return [
          place,
          {
            on: typeof saved.on === "boolean" ? saved.on : first.on,
            heading: words(saved.heading, NEWSLETTER_LIMITS.heading) || first.heading,
            line: words(saved.line, NEWSLETTER_LIMITS.line) ?? "",
          },
        ]
      })
    ) as NewsletterSettings["boxes"],
  }
}

/** "anthropic/claude-sonnet-5" as its two halves, or null when it names no text model. */
export function readModel(value: unknown): { provider: AiTextProvider; model: string } | null {
  if (typeof value !== "string") return null
  const at = value.indexOf("/")
  const provider = value.slice(0, at)
  const model = value.slice(at + 1).trim()
  return at > 0 && isAiTextProvider(provider) && model && model.length <= 120 ? { provider, model } : null
}

/** "Claude Sonnet 5", or the model's own id when the app no longer lists it. */
export function modelLabel(value: string): string {
  const chosen = readModel(value)
  if (!chosen) return ""
  return AI_MODEL_OPTIONS[chosen.provider].find((option) => option.id === chosen.model)?.label ?? chosen.model
}

/** Both lines are asked for before anything is sent (Part 23). */
export const whoIsWriting = (settings: Pick<NewsletterSettings, "businessName" | "address">) =>
  Boolean(settings.businessName.trim() && settings.address.trim())
