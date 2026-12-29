import { and, eq, isNull, lt, sql } from "drizzle-orm"

import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { createSecretToken, hashToken, now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { plainLinkPage } from "@/server/directory/plain-page"
import { getAppEmailApiKey, getSendableEmailConfig } from "@/server/email/settings"
import { newsletterSignUps } from "@/server/newsletter/schema"
import { upsertWorkspaceContact } from "@/server/people/contacts"
import { customShellContacts } from "@/server/schema"

/**
 * Joining a site's newsletter from a box on a public page.
 *
 * **One system for every box.** The one in posts is the first (task posts/01,
 * Part 17). `site-features/12` puts the same box in the footer and on the home
 * page, and it calls these functions rather than having its own.
 *
 * Nobody joins by typing. They are sent a message, and only the link in it
 * puts them on the list, so nobody can sign somebody else up. The answer on
 * the page is the same whether or not the address was on the list already.
 */

/** Long enough to survive a weekend, the same as a listing sent in. */
const CONFIRM_WINDOW_MS = 3 * 24 * 60 * 60 * 1000

/** What People shows on everyone who joined through a box. */
export const NEWSLETTER_TAG = "Newsletter"

/**
 * Whether the site can send the confirm message. With no sender there is no
 * box anywhere, because the link would never arrive. A computer that isn't the
 * live server only writes its emails down, so there the box always shows.
 */
export async function newsletterCanSend(workspaceId: string, database: CustomShellDb = db): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") return true
  if (process.env.CUSTOM_SHELL_RESEND_API_KEY) return true
  const config = await getSendableEmailConfig(workspaceId, database)
  return Boolean(config?.apiKey || (await getAppEmailApiKey(database, workspaceId)))
}

/** Writes down the email and hands back the link's secret, the one moment it is readable. */
export async function createNewsletterSignUp(
  workspaceId: string,
  input: { email: string; source: string },
  database: CustomShellDb = db
): Promise<{ email: string; token: string }> {
  const email = input.email.trim().toLowerCase().slice(0, 255)
  if (!looksLikeEmail(email)) throw new Error("That does not look like an email address.")
  const at = now()
  // Links nobody clicked are of no use once they have run out.
  await database
    .delete(newsletterSignUps)
    .where(
      and(
        eq(newsletterSignUps.workspaceId, workspaceId),
        isNull(newsletterSignUps.confirmedAt),
        lt(newsletterSignUps.expiresAt, at)
      )
    )
  const token = createSecretToken()
  await database.insert(newsletterSignUps).values({
    id: uuid(),
    workspaceId,
    email,
    source: input.source.trim().slice(0, 255),
    tokenHash: hashToken(token),
    expiresAt: new Date(at.getTime() + CONFIRM_WINDOW_MS),
    createdAt: at,
  })
  return { email, token }
}

export async function sendNewsletterConfirmation(
  site: { id: string; name: string; url: string },
  signUp: { email: string; token: string },
  database: CustomShellDb = db
): Promise<void> {
  await sendDirectoryEmail(
    {
      workspaceId: site.id,
      to: signUp.email,
      subject: `Confirm your email for ${site.name}`,
      lines: [
        `You asked for emails from ${site.name}. Click the button to join.`,
        "Every email we send has a link to unsubscribe.",
        "If this was not you, ignore this email and nothing happens.",
      ],
      action: {
        label: "Yes, sign me up",
        url: `${site.url}/api/newsletter-confirm?token=${encodeURIComponent(signUp.token)}`,
      },
    },
    database
  )
}

export type NewsletterConfirm = "joined" | "already" | "expired" | "unknown"

/**
 * Somebody clicked the link: they join People as subscribed, with the
 * Newsletter tag beside the tags they have. Somebody who had opted out is back
 * on the list, because this click is them asking.
 */
export async function confirmNewsletterSignUp(
  token: string,
  database: CustomShellDb = db
): Promise<NewsletterConfirm> {
  return database.transaction(async (tx): Promise<NewsletterConfirm> => {
    const [row] = await tx
      .select()
      .from(newsletterSignUps)
      .where(eq(newsletterSignUps.tokenHash, hashToken(token)))
      .for("update")
    if (!row) return "unknown"
    if (row.confirmedAt) return "already"
    const at = now()
    if (row.expiresAt <= at) return "expired"
    await tx.update(newsletterSignUps).set({ confirmedAt: at }).where(eq(newsletterSignUps.id, row.id))
    // The shell's own save puts the tags it is given in place of the ones a
    // person has, so theirs are read first and kept.
    const [known] = await tx
      .select({ tags: customShellContacts.tags })
      .from(customShellContacts)
      .where(
        and(
          eq(customShellContacts.workspaceId, row.workspaceId),
          sql`lower(${customShellContacts.email}) = ${row.email}`
        )
      )
      .limit(1)
    await upsertWorkspaceContact(
      row.workspaceId,
      {
        email: row.email,
        tags: [...new Set([...(known?.tags ?? []), NEWSLETTER_TAG])],
        source: row.source || NEWSLETTER_TAG,
        status: "subscribed",
      },
      tx
    )
    return "joined"
  })
}

/** The page the link in the message opens. It works with no sign-in and no JavaScript, like the other links in emails. */
export async function newsletterConfirmPage(request: Request, database: CustomShellDb = db): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token") ?? ""
  const outcome = token ? await confirmNewsletterSignUp(token, database) : "unknown"
  const home = { label: "Back to the site", href: "/" }
  switch (outcome) {
    case "joined":
      return plainLinkPage("You are on the list", "Thanks. The next email will come to this address.", 200, home)
    case "already":
      return plainLinkPage("You are already on the list", "There is nothing more to do.", 200, home)
    case "expired":
      return plainLinkPage(
        "That link has run out",
        "Links last three days. Sign up again and we will email you a fresh one.",
        410,
        home
      )
    case "unknown":
      return plainLinkPage(
        "We do not recognise that link",
        "Check you copied the whole address from the email.",
        404,
        home
      )
  }
}
