/**
 * What a copy is called: "Bar (copy)", so it sorts beside its original (Tyler's
 * polish pick, 31 Dec 2026). Where names are unique, `taken` makes a second one
 * "Bar (copy 2)". A long name is cut so the ending fits.
 */
export function copyName(name: string, max: number, taken: readonly string[] = []): string {
  const used = new Set(taken.map((each) => each.toLowerCase()))
  for (let number = 1; ; number += 1) {
    const ending = number === 1 ? " (copy)" : ` (copy ${number})`
    const copy = `${name.slice(0, max - ending.length)}${ending}`
    if (!used.has(copy.toLowerCase())) return copy
  }
}
