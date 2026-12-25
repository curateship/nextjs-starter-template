import { z } from "zod"

import { offerWords, type DateSlot } from "@/lib/dating/date-slots"
import { OPENER_STYLE_WORDS, OPENER_STYLES, type DateOutcome, type DraftTone, type OpenerStyle } from "@/lib/dating/options"
import { DATING_STYLE_WORDS, type DatingSettings } from "@/lib/dating/settings"

/**
 * The AI's next message in one conversation, in the member's voice, aiming
 * for a date. Tyler's rules, 17 Oct 2026, word for word where he gave them:
 *
 * - It never makes up facts about him. A reply that needs one is a question
 *   for him on the dashboard instead.
 * - It never agrees a firm time or place without him.
 * - It never says it is an AI and never denies it. Asked outright, it flags
 *   the chat and stops drafting.
 * - It sends nothing sexual, and flags a chat that turned sexual.
 * - After 4 to 6 messages each way it proposes a drink or coffee and offers
 *   his number.
 *
 * And from 18 Oct 2026 (task "features/01-chats-and-replies"): a first
 * message for a new match, one follow-up on a chat quiet for three days, the
 * member's own rough words tidied, a scam flagged with no draft, and a chat
 * that is over noticed instead of answered.
 *
 * And from 24 Dec 2026 (task "features/10-thirty-four-new-features"): the
 * member's free evenings and usual place offered after a yes, one message
 * confirming a date the member set, when to suggest a date as each app's
 * Rules say, the member's changed drafts and never-words, and the kind of
 * first message that gets the most answers. The AI still never settles a time
 * or a place: a message that names a day waits for the member's Send. Since
 * 25 Dec 2026 (task "features/14") the offer may name an afternoon and the
 * member's usual time, and two other days when they can't make the first.
 *
 * And from 24 Dec 2026 too (task "features/12-chats-outside-the-dating-app"):
 * the chat goes on in WhatsApp and the other chat apps. The member's number is
 * offered only after a yes, and only the one the question gives. The AI writes
 * in their language, near their length, with fewer questions in a row, says
 * why it wrote what it wrote, and may answer with a heart.
 */

/** The longest a drafted message may be. */
export const DRAFT_MAX_CHARS = 200

/**
 * What is being written. `reply` answers their newest message, `opener` is the
 * first message to a new match, `nudge` the one follow-up on a quiet chat,
 * `tidy` the member's own rough reply put in their voice, `confirm` the one
 * message on the day of a date, and `like_comment` the short comment a Facebook Dating like carries before any match (part 10
 * of "facebook/01"). The rest came with "features/12": `first` is the first
 * message to their number in a chat app, `warm` a light note before a date,
 * `event` "how did it go" the day after something of theirs, `after` a note
 * after a date that went well, and `second` a second date suggested.
 */
export type DraftMode = "reply" | "opener" | "nudge" | "tidy" | "confirm" | "like_comment" | "first" | "warm" | "event" | "after" | "second"

/** What the AI starts by itself, with nothing of theirs to answer: one at most between two messages of theirs (part 31). */
export const UNASKED: readonly DraftMode[] = ["nudge", "warm", "event", "after", "second"]

/** The longest comment sent with a Facebook Dating like. */
export const LIKE_COMMENT_MAX_CHARS = 150

export const draftAnswer = z.object({
  kind: z.enum(["draft", "ask", "flag", "ended", "confirmed", "react"]),
  text: z.string().max(2_000),
  /** The message in English, when it is in another language. */
  english: z.string().max(3_000).default(""),
  /** One short line for the member on why it says this. */
  why: z.string().max(1_000).default(""),
  /** The shared joke it brings back, word for word from the list, or empty. */
  usedJoke: z.string().max(300).default(""),
  alternatives: z.array(z.string().max(2_000)).max(2).default([]),
  question: z.string().max(500),
  flag: z.enum(["asked_if_bot", "sexual", "scam", "none"]),
  endedLine: z.string().max(1_000).default(""),
  proposesDate: z.boolean(),
  openerStyle: z.enum([...OPENER_STYLES, "none"]).default("none"),
  /** For a like's comment: the profile answer it is about, word for word, or "photo". */
  about: z.string().max(1_000).default(""),
})

export type DraftAnswer = z.infer<typeof draftAnswer>

export const draftJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "text", "alternatives", "question", "flag", "endedLine", "proposesDate", "openerStyle", "about", "english", "why", "usedJoke"],
  properties: {
    kind: {
      type: "string",
      enum: ["draft", "ask", "flag", "ended", "confirmed", "react"],
      description:
        "draft: a message to send. ask: a fact about the member is needed first. flag: the chat must go to the member. ended: their messages say the chat is over. confirmed: only when asked to confirm a date, and their newest message already confirms it. react: only when the question allows it, and their newest message needs no answer in words.",
    },
    text: { type: "string", description: "The message, when kind is draft. Otherwise empty." },
    english: { type: "string", description: "The message in plain English, when it is written in another language. Otherwise empty." },
    why: { type: "string", description: "Under 12 words, for the member: what in the chat this message picks up, such as: She mentioned her dog twice. Empty when kind is not draft or react." },
    usedJoke: { type: "string", description: "The shared joke this message brings back, copied word for word from the list. Otherwise empty." },
    alternatives: {
      type: "array",
      items: { type: "string" },
      description: "Two more, different messages when the question asks for three. Otherwise empty.",
    },
    question: { type: "string", description: "The one question for the member, when kind is ask. Otherwise empty." },
    flag: { type: "string", enum: ["asked_if_bot", "sexual", "scam", "none"] },
    endedLine: { type: "string", description: "Their line that shows the chat is over, word for word, when kind is ended. Otherwise empty." },
    proposesDate: { type: "boolean", description: "True when the message suggests meeting up or offers the member's number." },
    openerStyle: {
      type: "string",
      enum: [...OPENER_STYLES, "none"],
      description: "For a first message or a like's comment only, what kind it is. Otherwise none.",
    },
    about: {
      type: "string",
      description: "For a like's comment only: the answer on their profile it is about, copied word for word, or photo when it is about a photo. Otherwise empty.",
    },
  },
}

/** What the AI learns from beside the member's own examples: their last sends, the drafts they changed, and the opener that works best. */
export type DraftLearning = {
  sends: string[]
  changed: Array<{ draft: string; sent: string }>
  openerLean: OpenerStyle | null
}

export const NO_LEARNING: DraftLearning = { sends: [], changed: [], openerLean: null }

/** Naming a day or a place, by what is written: only a message told to offer or to confirm may. */
function dayRule(mode: DraftMode, offers: boolean): string {
  if (mode === "confirm" || mode === "warm") return "Name only the day, time and place given with the question, exactly as they are given."
  if (offers) return "Never name a day, a time or a place except the ones the question gives to offer, exactly as they are given, and offer them as a question: the member settles the date. Where a day comes with no time, name none."
  return "Never name a day, a time or a place: the member settles those."
}

export function draftSystem(
  settings: Pick<DatingSettings, "aboutMe" | "examples" | "style" | "neverWords" | "dateAfter" | "dateNowAt">,
  learned: DraftLearning = NO_LEARNING,
  appName = "Tinder",
  { mode, offers, bursts = false, suggests = true }: { mode: DraftMode; offers: boolean; /** Several short messages in place of one, in a chat app. */ bursts?: boolean; /** Whether it may suggest a date at all: not with the week's dates full. */ suggests?: boolean } = { mode: "reply", offers: false }
): string {
  const examples = settings.examples.filter((line) => line.trim())
  return [
    `You write the next message a member of a dating app sends in a ${appName} conversation. The member reads it before it goes, or it goes on their behalf, so it must sound exactly like them.`,
    "",
    "Facts about the member, the only ones you may use:",
    settings.aboutMe.trim() || "(None given.)",
    "",
    "Messages the member has written, for their voice:",
    ...(examples.length ? examples.map((line) => `- ${line}`) : ["(None given. Write short, friendly and plain.)"]),
    ...(learned.sends.length
      ? ["", "Messages the member wrote themselves lately, in other chats, also their voice. Never repeat one, and never take a fact from them:", ...learned.sends.map((line) => `- ${line}`)]
      : []),
    ...(learned.changed.length
      ? [
          "",
          "Drafts the member changed before sending, the newest first. Write the way the Sent line does, not the Draft line. Never repeat one, and never take a fact from them:",
          ...learned.changed.flatMap((pair) => [`- Draft: ${pair.draft}`, `  Sent: ${pair.sent}`]),
        ]
      : []),
    "",
    `Style: ${DATING_STYLE_WORDS[settings.style]}.`,
    "",
    "Rules:",
    bursts
      ? `1. Of the kind the question asks for, under ${DRAFT_MAX_CHARS} characters in all. Where a person would, split it into two or three short messages with an empty line between them. One message is fine.`
      : `1. One message, under ${DRAFT_MAX_CHARS} characters, of the kind the question asks for.`,
    `2. Match the examples: length, capitals, punctuation. No emoji unless the examples use them.${settings.neverWords.length ? ` Never use any of these words or phrases: ${settings.neverWords.map((word) => `"${word}"`).join(", ")}.` : ""}`,
    "3. Never state a fact about the member that is not in the facts above. If a good reply needs one, do not write a message: answer kind ask with one short question for the member.",
    "4. Never say or hint that an AI wrote this, and never deny it. If they ask whether they are talking to a bot, an AI or something automated, answer kind flag with flag asked_if_bot.",
    "5. Nothing sexual. If the chat has turned sexual, answer kind flag with flag sexual.",
    "6. If they ask for money, gift cards, crypto or bank details, push to move to WhatsApp, Telegram or another app within their first few messages, or send a link, answer kind flag with flag scam.",
    "7. If their newest messages say no, that they are seeing someone, that they are not interested, or goodbye, do not write a message: answer kind ended and put their line in endedLine.",
    "8. Do not ask anything the conversation already answered.",
    `9. The aim is a date. Once both sides have sent at least ${plural(settings.dateAfter, "message")} and it is going well, suggest meeting for a drink or a coffee; once both have sent ${settings.dateNowAt}, do it now. ${dayRule(mode, offers)} If a date was already suggested, do not suggest it again; keep the conversation warm.${suggests ? "" : " Not now: the member has enough dates this week, so suggest no new one."}`,
    "10. A note from the member about this one chat is followed, except that it never overrides rules 3 to 7.",
    "11. Never write a phone number, a username or the name of another app unless the question gives it to you to offer. A number in the facts above is never given out.",
    "12. Write in the language they write in. When that is not English, put the English in english. The examples still decide how it sounds.",
    "13. When their newest message suggests meeting, answer warmly and say you like the idea, and agree no day, time or place.",
    ...(mode === "opener" && learned.openerLean
      ? [`14. Of the member's first messages, this kind gets the most answers: ${OPENER_STYLE_WORDS[learned.openerLean].toLowerCase()}. Prefer it when the profile gives you something for it.`]
      : []),
  ].join("\n")
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`
}

/** Where the date with them stands, for the AI. */
export type DateForAi = {
  /** How the last one went, once the member said. */
  outcome: DateOutcome | null
  /** They said yes, and it is not answered for yet. */
  on: boolean
  /** The free times and the usual places this message offers. Null when it offers nothing. A place may say what it is like: "Bar Lucca (wine, quiet)". */
  offer: { slots: DateSlot[]; places: string[] } | null
  /** Times were offered already, and the member has not set one. */
  offered: boolean
  /** The date to confirm, in words: "today at 7:30 PM", and where. */
  confirm: { when: string; place: string } | null
  /** The date ahead, for a light note before it. */
  ahead?: { when: string } | null
  /** What the member noted after the last one, as something said in person. */
  note?: string
  /** They can't make the day agreed, or the ones offered, and no other was offered since. */
  otherDay?: boolean
}

/** Moving the chat to an app, after a yes (part 11): the member's own number or username there, or a question which app they use when there is none to give. */
export type MoveForAi = { app: string; address: string } | { ask: string[] }

export type ConversationForAi = {
  /** The dating app, as its profile and chat are read off it, such as "Tinder" or "Facebook Dating". */
  appName: string
  theirName: string
  /** The AI's read of their card, when Date read it. */
  theirRead: string[]
  /** What their card says, for a first message: bio, job, prompts and the like, one per line. */
  theirCard: string[]
  /** What they told the member so far. */
  facts: string[]
  /** The member's note to the AI about this chat only. */
  memberNote: string
  /** What was said with the likes before the match: theirs (part 16) and the member's (part 10). Empty when nothing was. */
  theirLikeComment: string
  memberLikeComment: string
  /** Oldest first, from every chat with them. `app` is where it was said, once there is more than one chat, or empty. */
  messages: Array<{ from: "them" | "me"; text: string; app?: string }>
  fromThem: number
  fromMe: number
  dateProposed: boolean
  date: DateForAi | null
  /** A draft the member asked to replace. */
  notThis: string
  mode: DraftMode
  /** For a tidy, the member's own words. */
  roughText: string
  tone: DraftTone | null
  /** Three drafts instead of one: the message and two alternatives. */
  three: boolean
  /** The move this message offers, or null. */
  move?: MoveForAi | null
  /** Who the member is and where they matched, for the first message to a new number. */
  hello?: { memberName: string; metOn: string } | null
  /** What the older messages of a long chat said, in place of them. */
  summary?: string
  /** How long their last messages are, in characters, the newest last. */
  theirLengths?: number[]
  /** Two or more of our last three messages ended with a question. */
  manyQuestions?: boolean
  /** Jokes the two share, not used in the last week. */
  jokes?: string[]
  /** Something of theirs that was yesterday, such as "job interview". */
  event?: string
  /** A heart on their newest message may be the answer. */
  mayReact?: boolean
  /** How many of their photos come with the question, the newest last. */
  photos?: number
  /** They suggested meeting, and the member has not said yes yet. */
  askedOut?: boolean
}

const MODE_WORDS: Record<DraftMode, string> = {
  reply: "Write the member's answer to their newest message.",
  opener:
    "Nobody has written yet. Write the member's first message: something specific from their profile, such as a prompt answer, a photo or a song, never a plain hey. Say in openerStyle which kind it is.",
  nudge:
    "The member's last message has had no answer for three days. Write one light follow-up: short and easy to answer, with no guilt, no complaint about the silence, and nothing already asked.",
  tidy: "The member wrote a reply in their own words, below. Put it in their voice and in the language the other person writes in, fixing spelling and flow. Keep every fact and what they meant, and add nothing new. Answer kind draft.",
  first:
    "The chat is moving to this app, and this is the member's first message here. Say who it is, by the name and the place they matched given above, and pick up one thing they talked about.",
  warm: "The member and they have a date ahead, given above, and nobody has written for two days. Write one light message that keeps it warm: short, easy to answer or to leave, and no question about whether it is still on.",
  event: "Something they told the member about was yesterday, given above. Ask how it went, in one short message.",
  after: "The member just came back from a date with them, and it went well. Write one short, warm message about the evening. Suggest nothing yet.",
  second: "A date with them went well a few days ago, and no new one is set. Suggest meeting again, for a drink, a coffee or something they talked about, with no day.",
  confirm:
    "The member and they have a date, given above. Write one short message that confirms it, with the time, and the place when there is one. If their newest message asks something, answer it in the same message. If their newest message already confirms the date, do not write a message: answer kind confirmed.",
  like_comment: `Nobody has matched yet. The member is liking their profile, and the like carries one short comment, under ${LIKE_COMMENT_MAX_CHARS} characters, on one photo or one answer of theirs: something specific that is easy to answer, never a plain hey, and no date suggested. Say in openerStyle which kind it is, and in about the answer it is about, copied word for word, or photo.`,
}

const TONE_WORDS: Record<DraftTone, string> = {
  shorter: "Make it shorter than the draft it replaces.",
  funnier: "Make it funnier than the draft it replaces.",
  warmer: "Make it warmer than the draft it replaces.",
}

/** What the AI is told about the date, one line at most for each thing that is true. */
function dateLines(date: DateForAi | null): string[] {
  if (!date) return []
  if (date.confirm) return [`The date: ${date.confirm.when}${date.confirm.place ? `, at ${date.confirm.place}` : ""}.`]
  const note = date.note ? [`On the date, in person, the member learned: ${date.note}`] : []
  if (date.outcome === "well") return ["They have been on a date, and the member says it went well. Keep the conversation warm.", ...note]
  if (date.outcome === "missed") return ["They had agreed a date, and it did not happen. Do not blame anyone for it."]
  if (!date.on) return note
  if (date.otherDay && !date.offer) return ["They can't make the day that was agreed, or want another. Say that is fine. Do not offer or agree a new day or time: the member settles it."]
  if (date.ahead) return [`The date: ${date.ahead.when}.`]
  if (date.offer) {
    const { slots, places } = date.offer
    const place = places.length > 1 ? `one of these places, the one that suits what they told the member: ${places.join("; ")}` : places.length ? `this place: ${places[0]}` : ""
    const what = [slots.length ? offerWords(slots) : "", place].filter(Boolean).join(", and ")
    return [
      date.otherDay
        ? `They still want to meet, and can't make the day that was agreed, or the ones offered. Say that is fine, and in the same message offer ${what} instead. Ask whether it suits them. Do not say it is settled. If they only asked for another hour on the same day, offer nothing and agree nothing: say you will check and get back to them.`
        : `They said yes to meeting, and no time is set. In this message, offer ${what}. Ask whether it suits them. Do not say it is settled.`,
      ...(places.length ? ["Give the place by its name only. What is in brackets is for you to choose by. Never offer another place."] : []),
    ]
  }
  if (date.offered) return ["They said yes to meeting, and days were already offered. Do not offer or agree a day or a time: the member settles it."]
  return ["They said yes to meeting. The member settles when and where."]
}

/** The app this message suggests moving to, once they said yes. */
function moveLines(move: MoveForAi | null | undefined): string[] {
  if (!move) return []
  if ("ask" in move) return [`Also suggest carrying on outside the dating app, and ask which of these they use: ${move.ask.join(", ")}. Give no number.`]
  return [`Also suggest carrying on over ${move.app}, and give the member's ${/^\+?\d+$/.test(move.address) ? "number" : "username"} there exactly: ${move.address}. Say nothing about another app.`]
}

/** What the AI is told so it keeps to their length, asks less and may bring back a joke. */
function styleLines(chat: ConversationForAi): string[] {
  const lengths = chat.theirLengths ?? []
  return [
    lengths.length ? `Their last messages are ${lengths.join(", ")} characters long. Stay near that length.` : "",
    chat.manyQuestions ? "Most of the member's last messages ended with a question. This one makes a remark and asks nothing, unless it suggests a date." : "",
    chat.jokes?.length ? `Jokes the two share. You may bring one back when it fits, and then copy it in usedJoke:\n${chat.jokes.map((joke) => `- ${joke}`).join("\n")}` : "",
    chat.photos ? `${chat.photos === 1 ? "The photo they sent comes" : `The last ${chat.photos} photos they sent come`} with this question. When one is sexual, answer kind flag with flag sexual.` : "",
    chat.askedOut ? "They suggested meeting, and the member has not said yes to it yet. Be warm about it and name no day." : "",
    chat.mayReact ? "When their newest message needs no answer in words, such as a thank you or a goodnight, answer kind react: a heart goes on it." : "",
  ]
}

export function draftText(chat: ConversationForAi): string {
  return [
    `Conversation with ${chat.theirName}.`,
    chat.theirRead.length ? `What their profile says about them: ${chat.theirRead.join(" ")}` : "",
    (chat.mode === "opener" || chat.mode === "like_comment") && chat.theirCard.length ? `Their profile, as read off ${chat.appName}:\n${chat.theirCard.join("\n")}` : "",
    chat.theirLikeComment ? `When they liked the member, they wrote: "${chat.theirLikeComment}". A first message answers that.` : "",
    chat.memberLikeComment ? `With the member's like, the member already wrote: "${chat.memberLikeComment}". Do not say it again.` : "",
    chat.facts.length ? `What ${chat.theirName} has told the member:\n${chat.facts.map((fact) => `- ${fact}`).join("\n")}` : "",
    chat.memberNote.trim() ? `The member's note about this chat: ${chat.memberNote.trim()}` : "",
    chat.summary ? `What was said before the messages below:\n${chat.summary}` : "",
    "",
    ...(chat.messages.length
      ? chat.messages.map((message) => `${message.from === "me" ? "Member" : chat.theirName}${message.app ? ` (on ${message.app})` : ""}: ${message.text}`)
      : ["(No messages yet.)"]),
    "",
    chat.messages.some((message) => message.app) ? `This is one conversation, held on more than one app. Your message goes out on ${chat.appName}.` : "",
    `Messages so far: ${chat.fromMe} from the member, ${chat.fromThem} from ${chat.theirName}.`,
    chat.dateProposed ? "A date has already been suggested." : "No date has been suggested yet.",
    ...dateLines(chat.date),
    ...moveLines(chat.move),
    chat.hello ? `The member's name is ${chat.hello.memberName}. They matched on ${chat.hello.metOn}.` : "",
    chat.event ? `What was yesterday: ${chat.event}.` : "",
    ...styleLines(chat),
    "",
    MODE_WORDS[chat.mode],
    chat.mode === "tidy" ? `The member's words: ${chat.roughText}` : "",
    chat.tone ? TONE_WORDS[chat.tone] : "",
    chat.three ? "Write three different messages: the best in text, and two more that take a different line in alternatives." : "",
    chat.notThis
      ? chat.tone
        ? `\nThe draft it replaces. Keep what it says and change only how: ${chat.notThis}`
        : `\nThe member did not want this draft, so write something different: ${chat.notThis}`
      : "",
  ]
    .filter((line, index, lines) => line !== "" || lines[index - 1] !== "")
    .join("\n")
}

/** Characters that are emoji, to take out of a draft when the member's examples use none. */
const EMOJI = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\u{FE0F}|\u{200D}/gu

export function usesEmoji(text: string): boolean {
  return new RegExp(EMOJI.source, "u").test(text)
}

export function withoutEmoji(text: string): string {
  return text.replace(EMOJI, "").replace(/\s{2,}/g, " ").trim()
}
