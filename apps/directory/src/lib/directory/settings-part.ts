/** Some of a thing's values, as deep as they go. A list is a value of its own. */
export type Part<T> = T extends readonly unknown[] ? T : T extends object ? { [Key in keyof T]?: Part<T[Key]> } : T

const isGroup = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value)

/** The whole with only what `part` names changed. */
export function withPart<T>(whole: T, part: Part<T>): T {
  if (!isGroup(whole) || !isGroup(part)) return part as T
  const next: Record<string, unknown> = { ...whole }
  for (const [key, value] of Object.entries(part)) next[key] = withPart(whole[key], value as never)
  return next as T
}

/** What the whole holds now for everything `part` names, to put back later. */
export function partOf<T>(whole: T, part: Part<T>): Part<T> {
  if (!isGroup(whole) || !isGroup(part)) return whole as Part<T>
  return Object.fromEntries(Object.entries(part).map(([key, value]) => [key, partOf(whole[key], value as never)])) as Part<T>
}
