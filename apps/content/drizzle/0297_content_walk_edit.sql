-- Walk editing settings (workspace/docs/smooth-cuts.md,
-- workspace/docs/review-list.md; workspace/tasks/Features/06-walk-editing-and-route-map.md).
-- One JSON value on Settings → YouTube: whether every cut on the footage
-- gets a short sound fade and crossfade, and what each finder in the
-- editor's Review list looks for. NULL until somebody saves; the starting
-- settings apply until then.

ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "walk_edit" jsonb;
