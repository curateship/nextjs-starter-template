import { dayText } from "@/lib/real-estate/real-estate-fields"
import { notGoingAheadWords } from "@/lib/real-estate/rental-application-fields"
import { db, type CustomShellDb } from "@/server/db"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { trySend, type SendRealEstateMail } from "@/server/real-estate/real-estate-mail"

/**
 * Every email about an enquiry, a viewing or a rental application (task
 * real-estate/01, Parts 32, 36 and 37), in one file so their words can be read
 * together.
 *
 * An email to a visitor never repeats what was typed into a form, because
 * anybody can type somebody else's address into one
 * (`workspace/docs/message-the-owner.md`).
 */

type Site = { name: string }
type Property = { workspaceId: string; title: string }
type Link = { label: string; url: string }

const paragraphs = (text: string) => text.split("\n").filter((line) => line.trim())

const NOT_YOU = "somebody typed your address into the form."

/** To the poster: who asked and what they wrote. Reply goes to the visitor. */
export function mailEnquiryToPoster(
  input: {
    site: Site
    property: Property
    to: string
    from: { name: string; email: string; message: string; wantsViewing: boolean; unitName: string }
    /** Where the poster opens it, when they have somewhere signed-in to. */
    open: Link | null
  },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property, from } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      replyTo: from.email,
      subject: `${from.name} asked about ${property.title}`,
      lines: [
        `${from.name} asked about ${property.title}${from.unitName ? `, unit ${from.unitName}` : ""} on ${site.name}:`,
        ...paragraphs(from.message),
        ...(from.wantsViewing ? [`${from.name} would like a viewing.`] : []),
        `Reply to this email to answer ${from.name} at ${from.email}. Your reply goes straight to them.`,
      ],
      ...(input.open ? { action: input.open } : {}),
    },
    send,
    database
  )
}

/** To the visitor: it arrived. */
export function mailEnquiryReceived(
  input: { site: Site; property: Property; to: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `Your message about ${property.title} was sent`,
      lines: [
        `We passed your message about ${property.title} on to whoever posted it on ${site.name}.`,
        "If they answer, the reply comes to this address from them.",
        `If you did not write to them, ${NOT_YOU} You can ignore this email.`,
      ],
    },
    send,
    database
  )
}

/** To the poster: somebody booked one of their viewing times. Reply goes to the visitor. */
export function mailViewingToPoster(
  input: { site: Site; property: Property; to: string; visitor: { name: string; email: string }; when: string; open: Link | null },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property, visitor } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      replyTo: visitor.email,
      subject: `${visitor.name} booked a viewing of ${property.title}`,
      lines: [
        `${visitor.name} booked a viewing of ${property.title} for ${input.when}, on ${site.name}.`,
        `Reply to this email to write to ${visitor.name} at ${visitor.email}.`,
        "Their own email has a link to cancel, and you are told if they use it.",
      ],
      ...(input.open ? { action: input.open } : {}),
    },
    send,
    database
  )
}

/** To the visitor: the time is theirs, with the link that cancels it. */
export function mailViewingBooked(
  input: { property: Property; to: string; when: string; pageUrl: string; cancelUrl: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `Your viewing of ${property.title} is booked`,
      lines: [
        `You are booked to see ${property.title} on ${input.when}.`,
        `Its page is ${input.pageUrl}`,
        "If you can't come, cancel with the button so somebody else can take the time.",
        `If you did not book this, ${NOT_YOU} The button cancels it.`,
      ],
      action: { label: "Cancel my viewing", url: input.cancelUrl },
    },
    send,
    database
  )
}

/** To everybody who booked a time its poster moved. */
export function mailViewingMoved(
  input: { property: Property; to: string; was: string; when: string; cancelUrl: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `Your viewing of ${property.title} has moved`,
      lines: [
        `Your viewing of ${property.title} has moved from ${input.was} to ${input.when}.`,
        "If the new time does not suit you, cancel with the button.",
      ],
      action: { label: "Cancel my viewing", url: input.cancelUrl },
    },
    send,
    database
  )
}

/** To everybody who booked a time its poster took away. */
export function mailViewingCalledOff(
  input: { property: Property; to: string; when: string; pageUrl: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `Your viewing of ${property.title} is cancelled`,
      lines: [
        `Your viewing of ${property.title} on ${input.when} was cancelled by whoever posted it.`,
        "Its page shows the times that can still be booked.",
      ],
      action: { label: "See the property", url: input.pageUrl },
    },
    send,
    database
  )
}

/** To the poster: a visitor used their link, and the time can be booked again. */
export function mailViewingCancelledByVisitor(
  input: { property: Property; to: string; name: string; when: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `${input.name} cancelled their viewing of ${property.title}`,
      lines: [
        `${input.name} cancelled their viewing of ${property.title} on ${input.when}. The time can be booked again.`,
      ],
    },
    send,
    database
  )
}

/** To the poster: who applied to rent and what they answered. Reply goes to the applicant. */
export function mailRentalApplicationToPoster(
  input: {
    site: Site
    property: Property
    to: string
    applicant: {
      name: string
      email: string
      phone: string
      moveIn: string
      people: number
      rentedBefore: string
      references: string
      creditCheckOk: boolean
      income: string
    }
    files: number
    open: Link | null
  },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property, applicant, files } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      replyTo: applicant.email,
      subject: `${applicant.name} applied to rent ${property.title}`,
      lines: [
        `${applicant.name} applied to rent ${property.title} on ${site.name}.`,
        `Phone: ${applicant.phone}`,
        `Wants to move in: ${dayText(applicant.moveIn)}`,
        `People: ${applicant.people}`,
        "Where they have rented before:",
        ...paragraphs(applicant.rentedBefore),
        "References:",
        ...paragraphs(applicant.references),
        applicant.creditCheckOk ? "They agree to a credit check." : "They did not agree to a credit check.",
        ...(applicant.income ? [`Income: ${applicant.income}`] : []),
        ...(files
          ? [
              `They sent ${files === 1 ? "a file" : `${files} files`}. Open the application to download ${files === 1 ? "it" : "them"}. Nothing checks files for viruses, so open ${files === 1 ? "it" : "them"} with care.`,
            ]
          : []),
        `Reply to this email to answer ${applicant.name} at ${applicant.email}.`,
      ],
      ...(input.open ? { action: input.open } : {}),
    },
    send,
    database
  )
}

/** To the applicant: it arrived. */
export function mailRentalApplicationReceived(
  input: { site: Site; property: Property; to: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, property } = input
  return trySend(
    {
      workspaceId: property.workspaceId,
      to: input.to,
      subject: `Your application to rent ${property.title} was sent`,
      lines: [
        `Your application to rent ${property.title} went to whoever posted it on ${site.name}.`,
        "If they want to talk to you, they will write to this address or call.",
        `If you did not apply, ${NOT_YOU} You can ignore this email.`,
      ],
    },
    send,
    database
  )
}

/** To an applicant marked Not going ahead, only when "Email them too" was ticked. */
export function mailNotGoingAhead(
  input: { site: Site; property: Property; to: string },
  send: SendRealEstateMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  return trySend(
    {
      workspaceId: input.property.workspaceId,
      to: input.to,
      subject: `About your application to rent ${input.property.title}`,
      lines: [notGoingAheadWords(input.property), `This was sent by ${input.site.name}.`],
    },
    send,
    database
  )
}
