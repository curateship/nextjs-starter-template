import { plural } from "@/lib/format/plural"

/** What deleting some projects takes with them (`projectDeleteImpact`). */
export type ProjectDeleteImpact = {
  /** How many of them can be deleted. */
  projects: number
  /** Why each of the others can't: "Taskly still holds 2 accounts. …". */
  refusals: string[]
  videos: number
  carousels: number
  thumbnails: number
  /** Ideas in their Vaults. */
  ideas: number
  /** Videos and posts their research found. */
  research: number
}

const some = (n: number, one: string, many: string) => (n ? [`${n.toLocaleString("en-US")} ${plural(n, one, many)}`] : [])

const listed = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0])

/**
 * The words of the question before projects are deleted. Throws the reason when
 * none of them can be, so nothing is asked and the reason is said instead.
 */
export function projectDeleteWords(impact: ProjectDeleteImpact): string {
  if (!impact.projects) throw new Error(impact.refusals.join(" ") || "That project is gone already.")
  const one = impact.projects === 1
  const goes = [
    ...some(impact.videos, "video", "videos"),
    ...some(impact.carousels, "carousel", "carousels"),
    ...some(impact.thumbnails, "thumbnail", "thumbnails"),
    ...some(impact.ideas, "idea in the Vault", "ideas in the Vault"),
    ...some(impact.research, "research result", "research results"),
  ]
  const things = impact.videos + impact.carousels + impact.thumbnails + impact.ideas + impact.research
  return [
    goes.length
      ? `${listed(goes)} ${things === 1 ? "goes" : "go"} with ${one ? "it" : "them"}, files included.`
      : `${one ? "It holds" : "They hold"} no videos, carousels or ideas, so nothing else goes.`,
    "Posts already made stay on their networks.",
    ...(impact.refusals.length
      ? [`${impact.refusals.length} of the projects ${impact.refusals.length === 1 ? "is" : "are"} kept: ${impact.refusals.join(" ")}`]
      : []),
    "This can't be undone.",
  ].join(" ")
}
