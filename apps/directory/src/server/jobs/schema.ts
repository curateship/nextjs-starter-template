import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import { directoryListings } from "@/server/directory/schema"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * Each site's jobs (task jobs/01). The matching SQL is
 * `drizzle/0175_cms_jobs.sql`, which also holds the trigger that queues a
 * deleted application's résumé for deletion.
 */

/** A kind of job, such as Server or Cook: a name and a colour, one list per site. */
export const jobKinds = pgTable(
  "job_kinds",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 60 }).notNull(),
    color: varchar("color", { length: 20 }).notNull().default("slate"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("ux_job_kinds_workspace_name").on(table.workspaceId, sql`lower(${table.name})`)]
)

/**
 * A job, or an owner's change to one. A change is a row of its own whose
 * `changesJobId` names the live job, so the live job stays exactly as it was
 * until an admin approves the change, and Waiting is one list. **Every read
 * that is about jobs, and not about what waits, leaves changes out** with
 * `isNull(siteJobs.changesJobId)`; a public read asks for `open`, which the
 * database never lets a change be.
 */
export const siteJobs = pgTable(
  "jobs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    /** The address part after /jobs/, unique per site. Empty on a change. */
    slug: varchar("slug", { length: 160 }).notNull().default(""),
    /** Plain text. Blank lines make paragraphs. */
    description: text("description").notNull().default(""),
    kindId: varchar("kind_id", { length: 36 }).references(() => jobKinds.id, { onDelete: "set null" }),
    /** Cents. Null for no pay, which nobody can publish while the site asks for it. */
    payFromCents: integer("pay_from_cents"),
    /** The top of a range, or null for one amount. */
    payToCents: integer("pay_to_cents"),
    /** 'hour', 'day' or 'year'. */
    payPer: varchar("pay_per", { length: 10 }).notNull().default("hour"),
    payTips: boolean("pay_tips").notNull().default(false),
    /** The place, when it is one of the site's listings. Deleting the listing deletes its jobs. */
    listingId: varchar("listing_id", { length: 36 }).references(() => directoryListings.id, { onDelete: "cascade" }),
    /** The employer's name and street address, typed, when the place is not a listing. */
    placeName: varchar("place_name", { length: 200 }).notNull().default(""),
    placeAddress: varchar("place_address", { length: 300 }).notNull().default(""),
    /** Where a typed address is. A job at a listing uses the listing's pin. */
    latitude: numeric("latitude", { precision: 9, scale: 6, mode: "number" }),
    longitude: numeric("longitude", { precision: 10, scale: 6, mode: "number" }),
    /** "CA", as Google said when the address was looked up. Google's job details need it. */
    placeCountry: varchar("place_country", { length: 2 }),
    /** The address last looked up, found or not, so it is never asked twice. */
    locatedFor: varchar("located_for", { length: 300 }),
    /** 'full', 'part', 'seasonal' or 'casual', or null while nobody has said. */
    hours: varchar("hours", { length: 20 }),
    shifts: text("shifts").array().notNull().default([]),
    /** 'none', 'some' or 'years' with `experienceYears`. */
    experience: varchar("experience", { length: 10 }),
    experienceYears: integer("experience_years"),
    startsAsap: boolean("starts_asap").notNull().default(false),
    startDate: date("start_date", { mode: "string" }),
    /** Ontario: whether the job is open now, and whether AI screens the people who apply. */
    openNow: boolean("open_now").notNull().default(true),
    usesAi: boolean("uses_ai").notNull().default(false),
    /** 'form' for the site's own form, 'link' for the employer's page. */
    applyBy: varchar("apply_by", { length: 10 }).notNull().default("form"),
    /** Where applications go. Never shown to a visitor. */
    applyEmail: varchar("apply_email", { length: 255 }).notNull().default(""),
    applyUrl: varchar("apply_url", { length: 2000 }).notNull().default(""),
    question: varchar("question", { length: 200 }).notNull().default(""),
    questionRequired: boolean("question_required").notNull().default(false),
    /** 'draft', 'waiting', 'unpaid', 'open', 'closed' or 'refused'. */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    /** On a closed job: 'filled', 'expired' or 'admin'. */
    closeReason: varchar("close_reason", { length: 20 }),
    /** When it last went into the review queue. */
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    closesAt: timestamp("closes_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdByUserId: varchar("created_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    /** The listing's owner who posted it. Only they, and an admin, can open its applicants. */
    ownerUserId: varchar("owner_user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    /** Posted by an owner, which stays true after their account is gone. */
    fromOwner: boolean("from_owner").notNull().default(false),
    reviewedByUserId: varchar("reviewed_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    changesJobId: varchar("changes_job_id", { length: 36 }).references((): AnyPgColumn => siteJobs.id, {
      onDelete: "cascade",
    }),
    /** Answers to the site's own job fields. Cleaned by `lib/directory/custom-fields.ts`. */
    customValues: jsonb("custom_values").notNull().default({}),
    /** How many applications the 90-day clean-up has deleted from this job. */
    applicationsForgotten: integer("applications_forgotten").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_jobs_workspace_slug").on(table.workspaceId, table.slug).where(sql`${table.changesJobId} IS NULL`),
    uniqueIndex("ux_jobs_change").on(table.changesJobId).where(sql`${table.changesJobId} IS NOT NULL`),
    index("ix_jobs_workspace_status").on(table.workspaceId, table.status, table.openedAt),
    index("ix_jobs_listing").on(table.listingId),
    index("ix_jobs_owner").on(table.ownerUserId),
    index("ix_jobs_kind").on(table.kindId),
    index("ix_jobs_closing").on(table.closesAt).where(sql`${table.status} = 'open'`),
    index("ix_jobs_closed").on(table.closedAt).where(sql`${table.status} = 'closed'`),
    check("jobs_status_check", sql`${table.status} IN ('draft', 'waiting', 'unpaid', 'open', 'closed', 'refused')`),
    check(
      "jobs_close_reason_check",
      sql`(${table.status} = 'closed') = (${table.closeReason} IS NOT NULL) AND (${table.closeReason} IS NULL OR ${table.closeReason} IN ('filled', 'expired', 'admin'))`
    ),
    check(
      "jobs_open_has_dates_check",
      sql`${table.status} <> 'open' OR (${table.openedAt} IS NOT NULL AND ${table.closesAt} IS NOT NULL)`
    ),
    check("jobs_change_status_check", sql`${table.changesJobId} IS NULL OR ${table.status} IN ('waiting', 'refused')`),
    check(
      "jobs_pay_check",
      sql`(${table.payFromCents} IS NULL OR ${table.payFromCents} > 0) AND (${table.payToCents} IS NULL OR (${table.payFromCents} IS NOT NULL AND ${table.payToCents} > ${table.payFromCents}))`
    ),
    check("jobs_pay_per_check", sql`${table.payPer} IN ('hour', 'day', 'year')`),
    check("jobs_hours_check", sql`${table.hours} IS NULL OR ${table.hours} IN ('full', 'part', 'seasonal', 'casual')`),
    check("jobs_shifts_check", sql`${table.shifts} <@ ARRAY['days', 'evenings', 'nights', 'weekends']::text[]`),
    check(
      "jobs_experience_check",
      sql`(${table.experience} IS NULL OR ${table.experience} IN ('none', 'some', 'years')) AND (coalesce(${table.experience}, '') = 'years') = (${table.experienceYears} IS NOT NULL)`
    ),
    check("jobs_start_check", sql`NOT (${table.startsAsap} AND ${table.startDate} IS NOT NULL)`),
    check("jobs_apply_by_check", sql`${table.applyBy} IN ('form', 'link')`),
    check("jobs_position_pair_check", sql`(${table.latitude} IS NULL) = (${table.longitude} IS NULL)`),
  ]
)

export type JobRow = typeof siteJobs.$inferSelect

/**
 * Somebody who applied on the site. Only an admin and the owner who posted
 * the job can open one. The row and its file are deleted 90 days after the
 * job closes, and the job keeps the number.
 */
export const jobApplications = pgTable(
  "job_applications",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    jobId: varchar("job_id", { length: 36 })
      .notNull()
      .references(() => siteJobs.id, { onDelete: "cascade" }),
    /** The account they were signed in to, for My applications. Usually null. */
    userId: varchar("user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    /** Lower case, so one person is one email. */
    email: varchar("email", { length: 255 }).notNull(),
    note: varchar("note", { length: 3000 }).notNull().default(""),
    /** The job's question as it was asked, so the answer still makes sense after it changes. */
    question: varchar("question", { length: 200 }).notNull().default(""),
    answer: varchar("answer", { length: 1000 }).notNull().default(""),
    /** The résumé's key in the site's storage, where it is kept encrypted. */
    resumePath: varchar("resume_path", { length: 300 }),
    resumeName: varchar("resume_name", { length: 160 }),
    resumeType: varchar("resume_type", { length: 100 }),
    resumeSize: integer("resume_size"),
    /** 'new', 'contacted', 'hired' or 'not_a_fit'. The applicant never sees it. */
    stage: varchar("stage", { length: 20 }).notNull().default("new"),
    /** When the "Not a fit" email went, so it never goes twice. */
    refusalSentAt: timestamp("refusal_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_job_applications_job_email").on(table.jobId, table.email),
    index("ix_job_applications_workspace_created").on(table.workspaceId, table.createdAt),
    index("ix_job_applications_user").on(table.userId).where(sql`${table.userId} IS NOT NULL`),
    check("job_applications_stage_check", sql`${table.stage} IN ('new', 'contacted', 'hired', 'not_a_fit')`),
    check(
      "job_applications_resume_check",
      sql`(${table.resumePath} IS NULL) = (${table.resumeName} IS NULL) AND (${table.resumePath} IS NULL) = (${table.resumeType} IS NULL) AND (${table.resumePath} IS NULL) = (${table.resumeSize} IS NULL)`
    ),
  ]
)

/**
 * Résumés whose application is gone, still to be deleted from storage. A
 * database trigger fills it, because a deleted listing or site takes its
 * applications by cascade and no code is told.
 */
export const jobFilesToDelete = pgTable("job_files_to_delete", {
  path: varchar("path", { length: 300 }).primaryKey(),
  queuedAt: timestamp("queued_at", { withTimezone: true }).notNull().defaultNow(),
  tries: integer("tries").notNull().default(0),
})

/** The Jobs dashboard's left page, one per site: the shape of `directory_event_pages`. */
export const directoryJobPages = pgTable("directory_job_pages", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  /** The editor's own document as JSON text, or "". */
  body: text("body").notNull(),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull(),
  locked: boolean("locked").notNull(),
  /** Overview's widget layout as the shell's grid stores it, or null for the starting one. */
  widgets: jsonb("widgets"),
  /** The Dashboards block's rows left out and their dragged order. */
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown }>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})
