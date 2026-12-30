import { db } from "@/server/db"
import { plainLinkPage as page } from "@/server/directory/plain-page"
import {
  tellAdminsAboutClaim,
  tellAdminsAboutPerson,
  tellAdminsAboutSubmission,
  tellAdminsAboutTip,
} from "@/server/directory/notify"
import { listOfWords } from "@/lib/directory/awards"
import { verifyTip } from "@/server/city-tracker/tips"
import { confirmBallot } from "@/server/directory/awards"
import { verifyClaim } from "@/server/directory/claims"
import {
  listingTitlesFor,
  verifySubmission,
} from "@/server/directory/submissions"
import { verifyPersonClaim } from "@/server/directory-people/claims"
import { verifyPersonSuggestion } from "@/server/directory-people/suggestions"
import { tellAdminsAboutPostedProperty } from "@/server/real-estate/posting-site"
import { confirmPostedRealEstate, manageUrlFor } from "@/server/real-estate/submissions"

/**
 * The link at the bottom of a "confirm your email" message: a submission, a
 * claim, a readers' choice ballot, a property, a person, or a City tracker tip.
 *
 * No sign-in and no origin check, and both on purpose: this is opened from
 * inside a mail client, often by somebody who has never had an account here.
 * The unguessable token in the address is what stands in for both — it is the
 * only thing proving the link is one this app sent to that address.
 *
 * It answers with a plain self-contained page rather than the app's shell, for
 * the same reason the unsubscribe link does: it has to render with no
 * JavaScript and no session. `plain-page.ts` draws it.
 */

/** For one an admin has already answered: it is no longer waiting. */
const ALREADY_CONFIRMED = "Your email address was confirmed the first time you opened this link. There is nothing more to do."

const KINDS = ["submission", "claim", "vote", "property", "person-claim", "person-suggestion", "tip"]

export async function handleDirectoryVerifyRequest(
  request: Request
): Promise<Response> {
  const url = new URL(request.url)
  const kind = url.searchParams.get("kind")
  const token = url.searchParams.get("token") ?? ""

  if (!token || !KINDS.includes(kind ?? "")) {
    return page(
      "That link does not look right",
      "Check you copied the whole address from the email.",
      400
    )
  }

  if (kind === "vote") return voteLinkPage(token)
  if (kind === "property") return propertyLinkPage(token)
  if (kind === "person-claim") return personClaimLinkPage(token)
  if (kind === "person-suggestion") return personSuggestionLinkPage(token)
  if (kind === "tip") return tipLinkPage(token)

  if (kind === "submission") {
    const result = await verifySubmission(token, db)
    switch (result.outcome) {
      case "verified":
        // Only now do the admins hear about it. A submission nobody has proved
        // an address for is not yet anybody's work.
        await tellAdminsAboutSubmission(result.workspaceId, result.businessName)
        return page(
          "Thanks, that is confirmed",
          `We have your listing for ${result.businessName}. Somebody checks each one by hand, and you will hear back by email.`,
          200
        )
      case "already":
        return page(
          "That is already confirmed",
          result.waiting ? "There is nothing more to do. Your listing is waiting to be looked at." : ALREADY_CONFIRMED,
          200
        )
      case "expired":
        return page(
          "That link has run out",
          "Links last three days. Send the form again and we will email you a fresh one.",
          410,
          { label: "Add your listing", href: "/add-listing" }
        )
      case "unknown":
        return page(
          "We do not recognise that link",
          "It may already have been used. Check you copied the whole address from the email.",
          404
        )
    }
  }

  const result = await verifyClaim(token, db)
  switch (result.outcome) {
    case "verified": {
      const titles = await listingTitlesFor(result.workspaceId, [
        result.listingId,
      ])
      const listing = titles.get(result.listingId)
      await tellAdminsAboutClaim(
        result.workspaceId,
        listing?.title ?? "a listing"
      )
      return page(
        "Thanks, that is confirmed",
        "An admin now checks the request by hand. You will hear back by email.",
        200,
        listingLink(listing)
      )
    }
    case "already":
      return page(
        "That is already confirmed",
        result.waiting ? "There is nothing more to do. Your request is waiting to be looked at." : ALREADY_CONFIRMED,
        200
      )
    case "expired":
      return page(
        "That link has run out",
        "Links last three days. On the listing's page, click Send it again and we will email you a fresh one.",
        410,
        listingLink((await listingTitlesFor(result.workspaceId, [result.listingId])).get(result.listingId))
      )
    case "unknown":
      return page(
        "We do not recognise that link",
        "It may already have been used. Check you copied the whole address from the email.",
        404
      )
  }
}

const listingLink = (listing: { slug: string } | undefined) =>
  listing ? { label: "Back to the listing", href: `/directory/${listing.slug}` } : undefined

/** The link from "Is this you?" on a person's page (`people-claims.md`). */
async function personClaimLinkPage(token: string): Promise<Response> {
  const result = await verifyPersonClaim(token, db)
  switch (result.outcome) {
    case "verified":
      await tellAdminsAboutPerson(result.siteId, { kind: "claim", name: result.personName })
      return page("Thanks, that is confirmed", "An admin now checks the request by hand. You will hear back by email.", 200, {
        label: "Back to the page",
        href: `/people/${result.slug}`,
      })
    case "already":
      return page(
        "That is already confirmed",
        result.waiting ? "There is nothing more to do. Your request is waiting to be looked at." : ALREADY_CONFIRMED,
        200
      )
    case "expired":
      return page(
        "That link has run out",
        "Links last three days. On the person's page, click Send it again and we will email you a fresh one.",
        410,
        { label: "Back to the page", href: `/people/${result.slug}` }
      )
    case "unknown":
      return unknownLink()
  }
}

/** The link from Suggest a person. Only now does it reach the admins. */
async function personSuggestionLinkPage(token: string): Promise<Response> {
  const result = await verifyPersonSuggestion(token, db)
  switch (result.outcome) {
    case "verified":
      await tellAdminsAboutPerson(result.siteId, { kind: "suggestion", name: result.personName })
      return page(
        "Thanks, that is confirmed",
        `We have what you sent about ${result.personName}. Somebody reads each one by hand, and you will hear back by email.`,
        200
      )
    case "already":
      return page(
        "That is already confirmed",
        result.waiting ? "There is nothing more to do. What you sent is waiting to be read." : ALREADY_CONFIRMED,
        200
      )
    case "expired":
      return page("That link has run out", "Links last three days. Send the form again and we will email you a fresh one.", 410, {
        label: "Suggest a person",
        href: "/add-person",
      })
    case "unknown":
      return unknownLink()
  }
}

/** The link from Send a tip (`city-tracker-dashboard.md`). Only now does it reach the admins. */
async function tipLinkPage(token: string): Promise<Response> {
  const result = await verifyTip(token, db)
  switch (result.outcome) {
    case "verified":
      await tellAdminsAboutTip(result.siteId, result.name)
      return page(
        "Thanks, that is confirmed",
        `We have your tip about ${result.name}. Somebody reads each one by hand, and you will hear by email whether it was used.`,
        200
      )
    case "already":
      return page(
        "That is already confirmed",
        result.waiting ? "There is nothing more to do. Your tip is waiting to be read." : ALREADY_CONFIRMED,
        200
      )
    case "expired":
      return page("That link has run out", "Links last three days. Send the form again and we will email you a fresh one.", 410, {
        label: "Send a tip",
        href: "/send-a-tip",
      })
    case "unknown":
      return unknownLink()
  }
}

const unknownLink = () =>
  page("We do not recognise that link", "It may already have been used. Check you copied the whole address from the email.", 404)

/**
 * The link from Post a property (`real-estate.md`). The property joins the
 * admin's Waiting tab now, and only now do the admins hear about it.
 */
async function propertyLinkPage(token: string): Promise<Response> {
  const result = await confirmPostedRealEstate(token, db)
  switch (result.outcome) {
    case "confirmed":
      await tellAdminsAboutPostedProperty(result)
      return page(
        "Thanks, that is confirmed",
        `We have ${result.title}. Somebody reads each property by hand, and you will hear back by email. Your property has a private page, where you can withdraw it while it waits.`,
        200,
        // Their private link, on this same site. Given only as the address is
        // proved: the confirm link stays in the inbox, and opening it again
        // must not get round a link an admin has since replaced.
        { label: "Open my property", href: await manageUrlFor("", result.workspaceId, result.id, db) }
      )
    case "already":
      return page("That is already confirmed", "There is nothing more to do. Your property is waiting to be read.", 200)
    case "expired":
      return page(
        "That link has run out",
        "Links last three days. Send the form again and we will email you a fresh one.",
        410,
        { label: "Post a property", href: "/post-a-property" }
      )
    case "unknown":
      return page(
        "We do not recognise that link",
        "It may already have been used. Check you copied the whole address from the email.",
        404
      )
  }
}

/**
 * A ballot's link. Every pick on it counts now, except in a question this
 * email has already voted in, where the first vote stands, and the page says
 * which was which in plain words.
 */
async function voteLinkPage(token: string): Promise<Response> {
  const result = await confirmBallot(token, db)
  switch (result.outcome) {
    case "counted": {
      const back = { label: `Back to ${result.awardTitle}`, href: `/awards/${result.awardSlug}` }
      const parts: string[] = []
      if (result.counted.length) parts.push(`Your vote in ${listOfWords(result.counted)} counts.`)
      if (result.already.length) {
        parts.push(`This email had already voted in ${listOfWords(result.already)}, so the first vote there stands.`)
      }
      if (result.gone.length) {
        parts.push(`Your pick in ${listOfWords(result.gone)} is no longer on the ballot, so it does not count.`)
      }
      parts.push("Results show when voting closes.")
      return page(result.counted.length ? "Thanks, your vote is in" : "Nothing new to count", parts.join(" "), 200, back)
    }
    case "closed":
      return page(
        "Voting has closed",
        `Voting in ${result.awardTitle} closed before this link was opened, so this ballot does not count.`,
        410,
        { label: "See the results", href: `/awards/${result.awardSlug}` }
      )
    case "already":
      return page(
        "That is already counted",
        result.award?.open
          ? "There is nothing more to do. Results show when voting closes."
          : "Your vote was counted the first time you opened this link. There is nothing more to do.",
        200,
        result.award
          ? {
              label: result.award.open ? `Back to ${result.award.title}` : "See the results",
              href: `/awards/${result.award.slug}`,
            }
          : undefined
      )
    case "expired":
      return page(
        "That link has run out",
        result.award
          ? "Links last three days. Vote again from the page and we will email you a fresh one."
          : "Links last three days, and this award is not on the site right now.",
        410,
        result.award ? { label: `Vote again in ${result.award.title}`, href: `/awards/${result.award.slug}` } : undefined
      )
    case "unknown":
      return page(
        "We do not recognise that link",
        "It may already have been used. Check you copied the whole address from the email.",
        404
      )
  }
}
