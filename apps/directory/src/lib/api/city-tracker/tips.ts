import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  SITE_TIPS_PER_HOUR,
  TIP_EMAIL_MAX,
  TIP_RESENDS_PER_HOUR,
  TIP_WORDS_MAX,
  TIPS_PER_EMAIL,
  TIPS_PER_HOUR,
} from "@/lib/city-tracker/send-a-tip"
import { readTrackerDate, type TrackerDate } from "@/lib/city-tracker/tracker-date"
import {
  readTrackerStatus,
  TRACKER_ADDRESS_MAX,
  TRACKER_LINK_MAX,
  TRACKER_NAME_MAX,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { POST_TRAP, postPhotoProblem } from "@/lib/real-estate/post-a-property"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { enforceHumanCheck, getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { trackerToday } from "@/server/city-tracker/status-now"
import { createTip, forgetTip, resendTip } from "@/server/city-tracker/tips"
import { siteTakingTips } from "@/server/city-tracker/visitor-site"
import { overHourlyLimit } from "@/server/directory/form-limits"
import { sendDirectoryEmail } from "@/server/directory/mail"
import type { VisitorSite } from "@/server/directory/public"
import { getStorageSettingsStatus } from "@/server/media/storage-settings"

/**
 * Send a tip (task city-tracker/01, Part 12): the public form's doors. They
 * work with no account, and each is written down in `src/app/open-endpoints.ts`
 * with its reason. They follow Suggest a person's in
 * `lib/api/directory-people/suggestions.ts`. The admin's answers are in
 * `tips-admin.ts`.
 */

export type SendATipForm = {
  siteName: string
  /** The site's own day, for a date that hasn't come yet. */
  today: string
  /** False while the site has no file storage, and then the form has no photo box. */
  photosAllowed: boolean
  humanCheckSiteKey: string | null
}

const readFormFn = createServerFn({ method: "GET" }).handler(async (): Promise<SendATipForm | null> => {
  const site = await siteTakingTips()
  if (!site) return null
  const [today, storage] = await Promise.all([trackerToday(site.id), getStorageSettingsStatus()])
  return { siteName: site.name, today, photosAllowed: storage.ready, humanCheckSiteKey: getHumanCheckSiteKey() }
})

/** What the form needs to draw itself, or null while it is closed. */
export function loadSendATipForm() {
  return readFormFn()
}

export type TipAnswer = { sent: true } | { sent: false; problem: string }

const CLOSED: TipAnswer = { sent: false, problem: "This site is not taking tips right now." }

/** The confirming email, sent from the site's own address. Throws when it can't go. */
async function emailConfirmLink(site: VisitorSite, sent: { contactEmail: string; token: string; name: string }) {
  await sendDirectoryEmail({
    workspaceId: site.id,
    to: sent.contactEmail,
    subject: `Confirm your tip about ${sent.name}`,
    lines: [
      `Somebody, and we hope it was you, sent ${site.name} a tip about ${sent.name}.`,
      "Click the button to confirm this address. Nobody reads the tip until you do.",
      "If this was not you, ignore this email and nothing happens.",
    ],
    action: {
      label: "Confirm my email address",
      url: `${site.url}/api/directory-verify?kind=tip&token=${encodeURIComponent(sent.token)}`,
    },
  })
}

/** Counts one try against three limits. A refusal is words for the visitor. */
const countTip = (siteId: string, email: string) =>
  overHourlyLimit([
    {
      key: `tracker-tip-ip:${siteId}:${requestIp()}`,
      max: TIPS_PER_HOUR,
      problem: "You have sent a lot of tips in the last hour. Please try again later.",
    },
    {
      key: `tracker-tip-email:${siteId}:${email.trim().toLowerCase()}`,
      max: TIPS_PER_EMAIL,
      problem: "That email address has sent a lot of tips in the last hour. Please try again later.",
    },
    {
      key: `tracker-tip-site:${siteId}`,
      max: SITE_TIPS_PER_HOUR,
      problem: "This site has had a lot of tips in the last hour. Please try again later.",
    },
  ])

/** The typed date as the form sends it, or null for one left at "Not sure" and for anything that is no date. */
function dateFrom(text: string): TrackerDate | null {
  try {
    return readTrackerDate(JSON.parse(text))
  } catch {
    return null
  }
}

const sendFn = createServerFn({ method: "POST" })
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error("Expected form data")
    const text = (name: string, max: number) => {
      const value = data.get(name)
      return typeof value === "string" ? value.slice(0, max) : ""
    }
    const what = readTrackerStatus(data.get("what"))
    if (!what) throw new Error("Expected what happened")
    const photo = data.get("photo")
    return {
      what,
      name: text("name", TRACKER_NAME_MAX),
      address: text("address", TRACKER_ADDRESS_MAX),
      date: dateFrom(text("date", 100)),
      link: text("link", TRACKER_LINK_MAX),
      words: text("words", TIP_WORDS_MAX),
      contactEmail: text("contactEmail", TIP_EMAIL_MAX),
      photo: photo instanceof File && photo.size > 0 ? photo : null,
      photoIsMine: data.get("photoIsMine") === "yes",
      trapped: text(POST_TRAP, 200).trim().length > 0,
      humanCheckToken: text("humanCheckToken", 4096) || undefined,
    }
  })
  .handler(async ({ data }): Promise<TipAnswer> => {
    // No guard can say "anybody, but only from our own pages", so this is
    // the same check every guarded POST runs.
    requireAppOrigin()
    const site = await siteTakingTips()
    if (!site) return CLOSED
    // A bot is told it worked, so it learns nothing, and nothing is kept.
    if (data.trapped) return { sent: true }
    await enforceHumanCheck(data.humanCheckToken)
    const { trapped: _trapped, humanCheckToken: _token, photo: file, photoIsMine, ...typed } = data
    if (file) {
      // Refused before its bytes are copied out of the request.
      const wrong = photoIsMine ? postPhotoProblem(file) : "Tick that the photo is yours, or take it off."
      if (wrong) return { sent: false, problem: wrong }
      if (!(await getStorageSettingsStatus()).ready) {
        return { sent: false, problem: "This site can't take photos right now. Send the form without it." }
      }
    }
    const busy = await countTip(site.id, data.contactEmail)
    if (busy) return { sent: false, problem: busy }
    const photo = file ? { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) } : null
    const result = await createTip(site.id, { ...typed, photo })
    if (result.outcome === "sent") {
      try {
        await emailConfirmLink(site, result)
      } catch (error) {
        // Without the email it can never be confirmed, so it is taken back and the form says so.
        console.warn(`[city-tracker] a confirming email was not sent: ${error instanceof Error ? error.message : String(error)}`)
        await forgetTip(site.id, result.id)
        return { sent: false, problem: "We could not email you the link that confirms your address. Please try again in a few minutes." }
      }
    }
    return { sent: true }
  })

export type TypedTip = {
  what: TrackerStatus
  name: string
  address: string
  date: TrackerDate | null
  link: string
  words: string
  contactEmail: string
  photo: File | null
  photoIsMine: boolean
  trap: string
  humanCheckToken?: string
}

/** Sends one tip. A refusal comes back as words for the visitor. */
export function sendTip({ photo, photoIsMine, date, trap, humanCheckToken, ...texts }: TypedTip) {
  const data = new FormData()
  for (const [key, value] of Object.entries(texts)) data.set(key, value)
  if (date) data.set("date", JSON.stringify(date))
  data.set("photoIsMine", photoIsMine ? "yes" : "no")
  data.set(POST_TRAP, trap)
  if (photo) data.set("photo", photo)
  if (humanCheckToken) data.set("humanCheckToken", humanCheckToken)
  return sendFn({ data })
}

const resendFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ email: z.string().min(3).max(TIP_EMAIL_MAX), name: z.string().min(1).max(TRACKER_NAME_MAX) }))
  .handler(async ({ data }): Promise<TipAnswer> => {
    requireAppOrigin()
    const site = await siteTakingTips()
    if (!site) return CLOSED
    // Counted before anything is looked up, so the limit says nothing about who has sent one.
    const busy = await overHourlyLimit([
      {
        key: `tracker-tip-again:${site.id}:${data.email.trim().toLowerCase()}`,
        max: TIP_RESENDS_PER_HOUR,
        problem: `That email was sent ${TIP_RESENDS_PER_HOUR} times in the last hour. Check your spam folder, or try again in an hour.`,
      },
    ])
    if (busy) return { sent: false, problem: busy }
    const again = await resendTip(site.id, data)
    if (again) await emailConfirmLink(site, again)
    // The same answer whether or not one was waiting for that address.
    return { sent: true }
  })

/** A new link for one just sent, for somebody whose first one never came. */
export function resendTipLink(input: { email: string; name: string }) {
  return resendFn({ data: input })
}

/** The refusals `createTip` throws. Any other words are a fault, and stay off the page. */
const TIP_SENTENCES = new Set([
  "Add the name of the place.",
  "Say where it is. A street corner is enough.",
  "That does not look like an email address.",
  "That day hasn't come yet.",
  "The photo could not be saved. Try again, or send the form without it.",
])

/** What a visitor sees for a fault of the form. The server's own refusals are sentences and pass through. */
export function getTipErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (message.includes("HUMAN_CHECK_FAILED")) return "We could not confirm you are a person. Please try again."
  return TIP_SENTENCES.has(message) ? message : "That could not be sent. Please try again."
}
