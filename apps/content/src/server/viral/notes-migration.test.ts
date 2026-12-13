import { readdir, readFile } from "node:fs/promises"

import { PGlite } from "@electric-sql/pglite"
import { afterEach, describe, expect, it } from "vitest"

import { readNotes } from "@/lib/viral/notes"
import { vaultNotesText } from "@/lib/viral/vault"

/**
 * `drizzle/0309_viral_notes_as_documents.sql` on rows kept before the notes
 * became the editor's document. Every migration before it runs first, then the
 * rows go in, then this one runs. The rows' owners and projects are left out,
 * so their links are switched off while they go in.
 */
describe("the notes migration", () => {
  let client: PGlite

  afterEach(async () => {
    await client.close()
  })

  it("turns plain-text notes into a document of one paragraph a line, and leaves documents and empty notes alone", async () => {
    client = new PGlite()
    const folder = new URL("../../../drizzle/", import.meta.url)
    const files = (await readdir(folder)).filter((file) => file.endsWith(".sql")).sort()
    const target = "0309_viral_notes_as_documents.sql"
    for (const file of files.filter((name) => name < target)) {
      await client.exec(await readFile(new URL(file, folder), "utf8"))
    }

    const doc = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Already a document" }] }] })
    await client.query("SET session_replication_role = replica")
    for (const [id, notes] of [["a1", "Keep the hook\r\n\r\nCut the ending"], ["a2", doc], ["a3", ""]]) {
      await client.query(
        `INSERT INTO viral_analyses (id, owner_id, saved_video_id, topic, pieces, notes, created_at, updated_at)
         VALUES ($1, 'u1', 's1', 'desk stretches', '{}'::jsonb, $2, now(), now())`,
        [id, notes]
      )
      await client.query(
        `INSERT INTO viral_vault_items (id, owner_id, project_id, kind, platform, platform_video_id, source_url, title, stats, notes, created_at, updated_at)
         VALUES ($1, 'u1', 'p1', 'video', 'instagram', $1, 'https://www.instagram.com/reel/x/', 'An idea', '{}'::jsonb, $2, now(), now())`,
        [id, notes]
      )
    }
    await client.query("SET session_replication_role = DEFAULT")
    await client.exec(await readFile(new URL(target, folder), "utf8"))

    for (const table of ["viral_analyses", "viral_vault_items"]) {
      const rows = (await client.query<{ id: string; notes: string }>(`SELECT id, notes FROM ${table} ORDER BY id`)).rows
      expect(readNotes(rows[0].notes)).toEqual({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Keep the hook" }] },
          { type: "paragraph" },
          { type: "paragraph", content: [{ type: "text", text: "Cut the ending" }] },
        ],
      })
      expect(vaultNotesText({ kind: "video", notes: rows[0].notes })).toBe("Keep the hook\nCut the ending")
      expect(rows[1].notes).toBe(doc)
      expect(rows[2].notes).toBe("")
    }
    // Every migration is replayed by hand, which outruns the 5 second default.
  }, 60_000)
})
