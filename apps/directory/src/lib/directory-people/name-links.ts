import type { WrittenPageNode } from "@/lib/pages/written-page-body"

/**
 * Names in a listing's write-up become links to the people there (task
 * people/01, Part 42). It happens as the page is read and is never saved, so a
 * rename or a delete leaves nothing behind in the write-up.
 */

/** Somebody's page, and what a write-up may call them. */
export type LinkedName = { path: string; names: string[] }

const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Two words or more, so "Anna" alone never turns into a link. */
const isWholeName = (name: string) => name.trim().split(/\s+/).length >= 2

/** The body with the first mention of each person linked. Capitals must match, and words already in a link are left alone. */
export function linkNames(body: WrittenPageNode, people: readonly LinkedName[]): WrittenPageNode {
  const waiting = new Map<string, string>()
  for (const person of people) {
    for (const name of person.names) {
      const words = name.trim().replace(/\s+/g, " ")
      // Two people with one name at the same place: the first of them keeps it.
      if (isWholeName(words) && !waiting.has(words)) waiting.set(words, person.path)
    }
  }
  if (!waiting.size) return body

  const linkText = (node: WrittenPageNode): WrittenPageNode[] => {
    const text = node.text ?? ""
    if (!waiting.size || node.marks?.some((mark) => mark.type === "link")) return [node]
    // Longest first, so "Anna Lee Smith" is never cut into a link on "Anna Lee".
    const names = [...waiting.keys()].sort((a, b) => b.length - a.length).map((name) => escaped(name).replace(/ /g, "\\s+"))
    const found = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join("|")})(?![\\p{L}\\p{N}])`, "u").exec(text)
    if (!found) return [node]
    const path = waiting.get(found[0].replace(/\s+/g, " "))!
    // Their other names are spent with it: one link for each person.
    for (const [name, to] of waiting) if (to === path) waiting.delete(name)
    const end = found.index + found[0].length
    return [
      ...(found.index ? [{ ...node, text: text.slice(0, found.index) }] : []),
      { ...node, text: found[0], marks: [...(node.marks ?? []), { type: "link", attrs: { href: path } }] },
      ...(end < text.length ? linkText({ ...node, text: text.slice(end) }) : []),
    ]
  }

  const walk = (node: WrittenPageNode): WrittenPageNode =>
    node.content ? { ...node, content: node.content.flatMap((child) => (child.type === "text" ? linkText(child) : [walk(child)])) } : node
  return walk(body)
}
