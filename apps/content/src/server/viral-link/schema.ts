import { index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import { customShellUsers } from "@/server/schema"
import { promoProjects } from "@/server/social/schema"

/**
 * The link between Promo and the Viral app (`workspace/docs/viral-link.md`).
 * The SQL is `drizzle/0228_promo_viral_link.sql`.
 */

/**
 * The key Viral calls with, one per Promo person. Promo makes it on
 * Settings → Viral and keeps its hash to find the caller, and the key itself
 * scrambled for Copy and for calling Viral back. `viralUrl` is the Viral
 * address that last pressed Test, the only one Promo calls.
 */
export const promoViralLinks = pgTable("promo_viral_links", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  keyHash: varchar("key_hash", { length: 64 }).notNull().unique(),
  keySecret: text("key_secret").notNull(),
  viralUrl: varchar("viral_url", { length: 500 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
})

export type PromoViralLinkRow = typeof promoViralLinks.$inferSelect

/**
 * A post Viral wrote for a Promo project. An X or LinkedIn one is also a
 * draft on that network's Posts tab (`promoPostId`); a Reddit one waits here
 * until New post opens with it, because Reddit posts have no drafts.
 */
export const promoViralDrafts = pgTable(
  "promo_viral_drafts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    projectId: varchar("project_id", { length: 36 })
      .notNull()
      .references(() => promoProjects.id, { onDelete: "cascade" }),
    sendId: varchar("send_id", { length: 64 }).notNull(),
    network: varchar("network", { length: 20 }).notNull(),
    ideaId: varchar("idea_id", { length: 64 }).notNull().default(""),
    title: varchar("title", { length: 300 }).notNull().default(""),
    body: text("body").notNull().default(""),
    promoPostId: varchar("promo_post_id", { length: 36 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("ux_promo_viral_drafts_send").on(table.userId, table.sendId),
    index("ix_promo_viral_drafts_project").on(table.projectId, table.createdAt),
  ]
)

/** A post that came from a Viral idea, once Promo told Viral about it. */
export const promoViralReports = pgTable(
  "promo_viral_reports",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    postKey: varchar("post_key", { length: 60 }).notNull(),
    ideaId: varchar("idea_id", { length: 64 }).notNull(),
    views: integer("views"),
    reportedAt: timestamp("reported_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.postKey] })]
)
