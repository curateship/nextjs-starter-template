import { createServerFn } from "@tanstack/react-start"
import { and, asc, desc, eq, inArray } from "drizzle-orm"
import { z } from "zod"

import { ANY_APPS, APP_BUTTONS, DATING_APPS, noPhoneWords, type AnyApp, type AppButton, type DatingApp, type PhoneActionStatus } from "@/lib/dating/options"
import { listAccounts, listChatAccounts, ownApp } from "@/server/dating/accounts"
import { appButtons, forgetButton, teachButton, type AppButtons } from "@/server/dating/buttons"
import { memberIsOwner, requestMember } from "@/server/dating/members"
import { addSamplesToApps, removeSamples } from "@/server/dating/samples"
import { readDatingRules, scheduleClash } from "@/server/dating/settings"
import { stopsThisWeek, type StopView } from "@/server/dating/stops"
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
import { appScreens, checkButtons, resumeApp } from "@/server/tinder/jobs"
import { datePhones } from "@/server/phone/schema"
import { dateProfiles, dateWalks } from "@/server/tinder/schema"

/**
 * The server functions of Phone and profile on the dashboard: pairing, the "Date is in control"
 * switch, Resume, the picture button, the live screen window, and the sample
 * data. Every one is behind sign-in. A phone named from the browser is proved
 * to be the member's on this site (`ownPhone`), and pairing and Resume are
 * told which app they are for.
 */

export type { AppButtons, PhoneActionView, PhoneView, ScreenFrame, StopView }

export type PhoneWalkView = {
  id: string
  kind: string
  status: PhoneActionStatus
  error: string
  askedBy: "member" | "ai"
  createdAt: Date
  finishedAt: Date | null
}

export type PhoneScreenData = {
  /** Every phone the member's apps run on, with its last fifty actions. */
  phones: Array<{ phone: PhoneView; actions: PhoneActionView[] }>
  /** Each app's last twenty walks. */
  walks: Partial<Record<AnyApp, PhoneWalkView[]>>
  /** Each dating app's missing buttons, on the screen they were looked for on, and the ones the member taught. */
  buttons: Partial<Record<DatingApp, AppButtons>>
  /** Each app's stops of the last seven days, newest first. */
  stops: Partial<Record<AnyApp, StopView[]>>
  hasSamples: boolean
}

const phoneId = z.object({ phoneId: z.string().min(1).max(40) })
const appInput = z.object({ app: z.enum(ANY_APPS) })
/** No picture of a chat app's screen is kept, so only a dating app's buttons can be shown to Date. */
const buttonInput = z.object({ app: z.enum(DATING_APPS), button: z.enum(APP_BUTTONS) })

const loadPhoneScreenFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<PhoneScreenData> =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const datingAccounts = await listAccounts(member)
      const accounts = [...datingAccounts, ...(await listChatAccounts(member))]
      const phoneIds = accounts.flatMap((account) => account.phoneId ?? [])
      const [phones, walks, buttons, stops, sample] = await Promise.all([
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
        Promise.all(datingAccounts.map(async (account) => [account.app, await appButtons(account.id, appScreens(account.app))])),
        stopsThisWeek(accounts.map((account) => account.id)),
        db
          .select({ id: dateProfiles.id })
          .from(dateProfiles)
          .where(and(memberIsOwner(dateProfiles, member), eq(dateProfiles.sample, true)))
          .limit(1),
      ])
      return {
        phones: await Promise.all(phones.map(async (row) => ({ phone: phoneView(row), actions: await phoneActions(member.userId, row.id) }))),
        walks: Object.fromEntries(walks),
        buttons: Object.fromEntries(buttons),
        stops: Object.fromEntries(accounts.map((account) => [account.app, stops.get(account.id) ?? []])),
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
export function makePairCode(app: AnyApp) {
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
export function resume(app: AnyApp) {
  return resumeFn({ data: { app } })
}

const teachFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(buttonInput.extend({ box: z.number().int().min(0).max(1_000) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const account = await ownApp(await requestMember(context.user.id), data.app)
      if (!account.phoneId) throw new Error(noPhoneWords(account.app))
      const { stillMissing } = await teachButton(account.id, data.button, data.box)
      // Every button is looked for again before anything swipes or sends, once the last missing one is taught.
      if (stillMissing) return
      if (account.stoppedReason === "app_changed") await resumeApp(account)
      else await checkButtons(account, await ownPhone(account, account.phoneId), "member")
    })
  )

/** Use a box on the picture as one of an app's buttons, by its place in the list that came with the picture. */
export function teachAppButton(app: DatingApp, button: AppButton, box: number) {
  return teachFn({ data: { app, button, box } })
}

const forgetFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(buttonInput)
  .handler(async ({ data, context }) => inWords(async () => forgetButton((await ownApp(await requestMember(context.user.id), data.app)).id, data.button)))

/** Forget what was taught for one of an app's buttons. */
export function forgetAppButton(app: DatingApp, button: AppButton) {
  return forgetFn({ data: { app, button } })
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
export function sharePhone(app: AnyApp, phone: string) {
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
  .handler(async ({ data, context }): Promise<{ frame: ScreenFrame | null; ageMs: number }> =>
    inWords(async () => {
      await ownPhone(await requestMember(context.user.id), data.phoneId)
      return watchScreen(data.phoneId)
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
