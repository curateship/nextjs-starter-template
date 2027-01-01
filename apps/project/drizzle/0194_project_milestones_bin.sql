-- A deleted milestone waits in the project's Bin for 30 days like a task or a
-- note, and comes back with its tasks (Shell look, part 63, 1 Jan 2027). Its
-- tasks keep pointing at it meanwhile; everything that reads milestones skips
-- one with a deleted date. Only adds, so no existing milestone changes.
ALTER TABLE "project_milestones" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
ALTER TABLE "project_milestones" ADD COLUMN IF NOT EXISTS "deleted_by_user_id" varchar(36)
  REFERENCES "users" ("id") ON DELETE SET NULL;
