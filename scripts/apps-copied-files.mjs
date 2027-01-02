#!/usr/bin/env node
// File names two apps both made, and how alike each pair is.
//
//   node scripts/apps-copied-files.mjs            every pair that is at least 40% alike
//   node scripts/apps-copied-files.mjs --all      every pair, however different
//   node scripts/apps-copied-files.mjs --min 70   only pairs at least this alike
//
// An app's own files are the ones under its src/ that the shell has no file for at the same
// path. When two apps each made a file with the same name, one was often copied from the
// other, and the piece belongs in the shell once (docs/shell/shell-and-apps.md). A shared name
// alone proves nothing, so each pair gets a number: of the lines that are not blank, not an
// import and not a comment, the share of the shorter file's lines that the other file also
// has. 100% is a copy; under 40% is most likely two different things with one name.
//
// It changes nothing. It exits 1 when a pair is at least 70% alike, 0 otherwise.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const APPS = ["trade", "directory", "project", "pomodoro", "date", "course", "note", "fitness", "task", "travel", "content"]
/** Names every app has by design, which say nothing about copying. */
const SKIP = /^(index|types|constants|utils|options|server-options|open-endpoints|schema|routeTree\.gen)\.(ts|tsx)$|\.(test|page)\.(ts|tsx)$/

const args = process.argv.slice(2)
const all = args.includes("--all")
const minAt = args.indexOf("--min")
const min = all ? 0 : minAt >= 0 ? Number(args[minAt + 1]) : 40
if (Number.isNaN(min)) {
  console.error("--min takes a number from 0 to 100.")
  process.exit(2)
}

const byName = new Map()
for (const app of APPS) {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", `apps/${app}/src`], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 64,
  })
    .split("\n")
    .filter((path) => /\.(ts|tsx)$/.test(path))
  for (const path of files) {
    const inShell = join(root, "apps/shell", path.slice(`apps/${app}/`.length))
    const name = basename(path)
    if (SKIP.test(name) || existsSync(inShell) || !existsSync(join(root, path))) continue
    if (!byName.has(name)) byName.set(name, [])
    byName.get(name).push({ app, path })
  }
}

/** The lines that say what a file does: no blanks, imports or comments. */
function lines(path) {
  return readFileSync(join(root, path), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 3 && !/^(import |\/\/|\/\*|\*|export \{|\}|\)|<\/)/.test(line))
}

const pairs = []
let names = 0
for (const [name, made] of byName) {
  const apps = new Set(made.map((file) => file.app))
  if (apps.size < 2) continue
  names += 1
  for (let first = 0; first < made.length; first += 1) {
    for (let second = first + 1; second < made.length; second += 1) {
      if (made[first].app === made[second].app) continue
      const one = lines(made[first].path)
      const two = lines(made[second].path)
      const shorter = one.length <= two.length ? one : two
      const other = new Set(one.length <= two.length ? two : one)
      if (!shorter.length) continue
      const alike = Math.round((shorter.filter((line) => other.has(line)).length / shorter.length) * 100)
      pairs.push({ name, alike, lines: shorter.length, one: made[first].path, two: made[second].path })
    }
  }
}

pairs.sort((a, b) => b.alike - a.alike || b.lines - a.lines)
const shown = pairs.filter((pair) => pair.alike >= min)
for (const pair of shown) {
  console.log(`${String(pair.alike).padStart(3)}%  ${String(pair.lines).padStart(4)} lines  ${pair.one}\n${" ".repeat(18)}${pair.two}`)
}
const copies = pairs.filter((pair) => pair.alike >= 70).length
console.log(
  `\n${names} file names were made by two apps or more, in ${pairs.length} pairs. ${copies} pairs are at least 70% alike, ${
    pairs.filter((pair) => pair.alike >= 40 && pair.alike < 70).length
  } are 40% to 69% alike, and ${pairs.filter((pair) => pair.alike < 40).length} are under 40%.`
)
process.exit(copies ? 1 : 0)
