import { and, eq, inArray, or, sql } from "drizzle-orm"

import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { datePhoneActions } from "@/server/phone/schema"
import { queueWalk } from "@/server/tinder/jobs"
import { dateForgotten, dateMatches, dateMessages, dateProfiles, dateWalks } from "@/server/tinder/schema"

import { deleteUnusedPictures } from "./forget-photos"
import { syncDateEvent } from "./google-calendar"
import type { LeadRecord } from "./lead-marks"
import type { DatingMember } from "./members"
import { ownCard, ownMatch } from "./owned"
import { chatsOf } from "./places"
import { scrambled } from "./scramble"
import { dateAccounts } from "./schema"

/**
 * Forget this person (part 61 of "features/12"), after the confirm: their
 * photos, number, every chat, facts, the date and its event in Google
 * Calendar, and the contact Date made on the phone. The chats on the phone
 * stay, and nobody is unmatched.
 *
 * A mark stays behind, their name scrambled and their picture's fingerprint,
 * so the next read of the app's chat list does not bring them back
 * (`saveChatList`). Nothing in it can be read.
 */

/** What the member is told is left to do by hand, in words, or nothing. */
export type Forgotten = { left: string[] }

export async function forgetPerson(member: DatingMember, records: LeadRecord[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Forgotten> {
  const matches = await Promise.all(records.flatMap((record) => (record.matchId ? [ownMatch(member, record.matchId, db)] : [])))
  const cards = await Promise.all([...new Set([...records.map((record) => record.cardId), ...matches.map((match) => match.profileId)])].flatMap((id) => (id ? [ownCard(member, id, db)] : [])))
  if (!matches.length && !cards.length) throw new Error("That lead is gone already.")
  const matchIds = matches.map((match) => match.id)
  const cardIds = cards.map((card) => card.id)

  const about = or(matchIds.length ? inArray(sql`${dateWalks.input}->>'matchId'`, matchIds) : undefined, cardIds.length ? inArray(sql`${dateWalks.input}->>'profileId'`, cardIds) : undefined)
  const walks = await db
    .select({ id: dateWalks.id, status: dateWalks.status })
    .from(dateWalks)
    .where(and(eq(dateWalks.userId, member.userId), about))
  if (walks.some((walk) => walk.status === "running")) throw new Error("The phone is busy with this lead now. Try again in a minute.")

  const left: string[] = []
  // The event first: once the date is gone, nothing knows which one it was.
  for (const match of matches) {
    if (!match.googleEventId) continue
    await db.update(dateMatches).set({ dateAt: null, datePlace: "", dateMap: "" }).where(eq(dateMatches.id, match.id))
    await syncDateEvent(member, match.id, db).then(
      (done) => done === "deleted" || left.push("The date is still in your Google Calendar. Delete it there."),
      () => left.push("The date could not be taken out of your Google Calendar. Delete it there.")
    )
  }

  const chats = [...(await chatsOf(matchIds, db)).values()].flat()
  const accounts = await db
    .select({ id: dateAccounts.id, app: dateAccounts.app, phoneId: dateAccounts.phoneId })
    .from(dateAccounts)
    .where(and(eq(dateAccounts.userId, member.userId), eq(dateAccounts.workspaceId, member.workspaceId)))
  for (const name of new Set(chats.flatMap((chat) => (chat.contactName ? [chat.contactName] : [])))) {
    const account = accounts.find((each) => chats.some((chat) => chat.contactName === name && chat.accountId === each.id))
    try {
      if (!account?.phoneId) throw new Error("There is no phone for it.")
      await queueWalk({ userId: member.userId, accountId: account.id, phoneId: account.phoneId, kind: "delete-contact", input: { name }, askedBy: "member" }, db, now)
    } catch (error) {
      console.error("A contact could not be put on the phone's list to delete", error)
      left.push(`"${name}" is still a contact on the phone. Delete it there.`)
    }
  }

  const photosInChat = matchIds.length ? await db.select({ photoId: dateMessages.photoId }).from(dateMessages).where(inArray(dateMessages.matchId, matchIds)) : []
  const steps = walks.length ? await db.select({ pictureIds: datePhoneActions.pictureIds }).from(datePhoneActions).where(inArray(datePhoneActions.walkId, walks.map((walk) => walk.id))) : []
  const pictures = [
    ...steps.flatMap((step) => step.pictureIds),
    ...cards.flatMap((card) => [...card.photoIds, ...card.instagramPhotoIds]),
    ...matches.map((match) => match.photoId),
    ...chats.map((chat) => chat.shownPhotoId),
    ...photosInChat.map((message) => message.photoId),
  ].filter((id): id is string => Boolean(id))

  await db.transaction(async (tx) => {
    const appOf = (row: { accountId: string; fromApp: (typeof matches)[number]["fromApp"] }) => row.fromApp ?? accounts.find((account) => account.id === row.accountId)?.app
    const marks = [
      ...matches.map((row) => ({ app: appOf(row), name: row.theirName, pictureMark: row.avatarHash, sample: row.sample })),
      // Liked and not matched yet: they may show up in the list later, told by the picture on their card.
      ...cards
        .filter((card) => card.swipe !== "none" && card.swipe !== "pass" && card.faceHash && !matches.some((match) => match.profileId === card.id))
        .map((row) => ({ app: appOf(row), name: row.name, pictureMark: row.faceHash, sample: row.sample })),
    ]
    for (const { app, name, pictureMark, sample } of marks) {
      if (app && !sample) await tx.insert(dateForgotten).values({ id: uuid(), userId: member.userId, workspaceId: member.workspaceId, app, nameMark: scrambled(member, name), pictureMark, createdAt: now })
    }
    if (walks.length) {
      const ids = walks.map((walk) => walk.id)
      await tx.delete(datePhoneActions).where(inArray(datePhoneActions.walkId, ids))
      await tx.delete(dateWalks).where(inArray(dateWalks.id, ids))
    }
    if (matchIds.length) await tx.delete(dateMatches).where(inArray(dateMatches.id, matchIds))
    if (cardIds.length) await tx.delete(dateProfiles).where(inArray(dateProfiles.id, cardIds))
  })
  // After the rows: a picture another card or chat shows stays.
  await deleteUnusedPictures(pictures, db)
  return { left: [...new Set(left)] }
}
