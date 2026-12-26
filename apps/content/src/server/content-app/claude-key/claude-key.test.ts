import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import type { PGlite } from "@electric-sql/pglite"
import { desc, eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { CLAUDE_DESCRIPTION_CHANGED_MESSAGE, CLAUDE_DRAFT_OPEN_MESSAGE, CLAUDE_DRAFT_UNREADABLE_MESSAGE } from "@/lib/content-app/claude-key"
import { VIDEO_ARCHIVED_MESSAGE } from "@/lib/video/archived-videos"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { uuid } from "@/server/auth/security"
import {
  claudeDescriptionResponse,
  claudeDraftResponse,
  claudeDraftsResponse,
  claudeNameResponse,
  claudeTimelineResponse,
} from "@/server/content-app/claude-key/answer"
import { makeClaudeKey, readClaudeKeyStatus, switchOffClaudeKey } from "@/server/content-app/claude-key/key"
import { contentClaudeKeys } from "@/server/content-app/schema"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia, customShellRateLimits, customShellUsers, type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { createVideo, writeVideoTimeline } from "@/server/video/project-videos"
import { createOwnedProject } from "@/server/video/projects"
import { videoEditorWindows, videoMediaProxies, videoProjectVersions, videoProjectVideos } from "@/server/video/schema"

/**
 * Claude's key (`workspace/docs/claude-key.md`): who it lets in, what each
 * address answers, every refusal, and the walking-tour skill's own script run
 * against these addresses on a real test database.
 */

vi.mock("@/server/media/storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getPublicMediaUrl: async (path: string) => `https://files.test/${path}`,
}))

let client: PGlite
let db: CustomShellDb
let user: CustomShellUser
let key: string
let draft: { id: string; projectId: string; version: number }

type TimelineClip = ProjectTimeline["tracks"][number]["clips"][number]

const SITE = "https://content.test"
const MINUTE = 60_000

beforeAll(async () => {
  ;({ client, db } = await createTestDatabase())
})
afterAll(() => client.close())

const clip = (id: string, startMs: number, more: Partial<TimelineClip> = {}): TimelineClip => ({
  id,
  kind: "video",
  name: `${id}.mp4`,
  startMs,
  durationMs: 10_000,
  trimStartMs: 0,
  ...more,
})

const walk = (clips: TimelineClip[], more: Partial<ProjectTimeline> = {}): ProjectTimeline => ({
  aspect: "16:9",
  tracks: [
    { id: "top", muted: false, clips: [] },
    { id: "footage", muted: false, clips },
  ],
  ...more,
})

async function addFile(owner: CustomShellUser, name: string) {
  const id = uuid()
  const at = new Date()
  await db.insert(customShellMedia).values({
    id,
    workspaceId: (await insertWorkspace(db)).id,
    userId: owner.id,
    filename: name,
    originalName: name,
    mimeType: "video/mp4",
    fileType: "video",
    storagePath: `${id}/${name}`,
    fileSize: 10,
    createdAt: at,
    updatedAt: at,
  })
  return id
}

// A new admin each time, so one test's drafts, key and limit are its own.
beforeEach(async () => {
  user = await insertUser(db, { role: "admin" })
  key = await makeClaudeKey(user.id, db)
  const made = await createOwnedProject(user.id, "Walks", db)
  const fileId = await addFile(user, "walk.mp4")
  const saved = await writeVideoTimeline(user.id, made.video, walk([clip("a", 0, { mediaId: fileId })]), 1, db)
  draft = { id: made.video, projectId: made.project.id, version: saved.version }
})

function ask(path: string, body?: unknown, withKey: string | null = key, headers: Record<string, string> = {}) {
  return new Request(`${SITE}/api/connect/claude/drafts${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(withKey ? { authorization: `Bearer ${withKey}` } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

const read = async (response: Promise<Response>) => {
  const answered = await response
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each address answers its own shape, checked by the test that asks
  return { status: answered.status, body: (await answered.json()) as Record<string, any> }
}
const list = (withKey: string | null = key, headers?: Record<string, string>) =>
  read(claudeDraftsResponse(ask("", undefined, withKey, headers), db))
const open = (id = draft.id) => read(claudeDraftResponse(ask(`/${id}`), id, db))
const saveTimeline = (timeline: unknown, version = draft.version, id = draft.id) =>
  read(claudeTimelineResponse(ask(`/${id}/timeline`, { version, timeline }), id, db))
const saveDescription = (was: string, description: string, id = draft.id) =>
  read(claudeDescriptionResponse(ask(`/${id}/description`, { was, description }), id, db))
const rename = (was: string, name: string, id = draft.id) =>
  read(claudeNameResponse(ask(`/${id}/name`, { was, name }), id, db))
const row = async (id = draft.id) => (await db.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, id)))[0]
const stored = async () => (await row()).timeline as ProjectTimeline
const versions = (id = draft.id) =>
  db.select().from(videoProjectVersions).where(eq(videoProjectVersions.videoId, id)).orderBy(desc(videoProjectVersions.createdAt))

/** Every save is refused with the same status and words, and the draft is as it was. */
async function refusesEverySave(status: number, message: string) {
  const before = await row()
  const answers = await Promise.all([
    saveTimeline(walk([]), before.version),
    saveDescription(before.description ?? "", "New words"),
    rename(before.name, "New name"),
  ])
  for (const answer of answers) expect(answer).toEqual({ status, body: { error: message } })
  expect(await row()).toEqual(before)
}

describe("who the key lets in", () => {
  it("answers 401 with no key, a wrong one, a guest's sign-in, an old key and a switched-off one", async () => {
    expect((await list()).status).toBe(200)
    expect((await list(null)).status).toBe(401)
    expect((await list(`cck_${"a".repeat(43)}`)).status).toBe(401)
    expect((await list("vv_not-this-kind")).status).toBe(401)
    expect((await list(null, { cookie: "video_project_guest=anything; session=anything" })).status).toBe(401)

    const next = await makeClaudeKey(user.id, db)
    expect((await list(key)).status).toBe(401)
    expect((await list(next)).status).toBe(200)
    await switchOffClaudeKey(user.id, db)
    expect((await list(next)).status).toBe(401)
    expect(await readClaudeKeyStatus(user.id, db)).toBeNull()
  })

  it("refuses an admin made inactive, and one who is no longer an admin", async () => {
    await db.update(customShellUsers).set({ status: "suspended" }).where(eq(customShellUsers.id, user.id))
    expect((await list()).status).toBe(401)
    await db.update(customShellUsers).set({ status: "active", role: "member" }).where(eq(customShellUsers.id, user.id))
    expect((await list()).status).toBe(401)
  })

  it("keeps only the key's hash, and says when it was last used", async () => {
    const [kept] = await db.select().from(contentClaudeKeys).where(eq(contentClaudeKeys.userId, user.id))
    expect(key).toMatch(/^cck_[A-Za-z0-9_-]{43}$/)
    expect(JSON.stringify(kept)).not.toContain(key)
    expect(JSON.stringify(kept)).not.toContain(key.slice(4))
    expect(await readClaudeKeyStatus(user.id, db)).toMatchObject({ last_used_at: null })
    await list()
    expect((await readClaudeKeyStatus(user.id, db))?.last_used_at).not.toBeNull()
  })

  it("stops at 120 calls a minute and says how long to wait", async () => {
    await list()
    const limit = eq(customShellRateLimits.key, `content-claude:${user.id}`)
    await db.update(customShellRateLimits).set({ attempts: 119 }).where(limit)
    expect((await list()).status).toBe(200)
    const response = await claudeDraftsResponse(ask(""), db)
    const wait = Number(response.headers.get("retry-after"))
    expect(response.status).toBe(429)
    expect(wait).toBeGreaterThan(0)
    expect(wait).toBeLessThanOrEqual(60)
    expect(await response.json()).toEqual({ error: `That is more than 120 calls in a minute. Wait ${wait} seconds, then try again.` })
  })
})

describe("what it reads", () => {
  it("lists this admin's drafts, never another admin's, an Archived one or one in the Bin", async () => {
    const other = await insertUser(db, { role: "admin" })
    await createOwnedProject(other.id, "Theirs", db)
    const archived = await createVideo(user.id, draft.projectId, { name: "Archived" }, db)
    const binned = await createVideo(user.id, draft.projectId, { name: "Binned" }, db)
    await db.update(videoProjectVideos).set({ markedArchivedAt: new Date() }).where(eq(videoProjectVideos.id, archived.id))
    await db.update(videoProjectVideos).set({ deletedAt: new Date() }).where(eq(videoProjectVideos.id, binned.id))

    const { drafts } = (await list()).body
    expect(drafts).toEqual([
      {
        id: draft.id,
        project_id: draft.projectId,
        project: "Walks",
        name: (await row()).name,
        status: "draft",
        version: draft.version,
        updated_at: expect.any(String),
      },
    ])
  })

  it("opens one draft with its files' 720p copies, and says nothing else about it", async () => {
    const [held] = (await stored()).tracks[1].clips
    await db.insert(videoMediaProxies).values({
      mediaId: held.mediaId!,
      status: "ready",
      profile: "h264-720p",
      storagePath: "small/walk-720.mp4",
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const older = await createVideo(user.id, draft.projectId, { name: "What is Toronto like at night?" }, db)
    const newer = await createVideo(user.id, draft.projectId, { name: "Toronto after dark" }, db)
    await db.update(videoProjectVideos).set({ createdAt: new Date(Date.now() + MINUTE) }).where(eq(videoProjectVideos.id, newer.id))
    await db.update(videoProjectVideos).set({ markedArchivedAt: new Date() }).where(eq(videoProjectVideos.id, older.id))
    await db.update(videoProjectVideos).set({ description: "Words" }).where(eq(videoProjectVideos.id, draft.id))

    const { status, body } = await open()
    expect(status).toBe(200)
    expect(Object.keys(body).sort()).toEqual(
      ["description", "id", "name", "open_in_editor", "other_videos", "project", "project_id", "timeline", "version"]
    )
    expect(body).toMatchObject({ description: "Words", version: draft.version, open_in_editor: false, project: "Walks" })
    expect(body.timeline.tracks[1].clips[0].url).toBe("https://files.test/small/walk-720.mp4")
    expect(body.other_videos).toEqual([
      { name: "Toronto after dark", finished: false },
      { name: "What is Toronto like at night?", finished: true },
    ])
  })

  it("answers not found for another admin's draft, for reading and for every save", async () => {
    const other = await insertUser(db, { role: "admin" })
    const theirs = (await createOwnedProject(other.id, "Theirs", db)).video
    const notFound = { status: 404, body: { error: VIDEO_NOT_FOUND_MESSAGE } }
    expect(await open(theirs)).toEqual(notFound)
    expect(await saveTimeline(walk([]), 1, theirs)).toEqual(notFound)
    expect(await saveDescription("", "Mine", theirs)).toEqual(notFound)
    expect(await rename((await row(theirs)).name, "Mine", theirs)).toEqual(notFound)
  })
})

describe("saving", () => {
  it("saves the timeline, keeps what it replaced in History, and says Claude did it", async () => {
    const before = await stored()
    const [held] = before.tracks[1].clips
    const next = walk([{ ...held, durationMs: 4_000 }])
    expect(await saveTimeline(next)).toEqual({ status: 200, body: { version: draft.version + 1 } })

    expect((await stored()).tracks[1].clips[0].durationMs).toBe(4_000)
    expect((await row()).lastEditedBy).toBe("Claude")
    // Seconds after the last save, when History's own hour and break keep nothing.
    const [kept, ...rest] = await versions()
    expect(rest).toEqual([])
    expect(kept).toMatchObject({ reason: "claude", clipCount: 1, durationMs: 10_000, editedBy: null })

    // A second save keeps the first of Claude's own, named as Claude's.
    await saveTimeline(walk([{ ...held, durationMs: 3_000 }]), draft.version + 1)
    expect((await versions())[0]).toMatchObject({ reason: "claude", durationMs: 4_000, editedBy: "Claude" })
  })

  it("keeps the end screen backdrop and the ad break minutes it read", async () => {
    const kept = { endScreenBackdrop: { video: "Watch next", subscribe: "" }, adBreakMinutes: 12 }
    const saved = await writeVideoTimeline(user.id, draft.id, { ...(await stored()), ...kept }, draft.version, db)
    const { timeline } = (await open()).body
    timeline.tracks[1].clips[0].durationMs = 4_000
    expect((await saveTimeline(timeline, saved.version)).status).toBe(200)
    expect(await stored()).toMatchObject(kept)
    expect((await stored()).tracks[1].clips[0].durationMs).toBe(4_000)
  })

  it("refuses a timeline built on an older version, and says which one it is at", async () => {
    const [held] = (await stored()).tracks[1].clips
    await writeVideoTimeline(user.id, draft.id, walk([{ ...held, durationMs: 9_000 }]), draft.version, db)
    expect(await saveTimeline(walk([]))).toEqual({
      status: 409,
      body: { error: `The draft moved on to version ${draft.version + 1}. Read it again.` },
    })
    expect((await stored()).tracks[1].clips[0].durationMs).toBe(9_000)
  })

  it("saves the description and the name once they still read as they were read", async () => {
    const name = (await row()).name
    expect(await saveDescription("", "First\r\nsecond")).toEqual({ status: 200, body: { description: "First\nsecond" } })
    expect(await saveDescription("", "Over his words")).toEqual({ status: 409, body: { error: CLAUDE_DESCRIPTION_CHANGED_MESSAGE } })
    expect(await rename(name, "Toronto after dark")).toEqual({ status: 200, body: { name: "Toronto after dark" } })
    expect(await rename(name, "Again")).toEqual({
      status: 409,
      body: { error: 'The name is now "Toronto after dark". Read it again.' },
    })
    const after = await row()
    expect(after).toMatchObject({ description: "First\nsecond", name: "Toronto after dark", version: draft.version })
  })

  it("refuses words longer than Content keeps, in place of cutting them", async () => {
    expect((await saveDescription("", "a".repeat(20_001))).status).toBe(400)
    expect((await rename((await row()).name, "a".repeat(201))).status).toBe(400)
    expect((await row()).description).toBeNull()
  })

  it("waits while a window is editing it, and not for one reading it or one gone 91 seconds", async () => {
    const at = (secondsAgo: number) => new Date(Date.now() - secondsAgo * 1000)
    await db.insert(videoEditorWindows).values({
      projectId: draft.projectId,
      videoId: draft.id,
      windowId: "window",
      mode: "edit",
      openedAt: at(300),
      seenAt: at(80),
    })
    expect((await open()).body.open_in_editor).toBe(true)
    await refusesEverySave(409, CLAUDE_DRAFT_OPEN_MESSAGE)

    await db.update(videoEditorWindows).set({ seenAt: at(91) }).where(eq(videoEditorWindows.videoId, draft.id))
    expect((await open()).body.open_in_editor).toBe(false)
    expect((await saveDescription("", "One")).status).toBe(200)
    await db.update(videoEditorWindows).set({ seenAt: at(1), mode: "view" }).where(eq(videoEditorWindows.videoId, draft.id))
    expect((await saveDescription("One", "Two")).status).toBe(200)
  })

  it("refuses an Archived video, and one in the Bin", async () => {
    await db.update(videoProjectVideos).set({ markedArchivedAt: new Date() }).where(eq(videoProjectVideos.id, draft.id))
    await refusesEverySave(409, VIDEO_ARCHIVED_MESSAGE)
    expect((await open()).status).toBe(409)
    await db.update(videoProjectVideos).set({ markedArchivedAt: null, deletedAt: new Date() }).where(eq(videoProjectVideos.id, draft.id))
    await refusesEverySave(404, VIDEO_NOT_FOUND_MESSAGE)
    expect((await open()).status).toBe(404)
  })

  it("refuses a file that isn't this admin's, and leaves one the draft already lost", async () => {
    const other = await insertUser(db, { role: "admin" })
    const theirs = await addFile(other, "theirs.mp4")
    const mine = await addFile(user, "mine.mp4")
    const [held] = (await stored()).tracks[1].clips
    const refusal = (name: string) => ({
      status: 403,
      body: { error: `The file on "${name}" is not in this library, so nothing was saved.` },
    })
    expect(await saveTimeline(walk([held, clip("b", 10_000, { mediaId: theirs })]))).toEqual(refusal("b.mp4"))
    expect(await saveTimeline(walk([held, clip("c", 10_000, { url: "https://elsewhere.test/x.mp4" })]))).toEqual(refusal("c.mp4"))
    const sticker = clip("d", 0, { kind: "shape", shape: "comment", pictureUrl: "https://elsewhere.test/face.png" })
    expect(await saveTimeline(walk([held, sticker]))).toEqual(refusal("d.mp4"))
    expect(await versions()).toEqual([])

    expect((await saveTimeline(walk([held, clip("b", 10_000, { mediaId: mine })]))).status).toBe(200)
    await db.delete(customShellMedia).where(eq(customShellMedia.id, mine))
    const [first, gone] = (await stored()).tracks[1].clips
    expect((await saveTimeline(walk([first, { ...gone, durationMs: 5_000 }]), draft.version + 1)).status).toBe(200)
  })

  it("never saves over a draft it can't read", async () => {
    await db.update(videoProjectVideos).set({ timeline: { tracks: "broken" } as never }).where(eq(videoProjectVideos.id, draft.id))
    const unreadable = { status: 409, body: { error: CLAUDE_DRAFT_UNREADABLE_MESSAGE } }
    expect(await open()).toEqual(unreadable)
    expect(await saveTimeline(walk([]))).toEqual(unreadable)
    expect((await row()).timeline).toEqual({ tracks: "broken" })
  })

  it("saves nothing when History can't keep what it replaces", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {})
    await db.execute(sql`alter table video_project_versions add constraint no_room check (reason <> 'claude') not valid`)
    try {
      const before = await row()
      const answer = await saveTimeline(walk([]))
      expect(answer.status).toBe(500)
      expect(await row()).toEqual(before)
    } finally {
      await db.execute(sql`alter table video_project_versions drop constraint no_room`)
      quiet.mockRestore()
    }
  })

  it("takes a timeline far larger than a walk's, and refuses a shape it doesn't know", async () => {
    const [held] = (await stored()).tracks[1].clips
    const clips = Array.from({ length: 500 }, (_, index) => ({ ...held, id: `c${index}`, startMs: index * 10_000 }))
    const subtitles = Array.from({ length: 2_000 }, (_, index) => ({
      id: `s${index}`,
      startMs: index * 2_000,
      endMs: index * 2_000 + 1_900,
      text: "📍 Queen Street West\nThe busiest corner of the walk",
    }))
    const big = walk(clips, { subtitles })
    expect(JSON.stringify(big).length).toBeGreaterThan(200_000)
    expect((await saveTimeline(big)).status).toBe(200)

    const strange = await saveTimeline({ ...walk([]), export: true }, draft.version + 1)
    expect(strange.status).toBe(400)
    expect(strange.body.error).toContain("Nothing was saved")
  })
})

describe("what is under the address", () => {
  const folder = resolve(process.cwd(), "src/routes/api/connect/claude")
  const routes = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
    .map((text) => `${text.match(/\b(GET|POST|PUT|PATCH|DELETE|ANY): /g)?.join("").replace(/: /g, " ").trim()} ${text.match(/createFileRoute\("([^"]+)"\)/)?.[1]}`)
    .sort()

  it("is two reads and three saves, and nothing that exports, posts, archives or deletes", () => {
    expect(routes).toEqual([
      "GET /api/connect/claude/drafts/",
      "GET /api/connect/claude/drafts/$videoId/",
      "POST /api/connect/claude/drafts/$videoId/description",
      "POST /api/connect/claude/drafts/$videoId/name",
      "POST /api/connect/claude/drafts/$videoId/timeline",
    ])
  })
})

describe("the walking-tour skill's script", () => {
  type Script = {
    run: (args: string[], options: { fetchImpl: typeof fetch; readTheKey: () => string; site: string; say: (line: string) => void }) => Promise<void>
  }
  let script: Script
  let folder: string
  let said: string[]

  /** The site, answered by the same functions the route files call. */
  const fetchImpl = (async (input: string, init: RequestInit) => {
    const request = new Request(input, init)
    const [, id, save] = new URL(input).pathname.match(/^\/api\/connect\/claude\/drafts(?:\/([^/]+)(?:\/(\w+))?)?$/) ?? []
    if (!id) return claudeDraftsResponse(request, db)
    if (!save) return claudeDraftResponse(request, id, db)
    if (save === "timeline") return claudeTimelineResponse(request, id, db)
    if (save === "description") return claudeDescriptionResponse(request, id, db)
    if (save === "name") return claudeNameResponse(request, id, db)
    return new Response("not a page", { status: 404 })
  }) as typeof fetch

  const run = (...args: string[]) => script.run(args, { fetchImpl, readTheKey: () => key, site: SITE, say: (line) => said.push(line) })
  const file = (name: string) => join(folder, name)
  const json = (name: string) => JSON.parse(readFileSync(file(name), "utf8"))

  beforeAll(async () => {
    const path = resolve(process.cwd(), "../../.agents/skills/Video/walking-tour-edit/scripts/draft.mjs")
    script = (await import(/* @vite-ignore */ pathToFileURL(path).href)) as Script
  })
  beforeEach(() => {
    said = []
    folder = mkdtempSync(join(tmpdir(), "claude-draft-"))
    return () => rmSync(folder, { recursive: true, force: true })
  })

  it("lists, reads, cuts, writes the description and renames, one save after another", async () => {
    await run("list", "walks")
    expect(said.join("\n")).toContain(draft.id)
    await run("read", draft.id, folder)
    expect(json("lane.json")).toHaveLength(1)
    expect(json("lane.json")[0].url).toMatch(/^https:\/\/files\.test\//)

    const timeline = json("timeline.json")
    timeline.tracks[1].clips[0].durationMs = 6_000
    timeline.subtitles = [{ id: "s1", startMs: 0, endMs: 3_000, text: "📍 Queen Street West" }]
    writeFileSync(file("timeline.json"), JSON.stringify(timeline))
    await run("save-timeline", folder)
    // The next save starts from the version the last one left.
    timeline.tracks[1].clips[0].durationMs = 5_000
    writeFileSync(file("timeline.json"), JSON.stringify(timeline))
    await run("save-timeline", folder)
    writeFileSync(file("description.txt"), "A walk down Queen Street.")
    await run("save-description", folder)
    await run("rename", folder, "What is Toronto like after dark?")

    const after = await row()
    expect(after).toMatchObject({
      version: draft.version + 2,
      description: "A walk down Queen Street.",
      name: "What is Toronto like after dark?",
      lastEditedBy: "Claude",
      durationMs: 5_000,
    })
    expect(said.join("\n")).not.toContain(key)
    expect(readdirSync(folder).map((name) => readFileSync(file(name), "utf8")).join("")).not.toContain(key)
  })

  it("stops when Tyler saved, wrote or renamed it after the read", async () => {
    await run("read", draft.id, folder)
    const [held] = (await stored()).tracks[1].clips
    await writeVideoTimeline(user.id, draft.id, walk([{ ...held, durationMs: 9_000 }]), draft.version, db)
    await db.update(videoProjectVideos).set({ description: "His own", name: "His name" }).where(eq(videoProjectVideos.id, draft.id))
    await expect(run("save-timeline", folder)).rejects.toThrow(`The draft moved on to version ${draft.version + 1}. Read it again.`)
    await expect(run("save-description", folder)).rejects.toThrow(CLAUDE_DESCRIPTION_CHANGED_MESSAGE)
    await expect(run("rename", folder, "Mine")).rejects.toThrow('The name is now "His name". Read it again.')
    expect(await row()).toMatchObject({ description: "His own", name: "His name", durationMs: 9_000 })
  })

  it("sends nothing with a gap in the footage, a subtitle too long to read, or a dash in the title", async () => {
    await run("read", draft.id, folder)
    const before = await row()
    const timeline = json("timeline.json")
    const [first] = timeline.tracks[1].clips
    timeline.tracks[1].clips = [first, { ...first, id: "b", startMs: 12_000 }]
    writeFileSync(file("timeline.json"), JSON.stringify(timeline))
    await expect(run("save-timeline", folder)).rejects.toThrow("gap or overlap in the footage at 12000ms")
    timeline.tracks[1].clips = [first]
    timeline.subtitles = [{ id: "s", startMs: 0, endMs: 1_000, text: "Far too many words to read in one second" }]
    writeFileSync(file("timeline.json"), JSON.stringify(timeline))
    await expect(run("save-timeline", folder)).rejects.toThrow("this subtitle fails the check")
    await expect(run("rename", folder, "Toronto - after dark")).rejects.toThrow("has a dash")
    expect(await row()).toEqual(before)
  })

  it("says when the draft is open in the editor", async () => {
    await db.insert(videoEditorWindows).values({
      projectId: draft.projectId, videoId: draft.id, windowId: "w", mode: "edit", openedAt: new Date(), seenAt: new Date(),
    })
    await run("read", draft.id, folder)
    expect(said.at(-1)).toContain("open in the editor")
    await expect(run("save-timeline", folder)).rejects.toThrow(CLAUDE_DRAFT_OPEN_MESSAGE)
  })
})
