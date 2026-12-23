import { REAL_ESTATE_DAYS } from "@/lib/real-estate/real-estate-fields"
import { UNPAID_DAYS } from "@/lib/real-estate/real-estate-settings"
import { appUrlFor } from "@/server/app-url"
import { db, type CustomShellDb } from "@/server/db"
import { adminEmails } from "@/server/directory/admins"
import { notifyAdmins, sendDirectoryEmail, type DirectoryEmail } from "@/server/directory/mail"

/**
 * Every email about a property (task real-estate/01), in one file so their
 * words can be read together.
 */

export type SendRealEstateMail = typeof sendDirectoryEmail

/** Sends one, and says whether it went. What it is about is saved already, so a failure is never thrown. */
export async function trySend(email: DirectoryEmail, send: SendRealEstateMail, database: CustomShellDb): Promise<boolean> {
  try {
    return (await send(email, database)).delivered
  } catch (error) {
    console.warn(`[directory real estate] an email was not sent: ${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}

/**
 * To the poster, seven days before a property's days end (Part 7). The link
 * opens a page with one button, because an email scanner opens links and the
 * link alone must change nothing.
 */
export function mailEndingSoon(
  input: {
    site: { name: string }
    property: { workspaceId: string; title: string; deal: "sale" | "rent" }
    to: string
    /** "Mar 22, 2027", in the site's own time. */
    endDay: string
    days: number
    keepUrl: string
  },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `${property.title} comes off ${site.name} on ${input.endDay}`,
      lines: [
        `${property.title} has been on ${site.name} for almost its whole stretch, and it comes off on ${input.endDay}.`,
        `If it is still for ${property.deal === "rent" ? "rent" : "sale"}, keep it up for another ${input.days} days. The new days are added to ${input.endDay}, so nothing is lost by doing it today.`,
        `If it has ${property.deal === "rent" ? "been rented" : "sold"}, do nothing and it comes off by itself.`,
      ],
      action: { label: "Keep it up", url: input.keepUrl },
    },
    send,
    database
  )
}

/** The property and who listed it, as an email names them. */
type PropertyInMail = { workspaceId: string; title: string; deal: "sale" | "rent" }

/** To the admins: an agent or an owner sent a property, or a change to one (Parts 10 and 13). */
export async function tellAdminsAboutRealEstate(
  property: PropertyInMail & { id: string; from: string },
  kind: "new" | "change",
  database: CustomShellDb = db
): Promise<void> {
  const days = REAL_ESTATE_DAYS[property.deal]
  try {
    await notifyAdmins(
      {
        workspaceId: property.workspaceId,
        subject:
          kind === "new"
            ? `New property from ${property.from}: ${property.title}`
            : `A change to ${property.title} from ${property.from}`,
        lines: [
          kind === "new"
            ? `${property.from} sent ${property.title}. Approving it puts it up for ${days} days, or asks them to pay first when it is one they pay for.`
            : `${property.from} asked to change ${property.title}. The property on the site stays as it is until you approve the change.`,
          "It is on the Waiting tab of Real estate.",
        ],
        url: appUrlFor(`/admin/real-estate?tab=waiting&open=${property.id}`),
      },
      await adminEmails(database),
      database
    )
  } catch {
    // It is on the Waiting tab either way.
  }
}

/** To the poster: the admin's answer, with the note. An approval they pay for says what to pay. */
export function mailRealEstateDecision(
  input: {
    site: { name: string }
    property: PropertyInMail
    to: string
    change: boolean
    approved: boolean
    /** Approved and waiting for this much, as "$40". Empty when it is up already. */
    toPay: string
    note: string
    /** The property's page once it is up, or where the poster looks after it. */
    url: string
    urlLabel: string
  },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property, change, approved, note, toPay } = input
  const days = REAL_ESTATE_DAYS[property.deal]
  const lines = !approved
    ? [
        change
          ? `Your change to ${property.title} was not approved. The property on ${site.name} stays as it was.`
          : `${property.title} was not approved, so it is not on ${site.name}.`,
      ]
    : change
      ? [`Your change to ${property.title} was approved, and its page shows it now. Its end date stays the same.`]
      : toPay
        ? [
            `${property.title} was approved. It goes up on ${site.name} for ${days} days as soon as it is paid for.`,
            `It costs ${toPay}. If it is not paid within ${UNPAID_DAYS} days, it comes off the list and nothing is charged.`,
          ]
        : [`${property.title} was approved. It is on ${site.name} for ${days} days from today.`]
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `${change ? "Your change to " : ""}${property.title} was ${approved ? "" : "not "}approved`,
      lines: [...lines, ...(note ? [`The admin wrote: ${note}`] : [])],
      action: { label: input.urlLabel, url: input.url },
    },
    send,
    database
  )
}

/**
 * To somebody who used Post a property: prove the address is theirs (Part 13).
 * A failure is thrown, unlike every other email here. Without this one the
 * property can never be confirmed, so the form has to be told it did not go.
 */
export async function mailConfirmRealEstate(
  input: { site: { name: string }; property: PropertyInMail; to: string; confirmUrl: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<void> {
  const { site, property } = input
  await send(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `Confirm your email to send ${property.title}`,
      lines: [
        `You sent ${property.title} to ${site.name}. Confirm this address and it goes to the admin, who reads each one before it goes up.`,
        "The link works for three days.",
        "If you did not send it, somebody typed your address into the form. You can ignore this email, and nothing is posted.",
      ],
      action: { label: "Confirm my email", url: input.confirmUrl },
    },
    database
  )
}

/** To the poster: the payment arrived and the property is up, or it has another stretch. */
export function mailRealEstatePaid(
  input: {
    site: { name: string }
    property: PropertyInMail
    to: string
    kept: boolean
    /** "Mar 22, 2027", in the site's own time. */
    endDay: string
    url: string
    /** A poster with no account: where they look after it. Nobody else should have it. */
    privateUrl: string
  },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: input.kept ? `${property.title} stays up until ${input.endDay}` : `${property.title} is on ${site.name}`,
      lines: [
        input.kept
          ? `Thanks, the payment arrived. ${property.title} stays on ${site.name} until ${input.endDay}.`
          : `Thanks, the payment arrived. ${property.title} is on ${site.name} until ${input.endDay}.`,
        ...(input.privateUrl
          ? [
              `Your private page marks it as ${property.deal === "rent" ? "rented" : "sold"} or takes it down: ${input.privateUrl}`,
              "Anybody with that link can do the same, so please do not forward this email.",
            ]
          : []),
      ],
      action: { label: "See the property", url: input.url },
    },
    send,
    database
  )
}

/** To the poster: an approved property went unpaid for 14 days and is off the list (Part 12). */
export function mailRealEstateUnpaid(
  input: { site: { name: string }; property: PropertyInMail; to: string; url: string; urlLabel: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `${property.title} was not paid for`,
      lines: [
        `${property.title} was approved for ${site.name} ${UNPAID_DAYS} days ago and has not been paid for, so it is not going up. Nothing was charged.`,
        "If you still want it on the site, send it again and it will be read again.",
      ],
      action: { label: input.urlLabel, url: input.url },
    },
    send,
    database
  )
}

/** To a poster with no account: a new private link, after an admin ended the old one. */
export function mailRealEstatePrivateLink(
  input: { site: { name: string }; property: PropertyInMail; to: string; privateUrl: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `Your new private link for ${property.title}`,
      lines: [
        `This is a new private link for ${property.title} on ${site.name}. The link in earlier emails no longer works.`,
        "Anybody with this link can look after the property, so please do not forward this email.",
      ],
      action: { label: "Open my property", url: input.privateUrl },
    },
    send,
    database
  )
}
