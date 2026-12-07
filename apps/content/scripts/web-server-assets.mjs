import { cp, readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

// The website's server code finds the files it draws with, the fonts for a
// thumbnail's or a carousel's words, with `new URL("../assets", import.meta.url)`.
// Vite folds that code into chunks under `.output/server`, so `import.meta.url`
// is now the chunk's own address and the files are not beside it: on live every
// thumbnail with words failed to download, "The font this server renders words
// with is missing" (7 Dec 2026).
//
// Run after `vite build`, this copies `src/server/assets`, or the part of it
// named, to where each chunk now looks, the same as the worker's build does for
// its bundle (worker-file-urls.mjs). `.output` is all the Dockerfile ships, so
// the copy has to live inside it. A file that is not there fails the build.

const FILE_URL = /new URL\(\s*(["'])(\.{1,2}\/[^"']*)\1\s*,\s*import\.meta\.url\s*\)/g

async function serverChunks(dir) {
  const found = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...(await serverChunks(full)))
    else if (entry.name.endsWith(".mjs")) found.push(full)
  }
  return found
}

/** Copies the server's assets beside the built chunks that point at them, and says what it copied. */
export async function copyServerAssets(app) {
  const assets = path.join(app, "src/server/assets")
  const copied = []
  for (const chunk of await serverChunks(path.join(app, ".output/server"))) {
    const source = await readFile(chunk, "utf8")
    if (!source.includes("import.meta.url")) continue
    for (const [, , relative] of source.matchAll(FILE_URL)) {
      // Only the app's own assets folder: a library's file addresses are its own business.
      const inAssets = /^(?:\.{1,2}\/)+assets(?:\/(.*))?$/.exec(relative)
      if (!inAssets) continue
      const from = path.join(assets, inAssets[1] ?? "")
      const to = path.resolve(path.dirname(chunk), relative)
      await stat(from).catch(() => {
        throw new Error(`${path.relative(app, chunk)} points at ${relative}, which is not in src/server/assets.`)
      })
      await cp(from, to, { recursive: true })
      copied.push(path.relative(app, to))
    }
  }
  return [...new Set(copied)]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
  const copied = await copyServerAssets(app)
  console.log(`Server assets copied beside the build: ${copied.join(", ") || "none needed"}`)
}
