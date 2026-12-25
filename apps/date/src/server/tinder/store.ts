import { and, asc, desc, eq, getTableColumns, gt, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import { burstsOf, suggestsMoving } from "@/lib/dating/chat-words"
import { needsATime, slotsInWords, type DateSlot } from "@/lib/dating/date-slots"
import { namesADay } from "@/lib/dating/date-talk"
import { MATCHED_SOURCES, MESSAGE_KIND_WORDS, MUTUAL_FRIENDS_PASS, plainName, type CardSource, type DraftKind, type MessageSender, type OpenerStyle, type SwipeDecision } from "@/lib/dating/options"
import { phoneDay } from "@/lib/dating/phone-clock"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { hashDistance, SAME_FACE_BITS } from "@/server/phone/pictures"
import { datePhones } from "@/server/phone/schema"
import { sha256Hex } from "@/server/phone/signing"
import { dateAccounts } from "@/server/dating/schema"
import { scrambled } from "@/server/dating/scramble"
import { appZone } from "@/server/dating/zone"

import {
  dateChats,
  dateForgotten,
  dateMatches,
  dateMessages,
  dateOwnProfiles,
  datePhotoTests,
  dateProfiles,
  dateSamePeople,
  type DraftBefore,
  type OwnProfileChange,
  type ProfileHandles,
  type ProfileSection,
  type SeenOutcome,
} from "./schema"
import { phoneHour, phoneMidnight } from "./limits"
import { swipedBefore } from "./swiped-before"
import type { Bubble } from "./walks/parse"

/**
 * Writing what the walks read into Date's own records, and the one rule that
 * keeps a message from going out twice.
 */

export type CardRecord = {
  name: string
  age: number | null
  distance: string
  verified: boolean
  bio: string
  job: string
  school: string
  livesIn: string
  sections: ProfileSection[]
  handles: ProfileHandles
  texts: string[]
  photoIds: string[]
  /** The first photo's hash, part of telling the same person read twice apart from somebody new. */
  firstPhotoSha: string
  /** The first photo's look (`averageHash`), to find the same person on the member's other apps. Empty when no photo was kept. */
  faceHash: string
  /** Facebook Dating's extras (task "facebook/01"). Left out on Tinder. */
  source?: CardSource
  theirComment?: string
  theirCommentOn?: string
  mutualFriends?: number | null
  mutualNames?: string[]
  sharedGroups?: string[]
  instagramPhotoIds?: string[]
}

/**
 * The people on other apps the member already said are not this one, as the
 * cards' fingerprints, so neither of the two is ever asked about again when
 * their card comes round once more as a new one.
 */
async function saidDifferent(accountId: string, fingerprint: string, db: CustomShellDb): Promise<Set<string>> {
  const mine = alias(dateProfiles, "mine")
  const theirs = alias(dateProfiles, "theirs")
  const rows = await db
    .select({ fingerprint: theirs.fingerprint })
    .from(dateSamePeople)
    .innerJoin(mine, or(eq(mine.id, dateSamePeople.profileA), eq(mine.id, dateSamePeople.profileB)))
    .innerJoin(theirs, and(or(eq(theirs.id, dateSamePeople.profileA), eq(theirs.id, dateSamePeople.profileB)), sql`${theirs.id} <> ${mine.id}`))
    .where(and(eq(dateSamePeople.same, false), eq(mine.accountId, accountId), eq(mine.fingerprint, fingerprint)))
  return new Set(rows.map((row) => row.fingerprint))
}

/**
 * The same person on another of the member's apps (part 15 of "facebook/01",
 * Tyler's "Mark and follow"): a card of the same name whose first photo looks
 * the same, and what happened there. A chat with messages outranks a match, a
 * match a like, a like a pass. Null when nobody matches, or when the member
 * said they are somebody else. It only marks the card: the member decides
 * whether the two are one person (`src/server/dating/same-people.ts`).
 */
async function seenElsewhere(
  owner: Pick<RecordOwner, "userId" | "workspaceId" | "accountId">,
  card: { name: string; faceHash: string; fingerprint: string },
  db: CustomShellDb = defaultDb
): Promise<{ accountId: string; profileId: string; outcome: SeenOutcome } | null> {
  if (!card.faceHash) return null
  const name = plainName(card.name)
  const others = await db
    .select({ id: dateProfiles.id, fingerprint: dateProfiles.fingerprint, accountId: dateProfiles.accountId, name: dateProfiles.name, faceHash: dateProfiles.faceHash, swipe: dateProfiles.swipe })
    .from(dateProfiles)
    .where(
      and(
        eq(dateProfiles.userId, owner.userId),
        eq(dateProfiles.workspaceId, owner.workspaceId),
        sql`${dateProfiles.accountId} <> ${owner.accountId}`,
        sql`${dateProfiles.faceHash} <> ''`,
        // Narrowed by name in the database; accents and spacing are compared below.
        sql`lower(trim(${dateProfiles.name})) = ${card.name.trim().toLowerCase()}`,
        eq(dateProfiles.sample, false)
      )
    )
  const alike = others.filter((other) => plainName(other.name) === name && hashDistance(other.faceHash, card.faceHash) <= SAME_FACE_BITS)
  if (!alike.length) return null
  const different = await saidDifferent(owner.accountId, card.fingerprint, db)
  const same = alike.filter((other) => !different.has(other.fingerprint))
  if (!same.length) return null
  const chats = await db
    .select({ profileId: dateMatches.profileId, messages: sql<number>`(${dateMatches.messagesFromThem} + ${dateMatches.messagesFromUs})::int` })
    .from(dateMatches)
    .where(inArray(dateMatches.profileId, same.map((other) => other.id)))
  const rank: Record<SeenOutcome, number> = { passed: 1, liked: 2, matched: 3, chatted: 4 }
  let best: { accountId: string; profileId: string; outcome: SeenOutcome } | null = null
  for (const other of same) {
    const chat = chats.find((row) => row.profileId === other.id)
    const outcome: SeenOutcome | null = chat ? (chat.messages > 0 ? "chatted" : "matched") : other.swipe === "pass" ? "passed" : other.swipe === "none" ? null : "liked"
    if (outcome && (!best || rank[outcome] > rank[best.outcome])) best = { accountId: other.accountId, profileId: other.id, outcome }
  }
  return best
}

/** Whose a record read off the phone is: the member, the site, the phone that read it and the app it belongs to. */
export type RecordOwner = { userId: string; workspaceId: string; phoneId: string; accountId: string }

/**
 * Saves a card that was read. The same person read again before anyone
 * swiped is the same card, updated; once a card has been swiped, the person
 * coming round again is a new card, which says what the last swipe came to.
 */
export async function saveCard(
  owner: RecordOwner,
  card: CardRecord,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string> {
  const fingerprint = sha256Hex(`${card.name.toLowerCase()}|${card.age ?? ""}|${card.firstPhotoSha}`)
  const seen = await seenElsewhere(owner, { ...card, fingerprint }, db)
  const matched = MATCHED_SOURCES.includes(card.source ?? "card")
  const ruledOut = (card.mutualFriends ?? 0) >= MUTUAL_FRIENDS_PASS || seen?.outcome === "passed"
  const before = matched ? null : await swipedBefore(owner.accountId, { ...card, fingerprint }, ruledOut, db)
  const values = {
    name: card.name.slice(0, 120),
    age: card.age,
    distance: card.distance.slice(0, 60),
    verified: card.verified,
    bio: card.bio,
    job: card.job,
    school: card.school,
    livesIn: card.livesIn,
    sections: card.sections,
    handles: card.handles,
    texts: card.texts,
    photoIds: card.photoIds,
    fingerprint,
    faceHash: card.faceHash,
    ...(card.source ? { source: card.source } : {}),
    ...(card.theirComment !== undefined ? { theirComment: card.theirComment, theirCommentOn: card.theirCommentOn ?? "" } : {}),
    ...(card.mutualFriends !== undefined ? { mutualFriends: card.mutualFriends } : {}),
    ...(card.mutualNames ? { mutualNames: card.mutualNames } : {}),
    ...(card.sharedGroups ? { sharedGroups: card.sharedGroups } : {}),
    ...(card.instagramPhotoIds ? { instagramPhotoIds: card.instagramPhotoIds } : {}),
    seenOnAccountId: seen?.accountId ?? null,
    seenOnProfileId: seen?.profileId ?? null,
    seenOnOutcome: seen?.outcome ?? null,
    swipedBeforeId: before?.id ?? null,
    swipedBefore: before?.outcome ?? null,
    swipedBeforeAt: before?.at ?? null,
    readAt: now,
    updatedAt: now,
  }
  const [unswiped] = await db
    .select({ id: dateProfiles.id })
    .from(dateProfiles)
    .where(
      and(
        eq(dateProfiles.accountId, owner.accountId),
        eq(dateProfiles.fingerprint, fingerprint),
        eq(dateProfiles.swipe, "none"),
        // A match's own card is never the one in front, also once they unmatched and came round again.
        matched ? undefined : notInArray(dateProfiles.source, [...MATCHED_SOURCES])
      )
    )
    .orderBy(desc(dateProfiles.readAt))
    .limit(1)
  if (unswiped) {
    await db.update(dateProfiles).set(values).where(eq(dateProfiles.id, unswiped.id))
    return unswiped.id
  }
  const id = uuid()
  await db.insert(dateProfiles).values({ id, ...owner, ...values, createdAt: now })
  return id
}

/** Writes a like or a pass on a card, and who made it. */
export async function recordSwipe(
  profileId: string,
  swipe: Exclude<SwipeDecision, "none">,
  by: "member" | "ai",
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  await db.update(dateProfiles).set({ swipe, swipedBy: by, swipedAt: now, updatedAt: now }).where(eq(dateProfiles.id, profileId))
}

/** A like that came back "It's a Match!" becomes a match at once, tied to its card. */
export async function recordMatchFromCard(
  profileId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string> {
  const [profile] = await db.select().from(dateProfiles).where(eq(dateProfiles.id, profileId)).limit(1)
  if (!profile) throw new Error("That card is gone.")
  const [existing] = await db.select({ id: dateMatches.id }).from(dateMatches).where(eq(dateMatches.profileId, profileId)).limit(1)
  if (existing) return existing.id
  const id = uuid()
  await db.insert(dateMatches).values({
    id,
    userId: profile.userId,
    workspaceId: profile.workspaceId,
    phoneId: profile.phoneId,
    accountId: profile.accountId,
    profileId,
    theirName: profile.name,
    photoId: profile.photoIds[0] ?? null,
    matchedAt: now,
    createdAt: now,
    updatedAt: now,
  })
  return id
}

/**
 * A profile read from a chat becomes the chat's card (part 15 of
 * "features/10"). When it is someone Date already liked here, told by name,
 * age and face, the chat is tied to that card instead, so the like counts as
 * the match it was. A new card is marked as read from the chat, and nobody
 * swipes it.
 */
export async function saveProfileFromChat(matchId: string, owner: RecordOwner, card: CardRecord, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  const liked = await db
    .select({ id: dateProfiles.id, name: dateProfiles.name, faceHash: dateProfiles.faceHash })
    .from(dateProfiles)
    .leftJoin(dateMatches, eq(dateMatches.profileId, dateProfiles.id))
    .where(
      and(
        eq(dateProfiles.accountId, owner.accountId),
        inArray(dateProfiles.swipe, ["like", "super"]),
        eq(dateProfiles.sample, false),
        card.age === null ? undefined : eq(dateProfiles.age, card.age),
        sql`${dateProfiles.faceHash} <> ''`,
        isNull(dateMatches.id)
      )
    )
    .orderBy(desc(dateProfiles.swipedAt))
  const known = card.faceHash ? liked.find((row) => plainName(row.name) === plainName(card.name) && hashDistance(row.faceHash, card.faceHash) <= SAME_FACE_BITS) : undefined
  const profileId = known?.id ?? (await saveCard(owner, { ...card, source: "chat" }, db, now))
  await db.update(dateMatches).set({ profileId, updatedAt: now }).where(eq(dateMatches.id, matchId))
  return profileId
}

export type ListedChat = { name: string; preview: string; avatarHash: string; photoId: string | null; isNew: boolean }

/**
 * The chat list as read: each person is matched to the match already kept by
 * name and picture, or becomes a new match. A last line that changed marks
 * the match to have its conversation read. Returns the matches that need it.
 */
export async function saveChatList(
  owner: RecordOwner,
  chats: ListedChat[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  /** The read reached the bottom of the list, so a chat not in it is not on Tinder any more. */
  complete = false
): Promise<{ added: number; toRead: string[]; theyUnmatched: string[] }> {
  // A chat marked "they unmatched" is looked for too: one that shows up again
  // was read wrong, and is put back rather than becoming a second match.
  const kept = await db
    .select()
    .from(dateMatches)
    .where(
      and(
        eq(dateMatches.accountId, owner.accountId),
        or(isNull(dateMatches.unmatchedAt), eq(dateMatches.unmatchedBy, "them"))
      )
    )
  const forgotten = await db
    .select(getTableColumns(dateForgotten))
    .from(dateForgotten)
    .innerJoin(dateAccounts, and(eq(dateAccounts.id, owner.accountId), eq(dateAccounts.app, dateForgotten.app)))
    .where(and(eq(dateForgotten.userId, owner.userId), eq(dateForgotten.workspaceId, owner.workspaceId)))
  let added = 0
  const toRead: string[] = []
  const claimed = new Set<string>()
  for (const chat of chats) {
    const sameName = kept.filter((match) => !claimed.has(match.id) && match.theirName.toLowerCase() === chat.name.toLowerCase())
    const known =
      sameName.find((match) => match.avatarHash && chat.avatarHash && hashDistance(match.avatarHash, chat.avatarHash) <= SAME_FACE_BITS) ??
      // A match made by a like carries no chat picture yet; the first one listed under its name is it.
      sameName.find((match) => !match.avatarHash) ??
      (sameName.length === 1 && !chat.avatarHash ? sameName[0] : undefined)
    if (known) {
      claimed.add(known.id)
      const changed = chat.preview !== "" && chat.preview !== known.lastPreview
      await db
        .update(dateMatches)
        .set({
          ...(known.avatarHash ? {} : { avatarHash: chat.avatarHash }),
          ...(known.photoId || !chat.photoId ? {} : { photoId: chat.photoId }),
          ...(changed ? { lastPreview: chat.preview, needsRead: true } : {}),
          ...(known.missingReads ? { missingReads: 0 } : {}),
          ...(known.unmatchedAt ? { unmatchedAt: null, unmatchedBy: null } : {}),
          updatedAt: now,
        })
        .where(eq(dateMatches.id, known.id))
      if (changed) toRead.push(known.id)
      continue
    }
    if (await wasForgotten(forgotten, owner, chat, db)) continue
    const id = uuid()
    // A match that came back later, after a like or a Super Like. Its card is
    // the latest of that name not already tied to a match, if Date read it.
    const [liked] = await db
      .select({ id: dateProfiles.id })
      .from(dateProfiles)
      .where(
        and(
          eq(dateProfiles.accountId, owner.accountId),
          eq(dateProfiles.name, chat.name),
          inArray(dateProfiles.swipe, ["like", "super"]),
          sql`not exists (select 1 from "date_matches" where "date_matches"."profile_id" = ${dateProfiles.id})`
        )
      )
      .orderBy(desc(dateProfiles.swipedAt))
      .limit(1)
    await db.insert(dateMatches).values({
      id,
      ...owner,
      profileId: liked?.id ?? null,
      theirName: chat.name.slice(0, 120),
      photoId: chat.photoId,
      avatarHash: chat.avatarHash,
      matchedAt: now,
      lastPreview: chat.preview,
      needsRead: chat.preview !== "",
      createdAt: now,
      updatedAt: now,
    })
    added += 1
    claimed.add(id)
    if (chat.preview) toRead.push(id)
  }
  const theyUnmatched = complete ? await countMissing(kept.filter((match) => !claimed.has(match.id) && !match.unmatchedAt), db, now) : []
  return { added, toRead, theyUnmatched }
}

/**
 * Whether this is somebody the member had Date forget (part 61 of
 * "features/12"): the same name and picture. One forgotten before Date ever
 * saw their picture in the list is told by the name once, and the picture is
 * kept then, so another person of that name later is not taken for them.
 */
async function wasForgotten(marks: Array<typeof dateForgotten.$inferSelect>, owner: RecordOwner, chat: ListedChat, db: CustomShellDb): Promise<boolean> {
  if (!marks.length) return false
  const nameMark = scrambled(owner, chat.name)
  const named = marks.filter((mark) => mark.nameMark === nameMark)
  if (named.some((mark) => mark.pictureMark && chat.avatarHash && hashDistance(mark.pictureMark, chat.avatarHash) <= SAME_FACE_BITS)) return true
  const unseen = named.find((mark) => !mark.pictureMark)
  if (!unseen) return false
  if (chat.avatarHash) {
    unseen.pictureMark = chat.avatarHash
    await db.update(dateForgotten).set({ pictureMark: chat.avatarHash }).where(eq(dateForgotten.id, unseen.id))
  }
  return true
}

/**
 * The app said in the chat that they have gone, such as Facebook Dating's
 * "no longer available" (part 18 of "facebook/01"): they unmatched, marked
 * at once. The two-read rule below stays as the backup.
 */
export async function markTheyLeft(matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await endDatingChat(matchId, "them", db, now)
}

/**
 * The dating app's own chat is over: unmatched by the member or by them. A
 * lead whose chat goes on in a chat app keeps going there, with the draft
 * that answers it (part 2 of "features/12").
 */
export async function endDatingChat(matchId: string, by: "member" | "them", db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db
    .update(dateMatches)
    .set({ unmatchedAt: now, unmatchedBy: by, updatedAt: now })
    .where(and(eq(dateMatches.id, matchId), isNull(dateMatches.unmatchedAt)))
  await db
    .update(dateMatches)
    .set(NO_DRAFT)
    .where(and(eq(dateMatches.id, matchId), isNull(dateMatches.draftChatId)))
}

/** Complete reads of the chat list in a row that must miss a chat before it counts as unmatched by them. */
const MISSING_READS_TO_UNMATCH = 2

/**
 * Chats a complete read of the list did not show. Only a chat with messages
 * counts: it sits in the list of conversations, which is read to the bottom,
 * while a new match with none sits in the row across the top, which is not
 * read to its end. Two complete reads in a row without a chat mean they
 * unmatched; one can be a screen read badly. Returns the matches marked.
 */
async function countMissing(missing: Array<typeof dateMatches.$inferSelect>, db: CustomShellDb, now: Date): Promise<string[]> {
  const marked: string[] = []
  // A match counts its messages in every chat, and this list holds the dating app's own alone.
  const elsewhere = missing.length
    ? await db.select({ matchId: dateChats.matchId, count: sql<number>`(${dateChats.messagesFromThem} + ${dateChats.messagesFromUs})::int` }).from(dateChats).where(inArray(dateChats.matchId, missing.map((match) => match.id)))
    : []
  for (const match of missing) {
    const others = elsewhere.filter((chat) => chat.matchId === match.id).reduce((sum, chat) => sum + chat.count, 0)
    if (match.sample || match.messagesFromThem + match.messagesFromUs - others === 0) continue
    const reads = match.missingReads + 1
    const gone = reads >= MISSING_READS_TO_UNMATCH
    await db.update(dateMatches).set({ missingReads: reads, updatedAt: now }).where(eq(dateMatches.id, match.id))
    if (!gone) continue
    await endDatingChat(match.id, "them", db, now)
    marked.push(match.id)
  }
  return marked
}

/** The words' fingerprint for the never-twice rule: the same words, whatever their capitals and spacing. */
export function messageHash(text: string): string {
  return sha256Hex(text.trim().replace(/\s+/g, " ").toLowerCase())
}

/** The messages of one chat: a chat app's, or with null the dating app's own. */
export function inChat(chatId: string | null) {
  return chatId === null ? isNull(dateMessages.chatId) : eq(dateMessages.chatId, chatId)
}

/** When a message was said, as near as Date knows: ours when it went, theirs when the phone read it. */
export function saidAt(message: Pick<typeof dateMessages.$inferSelect, "sentAt" | "createdAt">): Date {
  return message.sentAt ?? message.createdAt
}

/**
 * A lead's messages from every chat, oldest first. Each chat keeps its own
 * order, which a place gives and a time does not, because everything read at
 * once has one time. The chats are put together by time.
 */
export function inTimeOrder<M extends Pick<typeof dateMessages.$inferSelect, "chatId" | "position" | "sentAt" | "createdAt">>(messages: M[]): M[] {
  const chats = new Map<string | null, M[]>()
  for (const message of messages) chats.set(message.chatId, [...(chats.get(message.chatId) ?? []), message])
  const timed: Array<{ message: M; at: number }> = []
  for (const chat of chats.values()) {
    let latest = 0
    for (const message of chat.sort((a, b) => a.position - b.position)) {
      latest = Math.max(latest, saidAt(message).getTime())
      timed.push({ message, at: latest })
    }
  }
  // The sort keeps equal times as they were, so one chat never changes its order.
  return timed.sort((a, b) => a.at - b.at).map((entry) => entry.message)
}

/** Every message with one lead, in every chat, oldest first. */
export async function leadMessages(matchId: string, db: CustomShellDb = defaultDb): Promise<Array<typeof dateMessages.$inferSelect>> {
  return inTimeOrder(await db.select().from(dateMessages).where(eq(dateMessages.matchId, matchId)).orderBy(asc(dateMessages.position)))
}

/**
 * Lays a conversation as read over the messages kept in that chat. Each message read is
 * found among the kept ones in order, or added: theirs as from them, ours as
 * typed by the member on the phone. One of ours waiting to be confirmed is
 * settled here: found means it went, not found means it did not.
 *
 * Returns how many of their messages were new.
 */
export async function saveConversation(
  matchId: string,
  bubbles: Bubble[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  chatId: string | null = null
): Promise<{ newFromThem: number; wroteThemselves: boolean }> {
  const [match] = await db.select().from(dateMatches).where(eq(dateMatches.id, matchId)).limit(1)
  if (!match) throw new Error("That match is gone.")
  const kept = await db.select().from(dateMessages).where(and(eq(dateMessages.matchId, matchId), inChat(chatId))).orderBy(asc(dateMessages.position))
  const today = match.dateAcceptedAt ? phoneDay(await appZone(match, db), now) : ""

  const settled = new Map<string, { status: "sent" | "failed"; error?: string }>()
  const order: Array<{ id: string; isNew?: Bubble }> = []
  let pointer = 0
  let firstFound = -1
  /** The member wrote in the app itself since the last read, after something Date knew already. */
  let wroteThemselves = false
  const from = (same: (text: string) => boolean, direction: Bubble["direction"]) =>
    kept.findIndex((message, index) => index >= pointer && message.direction === direction && message.status !== "failed" && message.status !== "later" && same(message.text))
  for (const bubble of bubbles) {
    let found = from((text) => text.trim() === bubble.text.trim(), bubble.direction)
    // The app may add a link's preview or change a character, and it is still the message Date sent.
    if (found < 0 && bubble.direction === "out") found = from((text) => nearlySame(text, bubble.text), "out")
    if (found >= 0) {
      if (firstFound < 0) firstFound = found
      order.push({ id: kept[found].id })
      if (kept[found].status === "sending" || kept[found].status === "unsure") settled.set(kept[found].id, { status: "sent" })
      pointer = found + 1
    } else {
      order.push({ id: uuid(), isNew: bubble })
      wroteThemselves ||= bubble.direction === "out" && firstFound >= 0
    }
  }

  // Kept messages older than the oldest one the phone scrolled back to stay first.
  const placed = new Set(order.map((entry) => entry.id))
  const before = firstFound > 0 ? kept.slice(0, firstFound).filter((message) => !placed.has(message.id)) : []
  // Ours that never showed up after the first one found did not go out. A
  // read that found no messages at all settles nothing: an empty screen is
  // more likely a screen Date could not read, and calling a message that did
  // go out "not sent" would let it be sent again. A message still waiting for
  // its send walk was never typed, so a read that comes first leaves it alone.
  const after = kept.filter((message, index) => !placed.has(message.id) && !before.includes(message) && index >= Math.max(firstFound, 0))
  for (const message of after) {
    if (bubbles.length && message.status === "unsure") {
      settled.set(message.id, { status: "failed", error: "It is not in the conversation on the app, so it was not sent." })
    }
  }
  const final: Array<{ id: string; isNew?: Bubble }> = [
    ...before.map((message) => ({ id: message.id })),
    ...order,
    ...after.map((message) => ({ id: message.id })),
  ]

  let newFromThem = 0
  let offered = false
  for (let index = 0; index < final.length; index += 1) {
    const entry = final[index]
    const position = index + 1
    if (entry.isNew) {
      if (entry.isNew.direction === "in") newFromThem += 1
      // Typed by the member in the app itself, a day still counts as offered.
      const slots = entry.isNew.direction === "out" ? daysItOffers(match, entry.isNew.text, today) : null
      offered ||= slots !== null
      await db.insert(dateMessages).values({
        id: entry.id,
        userId: match.userId,
        matchId,
        chatId,
        direction: entry.isNew.direction,
        sentBy: entry.isNew.direction === "in" ? "them" : "member",
        kind: entry.isNew.kind ?? "text",
        text: entry.isNew.text,
        hash: messageHash(entry.isNew.text),
        status: "sent",
        namesDay: slots !== null,
        slots,
        position,
        sentAt: now,
        createdAt: now,
      })
      continue
    }
    const change = settled.get(entry.id)
    // One the phone was unsure of went after all, with the day it offers.
    offered ||= change?.status === "sent" && kept.some((message) => message.id === entry.id && message.namesDay)
    await db
      .update(dateMessages)
      .set({
        position,
        ...(change ? { status: change.status, error: change.error ?? "", ...(change.status === "sent" ? { sentAt: now } : {}) } : {}),
      })
      .where(eq(dateMessages.id, entry.id))
  }
  if (offered) await db.update(dateMatches).set(offerWent(match, now)).where(eq(dateMatches.id, matchId))
  await noteRead(chatId, db, now)
  await refreshMatchCounts(matchId, { newFromThem, chatId }, db, now)
  if (newFromThem) await holdWaitingMessages(matchId, db, now)
  if (wroteThemselves) await quietAfterOwnReply(match, chatId, db, now)
  return { newFromThem, wroteThemselves }
}

/**
 * Adds what is new at the foot of an open chat, from one screenful, to the
 * messages kept (part 5 of "features/12"). Null when the screenful does not
 * follow on from them, or a message of ours is still unsure: then the whole
 * chat has to be read to say what is new.
 */
export async function addToConversation(
  matchId: string,
  view: Bubble[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  chatId: string | null = null
): Promise<{ newFromThem: number; wroteThemselves: boolean } | null> {
  const kept = await db.select().from(dateMessages).where(and(eq(dateMessages.matchId, matchId), inChat(chatId))).orderBy(asc(dateMessages.position))
  if (kept.some((message) => message.status === "unsure")) return null
  await noteRead(chatId, db, now)
  const known = kept.filter((message) => message.status === "sent")
  const same = (message: (typeof known)[number], bubble: Bubble) =>
    message.direction === bubble.direction && (message.text.trim() === bubble.text.trim() || (bubble.direction === "out" && nearlySame(message.text, bubble.text)))
  // The longest part of the screenful that ends where the kept messages end.
  let until = view.length
  while (until > 0 && !known.slice(-Math.min(until, known.length)).every((message, index, tail) => same(message, view[until - tail.length + index]))) until -= 1
  if (until === 0 && known.length && view.length) return null
  if (until === view.length && known.length) return { newFromThem: 0, wroteThemselves: false }
  return saveConversation(matchId, [...known.map(({ direction, text, kind }) => ({ direction, text, kind })), ...view.slice(known.length ? until : 0)], db, now, chatId)
}

/** A chat app's chat was looked at now. */
async function noteRead(chatId: string | null, db: CustomShellDb, now: Date): Promise<void> {
  if (chatId) await db.update(dateChats).set({ lastReadAt: now, needsRead: false }).where(eq(dateChats.id, chatId))
}

/** Takes away messages that were never typed, so the AI writes again to what was said since. */
export async function withdrawMessages(ids: string[], db: CustomShellDb = defaultDb): Promise<void> {
  if (ids.length) await db.delete(dateMessages).where(and(inArray(dateMessages.id, ids), inArray(dateMessages.status, ["sending", "later"])))
}

/** Their photos Date has only as "Sent a photo", the newest first. */
export async function photosToOpen(matchId: string, chatId: string | null, db: CustomShellDb = defaultDb): Promise<string[]> {
  const rows = await db
    .select({ id: dateMessages.id })
    .from(dateMessages)
    .where(and(eq(dateMessages.matchId, matchId), inChat(chatId), eq(dateMessages.direction, "in"), eq(dateMessages.kind, "photo"), isNull(dateMessages.photoId)))
    .orderBy(desc(dateMessages.position))
    .limit(3)
  return rows.map((row) => row.id)
}

export async function keepChatPhoto(messageId: string, photoId: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(dateMessages).set({ photoId }).where(eq(dateMessages.id, messageId))
}

/** They read our newest message, as the app says it. */
export async function markSeen(matchId: string, chatId: string | null, words: string, db: CustomShellDb = defaultDb): Promise<void> {
  const [ours] = await db
    .select({ id: dateMessages.id })
    .from(dateMessages)
    .where(and(eq(dateMessages.matchId, matchId), inChat(chatId), eq(dateMessages.direction, "out"), eq(dateMessages.status, "sent")))
    .orderBy(desc(dateMessages.position))
    .limit(1)
  if (ours) await db.update(dateMessages).set({ seenWords: words }).where(eq(dateMessages.id, ours.id))
}

/**
 * Whether two messages are one, but for what an app does to a message on its
 * way: a link's preview under it, another kind of quote mark, a dropped dot.
 */
export function nearlySame(sent: string, shown: string): boolean {
  const plain = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
  const [a, b] = [plain(sent), plain(shown)]
  if (!a || !b) return false
  if (a === b) return true
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (short.length >= 12 && long.startsWith(short)) return true
  // One character changed in a message long enough that nobody would type both.
  if (short.length < 12 || long.length - short.length > 1) return false
  let start = 0
  while (start < short.length && short[start] === long[start]) start += 1
  let end = 0
  while (end < short.length - start && short[short.length - 1 - end] === long[long.length - 1 - end]) end += 1
  return short.length - start - end <= 1
}

/** The hour the AI writes again after the member answered on their own phone (Tyler, 24 Dec 2026: "Until the next day"). */
const WRITES_AGAIN_AT = 7
/** A reply this early in the morning belongs to the evening before. */
const STILL_LAST_NIGHT = 4

/** 7:00 the next morning on the phone's clock, for a reply the member typed in the app itself now. */
export function nextMorning(timeZone: string, now: Date): Date {
  const midnight = phoneMidnight(timeZone, now)
  const days = phoneHour(timeZone, now) < STILL_LAST_NIGHT ? 0 : 1
  return new Date(midnight.getTime() + (days * 24 + WRITES_AGAIN_AT) * 3_600_000)
}

/** The member answered on their own phone: the AI writes nothing in that chat until the next morning, and its draft there goes (part 23 of "features/12"). */
async function quietAfterOwnReply(match: typeof dateMatches.$inferSelect, chatId: string | null, db: CustomShellDb, now: Date): Promise<void> {
  const [chat] = chatId ? await db.select({ accountId: dateChats.accountId }).from(dateChats).where(eq(dateChats.id, chatId)).limit(1) : []
  const [phone] = await db
    .select({ timeZone: datePhones.timeZone })
    .from(dateAccounts)
    .innerJoin(datePhones, eq(datePhones.id, dateAccounts.phoneId))
    .where(eq(dateAccounts.id, chat?.accountId ?? match.accountId))
    .limit(1)
  const aiQuietUntil = nextMorning(phone?.timeZone ?? "", now)
  if (chatId) await db.update(dateChats).set({ aiQuietUntil }).where(eq(dateChats.id, chatId))
  await db
    .update(dateMatches)
    .set({ ...NO_DRAFT, updatedAt: now })
    .where(and(eq(dateMatches.id, match.id), chatId ? eq(dateMatches.draftChatId, chatId) : isNull(dateMatches.draftChatId)))
  if (!chatId) await db.update(dateMatches).set({ aiQuietUntil }).where(eq(dateMatches.id, match.id))
}

/** Drafts tied to a day, which hold while the newest message is the one they were written after, whoever's that was. */
const HOLDS_WHILE_NEWEST: readonly DraftKind[] = ["confirm", "warm", "event", "after", "second"]

/**
 * Brings a match's counts up to date from its messages: how many each side
 * sent in every chat, when the last one was, and whether the draft still
 * answers the newest message, in whichever chat that is. A newer message from
 * them, or a reply already sent, clears it. The chat the change was in
 * (`chatId`) has its own counts and its own unread.
 */
export async function refreshMatchCounts(
  matchId: string,
  change: { newFromThem: number; chatId?: string | null },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const [match] = await db.select().from(dateMatches).where(eq(dateMatches.id, matchId)).limit(1)
  if (!match) return
  const chatId = change.chatId ?? null
  const counted = (await leadMessages(matchId, db)).filter((message) => message.direction === "in" || message.status === "sent")
  const newest = counted[counted.length - 1]
  // Something was said since the counts were last written, so what the AI is writing right now answers an older chat.
  const newlySaid = counted.length !== match.messagesFromThem + match.messagesFromUs
  // An answer goes stale when anything newer arrives or ours went; a first
  // message once the chat has started; a follow-up once our last message is
  // no longer the newest.
  const movedOn = match.draftForMessageId !== (newest?.id ?? null)
  const draftStale = HOLDS_WHILE_NEWEST.includes(match.draftKind)
    ? movedOn
    : match.draftKind === "opener"
      ? counted.length > 0
      : // The first message in a chat app: gone once anything is said there, or they said something new elsewhere.
        match.draftKind === "first"
        ? movedOn || counted.some((message) => message.chatId === match.draftChatId && message.createdAt >= (match.draftMadeAt ?? now))
        : match.draftKind === "nudge"
          ? !newest || newest.direction !== "out" || movedOn
          : !newest || newest.direction === "out" || movedOn
  if (chatId !== null) {
    const here = counted.filter((message) => message.chatId === chatId)
    await db
      .update(dateChats)
      .set({
        messagesFromThem: here.filter((message) => message.direction === "in").length,
        messagesFromUs: here.filter((message) => message.direction === "out").length,
        unreadCount: sql`${dateChats.unreadCount} + ${change.newFromThem}`,
        // They wrote back, so a first message under Requests was accepted.
        ...(change.newFromThem > 0 ? { lastMessageAt: now, waitsForAccept: false } : {}),
        needsRead: false,
        updatedAt: now,
      })
      .where(eq(dateChats.id, chatId))
  }
  await db
    .update(dateMatches)
    .set({
      messagesFromThem: counted.filter((message) => message.direction === "in").length,
      messagesFromUs: counted.filter((message) => message.direction === "out").length,
      ...(chatId === null ? { unreadCount: match.unreadCount + change.newFromThem, needsRead: false } : {}),
      // Their message brings a lead put off with Later back at once.
      ...(change.newFromThem > 0 ? { lastMessageAt: now, laterUntil: null } : {}),
      ...(newlySaid ? { aiStartedAt: null } : {}),
      ...(draftStale && match.draft ? NO_DRAFT : {}),
      // Written again with what they just said in it.
      ...(draftStale && match.draft && match.draftKind === "confirm" && newest?.direction === "in" ? { confirmDay: "" } : {}),
      updatedAt: now,
    })
    .where(eq(dateMatches.id, matchId))
}

/** A match with no draft waiting, and none on its way: the AI drops what it is writing just now, because its claim (`aiStartedAt`) is gone. */
export const NO_DRAFT = {
  aiStartedAt: null,
  draft: "",
  draftMadeAt: null,
  draftForMessageId: null,
  draftSendAt: null,
  draftProposesDate: false,
  draftNamesDay: false,
  draftSlots: null,
  draftWaits: false,
  draftBefore: null,
  draftChoices: [],
  draftKind: "reply",
  draftOpenerStyle: null,
  draftChatId: null,
  draftEnglish: "",
  draftWhy: "",
} satisfies Partial<typeof dateMatches.$inferInsert>

/** A chat's waiting draft as Undo keeps it, or what Undo had already when there is none. */
export function draftToBringBack(match: typeof dateMatches.$inferSelect, newestId: string | null): DraftBefore | null {
  if (!match.draft) return match.draftBefore
  return {
    draft: match.draft,
    choices: match.draftChoices,
    kind: match.draftKind,
    openerStyle: match.draftOpenerStyle,
    proposesDate: match.draftProposesDate,
    namesDay: match.draftNamesDay,
    madeAt: match.draftMadeAt?.toISOString() ?? null,
    forMessageId: match.draftForMessageId,
    chatId: match.draftChatId,
    english: match.draftEnglish,
    why: match.draftWhy,
    slots: match.draftSlots,
    newestId,
  }
}

/** A draft Undo brings back, as the lead's again: it waits for the member's Send, also with automate on. Null when the chat it was for is gone, because its words are for no other. */
export async function draftBack(before: DraftBefore, db: CustomShellDb, now: Date): Promise<Partial<typeof dateMatches.$inferInsert> | null> {
  const chatId = before.chatId ?? null
  if (chatId && !(await db.select({ id: dateChats.id }).from(dateChats).where(eq(dateChats.id, chatId)).limit(1)).length) return null
  return {
    draft: before.draft,
    draftChoices: before.choices,
    draftKind: before.kind,
    draftOpenerStyle: before.openerStyle,
    draftProposesDate: before.proposesDate,
    draftNamesDay: before.namesDay,
    draftSlots: before.slots ?? null,
    draftMadeAt: before.madeAt ? new Date(before.madeAt) : now,
    draftForMessageId: before.forMessageId,
    draftChatId: chatId,
    draftEnglish: before.english ?? "",
    draftWhy: before.why ?? "",
    draftSendAt: null,
    draftWaits: true,
  }
}

/** What a message of ours carries from the draft it came from. */
export type OutgoingDetails = {
  /** The AI's words suggest meeting up or offer the member's number. */
  proposesDate: boolean
  /** The AI's draft as it stood when Send was pressed, or null when there was none. */
  draftText?: string | null
  /** The kind of first message it is, when it was the AI's opener. */
  openerStyle?: OpenerStyle | null
  /** The chat it goes in: one of the lead's in a chat app, or the dating app's own when left out. */
  chatId?: string | null
  /** It waits on the server until then: ten seconds with Undo, or the time the member picked (parts 28 and 29 of "features/12"). */
  sendAt?: Date | null
  /** The draft it was sent from, for Undo. */
  undo?: DraftBefore | null
  /** Sent together with others: one Send drafts, or one answer in short messages. */
  batchId?: string | null
  /** What it says in English, when it is in another language. */
  english?: string
  /** A photo of the member's, which goes on its own (part 59). */
  photoId?: string | null
}

/** How long the same words in the same match are refused after they were sent. */
const NEVER_TWICE_MS = 24 * 60 * 60_000

/** One message of ours: see `createOutgoingMessages`. */
export async function createOutgoingMessage(
  matchId: string,
  text: string,
  sentBy: Exclude<MessageSender, "them">,
  details: OutgoingDetails,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string> {
  return (await createOutgoingMessages(matchId, [text], sentBy, details, db, now))[0]
}

/**
 * Writes an answer of ours down, about to go out, before anything is typed on
 * the phone: one message, or the few short ones a chat app's answer is split
 * into, each its own so none is ever sent twice. Refused when the same answer
 * went to the same person in the last day, or is on its way now.
 */
export async function createOutgoingMessages(
  matchId: string,
  parts: string[],
  sentBy: Exclude<MessageSender, "them">,
  details: OutgoingDetails,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string[]> {
  const photo = details.photoId ?? null
  const lines = photo ? [MESSAGE_KIND_WORDS.photo] : parts.map((part) => part.trim()).filter(Boolean)
  if (!lines.length) throw new Error("Write something to send first.")
  if (lines.some((line) => line.length > 1_000)) throw new Error("That is too long for one message.")
  const [match] = await db.select().from(dateMatches).where(eq(dateMatches.id, matchId)).limit(1)
  if (!match) throw new Error("That match is gone.")
  const chatId = details.chatId ?? null
  if (chatId === null && match.unmatchedAt) throw new Error(`You unmatched ${match.theirName}, so nothing can be sent.`)
  // Every photo has the same words, so a photo is known by its picture.
  const hashes = lines.map((line) => messageHash(photo ? `photo ${photo}` : line))
  const before = await db
    .select({ hash: dateMessages.hash, status: dateMessages.status })
    .from(dateMessages)
    .where(
      and(
        eq(dateMessages.matchId, matchId),
        inArray(dateMessages.hash, hashes),
        eq(dateMessages.direction, "out"),
        inArray(dateMessages.status, ["later", "sending", "sent", "unsure"]),
        gt(dateMessages.createdAt, new Date(now.getTime() - NEVER_TWICE_MS))
      )
    )
  if (hashes.every((hash) => before.some((message) => message.hash === hash))) {
    throw new Error(
      before.every((message) => message.status === "sent")
        ? `You already sent ${match.theirName} ${photo ? "this photo" : "these exact words"} today. A message is never sent twice.`
        : `${photo ? "This photo is" : "These exact words are"} already on ${photo ? "its" : "their"} way to ${match.theirName}. A message is never sent twice.`
    )
  }
  const [last] = await db
    .select({ position: dateMessages.position })
    .from(dateMessages)
    .where(and(eq(dateMessages.matchId, matchId), inChat(chatId)))
    .orderBy(desc(dateMessages.position))
    .limit(1)
  // An answer in short messages offers a day when the whole of it does; the first of them carries the mark.
  const slots = match.dateAcceptedAt ? daysItOffers(match, parts.join("\n\n"), phoneDay(await appZone(match, db), details.sendAt ?? now), details.english) : null
  const rows = lines.map((line, index) => ({
    id: uuid(),
    userId: match.userId,
    matchId,
    chatId,
    direction: "out" as const,
    sentBy,
    kind: photo ? ("photo" as const) : ("text" as const),
    text: line,
    hash: hashes[index],
    status: details.sendAt ? ("later" as const) : ("sending" as const),
    sendAt: details.sendAt ?? null,
    batchId: details.batchId ?? null,
    undo: index === 0 ? (details.undo ?? null) : null,
    english: index === 0 ? (details.english ?? "") : "",
    photoId: photo,
    proposesDate: details.proposesDate && index === 0,
    draftText: lines.length === 1 ? details.draftText?.trim() || null : draftPart(details.draftText, index),
    openerStyle: index === 0 ? (details.openerStyle ?? null) : null,
    namesDay: slots !== null && index === 0,
    slots: index === 0 ? slots : null,
    position: (last?.position ?? 0) + 1 + index,
    createdAt: now,
  }))
  await db.insert(dateMessages).values(rows)
  // A call they asked for is the member's to answer; once the member writes, the AI may draft again (part 19 of "facebook/01").
  const answeredCall = sentBy === "member" && match.flaggedReason === "asked_for_call"
  await db
    .update(dateMatches)
    .set({ ...NO_DRAFT, ...(answeredCall ? { flaggedReason: null } : {}), ...(sentBy === "member" ? { wantsMoveAt: null } : {}), updatedAt: now })
    .where(eq(dateMatches.id, matchId))
  return rows.map((row) => row.id)
}

/** The same place in the AI's draft, so each short message is counted as sent unchanged or not by itself. */
function draftPart(draft: string | null | undefined, index: number): string | null {
  return draft ? (burstsOf(draft, true)[index] ?? null) : null
}

/** Our messages that wait for their time in these chats, held because the lead wrote first (part 28 of "features/12"). */
async function holdWaitingMessages(matchId: string, db: CustomShellDb, now: Date): Promise<void> {
  await db
    .update(dateMessages)
    .set({ heldAt: now })
    .where(and(eq(dateMessages.matchId, matchId), eq(dateMessages.status, "later"), isNull(dateMessages.heldAt)))
}

/**
 * The times a message of ours offers somebody who said yes and has no time
 * set, or can't make the one that is: the AI's offer of the member's free
 * times, or their own words. Null when it offers none, and no slots when it
 * offers only a place. Once one is sent the AI offers no more, and an answer
 * waits on the member to set the time. "Thursday it is" to somebody who
 * picked Thursday offers nothing new.
 */
function daysItOffers(match: typeof dateMatches.$inferSelect, text: string, sentOn: string, english = ""): DateSlot[] | null {
  if (!match.dateAcceptedAt || match.dateOutcome || !needsATime(match)) return null
  const asDrafted = text === match.draft.trim()
  const slots = slotsInWords(`${text}\n${english}`, sentOn, match.draftSlots ?? [], asDrafted)
  const pick = match.datePick
  if (pick && slots.length && slots.every((slot) => slot.day === pick.day)) return null
  if (namesADay(text) || namesADay(english)) return slots
  // A place alone, in the AI's own words. Another day is offered only by naming one.
  return !match.otherDayAt && match.draftNamesDay && match.draftKind !== "confirm" && asDrafted ? slots : null
}

/** What a message that offered a day leaves on the lead once it went. A pick from before it is no answer to it, and one to somebody who can't make the day is one of their two rounds. */
export function offerWent(match: typeof dateMatches.$inferSelect, now: Date): Partial<typeof dateMatches.$inferInsert> {
  const round = match.otherDayAt && !match.otherDayOfferedAt ? { otherDayOfferedAt: now, otherDayRounds: match.otherDayRounds + 1 } : {}
  return { eveningsOfferedAt: now, datePick: null, ...round }
}

/** Settles one message of ours after a send walk. */
export async function settleMessage(
  messageId: string,
  status: "sent" | "unsure" | "failed",
  error: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const [message] = await db
    .update(dateMessages)
    .set({ status, error, ...(status === "sent" ? { sentAt: now, undo: null } : {}) })
    .where(eq(dateMessages.id, messageId))
    .returning({ matchId: dateMessages.matchId, chatId: dateMessages.chatId, text: dateMessages.text, proposesDate: dateMessages.proposesDate, namesDay: dateMessages.namesDay })
  if (!message) return
  if (status === "sent") {
    if (message.namesDay) {
      const [match] = await db.select().from(dateMatches).where(eq(dateMatches.id, message.matchId)).limit(1)
      if (match) await db.update(dateMatches).set(offerWent(match, now)).where(eq(dateMatches.id, match.id))
    }
    if (message.proposesDate) {
      // After a date that went well the next one is suggested afresh.
      const oneMore = and(eq(dateMatches.dateOutcome, "well"), lte(dateMatches.dateProposedAt, dateMatches.dateOutcomeAt))
      await db.update(dateMatches).set({ dateProposedAt: now }).where(and(eq(dateMatches.id, message.matchId), or(isNull(dateMatches.dateProposedAt), oneMore)))
    }
    // Suggested once, by the AI or the member, the AI never suggests moving again (part 11 of "features/12").
    if (!message.chatId && suggestsMoving(message.text)) {
      await db.update(dateMatches).set({ moveSuggestedAt: now }).where(and(eq(dateMatches.id, message.matchId), isNull(dateMatches.moveSuggestedAt)))
    }
    await db.update(dateMatches).set({ lastMessageAt: now }).where(eq(dateMatches.id, message.matchId))
    if (message.chatId) await db.update(dateChats).set({ lastMessageAt: now }).where(eq(dateChats.id, message.chatId))
    await refreshMatchCounts(message.matchId, { newFromThem: 0, chatId: message.chatId }, db, now)
  }
}

export type OwnProfileRecord = { name: string; photoIds: string[]; bio: string; sections: ProfileSection[]; texts: string[] }

/**
 * The member's own profile as last read, one per app. A read the member
 * asked for drops the AI's review of the old one, so the AI looks again. A
 * read that checks a change the phone just made keeps it (`keepReview`), so
 * the card can say the suggestion was applied.
 */
export async function saveOwnProfile(
  owner: RecordOwner,
  profile: OwnProfileRecord,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  keepReview = false
): Promise<void> {
  const values = { ...profile, readAt: now, ...(keepReview ? {} : { review: null, reviewMadeAt: null, aiStartedAt: null }) }
  await db
    .insert(dateOwnProfiles)
    .values({ ...owner, ...values })
    .onConflictDoUpdate({ target: dateOwnProfiles.accountId, set: { ...values, phoneId: owner.phoneId } })
}

export async function readOwnRow(accountId: string, db: CustomShellDb = defaultDb) {
  const [own] = await db.select().from(dateOwnProfiles).where(eq(dateOwnProfiles.accountId, accountId)).limit(1)
  return own ?? null
}

/**
 * What an Apply is about to replace, kept just before the phone saves on
 * Tinder, so Undo is there even when something fails after the save.
 */
export async function keepReplaced(accountId: string, replaced: OwnProfileChange, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(dateOwnProfiles).set({ before: replaced }).where(eq(dateOwnProfiles.accountId, accountId))
}

/**
 * The phone made a change and read it back. An Apply records the day; an
 * Undo forgets it and what the Apply replaced, so Apply is offered again.
 */
export async function markApplied(accountId: string, key: string, undo: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db
    .update(dateOwnProfiles)
    .set(
      undo
        ? { before: null, appliedAt: sql`${dateOwnProfiles.appliedAt} - ${key}::text` }
        : { appliedAt: sql`${dateOwnProfiles.appliedAt} || jsonb_build_object(${key}::text, ${now.toISOString()}::text)` }
    )
    .where(eq(dateOwnProfiles.accountId, accountId))
}

/** What a first-photo test asked the phone to do with the photo order. */
export type PhotoTestStep = "week" | "winner" | "restore"

/**
 * The phone read a first-photo test's move back: a week's photo is first and
 * its week begins, the winner is first, or the order from before the test is
 * back after Stop.
 */
export async function photoTestMoved(
  accountId: string,
  rowId: string,
  step: PhotoTestStep,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const mine = and(eq(datePhotoTests.id, rowId), eq(datePhotoTests.accountId, accountId))
  if (step === "week") {
    await db.update(datePhotoTests).set({ startedAt: now, moveError: "" }).where(and(mine, isNull(datePhotoTests.startedAt), isNull(datePhotoTests.stoppedAt)))
  } else if (step === "winner") {
    await db.update(datePhotoTests).set({ putFirstAt: now, moveError: "" }).where(and(mine, isNull(datePhotoTests.stoppedAt)))
  } else {
    const [row] = await db.select({ testId: datePhotoTests.testId }).from(datePhotoTests).where(mine).limit(1)
    if (row) await db.update(datePhotoTests).set({ restoredAt: now, moveError: "" }).where(eq(datePhotoTests.testId, row.testId))
  }
}
