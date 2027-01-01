import { and, asc, eq, inArray, isNotNull, isNull, notExists } from "drizzle-orm"

import { boxWords, type AppButton, type ScreenBox, type ScreenBoxes } from "@/lib/dating/options"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { keepPicture } from "@/server/phone/pictures"
import { datePictures } from "@/server/phone/schema"
import type { AppScreens } from "@/server/tinder/app-screens"
import { screenBoxes, type TaughtLabels } from "@/server/tinder/screen"
import type { MissingButton } from "@/server/tinder/walks/kit"

import { dateAccounts, dateButtons } from "./schema"

/**
 * An app's buttons the member can fix without a code change (part 32 of
 * "features/10"). A walk that can't find one leaves the screen it looked on
 * here. The member clicks the right box on the picture, and that box's own
 * words, label and name are tried before the ones in `screen-words.ts` from
 * then on. A box taught wrong is dropped with Forget.
 */

type ButtonOwner = { accountId: string; userId: string; workspaceId: string }

const buttonIs = (accountId: string, button: AppButton) => and(eq(dateButtons.accountId, accountId), eq(dateButtons.button, button))

/** What the member taught for this app, by the words in the code each stands in for. */
export async function taughtLabels(accountId: string, app: AppScreens, db: CustomShellDb = defaultDb): Promise<TaughtLabels> {
  const rows = await db
    .select({ button: dateButtons.button, learned: dateButtons.learned })
    .from(dateButtons)
    .where(and(eq(dateButtons.accountId, accountId), isNotNull(dateButtons.learned)))
  return new Map(rows.flatMap((row) => (app.buttons[row.button] && row.learned ? [[app.buttons[row.button]!.match, row.learned] as const] : [])))
}

/** The pictures this app's missing buttons are shown on. */
async function buttonPictures(accountId: string, db: CustomShellDb): Promise<string[]> {
  const rows = await db.select({ pictureId: dateButtons.pictureId }).from(dateButtons).where(eq(dateButtons.accountId, accountId))
  return rows.flatMap((row) => row.pictureId ?? [])
}

/** Pictures no missing button shows any more go the way a step's do, after a week, unless they are the screen an app is stopped at. */
async function letGo(pictureIds: string[], accountId: string, db: CustomShellDb): Promise<void> {
  const still = await buttonPictures(accountId, db)
  const gone = pictureIds.filter((id) => !still.includes(id))
  if (!gone.length) return
  const stoppedAt = db.select({ id: dateAccounts.id }).from(dateAccounts).where(eq(dateAccounts.stoppedPictureId, datePictures.id))
  await db
    .update(datePictures)
    .set({ kind: "step" })
    .where(and(inArray(datePictures.id, gone), eq(datePictures.kind, "stop"), notExists(stoppedAt)))
}

/** Keeps the screen each missing button was looked for on. The newest look replaces the one before. */
export async function keepMissing(owner: ButtonOwner, missing: MissingButton[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (!missing.length) return
  const before = await buttonPictures(owner.accountId, db)
  for (const { button, seen } of missing) {
    const pictureId = seen.shot ? await keepPicture(owner.userId, seen.shot, "stop", db, now) : null
    const found = { missingAt: now, pictureId, screen: screenBoxes(seen.screen) }
    await db
      .insert(dateButtons)
      .values({ ...owner, button, ...found })
      .onConflictDoUpdate({ target: [dateButtons.accountId, dateButtons.button], set: found })
  }
  await letGo(before, owner.accountId, db)
}

/** The check found every button: nothing is missing any more. What was taught stays. */
export async function clearMissing(accountId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const before = await buttonPictures(accountId, db)
  await db.delete(dateButtons).where(and(eq(dateButtons.accountId, accountId), isNull(dateButtons.learned)))
  await db.update(dateButtons).set({ missingAt: null, pictureId: null, screen: null }).where(eq(dateButtons.accountId, accountId))
  await letGo(before, accountId, db)
}

/**
 * Keeps the clicked box as the button. The browser names the box by its place
 * in the list kept with the picture, so only a box that was really on that
 * screen can be taught. Returns whether any other button is still missing.
 */
export async function teachButton(accountId: string, button: AppButton, box: number, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<{ stillMissing: boolean }> {
  const [row] = await db.select().from(dateButtons).where(buttonIs(accountId, button)).limit(1)
  const clicked = row?.missingAt ? row.screen?.boxes[box] : undefined
  if (!clicked) throw new Error("That picture is gone. Click Resume to have the phone look again.")
  if (!boxWords(clicked)) throw new Error("That box has no words and no label, so Date could not find it again. Click another one.")
  const goesBy = (one: ScreenBox) => [one.text, one.label, one.name].join("\n").toLowerCase()
  if (row.screen?.boxes.findIndex((one) => goesBy(one) === goesBy(clicked)) !== box) {
    throw new Error("Another box on that screen goes by the same words, so Date could not tell the two apart. Click another one.")
  }
  await db
    .update(dateButtons)
    .set({ learned: { text: clicked.text, label: clicked.label, name: clicked.name }, learnedAt: now, missingAt: null, pictureId: null, screen: null })
    .where(buttonIs(accountId, button))
  if (row.pictureId) await letGo([row.pictureId], accountId, db)
  const [other] = await db
    .select({ button: dateButtons.button })
    .from(dateButtons)
    .where(and(eq(dateButtons.accountId, accountId), isNotNull(dateButtons.missingAt)))
    .limit(1)
  return { stillMissing: Boolean(other) }
}

/** Forgets what was taught for one button, so the words in the code are used again. */
export async function forgetButton(accountId: string, button: AppButton, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(dateButtons).set({ learned: null, learnedAt: null }).where(buttonIs(accountId, button))
  await db.delete(dateButtons).where(and(buttonIs(accountId, button), isNull(dateButtons.missingAt)))
}

export type AppButtons = {
  missing: Array<{ button: AppButton; name: string; pictureId: string | null; screen: ScreenBoxes }>
  learned: Array<{ button: AppButton; name: string; words: string; at: Date | null }>
}

/** One app's missing and taught buttons, for Phone and profile. */
export async function appButtons(accountId: string, app: AppScreens | null, db: CustomShellDb = defaultDb): Promise<AppButtons> {
  const rows = await db.select().from(dateButtons).where(eq(dateButtons.accountId, accountId)).orderBy(asc(dateButtons.button))
  const nameOf = (button: AppButton) => app?.buttons[button]?.name ?? button
  return {
    missing: rows.flatMap((row) => (row.missingAt && row.screen ? [{ button: row.button, name: nameOf(row.button), pictureId: row.pictureId, screen: row.screen }] : [])),
    learned: rows.flatMap((row) => (row.learned ? [{ button: row.button, name: nameOf(row.button), words: boxWords(row.learned), at: row.learnedAt }] : [])),
  }
}
