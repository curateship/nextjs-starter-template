/**
 * What to say after a Google Maps link filled in only part of an activity,
 * because the server has no Google Maps key (Travel polish 2, part 11). Null
 * when nothing is missing: a full fill says nothing.
 */
export function missingLine(missing: readonly string[]) {
  if (!missing.length) return null
  const list = [missing.slice(0, -1).join(", "), missing[missing.length - 1]].filter(Boolean).join(" and ")
  return `Filled the name and place. ${list[0].toUpperCase()}${list.slice(1)} need a Google Maps key.`
}
