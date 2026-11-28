-- Flow inside projects (workspace/tasks/Content/05-flow-in-projects.md,
-- workspace/docs/flow.md). Tyler, 28 Nov 2026: "I want to merge flow to
-- projects", then of deleting a project: "Keep the runs".
--
--   started_project_id  The project a run was started from: its Flow tab, or
--                       Run a flow on its Content. Saving is still the last
--                       step, so project_id stays empty until then.
--   saved_at            When the run was saved into a project. A run whose
--                       project was deleted keeps it, so it never asks to be
--                       saved again.
ALTER TABLE "video_flow_runs" ADD COLUMN IF NOT EXISTS "started_project_id" varchar(36)
  REFERENCES "video_projects"("id") ON DELETE SET NULL;
ALTER TABLE "video_flow_runs" ADD COLUMN IF NOT EXISTS "saved_at" timestamp with time zone;

UPDATE "video_flow_runs" SET "saved_at" = "updated_at" WHERE "project_id" IS NOT NULL AND "saved_at" IS NULL;

-- Deleting a project keeps its runs, as deleting a flow does. The run loses
-- its project and the video saved into it goes with the project.
DO $$
DECLARE
  existing text;
BEGIN
  SELECT con.conname INTO existing
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
  WHERE con.conrelid = '"video_flow_runs"'::regclass
    AND con.contype = 'f'
    AND att.attname = 'project_id';
  IF existing IS NOT NULL THEN
    EXECUTE format('ALTER TABLE "video_flow_runs" DROP CONSTRAINT %I', existing);
  END IF;
END $$;
ALTER TABLE "video_flow_runs" ADD CONSTRAINT "video_flow_runs_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "video_projects"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "ix_video_flow_runs_project" ON "video_flow_runs" ("project_id");
CREATE INDEX IF NOT EXISTS "ix_video_flow_runs_started_project" ON "video_flow_runs" ("started_project_id");
