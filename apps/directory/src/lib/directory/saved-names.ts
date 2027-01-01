/** The names in a saved list that are still real ones, each once. */
export function readNames<Name extends string>(value: unknown, names: readonly Name[]): Name[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((name): name is Name => (names as readonly unknown[]).includes(name)))]
}
