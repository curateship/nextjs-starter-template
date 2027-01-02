#!/usr/bin/env node
// Which apps are behind the shell, file by file.
//
//   node scripts/apps-behind-shell.mjs              a line per app
//   node scripts/apps-behind-shell.mjs travel       one app, with every file named
//   node scripts/apps-behind-shell.mjs --files      every app, with every file named
//
// Every app is a copy of apps/shell. For each file the shell has, the app's copy is one of:
//   same     the app has the shell's file as it is now
//   behind   the app has an older version of the shell's file: a shell merge would replace it
//   missing  the app does not have the file: a shell merge would add it
//   forked   the app's copy was never the shell's: somebody edited a shell file inside the app
//
// "Behind" is told from "forked" by git: a copy that equals any version the shell's file ever
// had is only old. It reads committed history plus the files as they are on disk, so it is right
// in the middle of a merge too. It changes nothing. It exits 1 when any app is behind, missing
// a file or forked, so it can hold a merge to "no app behind".

import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const git = (args, input) =>
  execFileSync("git", args, { cwd: root, input, encoding: "utf8", maxBuffer: 1024 * 1024 * 512 })

/** The apps a shell merge goes into: the list in the root CLAUDE.md. */
const APPS = ["trade", "directory", "project", "pomodoro", "date", "course", "note", "fitness", "task", "travel", "content"]

/**
 * Shell paths that are each app's own by design, so a difference there says nothing: the app's
 * options, its docs and tasks, its name and packages, its generated route tree, its migrations
 * and the look the Personal IDE writes for it.
 */
const OWN_BY_DESIGN = [
  /^src\/app\//,
  /^workspace\//,
  /^drizzle\//,
  /^public\//,
  /^(CLAUDE|AGENTS|README)\.md$/,
  // An app ignores its own .env files and the database the Personal IDE writes for it.
  /^\.gitignore$/,
  /^package\.json$/,
  /^\.env/,
  /^src\/routeTree\.gen\.ts$/,
  /^src\/lib\/layout\/scaffold-styling\.ts$/,
  /^src\/lib\/db\/scaffold-database\.ts$/,
]

const wanted = process.argv.slice(2).filter((arg) => !arg.startsWith("--"))
const listFiles = process.argv.includes("--files") || wanted.length > 0
const unknown = wanted.filter((app) => !APPS.includes(app))
if (unknown.length) {
  console.error(`Not an app a shell merge goes into: ${unknown.join(", ")}. The apps are ${APPS.join(", ")}.`)
  process.exit(2)
}

// The shell's files as they are on disk: tracked ones, and new ones not yet committed.
const shellFiles = git(["ls-files", "--cached", "--others", "--exclude-standard", "--", "apps/shell"])
  .split("\n")
  .filter(Boolean)
  .map((path) => path.slice("apps/shell/".length))
  .filter((path) => existsSync(join(root, "apps/shell", path)) && !OWN_BY_DESIGN.some((own) => own.test(path)))

// Every version each shell file ever had, from one walk of the history.
const versions = new Map()
for (const line of git(["log", "--raw", "--no-abbrev", "--no-renames", "--format=", "--", "apps/shell"]).split("\n")) {
  const found = line.match(/^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) \w\t(.+)$/)
  if (!found) continue
  const path = found[2].slice("apps/shell/".length)
  if (!versions.has(path)) versions.set(path, new Set())
  versions.get(path).add(found[1])
}

/** Git's name for each file's contents, many files in one call. */
function hashes(paths) {
  if (!paths.length) return []
  return git(["hash-object", "--stdin-paths"], paths.join("\n")).split("\n").filter(Boolean)
}

const shellNow = hashes(shellFiles.map((path) => join("apps/shell", path)))

let anyBehind = false
for (const app of wanted.length ? wanted : APPS) {
  const has = shellFiles.map((path) => existsSync(join(root, "apps", app, path)))
  const appNow = hashes(shellFiles.filter((_, index) => has[index]).map((path) => join("apps", app, path)))
  const piles = { same: [], behind: [], missing: [], forked: [] }
  let next = 0
  shellFiles.forEach((path, index) => {
    if (!has[index]) return piles.missing.push(path)
    const hash = appNow[next++]
    if (hash === shellNow[index]) piles.same.push(path)
    else if (versions.get(path)?.has(hash)) piles.behind.push(path)
    else piles.forked.push(path)
  })
  if (piles.behind.length || piles.missing.length || piles.forked.length) anyBehind = true
  console.log(
    `${app.padEnd(10)} same ${String(piles.same.length).padStart(5)}   behind ${String(piles.behind.length).padStart(4)}   missing ${String(piles.missing.length).padStart(4)}   forked ${String(piles.forked.length).padStart(4)}`
  )
  if (listFiles) {
    for (const pile of ["behind", "missing", "forked"]) {
      for (const path of piles[pile]) console.log(`  ${pile.padEnd(8)} ${path}`)
    }
  }
}

// An app folder that is not on the list is either retired or not a copy of the shell.
if (!wanted.length) {
  const others = readdirSync(join(root, "apps")).filter(
    (name) => name !== "shell" && !APPS.includes(name) && statSync(join(root, "apps", name)).isDirectory()
  )
  if (others.length) console.log(`\nNot checked, because no shell merge goes into them: ${others.join(", ")}.`)
}

// Keeps the list above honest: an app the root CLAUDE.md names that is missing here is a bug in this file.
const claude = readFileSync(join(root, "CLAUDE.md"), "utf8")
const unnamed = APPS.filter((app) => !claude.includes(`apps/${app}`))
if (unnamed.length) console.log(`\nThe root CLAUDE.md no longer names: ${unnamed.join(", ")}. Check the list in this file.`)

process.exit(anyBehind ? 1 : 0)
