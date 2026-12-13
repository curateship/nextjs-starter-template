-- Every analysis's and every vault idea's notes are the shell editor's
-- document, kept as JSON text (workspace/docs/ai-analysis.md, "Notes"; Tyler,
-- 13 Dec 2026: "The note block should be the tiptap editor"). Notes written
-- before then are plain text: each becomes a document of one paragraph a
-- line, an empty line an empty paragraph, so its words show in the editor.
-- Notes already a document (they start with "{"), and empty ones, stay as
-- they are.

UPDATE "viral_analyses"
SET "notes" = jsonb_build_object(
  'type', 'doc',
  'content', (
    SELECT jsonb_agg(
      CASE WHEN "line" = '' THEN jsonb_build_object('type', 'paragraph')
      ELSE jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', "line")))
      END ORDER BY "n")
    FROM regexp_split_to_table(regexp_replace("notes", E'\r\n?', E'\n', 'g'), E'\n') WITH ORDINALITY AS "lines"("line", "n")
  )
)::text
WHERE btrim("notes") <> '' AND left(ltrim("notes"), 1) <> '{';

UPDATE "viral_vault_items"
SET "notes" = jsonb_build_object(
  'type', 'doc',
  'content', (
    SELECT jsonb_agg(
      CASE WHEN "line" = '' THEN jsonb_build_object('type', 'paragraph')
      ELSE jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', "line")))
      END ORDER BY "n")
    FROM regexp_split_to_table(regexp_replace("notes", E'\r\n?', E'\n', 'g'), E'\n') WITH ORDINALITY AS "lines"("line", "n")
  )
)::text
WHERE btrim("notes") <> '' AND left(ltrim("notes"), 1) <> '{';
