/**
 * Makes `src/lib/travel/world-shapes.json`, the World map widget's countries
 * (Travel features 8, part 3). It ran once; run it again only to change the
 * map. Everything it reads stays out of the app's packages, so install that in
 * an empty folder of its own and name the folder:
 *
 *   npm install --ignore-scripts world-atlas@2.0.2 topojson-client@3 d3-geo@3 i18n-iso-countries@7
 *   node scripts/world-shapes.mjs <that folder>
 *
 * Outlines are world-atlas's smallest file (Natural Earth, public domain;
 * world-atlas, ISC). The places it leaves out for their size are dots, placed
 * from its larger file, which gives countries by number: i18n-iso-countries
 * turns those into two letters.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const folder = process.argv[2]
if (!folder) throw new Error("Name the folder the packages were installed in.")
const require = createRequire(path.join(path.resolve(folder), "package.json"))
const load = (name) => import(pathToFileURL(require.resolve(name)).href)
const { feature } = await load("topojson-client")
const { geoArea, geoCentroid, geoNaturalEarth1, geoPath } = await load("d3-geo")
const read = (name) => JSON.parse(readFileSync(require.resolve(name), "utf8"))

const WIDTH = 1000
const codes = new Map(read("i18n-iso-countries/codes.json").map(([two, , number]) => [number, two]))
/** Kosovo has no number in the file, only its name. Northern Cyprus and Somaliland have neither, and stay plain. */
const codeOf = (shape) => codes.get(shape.id) ?? (shape.properties.name === "Kosovo" ? "XK" : null)

/** Places Natural Earth draws as part of another country, or not at all: longitude, then latitude. */
const BY_HAND = {
  BQ: [-68.3, 12.2], CC: [96.8, -12.2], CX: [105.6, -10.5], GI: [-5.35, 36.1], GP: [-61.5, 16.2],
  MQ: [-61.0, 14.6], RE: [55.5, -21.1], SJ: [16, 78], TK: [-171.8, -9.2], TV: [179.2, -8.5], YT: [45.2, -12.8],
}

function shapesIn(name) {
  const world = read(`world-atlas/${name}.json`)
  return feature(world, world.objects.countries).features
}

const outlines = shapesIn("countries-110m").flatMap((shape) => {
  if (codeOf(shape) !== "FR") return [shape]
  // French Guiana is drawn with France, and somebody in Paris hasn't been there.
  const guiana = (part) => geoCentroid({ type: "Polygon", coordinates: part })[0] < -50
  const parts = shape.geometry.coordinates
  const only = (keep) => ({ type: "MultiPolygon", coordinates: parts.filter(keep) })
  return [
    { ...shape, geometry: only((part) => !guiana(part)) },
    { ...shape, id: "254", geometry: only(guiana) },
  ]
})
const projection = geoNaturalEarth1().fitWidth(WIDTH, { type: "Sphere" })
// Cut to the land, since the round of the globe around it is empty.
const [[left, top], [right, bottom]] = geoPath(projection).bounds({ type: "FeatureCollection", features: outlines })
projection.fitWidth((WIDTH * WIDTH) / (right - left), { type: "Sphere" })
const at = projection.translate()
const [[x0, y0]] = geoPath(projection).bounds({ type: "FeatureCollection", features: outlines })
projection.translate([at[0] - x0, at[1] - y0])
const draw = geoPath(projection).digits(0)

const shapes = {}
const plain = []
for (const shape of outlines) {
  const code = codeOf(shape)
  const line = draw(shape)
  if (code) shapes[code] = line
  else plain.push(line)
}

// A number used twice is a country and a rock of it; the bigger one is the country.
const small = new Map()
for (const shape of shapesIn("countries-50m")) {
  const code = codeOf(shape)
  if (!code || shapes[code]) continue
  const area = geoArea(shape)
  if (!small.has(code) || small.get(code).area < area) small.set(code, { area, point: geoCentroid(shape) })
}
const dots = Object.fromEntries(
  [...[...small].map(([code, { point }]) => [code, point]), ...Object.entries(BY_HAND)]
    .map(([code, point]) => [code, projection(point).map(Math.round)])
    .sort(([a], [b]) => a.localeCompare(b))
)

const height = Math.ceil(((bottom - top) * WIDTH) / (right - left))
const out = fileURLToPath(new URL("../src/lib/travel/world-shapes.json", import.meta.url))
writeFileSync(out, JSON.stringify({ width: WIDTH, height, shapes, plain, dots }) + "\n")
console.log(`${Object.keys(shapes).length} outlines, ${plain.length} plain, ${Object.keys(dots).length} dots, ${WIDTH} by ${height}`)
