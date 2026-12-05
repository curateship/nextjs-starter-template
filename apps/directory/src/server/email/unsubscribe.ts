import { createHmac, timingSafeEqual } from "node:crypto"
import { and, eq, isNull } from "drizzle-orm"

import { resolveAppName } from "@/lib/branding"
import { escapeHtml } from "@/lib/email/escape-html"
import { appUrlFor } from "@/server/app-url"
import { db, type CustomShellDb } from "@/server/db"
import { emailBrandName } from "@/server/email/branding"
import {
  customShellAutomationDeliveries,
  customShellContacts,
  customShellUsers,
} from "@/server/schema"
import { now } from "@/server/auth/security"
import { readShellGlobals } from "@/server/shell-settings"

/**
 * Signed one-click unsubscribe links.
 *
 * The token is a signature over the contact's id, made with the same secret
 * the app already uses to encrypt stored keys. Without it, anybody who worked
 * out the link format could unsubscribe anybody else by guessing ids.
 */

function signingKey() {
  const secret = process.env.CUSTOM_SHELL_SECRET_ENCRYPTION_KEY
  if (!secret) throw new Error("ENCRYPTION_NOT_CONFIGURED")
  return secret
}

/**
 * Whether unsubscribe links can be built at all.
 *
 * Asked once before a send starts rather than discovered per recipient: the
 * signing key is missing or it is not, and finding out halfway through a batch
 * only produces a broadcast that retries forever and delivers nothing.
 */
export function canBuildUnsubscribeLinks() {
  return Boolean(process.env.CUSTOM_SHELL_SECRET_ENCRYPTION_KEY)
}

function unsubscribeToken(contactId: string) {
  return createHmac("sha256", signingKey())
    .update(`unsubscribe:${contactId}`, "utf8")
    .digest("hex")
    .slice(0, 32)
}

export function verifyUnsubscribeToken(contactId: string, token: string) {
  const expected = Buffer.from(unsubscribeToken(contactId), "utf8")
  const provided = Buffer.from(token, "utf8")
  // Compared in constant time so the answer cannot be worked out a character
  // at a time from how long the check took.
  return (
    expected.length === provided.length && timingSafeEqual(expected, provided)
  )
}

/**
 * The email a link came from, signed on its own beside the person's token.
 *
 * An automation or sequence email adds `d`, its delivery id, and `s`, a
 * signature over the person and that id, so the unsubscribe is counted on that
 * email (Tyler, 22 Nov 2026: "unsubscribed per email"). `t` stays exactly what
 * it always was, so links in emails sent before this keep working with no
 * second path, and a newsletter's link carries no `d` at all.
 */
function deliveryToken(person: string, deliveryId: string) {
  return createHmac("sha256", signingKey())
    .update(`unsubscribe-delivery:${person}:${deliveryId}`, "utf8")
    .digest("hex")
    .slice(0, 32)
}

function verifyDeliveryToken(person: string, deliveryId: string, token: string) {
  const expected = Buffer.from(deliveryToken(person, deliveryId), "utf8")
  const provided = Buffer.from(token, "utf8")
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

function withDelivery(params: URLSearchParams, person: string, deliveryId?: string) {
  if (!deliveryId) return params
  params.set("d", deliveryId)
  params.set("s", deliveryToken(person, deliveryId))
  return params
}

export function buildUnsubscribeUrl(contactId: string, deliveryId?: string) {
  const params = withDelivery(
    new URLSearchParams({ c: contactId, t: unsubscribeToken(contactId) }),
    `c:${contactId}`,
    deliveryId
  )
  return appUrlFor(`/unsubscribe?${params.toString()}`)
}

/**
 * An account's link out of automated mail. Accounts are emailed at their own
 * address, not as subscribers (Tyler, 9 Nov 2026: "users and subscribers are
 * also seperate"), so their way out turns automated mail off on the account
 * itself. Signed over its own word, so a subscriber's link can never be
 * replayed as an account's or the other way round.
 */
function accountUnsubscribeToken(userId: string) {
  return createHmac("sha256", signingKey())
    .update(`account-mail-off:${userId}`, "utf8")
    .digest("hex")
    .slice(0, 32)
}

function verifyAccountUnsubscribeToken(userId: string, token: string) {
  const expected = Buffer.from(accountUnsubscribeToken(userId), "utf8")
  const provided = Buffer.from(token, "utf8")
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

export function buildAccountUnsubscribeUrl(userId: string, deliveryId?: string) {
  const params = withDelivery(
    new URLSearchParams({ a: userId, t: accountUnsubscribeToken(userId) }),
    `a:${userId}`,
    deliveryId
  )
  return appUrlFor(`/unsubscribe?${params.toString()}`)
}

/**
 * Marks the one automation email the link came from, first time only. The
 * person check means a valid link can only ever mark that person's own email.
 */
async function stampDeliveryUnsubscribe(
  deliveryId: string,
  owner: { contactId: string } | { userId: string },
  timestamp: Date,
  database: CustomShellDb
) {
  await database
    .update(customShellAutomationDeliveries)
    .set({ unsubscribedAt: timestamp })
    .where(
      and(
        eq(customShellAutomationDeliveries.id, deliveryId),
        "contactId" in owner
          ? eq(customShellAutomationDeliveries.contactId, owner.contactId)
          : eq(customShellAutomationDeliveries.userId, owner.userId),
        isNull(customShellAutomationDeliveries.unsubscribedAt)
      )
    )
}

/** Takes a counted unsubscribe off the email again, when the person came back. */
async function clearDeliveryUnsubscribe(
  deliveryId: string,
  owner: { contactId: string } | { userId: string },
  database: CustomShellDb
) {
  await database
    .update(customShellAutomationDeliveries)
    .set({ unsubscribedAt: null })
    .where(
      and(
        eq(customShellAutomationDeliveries.id, deliveryId),
        "contactId" in owner
          ? eq(customShellAutomationDeliveries.contactId, owner.contactId)
          : eq(customShellAutomationDeliveries.userId, owner.userId)
      )
    )
}

/** A button on the page: a plain form posting back to the same signed link. */
type PageButton = { label: string; action: "unsubscribe" | "resubscribe"; quiet?: boolean }

/**
 * A plain, self-contained page rather than the app's own shell: this is opened
 * from inside a mail client, often by somebody who has never signed in, and it
 * has to render with no JavaScript and no session. A button is a form posting
 * to the same signed address, so it works with no script at all.
 */
function htmlResponse(
  title: string,
  message: string,
  status: number,
  button?: { to: string } & PageButton
) {
  const form = button
    ? `<form method="post" action="${escapeHtml(button.to)}" style="margin:24px 0 0 0;"><input type="hidden" name="action" value="${button.action}"><button type="submit" style="font:inherit;font-size:14px;font-weight:500;padding:8px 16px;border-radius:8px;cursor:pointer;${
        button.quiet
          ? "background:#ffffff;color:#111827;border:1px solid #d1d5db;"
          : "background:#111827;color:#ffffff;border:1px solid #111827;"
      }">${escapeHtml(button.label)}</button></form>`
    : ""
  const body = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:48px 20px;font-family:system-ui,-apple-system,sans-serif;background-color:#f4f4f5;"><div style="max-width:420px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:32px;text-align:center;"><h1 style="margin:0 0 8px 0;font-size:20px;color:#111827;">${escapeHtml(title)}</h1><p style="margin:0;font-size:14px;line-height:1.6;color:#4b5563;">${escapeHtml(message)}</p>${form}</div></body></html>`
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  })
}

const BAD_LINK = [
  "That link did not work",
  "This unsubscribe link is not one we recognise. If you got here from an email, try the link in the most recent one.",
] as const

/**
 * What the request asks for. Opening the link (GET) only asks: email
 * scanners open every link in a message before anybody reads it, and a page
 * that unsubscribed on opening took people off lists they never left. A POST
 * unsubscribes, whether it is the page's button or the inbox's own one-click
 * button (`List-Unsubscribe=One-Click`, which carries no `action`), unless the
 * page's "Subscribe again" sent `action=resubscribe`.
 */
async function requestedAction(request: Request): Promise<"ask" | "unsubscribe" | "resubscribe"> {
  if (request.method !== "POST") return "ask"
  try {
    const form = await request.formData()
    return form.get("action") === "resubscribe" ? "resubscribe" : "unsubscribe"
  } catch {
    // A body that is not a form (or none) is the inbox's one-click.
    return "unsubscribe"
  }
}

/**
 * Takes somebody off the list, or puts them back.
 *
 * No sign-in and no origin check, on purpose: the link is followed from an
 * email, and some inboxes fire it themselves with a POST before anybody has
 * clicked anything. The signature on the address is what makes that safe: it
 * is the only thing proving the link was one we sent, and it means the request
 * can only ever change the one person the link was built for.
 *
 * Unsubscribing twice is not an error. Whoever followed the link wants to be
 * off the list, and they are, so they get the same page either way.
 */
export async function handleUnsubscribeRequest(
  request: Request,
  database: CustomShellDb = db
) {
  const url = new URL(request.url)
  const contactId = url.searchParams.get("c") ?? ""
  const userId = url.searchParams.get("a") ?? ""
  const token = url.searchParams.get("t") ?? ""
  const deliveryId = url.searchParams.get("d") ?? ""
  const deliverySignature = url.searchParams.get("s") ?? ""
  // The page's buttons post back to this same signed address.
  const to = `${url.pathname}${url.search}`
  // A `d` that does not carry its own valid signature was changed by hand, so
  // the whole link is refused rather than quietly counted on no email.
  const deliveryOk = (person: string) =>
    !deliveryId ||
    (deliveryId.length <= 36 && verifyDeliveryToken(person, deliveryId, deliverySignature))

  // An account's link: automated mail goes off for that account. System
  // emails (verify, reset and the like) still go; they are not marketing.
  if (userId) {
    if (
      userId.length > 36 ||
      !token ||
      !verifyAccountUnsubscribeToken(userId, token) ||
      !deliveryOk(`a:${userId}`)
    ) {
      return htmlResponse(...BAD_LINK, 400)
    }
    const [account] = await database
      .select({ id: customShellUsers.id, off: customShellUsers.automatedMailOffAt })
      .from(customShellUsers)
      .where(eq(customShellUsers.id, userId))
      .limit(1)
    if (!account) {
      return htmlResponse("Nothing to do", "This account no longer exists, so there is nothing to turn off.", 404)
    }
    const brand = resolveAppName((await readShellGlobals(database)).appName)
    const action = await requestedAction(request)
    if (action === "ask") {
      return htmlResponse(
        `Turn off automated emails from ${brand}?`,
        "Emails about your account, such as a password reset, still come when you ask for them.",
        200,
        { to, label: "Turn them off", action: "unsubscribe" }
      )
    }
    const timestamp = now()
    if (action === "resubscribe") {
      await database
        .update(customShellUsers)
        .set({ automatedMailOffAt: null })
        .where(eq(customShellUsers.id, userId))
      if (deliveryId) await clearDeliveryUnsubscribe(deliveryId, { userId }, database)
      return htmlResponse(`Automated emails from ${brand} are back on`, "You will get emails like this one again.", 200)
    }
    if (!account.off) {
      await database
        .update(customShellUsers)
        .set({ automatedMailOffAt: timestamp })
        .where(eq(customShellUsers.id, userId))
    }
    if (deliveryId) {
      await stampDeliveryUnsubscribe(deliveryId, { userId }, timestamp, database)
    }
    return htmlResponse(
      `Automated emails from ${brand} are off`,
      "You will not get any more emails like this one. Emails about your account, such as a password reset, still come when you ask for them.",
      200,
      { to, label: "Turn them back on", action: "resubscribe", quiet: true }
    )
  }

  if (
    !contactId ||
    contactId.length > 36 ||
    !token ||
    !verifyUnsubscribeToken(contactId, token) ||
    !deliveryOk(`c:${contactId}`)
  ) {
    return htmlResponse(...BAD_LINK, 400)
  }

  const [contact] = await database
    .select({
      id: customShellContacts.id,
      status: customShellContacts.status,
      workspaceId: customShellContacts.workspaceId,
    })
    .from(customShellContacts)
    .where(eq(customShellContacts.id, contactId))
    .limit(1)

  if (!contact) {
    return htmlResponse(
      "Nothing to do",
      "This address is not on the list any more, so there is nothing to unsubscribe.",
      404
    )
  }

  // The name the emails were sent under, so somebody on several lists knows
  // which one this was.
  const brand = await emailBrandName(contact.workspaceId, database)
  const action = await requestedAction(request)
  if (action === "ask") {
    return htmlResponse(
      `Unsubscribe from ${brand}?`,
      `Press the button and you will not get any more emails from ${brand}.`,
      200,
      { to, label: "Unsubscribe", action: "unsubscribe" }
    )
  }

  const timestamp = now()
  if (action === "resubscribe") {
    // Only an unsubscribe is undone here. A bounced or complained address
    // stays as it is: putting it back would mail an address that refused.
    if (contact.status === "unsubscribed") {
      await database
        .update(customShellContacts)
        .set({ status: "subscribed", unsubscribedAt: null, updatedAt: timestamp })
        .where(eq(customShellContacts.id, contactId))
    }
    if (deliveryId) await clearDeliveryUnsubscribe(deliveryId, { contactId }, database)
    return htmlResponse(`You are back on the ${brand} list`, `You will get emails from ${brand} again.`, 200)
  }

  if (deliveryId) {
    await stampDeliveryUnsubscribe(deliveryId, { contactId }, timestamp, database)
  }
  if (contact.status !== "unsubscribed") {
    await database
      .update(customShellContacts)
      .set({
        status: "unsubscribed",
        unsubscribedAt: timestamp,
        updatedAt: timestamp,
      })
      .where(eq(customShellContacts.id, contactId))
  }

  return htmlResponse(
    `You are off the ${brand} list`,
    `You will not get any more emails from ${brand}. Nothing else to do.`,
    200,
    { to, label: "Subscribe again", action: "resubscribe", quiet: true }
  )
}
