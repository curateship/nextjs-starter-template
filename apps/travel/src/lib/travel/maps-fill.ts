/**
 * What to say after a Google Maps link filled in only part of a card or a saved place,
 * because the server has no Google Maps key (Travel polish 2, part 11). Null
 * when nothing is missing: a full fill says nothing. `keptName` is true when
 * the person typed the name themselves, so the link filled only the place.
 */
export function missingLine(missing: readonly string[], keptName = false) {
  if (!missing.length) return null
  const list = [missing.slice(0, -1).join(", "), missing[missing.length - 1]].filter(Boolean).join(" and ")
  // "Photo needs"; opening hours, or a list of two or more, "need".
  const needs = missing.length === 1 && missing[0] === "photo" ? "needs" : "need"
  return `Filled the ${keptName ? "place" : "name and place"}. ${list[0].toUpperCase()}${list.slice(1)} ${needs} a Google Maps key.`
}
