import assert from "node:assert/strict"
import { test } from "node:test"
import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { copyServerAssets } from "./web-server-assets.mjs"

async function app(dir, chunk) {
  const root = path.join(dir, "app")
  await mkdir(path.join(root, "src/server/assets/sounds"), { recursive: true })
  await mkdir(path.join(root, ".output/server/_ssr"), { recursive: true })
  await writeFile(path.join(root, "src/server/assets/font.txt"), "the font")
  await writeFile(path.join(root, "src/server/assets/sounds/ping.txt"), "the sound")
  await writeFile(path.join(root, ".output/server/_ssr/render.mjs"), chunk)
  return root
}

test("a built chunk finds the server's assets where it looks for them", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "web-server-assets-"))
  try {
    const root = await app(
      dir,
      [
        'import { readFileSync } from "node:fs"',
        'import path from "node:path"',
        'import { fileURLToPath } from "node:url"',
        // A folder, the way the font and sound files are named, and a single file.
        'const folder = fileURLToPath(new URL("../assets", import.meta.url))',
        "console.log(readFileSync(path.join(folder, 'font.txt'), 'utf8'))",
        "console.log(readFileSync(fileURLToPath(new URL('../assets/sounds/ping.txt', import.meta.url)), 'utf8'))",
      ].join("\n")
    )
    assert.deepEqual(await copyServerAssets(root), [".output/server/assets", ".output/server/assets/sounds/ping.txt"])

    // The source thrown away, as in the image, which ships .output alone.
    await rm(path.join(root, "src"), { recursive: true })
    const result = spawnSync(process.execPath, [path.join(root, ".output/server/_ssr/render.mjs")], { encoding: "utf8" })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, "the font\nthe sound\n")
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("an asset that is not there fails the build", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "web-server-assets-"))
  try {
    const root = await app(dir, 'export const gone = new URL("../assets/gone.ttf", import.meta.url)')
    await assert.rejects(copyServerAssets(root), /points at \.\.\/assets\/gone\.ttf, which is not in src\/server\/assets/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("a library's own file addresses are left alone", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "web-server-assets-"))
  try {
    const root = await app(dir, 'export const wasm = new URL("./engine.wasm", import.meta.url)')
    assert.deepEqual(await copyServerAssets(root), [])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
