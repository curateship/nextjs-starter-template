/** A name short enough for a question's first line. */
export function shortName(name: string, max = 40) {
  const words = name.trim()
  return words.length > max ? `${words.slice(0, max - 1).trimEnd()}…` : words
}
