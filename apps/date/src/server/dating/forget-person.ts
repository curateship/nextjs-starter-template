import { and, eq, inArray, or, sql } from "drizzle-orm"

import type { AnyApp, SwipeDecision } from "@/lib/dating/options"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { datePhoneActions } from "@/server/phone/schema"
import { queueWalk } from "@/server/tinder/jobs"
import { dateForgotten, dateMatches, dateMessages, dateProfiles, dateWalks } from "@/server/tinder/schema"

import { deleteUnusedPictures } from "./forget-photos"
import { syncDateEvent } from "./google-calendar"
import type { LeadRecord } from "./lead-marks"
import { memberIsOwner, type DatingMember } from "./members"
import { ownCard, ownMatch } from "./owned"
import { chatsOf } from "./places"
import { samePairs } from "./same-people"
import { scrambled } from "./scramble"
import { dateAccounts } from "./schema"

/**
 * Forget this person (part 61 of "features/12"), after the confirm: their
 * photos, number, every chat, facts, the date and its event in Google
 * Calendar, and the contact Date made on the phone. The chats on the phone
 * stay, and nobody is unmatched.
 *
 * Somebody who came round again has a card for each time, and all of them go
 * (Tyler, 25 Dec 2026: "do it", to forgetting both). The confirm shows the
 * others first (`forgottenToo`), since Date tells that they are one person by
 * a name, an age and a photo.
 *
 * A mark stays behind, their name scrambled and their picture's fingerprint,
 * so the next read of the app's chat list does not bring them back
 * (`saveChatList`). Nothing in it can be read.
 */

/** What the member is told is left to do by hand, in words, or nothing. */
export type Forgotten = { left: string[] }

/** Another card of the person, as the confirm shows it: who it was, and what came of them that time. */
export type ForgottenToo = {
  cardId: string
  app: AnyApp
  name: string
  age: number | null
  photoId: string | null
  /** Its photos were deleted 30 days after the pass, so there is none to know them by. */
  photosForgotten: boolean
  swipe: SwipeDecision
  matched: boolean
  /** A match counts the messages of every app they wrote on. */
  messages: number
  /** The match, or else the swipe, or else the read. */
  at: Date
}

/**
 * Everything Date has on the person the browser named: every card they came
 * round with on one app, and every card the member joined to one of those on
 * another, each with its match. Only what is stored counts. Nobody is
 * compared by name or face here.
 */
async function everythingOn(member: DatingMember, records: LeadRecord[], db: CustomShellDb) {
  const named = await Promise.all(records.flatMap((record) => (record.matchId ? [ownMatch(member, record.matchId, db)] : [])))
  const own = await Promise.all([...new Set([...records.map((record) => record.cardId), ...named.map((match) => match.profileId)])].flatMap((id) => (id ? [ownCard(member, id, db)] : [])))
  const cards = new Map(own.map((card) => [card.id, card]))
  const pairs = await samePairs(member, db)
  let edge = own
  while (edge.length) {
    const ids = edge.map((card) => card.id)
    const joined = pairs.flatMap(([a, b]) => (ids.includes(a) ? [b] : ids.includes(b) ? [a] : []))
    // The card before this one, and any that came after it: a repeat names the first card, so two repeats meet only there.
    const linked = [...ids, ...joined, ...edge.flatMap((card) => card.swipedBeforeId ?? [])]
    const rows = await db
      .select()
      .from(dateProfiles)
      .where(and(memberIsOwner(dateProfiles, member), or(inArray(dateProfiles.id, linked), inArray(dateProfiles.swipedBeforeId, ids))))
    edge = rows.filter((card) => !cards.has(card.id))
    for (const card of edge) cards.set(card.id, card)
  }
  const theirs = cards.size ? await db.select().from(dateMatches).where(and(memberIsOwner(dateMatches, member), inArray(dateMatches.profileId, [...cards.keys()]))) : []
  return { cards: [...cards.values()], matches: [...named, ...theirs.filter((match) => !named.some((each) => each.id === match.id))] }
}

/** The person's other cards, which Forget this person deletes with the ones the browser named. The newest first, and none for most people. */
export async function forgottenToo(member: DatingMember, records: LeadRecord[], db: CustomShellDb = defaultDb): Promise<ForgottenToo[]> {
  const { cards, matches } = await everythingOn(member, records, db)
  const shown = new Set(records.flatMap((record) => [record.cardId, matches.find((match) => match.id === record.matchId)?.profileId]))
  const others = cards.filter((card) => !shown.has(card.id))
  if (!others.length) return []
  const accounts = await db.select({ id: dateAccounts.id, app: dateAccounts.app }).from(dateAccounts).where(memberIsOwner(dateAccounts, member))
  return others
    .map((card) => {
      const theirs = matches.filter((match) => match.profileId === card.id)
      return {
        cardId: card.id,
        app: card.fromApp ?? (accounts.find((account) => account.id === card.accountId)?.app as AnyApp),
        name: card.name,
        age: card.age,
        photoId: card.photoIds[0] ?? null,
        photosForgotten: card.photosForgottenAt !== null,
        swipe: card.swipe,
        matched: theirs.length > 0,
        messages: theirs.reduce((sum, match) => sum + match.messagesFromThem + match.messagesFromUs, 0),
        at: theirs[0]?.matchedAt ?? card.swipedAt ?? card.readAt,
      }
    })
    .sort((a, b) => b.at.getTime() - a.at.getTime())
}

export async function forgetPerson(member: DatingMember, records: LeadRecord[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Forgotten> {
  const { cards, matches } = await everythingOn(member, records, db)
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
