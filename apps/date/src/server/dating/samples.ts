import { and, eq, inArray } from "drizzle-orm"

import { appName, CHAT_APP_WORDS, DATING_APPS, type CardFlag, type CardSource, type DatingApp, type MatchFlag, type MessageKind } from "@/lib/dating/options"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { datePictures } from "@/server/phone/schema"
import { sha256Hex } from "@/server/phone/signing"
import { dateChats, dateMatches, dateMessages, dateProfiles, dateStrangers } from "@/server/tinder/schema"

import { messageHash } from "@/server/tinder/store"

import { listChatAccounts, type ChatAccount } from "./accounts"
import { memberIsOwner } from "./members"
import { dateAccounts } from "./schema"

/**
 * Sample cards and conversations, so the Dating dashboard can be looked at
 * before a phone is paired. Twelve cards and eight matches: one with a draft
 * waiting and two more to pick from, one flagged, one at five messages each
 * way, a new match with the AI's first message waiting, a date she said yes
 * to with its time and place, and a chat the AI read as over. Every row is
 * marked as a sample: the AI never reads one and no button on one reaches a
 * phone. Their pictures are simple drawings in `public/sample/dating/`, not
 * photos of anybody.
 *
 * For the chat apps (task "features/12") Maya asks to go on in WhatsApp. With
 * a chat app set up, Sofia's chat has moved there after her yes, Noor picked
 * a time for her date, and a new number wrote there that may be hers.
 *
 * Elle was passed three weeks before and came round again, so she was passed
 * again with no AI call (part 5 of "features/14").
 *
 * Facebook Dating's samples have Facebook's extras (part 8 of "facebook/01"):
 * a like that came with a comment on Likes you, a card with mutual friends, a
 * shared group and Instagram pictures, a near miss for Second Look, the
 * weekly surprise match, a call request, a scam to report and a photo in a
 * chat. By itself Facebook Dating has the twelve as well. Beside Tinder's
 * samples it has only its own people and two met on Tinder too, since every
 * app is one list: Ruth, matched and chatted with on both, to join with Same
 * person, and Noor, whose card waits for "Your call".
 */

type SampleCard = {
  name: string
  age: number
  distance: string
  bio: string
  job: string
  school: string
  livesIn: string
  interests: string[]
  lookingFor: string
  /** Null for a card the AI has not read yet. */
  score: number | null
  read: string[]
  flags: CardFlag[]
  swipe: "none" | "like" | "pass"
  verified: boolean
  /** Facebook Dating's extras. */
  source?: CardSource
  theirComment?: string
  theirCommentOn?: string
  mutualFriends?: number
  mutualNames?: string[]
  sharedGroups?: string[]
  instagram?: boolean
  seenOn?: "passed" | "liked" | "matched" | "chatted"
  /** The same person was swiped here three weeks before. */
  swipedBefore?: "passed" | "liked"
}

const CARDS: SampleCard[] = [
  { name: "Maya", age: 29, distance: "3 kilometres away", bio: "Weekend climber, weekday baker. Looking for someone to split a croissant with.", job: "Graphic designer at Studio North", school: "OCAD University", livesIn: "Toronto", interests: ["Climbing", "Baking", "Film photography"], lookingFor: "Long-term partner", score: 86, read: ["A climber and baker with a playful bio.", "Outdoorsy, which you asked for.", "Nothing that clashes with your dealbreakers."], flags: [], swipe: "like", verified: true },
  { name: "Ines", age: 31, distance: "5 kilometres away", bio: "Architect. I will judge your bookshelf, kindly.", job: "Architect", school: "University of Toronto", livesIn: "Toronto", interests: ["Reading", "Cycling", "Museums"], lookingFor: "Long-term, open to short", score: 78, read: ["A reader who cycles to work.", "Dry humour in the bio.", "Lives close by."], flags: [], swipe: "like", verified: true },
  { name: "Priya", age: 27, distance: "12 kilometres away", bio: "", job: "", school: "", livesIn: "Mississauga", interests: ["Travel"], lookingFor: "Still figuring it out", score: null, read: [], flags: [], swipe: "none", verified: false },
  { name: "Clara", age: 33, distance: "2 kilometres away", bio: "Trail runner, dog person, terrible at mini golf.", job: "Nurse", school: "", livesIn: "Toronto", interests: ["Running", "Dogs", "Hiking"], lookingFor: "Long-term partner", score: 91, read: ["Runs trails and has a dog.", "Very outdoorsy, a strong fit.", "Close by and verified."], flags: [], swipe: "like", verified: true },
  { name: "Leah", age: 28, distance: "8 kilometres away", bio: "Smoke-free? Me neither. Kidding. Mostly.", job: "Bartender", school: "", livesIn: "Toronto", interests: ["Music", "Cocktails"], lookingFor: "Short-term fun", score: 22, read: ["Jokes about smoking in the bio.", "Hits your dealbreaker on smoking.", "Wants something short."], flags: ["dealbreaker"], swipe: "pass", verified: false },
  { name: "Sofia", age: 30, distance: "4 kilometres away", bio: "Learning Japanese, failing at sourdough, winning at board games.", job: "Product manager", school: "McGill University", livesIn: "Toronto", interests: ["Board games", "Languages", "Cooking"], lookingFor: "Long-term partner", score: 74, read: ["Curious, learns languages.", "Board games and cooking, a good match for dates at home.", "Clear about wanting something long-term."], flags: [], swipe: "like", verified: true },
  { name: "Hana", age: 26, distance: "6 kilometres away", bio: "Photos are all from one trip. I promise I leave the house.", job: "Teacher", school: "", livesIn: "Toronto", interests: ["Travel", "Swimming"], lookingFor: "Long-term, open to short", score: 63, read: ["Warm, self-aware bio.", "Photos all from one trip.", "Some outdoors, not much else to go on."], flags: ["photos_filtered"], swipe: "like", verified: false },
  { name: "Zoe", age: 35, distance: "1 kilometre away", bio: "Cellist. Coffee snob. Will walk anywhere.", job: "Musician", school: "The Royal Conservatory", livesIn: "Toronto", interests: ["Music", "Coffee", "Walking"], lookingFor: "Long-term partner", score: 70, read: ["A cellist who walks everywhere.", "Coffee dates would fit.", "Right at the top of your age range."], flags: [], swipe: "none", verified: true },
  { name: "Amara", age: 32, distance: "15 kilometres away", bio: "Kayaking, camping, and too many houseplants.", job: "Engineer", school: "University of Waterloo", livesIn: "Oakville", interests: ["Kayaking", "Camping", "Plants"], lookingFor: "Long-term partner", score: 88, read: ["Kayaks and camps.", "A strong outdoors fit.", "Lives a little further out."], flags: [], swipe: "like", verified: true },
  { name: "Elle", age: 24, distance: "9 kilometres away", bio: "Here for a good time. Swipe right if you have a boat.", job: "", school: "", livesIn: "Toronto", interests: ["Boats", "Parties"], lookingFor: "Short-term fun", score: 18, read: ["Wants something casual.", "Little in common with what you wrote.", "Photos look heavily edited."], flags: ["photos_generated", "passed_here"], swipe: "pass", verified: false, swipedBefore: "passed" },
  { name: "Noor", age: 29, distance: "3 kilometres away", bio: "Bouldering most evenings. Ask me about my worst fall.", job: "Data analyst", school: "York University", livesIn: "Toronto", interests: ["Bouldering", "Podcasts", "Ramen"], lookingFor: "Long-term partner", score: 84, read: ["Boulders most evenings.", "Shares your love of the outdoors.", "Funny, easy opener in her bio."], flags: [], swipe: "like", verified: true },
  { name: "Ruth", age: 30, distance: "7 kilometres away", bio: "Gardener, reader of very long novels, maker of very short jokes.", job: "Librarian", school: "", livesIn: "Toronto", interests: ["Gardening", "Reading"], lookingFor: "Long-term partner", score: 77, read: ["A librarian who gardens.", "Reads long novels, jokes short.", "Wants something long-term."], flags: [], swipe: "like", verified: false },
  { name: "Nina", age: 31, distance: "4 kilometres away", bio: "Ceramics on Tuesdays, burnt pancakes on Sundays.", job: "Speech therapist", school: "", livesIn: "Toronto", interests: ["Ceramics", "Brunch", "Skating"], lookingFor: "Long-term partner", score: 83, read: ["Makes ceramics and laughs at herself.", "Skates in winter, which fits you.", "Lives close by."], flags: [], swipe: "like", verified: true },
]

type SampleChat = {
  /** Whose chat it is, by the card's name. */
  name: string
  messages: Array<["in" | "out", string] | ["in" | "out", string, MessageKind]>
  draft?: string
  draftKind?: "reply" | "opener" | "nudge"
  /** Two more drafts, as "Show 3" leaves them. */
  choices?: string[]
  flagged?: MatchFlag
  proposed?: boolean
  unread?: number
  facts?: string[]
  /** Their line saying the chat is over. */
  ended?: string
  /** They said yes to the date: their line, number, and the time and place set, in days from now. */
  accepted?: { line: string; number: string; inDays: number | null; place: string; brief: string[]; /** The time they picked, on the next such weekday, which fills in the window that sets it. */ picked?: { weekday: number; time: string; place: string; line: string } }
  /** Their line asking to go on in a chat app. */
  wantsMove?: string
  /** With a chat app set up: the chat goes on there, in their number or username there. */
  moved?: { number: string; username: string; messages: Array<["in" | "out", string]> }
  /** With a chat app set up: a new number wrote there that may be theirs. */
  wrote?: { sender: string; words: string }
}

/** Sofia's date once she moved: her yes and number on Tinder, then the first messages in the chat app. */
function sofiaMoved(chat: SampleChat): SampleChat {
  return {
    ...chat,
    messages: chat.messages.slice(0, 10),
    moved: {
      number: "+16475550182",
      username: "sofia.plays",
      messages: [
        ["out", "Hi Sofia, it's me from Tinder. Gerald says hello"],
        ["in", "Ha! Tell him he's grounded"],
        ["out", "Board game cafe on Bloor, then?"],
        ["in", "Yes! At 7? I'll bring my game face"],
      ],
    },
  }
}

/** Noor once she was given the member's number, and somebody new wrote in the chat app. */
function noorMoving(chat: SampleChat, app: string): SampleChat {
  const { draft: _draft, ...rest } = chat
  const picked = "Thursday works! Meet at Basecamp at 7?"
  return {
    ...rest,
    messages: [...chat.messages, ["out", "We should fix that properly. Drink after a climb sometime?"], ["in", "Yes, let's! When?"], ["out", `Thursday or Saturday evening? I'm easier to catch on ${app}, +1 416 555 0100`], ["in", picked]],
    proposed: true,
    accepted: { line: "Yes, let's! When?", number: "", inDays: null, place: "", brief: [], picked: { weekday: 4, time: "19:00", place: "Basecamp", line: picked } },
    wrote: { sender: "~Noor", words: "Found you! It's Noor, the one who fell off the V3" },
  }
}

const CHATS: SampleChat[] = [
  {
    name: "Maya",
    messages: [
      ["out", "A croissant split is a big commitment. Almond or plain?"],
      ["in", "Almond, obviously. Plain is for cowards"],
      ["out", "Bold. Where's the best one in the city?"],
      ["in", "Long answer. Are you on WhatsApp? I'm hardly ever on here"],
    ],
    wantsMove: "Long answer. Are you on WhatsApp? I'm hardly ever on here",
    unread: 1,
  },
  {
    name: "Ines",
    messages: [
      ["out", "Okay, what's the first thing you'd judge on my bookshelf?"],
      ["in", "Whether the spines are broken. Unread books make me nervous"],
      ["out", "Mine are cracked to bits, I read in the bath"],
      ["in", "That's a different crime entirely"],
    ],
    draft: "Fair. I'll plead guilty to the bath and innocent to everything else. What are you reading right now?",
    choices: ["Bath reading is a sport. What's on your nightstand?", "I'll take that as a compliment to my commitment"],
    facts: ["An architect", "Judges bookshelves by their spines"],
    unread: 1,
  },
  {
    name: "Amara",
    messages: [
      ["in", "Hey! Nice paddling photo"],
      ["out", "Thanks! Georgian Bay last summer"],
      ["in", "are you a bot? your replies are suspiciously fast"],
    ],
    flagged: "asked_if_bot",
    unread: 1,
  },
  {
    name: "Noor",
    messages: [
      ["out", "Okay I have to ask. Worst fall?"],
      ["in", "Off the top of a V3 onto a crash pad that wasn't there"],
      ["out", "That's not a fall, that's a story"],
      ["in", "Haha I still have the bruise to prove it"],
      ["out", "Where do you climb?"],
      ["in", "Basecamp mostly, sometimes the Junction"],
      ["out", "No way, Basecamp is mine too"],
      ["in", "Then how have we never met"],
      ["out", "I'm the one falling off the purple route"],
      ["in", "I've definitely watched you fall then"],
    ],
    draft: "We should fix that properly. Drink after a climb sometime?",
    proposed: false,
    facts: ["Climbs at Basecamp, sometimes the Junction", "Fell off a V3 onto a missing crash pad"],
    unread: 1,
  },
  {
    // A new match nobody has written to: the AI's first message waits.
    name: "Clara",
    messages: [],
    draft: "Terrible at mini golf is a bold claim. Worst hole you've ever played?",
    draftKind: "opener",
  },
  {
    // A date she said yes to, with a time and place set, warming up as it went.
    name: "Sofia",
    messages: [
      ["out", "How's the sourdough going?"],
      ["in", "Badly"],
      ["out", "Name the starter, it helps"],
      ["in", "It's called Gerald now"],
      ["out", "Gerald sounds reliable"],
      ["in", "Gerald has let me down twice this week but I believe in him"],
      ["out", "Board game rec while Gerald rises?"],
      ["in", "Cascadia, every time. I'll teach you, I'm very patient and only slightly competitive"],
      ["out", "Deal. Coffee and a game sometime?"],
      ["in", "Yes! I'd love that. I'm 647 555 0182, text me and we'll pick a day"],
      ["out", "Texting you now"],
      ["in", "Got it! Thursday works for me, there's a board game cafe on Bloor I love"],
    ],
    proposed: true,
    facts: ["Learning Japanese", "Her sourdough starter is called Gerald", "Favourite board game is Cascadia"],
    accepted: {
      line: "Yes! I'd love that. I'm 647 555 0182, text me and we'll pick a day",
      number: "647 555 0182",
      inDays: 3,
      place: "Snakes & Lattes, Bloor St",
      brief: ["Her sourdough starter is called Gerald", "She'll teach you Cascadia", "Learning Japanese"],
    },
  },
  {
    // A date that was last night, so Date asks how it went.
    name: "Nina",
    messages: [
      ["out", "How burnt are we talking, on the pancakes?"],
      ["in", "The smoke alarm knows my name"],
      ["out", "Then I'm cooking. Or we skip that and get a drink?"],
      ["in", "Drink. Friday works, somewhere with no smoke alarm"],
      ["out", "Friday it is, Paris Paris at 7"],
      ["in", "See you there!"],
    ],
    proposed: true,
    facts: ["Makes ceramics on Tuesdays", "Burns pancakes"],
    accepted: { line: "Drink. Friday works, somewhere with no smoke alarm", number: "", inDays: -1, place: "Paris Paris, Dundas St", brief: ["Makes ceramics on Tuesdays", "Burnt her pancakes again", "Speech therapist"] },
  },
  {
    // A chat the AI read as over.
    name: "Hana",
    messages: [
      ["out", "Which trip were all the photos from?"],
      ["in", "Lisbon! Best week of my life"],
      ["out", "Lisbon's on my list. Drink sometime and you can sell me on it?"],
      ["in", "Sorry, I've started seeing someone. Good luck though!"],
    ],
    ended: "Sorry, I've started seeing someone. Good luck though!",
  },
  {
    name: "Ruth",
    messages: [
      ["out", "Longest novel you've actually finished?"],
      ["in", "Middlemarch, twice. The second time was a dare"],
      ["out", "Who dares somebody to read Middlemarch"],
      ["in", "Another librarian. We're a wild bunch"],
    ],
    facts: ["A librarian", "Has read Middlemarch twice"],
  },
]

/** Facebook Dating's own samples. */
const FACEBOOK_CARDS: SampleCard[] = [
  { name: "Mila", age: 30, distance: "4 kilometres away", bio: "Croissant ranker, river swimmer, owner of one opinionated cat.", job: "Pastry chef", school: "", livesIn: "Toronto", interests: ["Baking", "Swimming", "Cats"], lookingFor: "Long-term partner", score: 82, read: ["A pastry chef who swims in the lake.", "Liked you first, with a question.", "Close by."], flags: [], swipe: "none", verified: true, source: "likes_you", theirComment: "Okay but which bakery is the best one?", theirCommentOn: "answer" },
  { name: "Lena", age: 28, distance: "6 kilometres away", bio: "My cat has more followers than me and she knows it.", job: "Vet tech", school: "", livesIn: "Toronto", interests: ["Animals", "Hiking"], lookingFor: "Long-term, open to short", score: 67, read: ["Funny bio about her cat.", "Close to what you want, just under your line.", "Lives nearby."], flags: [], swipe: "pass", verified: false },
  { name: "Tess", age: 27, distance: "5 kilometres away", bio: "Teacher by day, karaoke menace by night.", job: "Teacher", school: "", livesIn: "Toronto", interests: ["Karaoke", "Hiking"], lookingFor: "Long-term partner", score: 76, read: ["A teacher who loves karaoke.", "Facebook's surprise match this week.", "Easy first message: her song."], flags: [], swipe: "none", verified: true, source: "weekly" },
  { name: "Rosa", age: 31, distance: "3 kilometres away", bio: "Runner, reader, Sunday market regular.", job: "Physiotherapist", school: "", livesIn: "Toronto", interests: ["Running", "Markets"], lookingFor: "Long-term partner", score: 80, read: ["Runs and reads.", "Sunday markets fit your weekends.", "Asked for a call already."], flags: [], swipe: "like", verified: true, mutualFriends: 2, mutualNames: ["Sam", "Priya"], sharedGroups: ["Toronto Runners"], instagram: true },
  { name: "Vera", age: 26, distance: "18 kilometres away", bio: "Crypto, travel, good vibes only.", job: "Entrepreneur", school: "", livesIn: "Mississauga", interests: ["Crypto", "Travel"], lookingFor: "Short-term fun", score: 30, read: ["Vague bio about crypto.", "Few real details.", "Far away."], flags: [], swipe: "like", verified: false },
]

/** The two of Tinder's samples met again on Facebook Dating: Ruth matched on both, Noor not swiped here yet. */
const MET_ON_TINDER: Record<string, Partial<SampleCard>> = { Ruth: { swipe: "like" }, Noor: { swipe: "none" } }

const RUTH_ON_FACEBOOK: SampleChat = {
  name: "Ruth",
  messages: [
    ["in", "Hang on, are you the Middlemarch person?"],
    ["out", "Guilty. Small world, or a very small algorithm"],
    ["in", "Both. My tomatoes came in this week, so I'm in a generous mood"],
  ],
  draft: "Generous enough to share a tomato? Pick a day and I'll bring the good salt.",
  facts: ["Grows tomatoes on her balcony"],
  unread: 1,
}

const FACEBOOK_CHATS: SampleChat[] = [
  {
    // The weekly surprise match: the AI's first message waits.
    name: "Tess",
    messages: [],
    draft: "Facebook says we're this week's surprise. Important question first: what's your karaoke song?",
    draftKind: "opener",
  },
  {
    name: "Rosa",
    messages: [
      ["out", "Which market is the Sunday one?"],
      ["in", "St. Lawrence, every week"],
      ["in", "Sent a photo", "photo"],
      ["in", "Want to FaceTime tonight instead of all this typing?"],
    ],
    flagged: "asked_for_call",
    unread: 1,
  },
  {
    name: "Vera",
    messages: [
      ["in", "Hey handsome"],
      ["out", "Hi Vera! How's your week going?"],
      ["in", "I can't talk here, add me on Telegram and can you send $40 for a gift card?"],
    ],
    flagged: "scam",
    unread: 1,
  },
]

/** Every sample person has a drawing of their own, in the order they are written above. */
const DRAWN = [...CARDS, ...FACEBOOK_CARDS].map((card) => card.name)
const samplePath = (drawing: number, photo: number) => `/sample/dating/person-${String((drawing % DRAWN.length) + 1).padStart(2, "0")}-${photo}.svg`

/** Whose samples: the app's account, the app, and its member and site. */
export type SampleOwner = { id: string; userId: string; workspaceId: string; app: DatingApp }

/** Facebook Dating's samples: beside Tinder's, only its own people and the two met on both. */
function facebookSamples(besideTinder: boolean): { cards: SampleCard[]; chats: SampleChat[] } {
  if (besideTinder) {
    const met = CARDS.filter((card) => MET_ON_TINDER[card.name]).map((card): SampleCard => ({ ...card, ...MET_ON_TINDER[card.name], seenOn: "chatted" }))
    return { cards: [...FACEBOOK_CARDS, ...met], chats: [...FACEBOOK_CHATS, RUTH_ON_FACEBOOK] }
  }
  // Clara liked you first on Facebook, with a comment the opener answers.
  return {
    cards: [...CARDS.map((card): SampleCard => (card.name === "Clara" ? { ...card, source: "likes_you", theirComment: "Your dog has better photos than you do", theirCommentOn: "photo" } : card)), ...FACEBOOK_CARDS],
    chats: [...CHATS.map((chat) => (chat.name === "Clara" ? { ...chat, draft: "In my defence, he's had more practice. What's your dog's name?" } : chat)), ...FACEBOOK_CHATS],
  }
}

/** The member's Tinder samples by name, for the cards met on both apps. Empty when Tinder has none. */
async function tinderSamples(account: SampleOwner, db: CustomShellDb): Promise<Map<string, { id: string; accountId: string }>> {
  const rows = await db
    .select({ id: dateProfiles.id, name: dateProfiles.name, accountId: dateProfiles.accountId })
    .from(dateProfiles)
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateProfiles.accountId))
    .where(and(memberIsOwner(dateProfiles, account), eq(dateProfiles.sample, true), eq(dateAccounts.app, "tinder")))
  return new Map(rows.map((row) => [row.name, row]))
}

/**
 * Adds the sample cards and conversations of every app set up, Tinder's first
 * so Facebook Dating's can meet two of them again. Any already there are
 * removed first, so clicking it twice never doubles them; a tag or note added
 * to a sample goes with the old ones, which is why the button says "Reset
 * sample data" once there are any.
 */
export async function addSamplesToApps(apps: SampleOwner[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const inOrder = [...apps].sort((a, b) => DATING_APPS.indexOf(a.app) - DATING_APPS.indexOf(b.app))
  for (const app of inOrder) await removeSamples(app, db)
  for (const app of inOrder) await addSamples(app, db, now)
}

/** Adds one app's samples. The drawings are kept once per member, so two apps' samples share them. */
export async function addSamples(account: SampleOwner, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await removeSamples(account, db)
  const { userId, workspaceId } = account
  const met = account.app === "facebook" ? await tinderSamples(account, db) : new Map<string, { id: string; accountId: string }>()
  const samples = account.app === "facebook" ? facebookSamples(met.size > 0) : { cards: CARDS, chats: CHATS }
  const [chatAccount] = await listChatAccounts(account, db)
  const { cards } = samples
  const chats = chatAccount ? samples.chats.map((chat) => (chat.name === "Sofia" ? sofiaMoved(chat) : chat.name === "Noor" && chat.draft ? noorMoving(chat, appName(chatAccount.app)) : chat)) : samples.chats

  const pictureIds = new Map<string, string>()
  for (let drawing = 0; drawing < DRAWN.length; drawing += 1) {
    for (const photo of [1, 2]) {
      const path = samplePath(drawing, photo)
      const sha256 = sha256Hex(`sample:${path}`)
      await db.insert(datePictures).values({ id: uuid(), userId, kind: "sample", sha256, samplePath: path, createdAt: now }).onConflictDoNothing()
      const [kept] = await db.select({ id: datePictures.id }).from(datePictures).where(and(eq(datePictures.userId, userId), eq(datePictures.sha256, sha256))).limit(1)
      pictureIds.set(path, kept.id)
    }
  }

  const pictureOf = (name: string, photo: number, after = 0) => pictureIds.get(samplePath(DRAWN.indexOf(name) + after, photo)) as string
  const profileIds = new Map<string, string>()
  for (const [index, card] of cards.entries()) {
    const id = uuid()
    profileIds.set(card.name, id)
    const metOn = card.seenOn ? met.get(card.name) : undefined
    const readAt = new Date(now.getTime() - (cards.length - index) * 7 * 60_000)
    const scored = card.score !== null
    await db.insert(dateProfiles).values({
      id,
      userId,
      workspaceId,
      accountId: account.id,
      phoneId: null,
      name: card.name,
      age: card.age,
      distance: card.distance,
      verified: card.verified,
      bio: card.bio,
      job: card.job,
      school: card.school,
      livesIn: card.livesIn,
      sections: [
        ...(card.bio ? [{ heading: "About me", items: [card.bio] }] : []),
        { heading: "Looking for", items: [card.lookingFor] },
        { heading: "Interests", items: card.interests },
      ],
      handles: {},
      texts: [card.distance, card.job, card.school, `Lives in ${card.livesIn}`, card.bio, ...card.interests].filter(Boolean),
      photoIds: [pictureOf(card.name, 1), pictureOf(card.name, 2)],
      fingerprint: sha256Hex(`sample:${card.name}`),
      readAt,
      swipe: card.swipe,
      swipedBy: card.swipe === "none" ? null : "ai",
      swipedAt: card.swipe === "none" ? null : new Date(readAt.getTime() + 20_000),
      aiScore: scored ? card.score : null,
      aiRead: card.read,
      aiFlags: card.flags,
      aiDealbreakers: card.flags.includes("dealbreaker") ? ["Smokers"] : [],
      aiReadAt: scored ? new Date(readAt.getTime() + 10_000) : null,
      source: card.source ?? "card",
      theirComment: card.theirComment ?? "",
      theirCommentOn: card.theirCommentOn ?? "",
      mutualFriends: card.mutualFriends ?? null,
      mutualNames: card.mutualNames ?? [],
      sharedGroups: card.sharedGroups ?? [],
      instagramPhotoIds: card.instagram ? [pictureOf(card.name, 1, 1)] : [],
      seenOnAccountId: metOn?.accountId ?? null,
      seenOnProfileId: metOn?.id ?? null,
      seenOnOutcome: metOn ? card.seenOn : null,
      swipedBefore: card.swipedBefore ?? null,
      swipedBeforeAt: card.swipedBefore ? new Date(now.getTime() - 21 * 86_400_000) : null,
      sample: true,
      createdAt: readAt,
      updatedAt: readAt,
    })
  }

  for (const [index, chat] of chats.entries()) {
    const matchId = uuid()
    const matchedAt = new Date(now.getTime() - (chats.length - index) * 3 * 3_600_000)
    // Facebook Dating's a few minutes later, so of Ruth's two chats the one with a draft waiting moved last.
    const lastAt = new Date(now.getTime() - ((chats.length - index) * 20 - (account.app === "facebook" ? 5 : 0)) * 60_000)
    const fromThem = chat.messages.filter(([direction]) => direction === "in").length
    const accepted = chat.accepted
    const picked = accepted?.picked
    const dateAt = accepted?.inDays != null ? new Date(new Date(now.getTime() + accepted.inDays * 86_400_000).setHours(19, 0, 0, 0)) : null
    await db.insert(dateMatches).values({
      id: matchId,
      userId,
      workspaceId,
      accountId: account.id,
      phoneId: null,
      profileId: profileIds.get(chat.name),
      theirName: chat.name,
      photoId: pictureOf(chat.name, 1),
      matchedAt,
      lastMessageAt: chat.messages.length ? lastAt : null,
      lastPreview: chat.messages[chat.messages.length - 1]?.[1] ?? "",
      unreadCount: chat.unread ?? 0,
      messagesFromThem: fromThem,
      messagesFromUs: chat.messages.length - fromThem,
      draft: chat.draft ?? "",
      draftMadeAt: chat.draft ? lastAt : null,
      draftProposesDate: Boolean(chat.draft && /drink|coffee|number|\d{3} \d{3}/i.test(chat.draft)),
      draftKind: chat.draftKind ?? "reply",
      draftOpenerStyle: chat.draftKind === "opener" ? "prompt_question" : null,
      draftChoices: chat.choices ?? [],
      flaggedReason: chat.flagged ?? null,
      dateProposedAt: chat.proposed ? lastAt : null,
      facts: (chat.facts ?? []).map((text) => ({ id: uuid(), text, edited: false })),
      endedAt: chat.ended ? lastAt : null,
      endedLine: chat.ended ?? "",
      dateAcceptedAt: accepted ? lastAt : null,
      dateAcceptedLine: accepted?.line ?? "",
      eveningsOfferedAt: picked ? lastAt : null,
      datePick: picked ? { day: nextWeekday(picked.weekday, now), time: picked.time, place: picked.place, line: picked.line } : null,
      theirNumber: accepted?.number ?? "",
      wantsMoveAt: chat.wantsMove ? lastAt : null,
      wantsMoveLine: chat.wantsMove ?? "",
      dateAt,
      datePlace: dateAt ? (accepted?.place ?? "") : "",
      briefLines: accepted?.brief ?? [],
      briefMadeAt: accepted ? lastAt : null,
      sample: true,
      createdAt: matchedAt,
      updatedAt: lastAt,
    })
    for (const [position, [direction, text, kind]] of chat.messages.entries()) {
      // Their answers come sooner as a chat warms up: the gaps shrink from about 40 minutes to 5.
      const at = new Date(matchedAt.getTime() + chat.messages.slice(0, position + 1).reduce((sum, _, step) => sum + Math.max(5, 40 - step * 4), 0) * 60_000)
      await db.insert(dateMessages).values({
        id: uuid(),
        userId,
        matchId,
        direction,
        sentBy: direction === "in" ? "them" : position % 3 === 2 ? "ai" : "member",
        kind: kind ?? "text",
        text,
        hash: messageHash(text),
        status: "sent",
        position: position + 1,
        sentAt: at,
        createdAt: at,
      })
    }
    if (chatAccount) await addInChatApp(chatAccount, matchId, chat, db, now)
  }
}

/** The next such weekday after today, "2099-01-08", in the server's own time zone like the samples' other dates. */
function nextWeekday(weekday: number, now: Date): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1 + ((weekday - now.getDay() + 6) % 7))
  return `${day.getFullYear()}-${`${day.getMonth() + 1}`.padStart(2, "0")}-${`${day.getDate()}`.padStart(2, "0")}`
}

/** Marks a sample's new number, with whose it may be. A real one's mark is scrambled, so the two never meet. */
export const SAMPLE_SENDER = "sample:"

/** What a sample has in the chat app: a chat that moved there, or a new number that may be theirs. */
async function addInChatApp(account: ChatAccount, matchId: string, sample: SampleChat, db: CustomShellDb, now: Date): Promise<void> {
  const { id: accountId, userId, workspaceId, app } = account
  const { moved, wrote } = sample
  if (wrote) await db.insert(dateStrangers).values({ id: uuid(), accountId, userId, workspaceId, senderMark: `${SAMPLE_SENDER}${matchId}`, ...wrote, createdAt: now })
  if (!moved) return
  const id = uuid()
  const at = (index: number) => new Date(now.getTime() - (moved.messages.length - index) * 9 * 60_000)
  const fromThem = moved.messages.filter(([direction]) => direction === "in").length
  await db.insert(dateChats).values({
    id,
    matchId,
    accountId,
    userId,
    workspaceId,
    app,
    address: CHAT_APP_WORDS[app].by === "number" ? moved.number : moved.username,
    startedAt: at(-1),
    lastReadAt: now,
    lastMessageAt: at(moved.messages.length - 1),
    unreadCount: 1,
    messagesFromThem: fromThem,
    messagesFromUs: moved.messages.length - fromThem,
    createdAt: at(-1),
    updatedAt: now,
  })
  await db.insert(dateMessages).values(
    moved.messages.map(([direction, text], index) => ({
      id: uuid(),
      userId,
      matchId,
      chatId: id,
      direction,
      sentBy: direction === "in" ? ("them" as const) : ("member" as const),
      kind: "text" as const,
      text,
      hash: messageHash(text),
      status: "sent" as const,
      position: index + 1,
      sentAt: at(index),
      createdAt: at(index),
    }))
  )
  // The lead's last change is its newest message in any chat, as it is for a real one.
  await db.update(dateMatches).set({ lastMessageAt: at(moved.messages.length - 1) }).where(eq(dateMatches.id, matchId))
}

/**
 * Deletes one app's sample cards and conversations, and nothing else. The
 * drawings go once no app of the member's has samples left.
 */
export async function removeSamples(account: SampleOwner, db: CustomShellDb = defaultDb): Promise<void> {
  const gone = await db.delete(dateMatches).where(and(eq(dateMatches.accountId, account.id), eq(dateMatches.sample, true))).returning({ id: dateMatches.id })
  if (gone.length) await db.delete(dateStrangers).where(and(memberIsOwner(dateStrangers, account), inArray(dateStrangers.senderMark, gone.map((match) => `${SAMPLE_SENDER}${match.id}`))))
  await db.delete(dateProfiles).where(and(eq(dateProfiles.accountId, account.id), eq(dateProfiles.sample, true)))
  const [left] = await db
    .select({ id: dateProfiles.id })
    .from(dateProfiles)
    .where(and(eq(dateProfiles.userId, account.userId), eq(dateProfiles.sample, true)))
    .limit(1)
  // Sample pictures are drawings with no file in R2, so the rows are all there is to remove.
  if (!left) await db.delete(datePictures).where(and(eq(datePictures.userId, account.userId), eq(datePictures.kind, "sample")))
}
