/** Finds a listing's typed address in the City of Toronto's address list. No match is better than a guess. */

const WORDS = {
  street: "st", saint: "st", avenue: "ave", av: "ave", road: "rd", drive: "dr", boulevard: "blvd", crescent: "cres",
  court: "crt", ct: "crt", trail: "trl", square: "sq", place: "pl", ln: "lane", circle: "crcl", cir: "crcl",
  terrace: "ter", gardens: "gdns", grove: "grv", parkway: "pkwy", gate: "gt", park: "pk", heights: "hts", mount: "mt",
  east: "e", west: "w", north: "n", south: "s",
}

/** One spelling for a street, so "Queen's Quay West" and "Queens Quay W" are the same. */
export function streetKey(name) {
  const words = name.toLowerCase().replace(/[.'’]/g, "").split(/\s+/).filter(Boolean).map((word) => WORDS[word] ?? word)
  return (words[0] === "the" ? words.slice(1) : words).join(" ")
}

export function metresApart(a, b) {
  const north = (a.latitude - b.latitude) * 111_320
  const east = (a.longitude - b.longitude) * 111_320 * Math.cos((a.latitude * Math.PI) / 180)
  return Math.hypot(north, east)
}

/** The city's rows by street, then by number. A row for "100 to 110" answers for every second number between. */
export function buildIndex(rows) {
  const streets = new Map()
  for (const row of rows) {
    const key = streetKey(row.street)
    if (!streets.has(key)) streets.set(key, new Map())
    const numbers = streets.get(key)
    const add = (number, point) => numbers.set(number, [...(numbers.get(number) ?? []), point])
    const point = { latitude: row.latitude, longitude: row.longitude, borough: row.borough }
    add(`${row.low}${(row.suffix ?? "").toLowerCase()}`, point)
    if (row.high && row.high > row.low && row.high - row.low <= 200) {
      for (let number = row.low + 2; number <= row.high; number += 2) add(String(number), { ...point, range: true })
    }
  }
  return streets
}

/** The number and street an address may mean, the likeliest first: "Liberty Market, 171 E Liberty St Unit 121". */
export function readAddress(address, streets) {
  for (const part of address.split(",")) {
    const found = part.trim().match(/^#?(\d+)(?:-?([a-z])(?![a-z]))?(?:\s?[-–]\s?(\d+)([a-z](?![a-z]))?)?\s+(.+)$/i)
    if (!found) continue
    const [, first, firstLetter = "", second, secondLetter = "", rest] = found
    const words = rest.replace(/#/g, " #").split(/\s+/)
    // The longest run of words the city knows as a street, so "Unit 23D" is left behind.
    for (let count = Math.min(words.length, 6); count > 0; count -= 1) {
      const street = streetKey(words.slice(0, count).join(" "))
      if (!streets.has(street)) continue
      const range = second && Number(second) > Number(first) && Number(second) - Number(first) <= 60
      const numbers = second && !range ? [[second, secondLetter]] : [[first, firstLetter], ...(second ? [[second, secondLetter]] : [])]
      return { street, numbers: [...new Set(numbers.flatMap(([number, letter]) => [`${number}${letter.toLowerCase()}`, number]))] }
    }
  }
  return null
}

/** The first three letters of a Toronto postcode, an area a few kilometres across. */
export const postcodeArea = (address) => address.match(/\b(M\d[A-Z])\s?\d[A-Z]\d\b/i)?.[1].toUpperCase() ?? null

/** Points of the same address close together are one place. Two far apart are the same street name in two old boroughs. */
function places(points) {
  const exact = points.filter((point) => !point.range)
  const groups = []
  for (const point of exact.length ? exact : points) {
    const near = groups.find((group) => metresApart(group, point) < 400)
    if (!near) groups.push(point)
  }
  return groups
}

const middle = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)]
/** How far from the middle of its postcode area an address may be. */
const AREA_METRES = 5_000

/**
 * A pin for each address, or the reason it has none. The postcode areas are
 * learned from the addresses with one possible place, then settle the ones with
 * two, and refuse a place in the wrong part of the city.
 */
export function matchAddresses(addresses, streets) {
  const read = addresses.map((address) => {
    const parsed = readAddress(address, streets)
    if (!parsed) return { reason: "street not in the city's list" }
    for (const number of parsed.numbers) {
      const points = streets.get(parsed.street).get(number)
      if (points) return { found: places(points) }
    }
    return { reason: "number not on that street in the city's list" }
  })
  const areas = new Map()
  read.forEach(({ found }, index) => {
    const area = postcodeArea(addresses[index])
    if (area && found?.length === 1) areas.set(area, [...(areas.get(area) ?? []), found[0]])
  })
  const centres = new Map(
    [...areas].map(([area, points]) => [area, { latitude: middle(points.map((p) => p.latitude)), longitude: middle(points.map((p) => p.longitude)) }])
  )
  return read.map(({ found, reason }, index) => {
    if (!found) return { pin: null, reason }
    const area = postcodeArea(addresses[index])
    const centre = area ? centres.get(area) : null
    if (!centre) return found.length === 1 && !area ? { pin: null, reason: "no Toronto postcode to check it by" } : { pin: null, reason: "postcode area not known" }
    const near = found.filter((point) => metresApart(point, centre) <= AREA_METRES)
    if (near.length === 1) return { pin: { latitude: near[0].latitude, longitude: near[0].longitude } }
    return { pin: null, reason: near.length ? "two places in the city have this address" : "the place found is not in its postcode area" }
  })
}
