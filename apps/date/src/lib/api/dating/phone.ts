import { createServerFn } from "@tanstack/react-start"
import { and, asc, desc, eq, inArray } from "drizzle-orm"
import { z } from "zod"

import { DATING_APPS, type DatingApp } from "@/lib/dating/options"
import { listAccounts, ownApp } from "@/server/dating/accounts"
import { memberIsOwner, requestMember } from "@/server/dating/members"
import { addSamplesToApps, removeSamples } from "@/server/dating/samples"
import { readDatingRules, scheduleClash } from "@/server/dating/settings"
import { inWords } from "@/server/dating/words"
import { db } from "@/server/db"
import { userGet, userPost } from "@/server/guards"
import { queueAction } from "@/server/phone/actions"
import {
  createPairingCode,
  ownPhone,
  phoneActions,
  phoneView,
  setInControl,
  shareAPhone,
  unpairPhone,
  type PhoneActionView,
  type PhoneView,
} from "@/server/phone/link"
import { closeScreen, watchScreen, type ScreenFrame } from "@/server/phone/screens"
import { resumeApp } from "@/server/tinder/jobs"
import { datePhones } from "@/server/phone/schema"
import { dateProfiles, dateWalks } from "@/server/tinder/schema"

/**
 * The dashboard's Phone panel's server functions: pairing, the "Date is in control"
 * switch, Resume, the picture button, the live screen window, and the sample
 * data. Every one is behind sign-in. A phone named from the browser is proved
 * to be the member's on this site (`ownPhone`), and pairing and Resume are
 * told which app they are for.
 */

export type { PhoneActionView, PhoneView, ScreenFrame }

export type PhoneWalkView = {
  id: string
  kind: string
  status: string
  error: string
  askedBy: "member" | "ai"
  createdAt: Date
  finishedAt: Date | null
}

export type PhoneScreenData = {
  /** Every phone the member's apps run on, with its last fifty actions. */
  phones: Array<{ phone: PhoneView; actions: PhoneActionView[] }>
  /** Each app's last twenty walks. */
  walks: Partial<Record<DatingApp, PhoneWalkView[]>>
  hasSamples: boolean
}

const phoneId = z.object({ phoneId: z.string().min(1).max(40) })
const appInput = z.object({ app: z.enum(DATING_APPS) })

const loadPhoneScreenFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<PhoneScreenData> =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const accounts = await listAccounts(member)
      const phoneIds = accounts.flatMap((account) => account.phoneId ?? [])
      const [phones, walks, sample] = await Promise.all([
        db
          .select()
          .from(datePhones)
          .where(and(memberIsOwner(datePhones, member), inArray(datePhones.id, phoneIds)))
          .orderBy(asc(datePhones.createdAt)),
        Promise.all(
          accounts.map(async (account) => [
            account.app,
            await db
              .select({
                id: dateWalks.id,
                kind: dateWalks.kind,
                status: dateWalks.status,
                error: dateWalks.error,
                askedBy: dateWalks.askedBy,
                createdAt: dateWalks.createdAt,
                finishedAt: dateWalks.finishedAt,
              })
              .from(dateWalks)
              .where(eq(dateWalks.accountId, account.id))
              .orderBy(desc(dateWalks.createdAt))
              .limit(20),
          ])
        ),
        db
          .select({ id: dateProfiles.id })
          .from(dateProfiles)
          .where(and(memberIsOwner(dateProfiles, member), eq(dateProfiles.sample, true)))
          .limit(1),
      ])
      return {
        phones: await Promise.all(phones.map(async (row) => ({ phone: phoneView(row), actions: await phoneActions(member.userId, row.id) }))),
        walks: Object.fromEntries(walks),
        hasSamples: sample.length > 0,
      }
    })
  )

export function loadPhoneScreen() {
  return loadPhoneScreenFn()
}

const makePairCodeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }) => inWords(async () => createPairingCode(await ownApp(await requestMember(context.user.id), data.app))))

/** A new six-digit code for the phone app, for one dating app. That app's phone, when it has one, is paired again. */
export function makePairCode(app: DatingApp) {
  return makePairCodeFn({ data: { app } })
}

const unpairFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(phoneId)
  .handler(async ({ data, context }) => inWords(async () => unpairPhone(await requestMember(context.user.id), data.phoneId)))

export function unpair(phone: string) {
  return unpairFn({ data: { phoneId: phone } })
}

const setInControlFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(phoneId.extend({ on: z.boolean() }))
  .handler(async ({ data, context }) => inWords(async () => setInControl(await requestMember(context.user.id), data.phoneId, data.on)))

export function switchDateInControl(phone: string, on: boolean) {
  return setInControlFn({ data: { phoneId: phone, on } })
}

const resumeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      await resumeApp(await ownApp(await requestMember(context.user.id), data.app))
    })
  )

/** Resume after a screen stopped an app: clears its stop and has the phone look at it again at once. */
export function resume(app: DatingApp) {
  return resumeFn({ data: { app } })
}

const shareFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(phoneId.extend(appInput.shape))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const account = await ownApp(member, data.app)
      // The member's own phone first, so nothing about another member's phone is ever read or told.
      await ownPhone(member, data.phoneId)
      // The phone runs one app at a time, so this app's swiping hours may not overlap another's on it.
      const clash = await scheduleClash({ ...account, phoneId: data.phoneId }, await readDatingRules(account.id), db)
      if (clash) throw new Error(clash)
      await shareAPhone(account, data.phoneId)
    })
  )

/** Use this phone: an app runs on a phone already paired for another, with no new code. */
export function sharePhone(app: DatingApp, phone: string) {
  return shareFn({ data: { app, phoneId: phone } })
}

const takePictureFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(phoneId)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const phone = await ownPhone(await requestMember(context.user.id), data.phoneId)
      await queueAction(context.user.id, phone.id, "screenshot", {})
    })
  )

/** Asks the phone for a picture of its screen. It lands in the action list. */
export function takePicture(phone: string) {
  return takePictureFn({ data: { phoneId: phone } })
}

const watchScreenFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(phoneId)
  .handler(async ({ data, context }): Promise<{ frame: ScreenFrame | null }> =>
    inWords(async () => {
      await ownPhone(await requestMember(context.user.id), data.phoneId)
      return { frame: watchScreen(data.phoneId) }
    })
  )

/** The newest picture of the phone's screen; asking keeps the phone sending them. */
export function watchPhoneScreen(phone: string) {
  return watchScreenFn({ data: { phoneId: phone } })
}

const closeScreenFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(phoneId)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      await ownPhone(await requestMember(context.user.id), data.phoneId)
      closeScreen(data.phoneId)
    })
  )

export function closePhoneScreen(phone: string) {
  return closeScreenFn({ data: { phoneId: phone } })
}

const tapScreenFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(phoneId.extend({ x: z.number().int().min(0).max(10_000), y: z.number().int().min(0).max(20_000) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const phone = await ownPhone(await requestMember(context.user.id), data.phoneId)
      await queueAction(context.user.id, phone.id, "tap", { x: data.x, y: data.y })
    })
  )

/** A tap in the screen window, in the phone's own pixels. Refused while a walk is working the phone. */
export function tapPhoneScreen(phone: string, x: number, y: number) {
  return tapScreenFn({ data: { phoneId: phone, x, y } })
}

const pressKeyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(phoneId.extend({ key: z.enum(["back", "home"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const phone = await ownPhone(await requestMember(context.user.id), data.phoneId)
      await queueAction(context.user.id, phone.id, data.key, {})
    })
  )

export function pressPhoneKey(phone: string, key: "back" | "home") {
  return pressKeyFn({ data: { phoneId: phone, key } })
}

const addSamplesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) => inWords(async () => addSamplesToApps(await listAccounts(await requestMember(context.user.id)))))

/** Sample cards and chats on every app set up, to look at the dashboard before a phone is paired. */
export function addSampleData() {
  return addSamplesFn()
}

const removeSamplesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) =>
    inWords(async () => {
      for (const account of await listAccounts(await requestMember(context.user.id))) await removeSamples(account)
    })
  )

/** Deletes every app's sample cards and chats, and nothing a phone read. */
export function removeSampleData() {
  return removeSamplesFn()
}
