import { readdir, readFile } from "node:fs/promises"

import { PGlite } from "@electric-sql/pglite"
import { afterEach, describe, expect, it } from "vitest"

/**
 * drizzle/0262 (Tools/01, Parts 30 and 33): each YouTube creator a project
 * followed becomes one saved tally under the project that followed it first,
 * and Research's TikTok and Instagram go. Replayed on the tables as 0261 left
 * them, with follows in them, then 0262 run on top.
 */

const FOLDER = new URL("../../../../drizzle/", import.meta.url)
const CONVERSION = "0262_content_creators_into_tracker.sql"
const CHANNEL = `UC${"b".repeat(22)}`
const OTHER = `UC${"c".repeat(22)}`
/** Every migration is replayed, which takes a few seconds beside other test files. */
const SLOW = 60_000

let client: PGlite | null = null

afterEach(async () => {
  await client?.close()
  client = null
})

async function before0262() {
  const pg = new PGlite()
  const files = (await readdir(FOLDER)).filter((file) => file.endsWith(".sql") && file < CONVERSION).sort()
  for (const file of files) await pg.exec(await readFile(new URL(file, FOLDER), "utf8"))
  return pg
}

async function run0262(pg: PGlite) {
  await pg.exec(await readFile(new URL(CONVERSION, FOLDER), "utf8"))
}

const at = (day: number) => new Date(Date.UTC(2026, 10, day)).toISOString()

async function seed(pg: PGlite) {
  await pg.query(
    `INSERT INTO users (id, email, name, role, status, password_hash, created_at, updated_at) VALUES ('u1', 'u1@example.test', 'Test', 'admin', 'active', 'x', now(), now())`
  )
  for (const [id, name] of [
    ["p1", "Desk stretches"],
    ["p2", "Posture"],
  ]) {
    await pg.query(`INSERT INTO promo_projects (id, user_id, name, created_at, updated_at) VALUES ($1, 'u1', $2, now(), now())`, [id, name])
    await pg.query(
      `INSERT INTO viral_projects (id, owner_id, name, socials, video_length, created_at, updated_at) VALUES ($1, 'u1', $2, '["youtube", "tiktok"]', 'both', now(), now())`,
      [id, name]
    )
  }
  const creator = (id: string, platform: string, handle: string, channelId: string | null, name: string | null) =>
    pg.query(
      `INSERT INTO viral_creators (id, owner_id, platform, handle, platform_channel_id, display_name, follower_count, profile_url, created_at, updated_at) VALUES ($1, 'u1', $2, $3, $4, $5, 1200, 'https://example.test', now(), now())`,
      [id, platform, handle, channelId, name]
    )
  await creator("c1", "youtube", "deskstretch", CHANNEL, "Desk Stretch Daily")
  await creator("c2", "tiktok", "dancer", null, "Dancer")
  await creator("c3", "youtube", "byhandle", null, null)
  await creator("c4", "youtube", "already", OTHER, "Already Tallied")
  const follow = (projectId: string, creatorId: string, day: number) =>
    pg.query(`INSERT INTO viral_project_creators (project_id, creator_id, created_at) VALUES ($1, $2, $3)`, [projectId, creatorId, at(day)])
  // Followed in Posture first, then in Desk stretches.
  await follow("p2", "c1", 3)
  await follow("p1", "c1", 5)
  await follow("p1", "c2", 4)
  await follow("p1", "c3", 4)
  await follow("p1", "c4", 6)
  // A saved tally of OTHER, filed under no project, already there.
  await pg.query(
    `INSERT INTO content_channel_tallies (id, owner_id, channel_id, title, saved_at, last_run_at, created_at, updated_at) VALUES ('t-old', 'u1', $1, 'Already Tallied', now(), now(), now(), now())`,
    [OTHER]
  )
  // A pasted TikTok video in Desk stretches.
  await pg.query(
    `INSERT INTO viral_videos (id, owner_id, platform, platform_video_id, source_url, status, created_at, updated_at) VALUES ('v1', 'u1', 'tiktok', '7312345678901234567', 'https://www.tiktok.com/@a/video/7312345678901234567', 'ready', now(), now())`
  )
  await pg.query(`INSERT INTO viral_project_links (project_id, saved_video_id, created_at) VALUES ('p1', 'v1', now())`)
}

describe("0262: Creators into YT Channel Tracker", () => {
  it("turns each followed YouTube channel into one saved, unread tally under the project that followed it first", async () => {
    client = await before0262()
    await seed(client)
    await run0262(client)

    const { rows } = await client.query<{ channel_id: string; project_id: string | null; title: string; handle: string | null; saved: boolean; last_run_at: string | null; subscribers: string | null }>(
      `SELECT channel_id, project_id, title, handle, saved_at IS NOT NULL AS saved, last_run_at, subscribers FROM content_channel_tallies ORDER BY channel_id`
    )
    expect(rows).toEqual([
      { channel_id: CHANNEL, project_id: "p2", title: "Desk Stretch Daily", handle: "deskstretch", saved: true, last_run_at: null, subscribers: expect.anything() },
      // Already tallied: kept, and filed under the project that followed it, since it was filed under none.
      { channel_id: OTHER, project_id: "p1", title: "Already Tallied", handle: null, saved: true, last_run_at: expect.anything(), subscribers: null },
    ])
  }, SLOW)

  it("drops the creator tables and Research's TikTok and Instagram, keeping the saved video", async () => {
    client = await before0262()
    await seed(client)
    await run0262(client)

    const tables = await client.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables WHERE table_name IN ('viral_creators', 'viral_creator_posts', 'viral_project_creators')`
    )
    expect(tables.rows).toEqual([])
    expect((await client.query(`SELECT * FROM viral_project_links`)).rows).toEqual([])
    expect((await client.query(`SELECT id FROM viral_videos`)).rows).toEqual([{ id: "v1" }])
    const socials = await client.query<{ socials: string[] }>(`SELECT socials FROM viral_projects ORDER BY id`)
    expect(socials.rows.map((row) => row.socials)).toEqual([["youtube"], ["youtube"]])
  }, SLOW)
})
