import { boolean, index, pgTable, primaryKey, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import { directoryFeaturedPlans, directoryListings } from "@/server/directory/schema"
import { customShellNotifications, customShellUsers, customShellWorkspaces } from "@/server/schema"

/** Where one of this app's notices in the bell goes. `drizzle/0195_cms_bell_notices.sql`. */
export const directoryNoticeLinks = pgTable("directory_notice_links", {
  noticeId: varchar("notice_id", { length: 36 })
    .primaryKey()
    .references(() => customShellNotifications.id, { onDelete: "cascade" }),
  href: varchar("href", { length: 500 }).notNull(),
})

/** What a member chose about themselves on one site. No row is every default. `drizzle/0196_cms_member_choices.sql`. */
export const directoryMemberChoices = pgTable(
  "directory_member_choices",
  {
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** Their name and photo on the public page of their saved lists. */
    nameOnLists: boolean("name_on_lists").notNull().default(false),
    /** The email about new deals at places they follow. */
    followMail: boolean("follow_mail").notNull().default(true),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.userId] })]
)

/** A question from a listing's owner to the site's admin. `drizzle/0197_cms_owner_dashboard.sql`. */
export const directoryOwnerQuestions = pgTable(
  "directory_owner_questions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    question: varchar("question", { length: 1000 }).notNull(),
    answer: varchar("answer", { length: 1000 }).notNull().default(""),
    /** Null while it waits for the admin. */
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    answeredByUserId: varchar("answered_by_user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_directory_owner_questions_workspace").on(table.workspaceId, table.createdAt),
    index("ix_directory_owner_questions_listing").on(table.listingId),
  ]
)

/** An owner who wants one email when a sold out featured plan has a spot free. `drizzle/0197_cms_owner_dashboard.sql`. */
export const directorySpotWaits = pgTable(
  "directory_spot_waits",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    planId: varchar("plan_id", { length: 36 })
      .notNull()
      .references(() => directoryFeaturedPlans.id, { onDelete: "cascade" }),
    /** The listing whose Promote page the email opens. */
    listingId: varchar("listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_spot_waits_user_plan").on(table.userId, table.planId),
    index("ix_directory_spot_waits_listing").on(table.listingId),
  ]
)
