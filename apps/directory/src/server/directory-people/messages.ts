import { and, eq } from "drizzle-orm"

import { PERSON_MESSAGES_CLOSED } from "@/lib/directory/owner-message-sentences"
import { personName } from "@/lib/directory-people/person-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { listedPeopleOnSite } from "@/server/directory-people/access"
import { PERSON_CLAIM_ERRORS } from "@/server/directory-people/claims"
import { directoryPeople, directoryPersonClaims } from "@/server/directory-people/schema"
import { readPeopleSettings } from "@/server/directory-people/settings"
import type { sendDirectoryEmail } from "@/server/directory/mail"
import { cleanOwnerMessageInput, passMessageOn, type OwnerMessageInput } from "@/server/directory/owner-messages"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"

/**
 * Messaging a person through their page (task people/01, Part 54). It is
 * "Message the owner" for a person, with the same limits, the same copy that
 * never repeats the words, and the same emptying after 30 days
 * (`server/directory/owner-messages.ts`). Their address never leaves the
 * server.
 */

/**
 * Who a message to this person goes to, or null when it goes to nobody: they
 * are on the site, the site has the switch on, and somebody holds the page
 * and hasn't turned messages off.
 */
async function whoReads(siteId: string, personId: string, database: CustomShellDb) {
  if (!(await readPeopleSettings(siteId, database)).messages) return null
  const [row] = await database
    .select({ person: directoryPeople, email: directoryPersonClaims.contactEmail, userId: directoryPersonClaims.userId })
    .from(directoryPeople)
    .innerJoin(
      directoryPersonClaims,
      and(eq(directoryPersonClaims.personId, directoryPeople.id), eq(directoryPersonClaims.status, "approved"))
    )
    .where(
      and(listedPeopleOnSite(siteId), eq(directoryPeople.id, personId), eq(directoryPersonClaims.takesMessages, true))
    )
    .limit(1)
  return row ? { name: personName(row.person), slug: row.person.slug, email: row.email, userId: row.userId } : null
}

/** Whether the page shows its message button. It says yes or no and never who. */
export async function personTakesMessages(siteId: string, personId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await whoReads(siteId, personId, database)) !== null
}

/** One visitor's message to a person. */
export async function sendPersonMessage(
  site: { id: string; name: string; url: string },
  personId: string,
  input: OwnerMessageInput,
  options: { database?: CustomShellDb; send?: typeof sendDirectoryEmail; timestamp?: Date } = {}
): Promise<void> {
  const from = cleanOwnerMessageInput(input)
  const person = await whoReads(site.id, personId, options.database ?? db)
  if (!person) throw new Error(PERSON_MESSAGES_CLOSED)
  const { name, email, message } = from
  await passMessageOn(
    {
      siteId: site.id,
      about: { personId },
      from,
      to: {
        to: person.email,
        subject: `${name} sent you a message on ${site.name}`,
        lines: [
          `${name} wrote to you through your page on ${site.name}:`,
          ...message.split(/\r?\n/).filter((line) => line.trim()),
          `Reply to this email to answer ${name} at ${email}. Your reply goes straight to them, and ${site.name} does not see it.`,
          `${site.name} passed this on because you look after the page. It never shows your email address to visitors. You can turn messages off in your dashboard.`,
        ],
        action: { label: "Open your page", url: `${site.url}/people/${person.slug}` },
      },
      copy: {
        subject: `Your message to ${person.name} was sent`,
        lines: [
          `We passed your message on to ${person.name} on ${site.name}.`,
          "If they answer, the reply comes to this address from them.",
          "If you did not write to them, somebody typed your address into the form. You can ignore this email.",
        ],
      },
      bell: { to: { userId: person.userId }, text: `New message to ${person.name}` },
    },
    options
  )
}

/** Their own switch on the business dashboard. It counts at once, with no approval. */
export async function setTakesMessages(userId: string, claimId: string, on: boolean, database: CustomShellDb = db): Promise<void> {
  const [row] = await database
    .update(directoryPersonClaims)
    .set({ takesMessages: on, updatedAt: now() })
    .where(
      and(
        eq(directoryPersonClaims.id, claimId),
        eq(directoryPersonClaims.userId, userId),
        eq(directoryPersonClaims.status, "approved")
      )
    )
    .returning({ siteId: directoryPersonClaims.workspaceId })
  if (!row) throw new Error(PERSON_CLAIM_ERRORS.notYours)
  clearPublicDirectoryCache(row.siteId)
}
