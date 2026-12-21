/**
 * Fills the map pin of every listing that has a street address and no pin,
 * from the City of Toronto's free list of addresses. Nothing is sent anywhere.
 *
 * Safe to run twice: a listing with a pin, or whose address was already looked
 * up, is never touched. `workspace/docs/listings-dashboard.md` has the rule.
 */
import { createReadStream } from "node:fs"
import { writeFile } from "node:fs/promises"
import path from "node:path"
import { createInterface } from "node:readline"
import { fileURLToPath } from "node:url"

import pg from "pg"

import { buildIndex, matchAddresses } from "./match.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const ADDRESS = "left(btrim(coalesce(contact_links->>'address', '')), 300)"

await main()

async function main() {
  try {
    process.loadEnvFile(path.join(root, ".env.local"))
  } catch (error) {
    if (error?.code !== "ENOENT") throw error
  }
  const options = parseArguments(process.argv.slice(2))
  if (!process.env.CUSTOM_SHELL_DATABASE_URL) throw new Error("Set CUSTOM_SHELL_DATABASE_URL to the Directory database address.")

  const streets = buildIndex(await readCityList(options.list))
  const client = new pg.Client({ connectionString: process.env.CUSTOM_SHELL_DATABASE_URL })
  await client.connect()
  try {
    const { rows: sites } = await client.query("SELECT id FROM workspaces WHERE subdomain = $1 LIMIT 1", [options.site])
    if (!sites[0]) throw new Error(`The site ${options.site} does not exist.`)
    // Every listing is matched, the pinned ones too: the postcode areas are
    // learned from all of them. Learned from the few left over, a second run
    // once passed six places the first had refused.
    const { rows: all } = await client.query(
      `SELECT id, title, ${ADDRESS} AS address, latitude IS NULL AND located_for IS NULL AS empty FROM directory_listings
        WHERE workspace_id = $1 ORDER BY title, id`,
      [sites[0].id]
    )
    const allMatches = matchAddresses(all.map((listing) => listing.address), streets)
    const listings = all.filter((listing) => listing.empty)
    const matches = allMatches.filter((_, index) => all[index].empty)
    const pinned = listings.flatMap((listing, index) => (matches[index].pin ? [{ id: listing.id, title: listing.title, address: listing.address, ...matches[index].pin }] : []))
    const left = listings.flatMap((listing, index) =>
      matches[index].pin ? [] : [{ id: listing.id, title: listing.title, address: listing.address, reason: listing.address ? matches[index].reason : "no address" }]
    )
    let written = 0
    if (!options.dryRun) {
      // One statement, so it is all of them or none. "Updated" stays as it was: nobody edited these.
      const result = await client.query(
        `UPDATE directory_listings AS listing
            SET latitude = pin.latitude, longitude = pin.longitude, located_for = pin.address
           FROM unnest($2::text[], $3::numeric[], $4::numeric[], $5::text[]) AS pin(id, latitude, longitude, address)
          WHERE listing.id = pin.id AND listing.workspace_id = $1 AND listing.latitude IS NULL AND listing.located_for IS NULL
            AND ${ADDRESS.replace("contact_links", "listing.contact_links")} = pin.address`,
        [
          sites[0].id,
          pinned.map((row) => row.id),
          pinned.map((row) => row.latitude.toFixed(6)),
          pinned.map((row) => row.longitude.toFixed(6)),
          pinned.map((row) => row.address),
        ]
      )
      written = result.rowCount
    }
    const reasons = {}
    for (const { reason } of left) reasons[reason] = (reasons[reason] ?? 0) + 1
    if (options.output) await writeFile(options.output, JSON.stringify({ pinned, left }, null, 2))
    console.log(JSON.stringify({ dryRun: options.dryRun, withoutAPin: listings.length, matched: pinned.length, written, left: left.length, reasons }, null, 2))
  } finally {
    await client.end()
  }
}

async function readCityList(filename) {
  const lines = createInterface({ input: createReadStream(filename), crlfDelay: Infinity })
  const rows = []
  let columns = null
  for await (const line of lines) {
    const cells = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((cell) => cell[1]?.replaceAll('""', '"') ?? cell[2])
    if (!columns) {
      columns = Object.fromEntries(cells.map((name, index) => [name.replace(/^\uFEFF/, ""), index]))
      for (const name of ["LINEAR_NAME_FULL", "LO_NUM", "LO_NUM_SUF", "HI_NUM", "MUNICIPALITY_NAME", "geometry"]) {
        if (!(name in columns)) throw new Error(`The city's list has no ${name} column.`)
      }
      continue
    }
    const value = (name) => (cells[columns[name]] === "None" ? "" : (cells[columns[name]] ?? ""))
    const point = value("geometry").match(/\[\[(-?[\d.]+), (-?[\d.]+)\]\]/)
    if (!point || !value("LO_NUM")) continue
    rows.push({
      street: value("LINEAR_NAME_FULL"),
      low: Number(value("LO_NUM")),
      suffix: value("LO_NUM_SUF"),
      high: Number(value("HI_NUM")) || null,
      borough: value("MUNICIPALITY_NAME"),
      latitude: Number(point[2]),
      longitude: Number(point[1]),
    })
  }
  if (rows.length < 100_000) throw new Error(`Only ${rows.length} addresses were read, so this is not the whole list.`)
  return rows
}

function parseArguments(arguments_) {
  const result = { site: "", list: "", output: "", dryRun: false }
  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index]
    if (argument === "--dry-run") result.dryRun = true
    else if (["--site", "--list", "--output"].includes(argument)) {
      const value = arguments_[(index += 1)]
      if (!value || value.startsWith("--")) throw new Error(`${argument} needs a value.`)
      result[argument.slice(2)] = value
    } else if (argument !== "--") throw new Error(`Unknown option ${argument}.`)
  }
  if (!result.site || !result.list) throw new Error("Pass --site <site-subdomain> and --list <address-points-4326.csv>.")
  return result
}
