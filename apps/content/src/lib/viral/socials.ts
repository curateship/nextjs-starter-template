/**
 * The socials Research reads. Instagram alone since 30 Nov 2026 (Tyler: "This
 * feature now focus on instagram only. Remove all other socials";
 * `workspace/docs/ig-research.md`): YouTube, X, Reddit and LinkedIn went,
 * and a project saved with any of them reads without it (`readSocials`).
 */
export const SOCIALS = ["instagram"] as const

export type Social = (typeof SOCIALS)[number]

export const SOCIAL_NAMES: Record<Social, string> = { instagram: "Instagram" }

export function isSocial(value: unknown): value is Social {
  return typeof value === "string" && (SOCIALS as readonly string[]).includes(value)
}

/** A project's socials as saved, in the order added, with anything unknown dropped. */
export function readSocials(value: unknown): Social[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(isSocial))]
}

/**
 * The networks a Vault idea saved from a post before 30 Nov 2026 can name.
 * Research no longer reads them, but the ideas stay, so their network still
 * has its name and its words for each figure (`text-posts.ts`).
 */
export const TEXT_SOCIALS = ["x", "reddit", "linkedin"] as const
export type TextSocial = (typeof TEXT_SOCIALS)[number]
export const TEXT_SOCIAL_NAMES: Record<TextSocial, string> = { x: "X", reddit: "Reddit", linkedin: "LinkedIn" }

export function isTextSocial(value: unknown): value is TextSocial {
  return typeof value === "string" && (TEXT_SOCIALS as readonly string[]).includes(value)
}
