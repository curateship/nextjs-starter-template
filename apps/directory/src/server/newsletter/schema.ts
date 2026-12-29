import { index, pgTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import { customShellWorkspaces } from "@/server/schema"

/** Emails typed into a newsletter sign-up box. The SQL is `drizzle/0185_cms_newsletter_sign_ups.sql`. */
export const newsletterSignUps = pgTable(
  "newsletter_sign_ups",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    source: varchar("source", { length: 255 }).notNull().default(""),
    /** The link's own secret, hashed. The readable one is only ever in the email. */
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_newsletter_sign_ups_token").on(table.tokenHash),
    index("ix_newsletter_sign_ups_email").on(table.workspaceId, table.email),
  ]
)
