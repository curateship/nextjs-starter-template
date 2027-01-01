import { eq } from "drizzle-orm"

import {
  cleanNewsletterSettings,
  withNewsletterAnswers,
  type NewsletterSettings,
  type NewsletterSettingsPatch,
} from "@/lib/newsletters/settings"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { newsletterSettings } from "@/server/newsletters/schema"

/** The newsletters' settings, in the left ⋮ of Newsletters. A site with no row has the starting answers. */
export async function readNewsletterSettings(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<NewsletterSettings> {
  const [row] = await database
    .select({ settings: newsletterSettings.settings })
    .from(newsletterSettings)
    .where(eq(newsletterSettings.workspaceId, workspaceId))
    .limit(1)
  return cleanNewsletterSettings(row?.settings)
}

/** Saves only what was sent, so two answers changed quickly never undo each other. */
export async function saveNewsletterSettings(
  workspaceId: string,
  patch: NewsletterSettingsPatch,
  database: CustomShellDb = db
): Promise<NewsletterSettings> {
  const saved = await database.transaction(async (tx) => {
    const at = now()
    await tx.insert(newsletterSettings).values({ workspaceId, settings: {}, updatedAt: at }).onConflictDoNothing()
    const [row] = await tx
      .select({ settings: newsletterSettings.settings })
      .from(newsletterSettings)
      .where(eq(newsletterSettings.workspaceId, workspaceId))
      .for("update")
    const next = cleanNewsletterSettings(withNewsletterAnswers(cleanNewsletterSettings(row?.settings), patch))
    await tx.update(newsletterSettings).set({ settings: next, updatedAt: at }).where(eq(newsletterSettings.workspaceId, workspaceId))
    return next
  })
  // The sign-up boxes on the public pages read these.
  clearPublicDirectoryCache(workspaceId)
  return saved
}
