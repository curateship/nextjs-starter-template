-- Jobs: each site's job ads, their kinds, the people who applied, and the
-- Jobs dashboard's left page (task jobs/01; Tyler, 21 Dec 2026: "I want to
-- create a new content type called "Jobs"").

-- A kind of job, such as Server or Cook. Each site keeps its own list, the
-- same shape as directory_listing_types.
CREATE TABLE IF NOT EXISTS "job_kinds" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" varchar(60) NOT NULL,
  "color" varchar(20) NOT NULL DEFAULT 'slate',
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

-- "Server" and "server" are one kind.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_job_kinds_workspace_name"
  ON "job_kinds" ("workspace_id", lower("name"));

-- A job, and an owner's change to one: a change is a waiting row that names
-- the live job in changes_job_id, so the review queue is one list and a job's
-- columns are written once. Deleting a listing deletes its jobs, as it does
-- its deals.
CREATE TABLE IF NOT EXISTS "jobs" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "title" varchar(200) NOT NULL,
  "slug" varchar(160) NOT NULL DEFAULT '',
  "description" text NOT NULL DEFAULT '',
  "kind_id" varchar(36) REFERENCES "job_kinds"("id") ON DELETE SET NULL,
  "pay_from_cents" integer,
  "pay_to_cents" integer,
  "pay_per" varchar(10) NOT NULL DEFAULT 'hour',
  "pay_tips" boolean NOT NULL DEFAULT false,
  "listing_id" varchar(36) REFERENCES "directory_listings"("id") ON DELETE CASCADE,
  "place_name" varchar(200) NOT NULL DEFAULT '',
  "place_address" varchar(300) NOT NULL DEFAULT '',
  "latitude" numeric(9, 6),
  "longitude" numeric(10, 6),
  "place_country" varchar(2),
  "located_for" varchar(300),
  "hours" varchar(20),
  "shifts" text[] NOT NULL DEFAULT '{}',
  "experience" varchar(10),
  "experience_years" integer,
  "starts_asap" boolean NOT NULL DEFAULT false,
  "start_date" date,
  "open_now" boolean NOT NULL DEFAULT true,
  "uses_ai" boolean NOT NULL DEFAULT false,
  "apply_by" varchar(10) NOT NULL DEFAULT 'form',
  "apply_email" varchar(255) NOT NULL DEFAULT '',
  "apply_url" varchar(2000) NOT NULL DEFAULT '',
  "question" varchar(200) NOT NULL DEFAULT '',
  "question_required" boolean NOT NULL DEFAULT false,
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "close_reason" varchar(20),
  "submitted_at" timestamp with time zone,
  "opened_at" timestamp with time zone,
  "closes_at" timestamp with time zone,
  "closed_at" timestamp with time zone,
  "created_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "owner_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "from_owner" boolean NOT NULL DEFAULT false,
  "reviewed_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "review_note" varchar(500) NOT NULL DEFAULT '',
  "changes_job_id" varchar(36) REFERENCES "jobs"("id") ON DELETE CASCADE,
  "custom_values" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "applications_forgotten" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "jobs_status_check" CHECK ("status" IN ('draft', 'waiting', 'unpaid', 'open', 'closed', 'refused')),
  CONSTRAINT "jobs_close_reason_check" CHECK (("status" = 'closed') = ("close_reason" IS NOT NULL) AND ("close_reason" IS NULL OR "close_reason" IN ('filled', 'expired', 'admin'))),
  CONSTRAINT "jobs_open_has_dates_check" CHECK ("status" <> 'open' OR ("opened_at" IS NOT NULL AND "closes_at" IS NOT NULL)),
  CONSTRAINT "jobs_change_status_check" CHECK ("changes_job_id" IS NULL OR "status" IN ('waiting', 'refused')),
  CONSTRAINT "jobs_pay_check" CHECK (("pay_from_cents" IS NULL OR "pay_from_cents" > 0) AND ("pay_to_cents" IS NULL OR ("pay_from_cents" IS NOT NULL AND "pay_to_cents" > "pay_from_cents"))),
  CONSTRAINT "jobs_pay_per_check" CHECK ("pay_per" IN ('hour', 'day', 'year')),
  CONSTRAINT "jobs_hours_check" CHECK ("hours" IS NULL OR "hours" IN ('full', 'part', 'seasonal', 'casual')),
  CONSTRAINT "jobs_shifts_check" CHECK ("shifts" <@ ARRAY['days', 'evenings', 'nights', 'weekends']::text[]),
  CONSTRAINT "jobs_experience_check" CHECK (("experience" IS NULL OR "experience" IN ('none', 'some', 'years')) AND (coalesce("experience", '') = 'years') = ("experience_years" IS NOT NULL)),
  CONSTRAINT "jobs_start_check" CHECK (NOT ("starts_asap" AND "start_date" IS NOT NULL)),
  CONSTRAINT "jobs_apply_by_check" CHECK ("apply_by" IN ('form', 'link')),
  CONSTRAINT "jobs_position_pair_check" CHECK (("latitude" IS NULL) = ("longitude" IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_jobs_workspace_slug"
  ON "jobs" ("workspace_id", "slug") WHERE "changes_job_id" IS NULL;
-- One change waits at a time, and one answer to it is kept.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_jobs_change"
  ON "jobs" ("changes_job_id") WHERE "changes_job_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_jobs_workspace_status"
  ON "jobs" ("workspace_id", "status", "opened_at");
CREATE INDEX IF NOT EXISTS "ix_jobs_listing" ON "jobs" ("listing_id");
CREATE INDEX IF NOT EXISTS "ix_jobs_owner" ON "jobs" ("owner_user_id");
CREATE INDEX IF NOT EXISTS "ix_jobs_kind" ON "jobs" ("kind_id");
CREATE INDEX IF NOT EXISTS "ix_jobs_closing" ON "jobs" ("closes_at") WHERE "status" = 'open';
CREATE INDEX IF NOT EXISTS "ix_jobs_closed" ON "jobs" ("closed_at") WHERE "status" = 'closed';

-- People who applied on the site. The row, and its file in the site's
-- storage, are deleted 90 days after the job closes; the job keeps the number
-- in applications_forgotten. A job deleted with its files still to go is
-- remembered in job_files_to_delete.
CREATE TABLE IF NOT EXISTS "job_applications" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "job_id" varchar(36) NOT NULL REFERENCES "jobs"("id") ON DELETE CASCADE,
  "user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "name" varchar(120) NOT NULL,
  "email" varchar(255) NOT NULL,
  "note" varchar(3000) NOT NULL DEFAULT '',
  "question" varchar(200) NOT NULL DEFAULT '',
  "answer" varchar(1000) NOT NULL DEFAULT '',
  "resume_path" varchar(300),
  "resume_name" varchar(160),
  "resume_type" varchar(100),
  "resume_size" integer,
  "stage" varchar(20) NOT NULL DEFAULT 'new',
  "refusal_sent_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "job_applications_stage_check" CHECK ("stage" IN ('new', 'contacted', 'hired', 'not_a_fit')),
  CONSTRAINT "job_applications_resume_check" CHECK (("resume_path" IS NULL) = ("resume_name" IS NULL) AND ("resume_path" IS NULL) = ("resume_type" IS NULL) AND ("resume_path" IS NULL) = ("resume_size" IS NULL))
);

-- One application per email per job. Emails are stored in lower case.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_job_applications_job_email"
  ON "job_applications" ("job_id", "email");
CREATE INDEX IF NOT EXISTS "ix_job_applications_workspace_created"
  ON "job_applications" ("workspace_id", "created_at");
CREATE INDEX IF NOT EXISTS "ix_job_applications_user"
  ON "job_applications" ("user_id") WHERE "user_id" IS NOT NULL;

-- A résumé whose application is gone, still to be deleted from storage. The
-- database fills it by itself, whatever deleted the application: a job, a
-- listing or a whole site going takes its applications by cascade, and no code
-- would otherwise learn which files went with them.
CREATE TABLE IF NOT EXISTS "job_files_to_delete" (
  "path" varchar(300) PRIMARY KEY NOT NULL,
  "queued_at" timestamp with time zone NOT NULL DEFAULT now(),
  "tries" integer NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION "queue_job_resume_delete"() RETURNS trigger AS $$
BEGIN
  IF OLD."resume_path" IS NOT NULL THEN
    INSERT INTO "job_files_to_delete" ("path") VALUES (OLD."resume_path")
    ON CONFLICT ("path") DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "job_applications_resume_delete" ON "job_applications";
CREATE TRIGGER "job_applications_resume_delete"
  AFTER DELETE ON "job_applications"
  FOR EACH ROW EXECUTE FUNCTION "queue_job_resume_delete"();

-- The Jobs dashboard's left page, one per site, the same shape as
-- directory_event_pages.
CREATE TABLE IF NOT EXISTS "directory_job_pages" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "sections" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- A site's own fields can belong to jobs (Part 2).
ALTER TABLE "directory_custom_sections" DROP CONSTRAINT IF EXISTS "directory_custom_sections_kind_check";
ALTER TABLE "directory_custom_sections" ADD CONSTRAINT "directory_custom_sections_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'job'));

-- Whether a job must show its pay before it can be sent or published (Part 3).
ALTER TABLE "directory_settings" ADD COLUMN IF NOT EXISTS "job_pay_required" boolean NOT NULL DEFAULT true;

-- A renamed job forwards from its old address.
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'guide', 'job'));

-- "Ask about this job" (Part 15) goes through the same record as "Message the
-- owner", which is about a listing or, from here, a job.
ALTER TABLE "directory_owner_messages" ALTER COLUMN "listing_id" DROP NOT NULL;
ALTER TABLE "directory_owner_messages" ADD COLUMN IF NOT EXISTS "job_id" varchar(36)
  REFERENCES "jobs"("id") ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS "ix_directory_owner_messages_job" ON "directory_owner_messages" ("job_id");
ALTER TABLE "directory_owner_messages" DROP CONSTRAINT IF EXISTS "directory_owner_messages_subject_check";
ALTER TABLE "directory_owner_messages" ADD CONSTRAINT "directory_owner_messages_subject_check"
  CHECK (num_nonnulls("listing_id", "job_id") = 1);

-- Report a problem on a job, with its own reasons (Part 17).
ALTER TABLE "directory_listing_reports" ADD COLUMN IF NOT EXISTS "job_id" varchar(36)
  REFERENCES "jobs"("id") ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS "ix_directory_listing_reports_job" ON "directory_listing_reports" ("job_id");
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_subject_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_subject_check"
  CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "job_id") = 1);
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_reason_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_reason_check"
  CHECK (("listing_id" IS NOT NULL AND "reason" IN ('wrong_hours', 'wrong_contact', 'closed', 'other')) OR ("event_id" IS NOT NULL AND "reason" IN ('wrong_time', 'cancelled', 'wrong_place', 'other')) OR ("promotion_id" IS NOT NULL AND "reason" IN ('not_honoured', 'ended', 'wrong_details', 'other')) OR ("job_id" IS NOT NULL AND "reason" IN ('filled', 'wrong_details', 'fake', 'other')));
