/**
 * Reads and saves one walking draft through Content's own address, with
 * Claude's key (apps/content/workspace/docs/claude-key.md). No database port.
 *
 *   node draft.mjs list ["part of a name"]
 *   node draft.mjs read <draft id> <folder>
 *   node draft.mjs save-timeline <folder>
 *   node draft.mjs save-description <folder>
 *   node draft.mjs rename <folder> "<the picked title>"
 *
 * `read` writes four files in the folder:
 *   draft.json       what the draft was when it was read. Never edit it: the
 *                    saves send its version, description and name, and Content
 *                    refuses one that Tyler has changed since.
 *   timeline.json    the timeline. Edit this, then save-timeline.
 *   description.txt  the YouTube description. Edit this, then save-description.
 *   lane.json        the footage track's clips, for frames.py.
 *
 * Tyler makes the key on Settings, App settings, Claude, and pastes it into
 * apps/content/.env.local.claude himself. Never ask for it, print it or write
 * it anywhere else. CONTENT_URL=http://localhost:3029 points at local Content,
 * whose key is its own.
 */
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const LIVE = "https://content.barelycompany.com"
const KEY_FILE = fileURLToPath(new URL("../../../../../apps/content/.env.local.claude", import.meta.url))

/** The numbers Content's own subtitle check starts on (Settings, Subtitles). */
const CHARS_PER_LINE = 42
const LINES_PER_SUBTITLE = 2
const CHARS_PER_SECOND = 20
const TITLE_UNDER = 80

const HOW = readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(4, 9).map((line) => line.slice(5)).join("\n")

function readKey() {
  let text
  try {
    text = readFileSync(KEY_FILE, "utf8")
  } catch {
    throw new Error("There is no key yet. Tyler makes one on Settings, App settings, Claude, and pastes it into apps/content/.env.local.claude.")
  }
  const key = text.match(/cck_[A-Za-z0-9_-]{43}/)?.[0]
  if (!key) throw new Error("apps/content/.env.local.claude has no key in it. Tyler pastes it there from Settings, App settings, Claude.")
  return key
}

/** The key goes over https, or to this computer. */
function siteAddress(raw) {
  const url = new URL(raw)
  const here = url.hostname === "localhost" || url.hostname === "127.0.0.1"
  if (url.protocol !== "https:" && !(url.protocol === "http:" && here)) throw new Error("CONTENT_URL has to be https, or http on localhost.")
  return url.origin
}

/** The track the walk is on: the one with the most video on it. */
export function footageClips(timeline) {
  const videoOn = (track) => track.clips.filter((clip) => clip.kind === "video").reduce((sum, clip) => sum + clip.durationMs, 0)
  const track = [...timeline.tracks].sort((a, b) => videoOn(b) - videoOn(a))[0]
  return track ? [...track.clips].sort((a, b) => a.startMs - b.startMs) : []
}

/** Footage end to end, and every subtitle readable. Throws on the first that isn't. */
export function checkTimeline(timeline) {
  const clips = footageClips(timeline)
  for (let i = 1; i < clips.length; i++) {
    const end = clips[i - 1].startMs + clips[i - 1].durationMs
    if (Math.abs(clips[i].startMs - end) > 1) throw new Error(`gap or overlap in the footage at ${Math.round(clips[i].startMs)}ms`)
  }
  for (const line of timeline.subtitles ?? []) {
    const rows = line.text.split("\n")
    const perSecond = [...line.text.replace(/\n/g, "")].length / ((line.endMs - line.startMs) / 1000)
    if (rows.length > LINES_PER_SUBTITLE || rows.some((row) => [...row].length > CHARS_PER_LINE) || perSecond > CHARS_PER_SECOND) {
      throw new Error(`this subtitle fails the check: ${line.text}`)
    }
  }
}

export function checkTitle(title) {
  if ([...title].length >= TITLE_UNDER || /[–—]| - /.test(title)) throw new Error(`the title is ${TITLE_UNDER} characters or more, or has a dash`)
}

export async function run(args, { fetchImpl = fetch, readTheKey = readKey, site = siteAddress(process.env.CONTENT_URL ?? LIVE), say = console.log } = {}) {
  const [command, ...rest] = args

  async function call(path, body) {
    const response = await fetchImpl(`${site}/api/connect/claude/drafts${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${readTheKey()}`, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    })
    const reply = await response.json().catch(() => null)
    if (response.ok && reply) return reply
    throw new Error(typeof reply?.error === "string" ? reply.error : `Content answered ${response.status}.`)
  }

  const file = (folder, name) => join(folder, name)
  const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2))
  /** What was read, and a way to note what a save left, so the next save starts from it. */
  function opened(folder) {
    if (!folder) throw new Error(HOW)
    const draft = JSON.parse(readFileSync(file(folder, "draft.json"), "utf8"))
    return { draft, now: (left) => writeJson(file(folder, "draft.json"), { ...draft, ...left }) }
  }

  if (command === "list") {
    const { drafts } = await call("")
    const wanted = (rest[0] ?? "").toLowerCase()
    for (const draft of drafts.filter((one) => `${one.project} ${one.name}`.toLowerCase().includes(wanted))) {
      say(`${draft.id}  ${draft.project} / ${draft.name}  ${draft.status}, version ${draft.version}, changed ${draft.updated_at}`)
    }
  } else if (command === "read" && rest[0] && rest[1]) {
    const [id, folder] = rest
    const { timeline, ...draft } = await call(`/${encodeURIComponent(id)}`)
    mkdirSync(folder, { recursive: true })
    writeJson(file(folder, "draft.json"), draft)
    writeJson(file(folder, "timeline.json"), timeline)
    writeJson(file(folder, "lane.json"), footageClips(timeline))
    writeFileSync(file(folder, "description.txt"), draft.description)
    say(`${draft.project} / ${draft.name}, version ${draft.version}, read into ${folder}`)
    if (draft.open_in_editor) say("It is open in the editor. Ask Tyler to close it before the first save.")
  } else if (command === "save-timeline") {
    const { draft, now } = opened(rest[0])
    const timeline = JSON.parse(readFileSync(file(rest[0], "timeline.json"), "utf8"))
    checkTimeline(timeline)
    const saved = await call(`/${encodeURIComponent(draft.id)}/timeline`, { version: draft.version, timeline })
    now(saved)
    say(`Saved. The draft is at version ${saved.version}.`)
  } else if (command === "save-description") {
    const { draft, now } = opened(rest[0])
    const description = readFileSync(file(rest[0], "description.txt"), "utf8")
    now(await call(`/${encodeURIComponent(draft.id)}/description`, { was: draft.description, description }))
    say("Saved the description.")
  } else if (command === "rename" && rest[1]) {
    const { draft, now } = opened(rest[0])
    checkTitle(rest[1])
    const saved = await call(`/${encodeURIComponent(draft.id)}/name`, { was: draft.name, name: rest[1] })
    now(saved)
    say(`Renamed from "${draft.name}" to "${saved.name}".`)
  } else {
    throw new Error(HOW)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  // Only the sentence is printed, never the request, which holds the key.
  await run(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
