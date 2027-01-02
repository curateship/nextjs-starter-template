import { eq } from "drizzle-orm"
import type Stripe from "stripe"

import { wallClockAt } from "@/lib/events/event-time"
import { dayText } from "@/lib/real-estate/real-estate-fields"
import { feeText } from "@/lib/real-estate/real-estate-settings"
import { db, type CustomShellDb } from "@/server/db"
import { siteTimeZone } from "@/server/directory/settings"
import { prepareFeaturedPropertiesForDeletion } from "@/server/directory/featured"
import { siteForJobs } from "@/server/jobs/site"
import { ringBell } from "@/server/my-dashboard/notices"
import {
  closeOpenCheckouts,
  postingPaymentFromEvent,
  returnUnpaidRealEstate,
  type PostingPayment,
  type PostingStripe,
} from "@/server/real-estate/posting-fee"
import {
  approveRealEstate,
  deleteRealEstate,
  findRealEstate,
  REAL_ESTATE_ERRORS,
  rejectRealEstate,
  type RealEstateDecision,
  type SiteRealEstate,
} from "@/server/real-estate/real-estate"
import {
  mailRealEstateDecision,
  mailRealEstatePaid,
  mailRealEstateUnpaid,
  type SendRealEstateMail,
} from "@/server/real-estate/real-estate-mail"
import { manageUrlFor } from "@/server/real-estate/submissions"
import { customShellUsers } from "@/server/schema"

/**
 * An admin's answer and a payment's arrival, each followed by the email to
 * whoever posted the property (task real-estate/01, Parts 10, 12 and 13).
 * What happened is saved first, and a failed email never undoes it.
 */

type Site = { id: string; name: string; url: string }

/** The agent's Properties page, opened at the listing it was posted through: an owner can have several. */
const ownersProperties = ({ lister }: Pick<SiteRealEstate, "lister">) =>
  `/my/business/properties${lister.listingId ? `?listing=${lister.listingId}` : ""}` as const

/**
 * Where an email about this property goes, and where its poster looks after
 * it: the business dashboard for an agent, their private page for somebody with no
 * account. Null for an admin's own property, which nobody is emailed about.
 */
async function posterOf(
  site: Site,
  property: Pick<SiteRealEstate, "id" | "source" | "ownerUserId" | "posterEmail" | "lister">,
  database: CustomShellDb = db
): Promise<{ to: string; homeUrl: string; homeLabel: string; privateUrl: string } | null> {
  if (property.source === "form") {
    const privateUrl = await manageUrlFor(site.url, site.id, property.id, database)
    return property.posterEmail && privateUrl
      ? { to: property.posterEmail, homeUrl: privateUrl, homeLabel: "Open my property", privateUrl }
      : null
  }
  if (property.source !== "listing" || !property.ownerUserId) return null
  const [owner] = await database
    .select({ email: customShellUsers.email })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, property.ownerUserId))
    .limit(1)
  return owner ? { to: owner.email, homeUrl: `${site.url}${ownersProperties(property)}`, homeLabel: "Open your dashboard", privateUrl: "" } : null
}

/** The decision, then the email about it. `emailed` is whether the poster was actually told. */
export async function decideRealEstate(
  site: Site,
  id: string,
  input: { approve: boolean; note?: string; adminId: string },
  options: { database?: CustomShellDb; send?: SendRealEstateMail; at?: Date } = {}
): Promise<RealEstateDecision & { emailed: boolean }> {
  const database = options.database ?? db
  const sent = await findRealEstate(site.id, id, database)
  if (!sent) throw new Error(REAL_ESTATE_ERRORS.gone)
  const decided = input.approve
    ? await approveRealEstate(site.id, id, input.adminId, database, options.at)
    : await rejectRealEstate(site.id, id, input.note ?? "", input.adminId, database, options.at)

  if (sent.source === "listing") {
    await ringBell(
      {
        siteId: site.id,
        to: { userId: sent.ownerUserId },
        text: `${decided.change ? "Your change to " : ""}${sent.title} was ${decided.approved ? "" : "not "}approved`,
        href: ownersProperties(sent),
      },
      database
    )
  }
  const poster = await posterOf(site, sent, database)
  if (!poster) return { ...decided, emailed: false }
  const live = decided.approved ? await findRealEstate(site.id, decided.propertyId, database) : null
  const up = live?.status === "active"
  const emailed = await mailRealEstateDecision(
    {
      site,
      property: { workspaceId: site.id, title: sent.title, deal: sent.deal },
      to: poster.to,
      change: decided.change,
      approved: decided.approved,
      toPay: decided.unpaid && live?.feeCents && live.feeCurrency ? feeText(live.feeCents, live.feeCurrency) : "",
      note: input.approve ? "" : (input.note ?? "").trim(),
      url: up ? `${site.url}/real-estate/${live.slug}` : poster.homeUrl,
      urlLabel: up ? "See the property" : decided.unpaid ? "Pay and put it up" : poster.homeLabel,
    },
    options.send,
    database
  )
  return { ...decided, emailed }
}

/** A payment went through: tells the poster once, however many times Stripe and the browser both say so. */
/**
 * An admin's delete. A Stripe page still open for one of the properties is
 * closed first, and a property paid for a moment ago is kept and goes up.
 */
export async function deleteRealEstateForAdmin(
  workspaceId: string,
  ids: string[],
  options: { database?: CustomShellDb; client?: PostingStripe; at?: Date } = {}
): Promise<{ done: string[]; kept: string[] }> {
  // An agent paying to feature one of them is settled first: an open payment would stop the delete with nothing to say why.
  await prepareFeaturedPropertiesForDeletion(workspaceId, ids, options.database)
  const paid = new Set(await closeOpenCheckouts(workspaceId, { ids }, options))
  const answer = await deleteRealEstate(
    workspaceId,
    ids.filter((id) => !paid.has(id)),
    options.database
  )
  return { done: answer.done, kept: [...answer.kept, ...paid] }
}

export async function tellPosterAboutPayment(
  payment: PostingPayment,
  options: { database?: CustomShellDb; send?: SendRealEstateMail } = {}
): Promise<void> {
  if (payment.outcome !== "up" || !payment.fresh) return
  const database = options.database ?? db
  const property = await findRealEstate(payment.workspaceId, payment.propertyId, database)
  if (!property?.endsAt) return
  const site = await siteForJobs(payment.workspaceId, database)
  const poster = await posterOf(site, property, database)
  if (!poster) return
  const timeZone = await siteTimeZone(site.id, database)
  await mailRealEstatePaid(
    {
      site,
      property: { workspaceId: site.id, title: property.title, deal: property.deal },
      to: poster.to,
      kept: payment.kept,
      endDay: dayText(wallClockAt(timeZone, property.endsAt).slice(0, 10)),
      url: `${site.url}/real-estate/${property.slug}`,
      privateUrl: poster.privateUrl,
    },
    options.send,
    database
  )
}

/**
 * Directory's answer to Stripe's own message about a finished checkout: true
 * when it was for a property, which the shell then leaves alone.
 */
export async function handleRealEstateStripeEvent(
  event: Stripe.Event,
  options: { database?: CustomShellDb; send?: SendRealEstateMail; at?: Date } = {}
): Promise<boolean> {
  const payment = await postingPaymentFromEvent(event, options.database, options.at)
  if (!payment) return false
  await tellPosterAboutPayment(payment, options)
  return true
}

/** The background's turn: approved properties nobody paid for in 14 days go back, and each poster is told. */
export async function returnUnpaidAndTell(
  database: CustomShellDb = db,
  at?: Date,
  send?: SendRealEstateMail
): Promise<number> {
  const moved = await returnUnpaidRealEstate(database, at)
  for (const row of moved) {
    const property = await findRealEstate(row.workspaceId, row.id, database)
    if (!property) continue
    const site = await siteForJobs(row.workspaceId, database)
    const poster = await posterOf(site, property, database)
    if (!poster) continue
    await mailRealEstateUnpaid(
      {
        site,
        property: { workspaceId: site.id, title: property.title, deal: property.deal },
        to: poster.to,
        url: poster.homeUrl,
        urlLabel: poster.homeLabel,
      },
      send,
      database
    )
  }
  return moved.length
}
