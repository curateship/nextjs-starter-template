import { z } from "zod"

/**
 * After new messages from them, one small call reads the chat for three
 * things: what they told the member about themselves (part 2, "What they
 * told you"), once a date was offered whether they said yes and sent a
 * number (part 5, "Dates waiting for you"), and whether they asked for a
 * video or voice call (part 19 of "facebook/01", Tyler's "Flag, no draft").
 * One call for all of it, so a read of a chat costs once.
 *
 * Since 24 Dec 2026 (task "features/12") the same call notices more: that they
 * want to move to another app, suggest meeting or want another day, the jokes
 * the two share, what they have coming up, where they live, and what their new
 * messages say in English.
 */

export const chatNotesAnswer = z.object({
  newFacts: z.array(z.string().max(200)).max(8),
  memberOffered: z.boolean().default(false),
  dateAccepted: z.boolean(),
  acceptedLine: z.string().max(1_000),
  phoneNumber: z.string().max(40),
  askedForCall: z.boolean().default(false),
  /** Asked for, or gave, a number or username, or suggested another app. */
  wantsToMove: z.boolean().default(false),
  wantsToMoveLine: z.string().max(1_000).default(""),
  usernames: z.array(z.object({ app: z.string().max(30), username: z.string().max(80) })).max(4).default([]),
  suggestedMeeting: z.boolean().default(false),
  suggestedMeetingLine: z.string().max(1_000).default(""),
  memberSaidYes: z.boolean().default(false),
  wantsOtherDay: z.boolean().default(false),
  wantsOtherDayLine: z.string().max(1_000).default(""),
  jokes: z.array(z.string().max(200)).max(5).default([]),
  comingUp: z.array(z.object({ what: z.string().max(120), day: z.string().max(10) })).max(5).default([]),
  livesInZone: z.string().max(64).default(""),
  english: z.array(z.object({ number: z.number().int(), text: z.string().max(2_000) })).max(60).default([]),
})

export const chatNotesJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "newFacts",
    "memberOffered",
    "dateAccepted",
    "acceptedLine",
    "phoneNumber",
    "askedForCall",
    "wantsToMove",
    "wantsToMoveLine",
    "usernames",
    "suggestedMeeting",
    "suggestedMeetingLine",
    "memberSaidYes",
    "wantsOtherDay",
    "wantsOtherDayLine",
    "jokes",
    "comingUp",
    "livesInZone",
    "english",
  ],
  properties: {
    newFacts: {
      type: "array",
      items: { type: "string" },
      description: "Up to eight short facts they said about themselves that are not already on the list. Empty when there are none.",
    },
    memberOffered: { type: "boolean", description: "True when the member has offered to meet, such as a drink, a coffee or a walk, in any words." },
    dateAccepted: { type: "boolean", description: "True only when the member offered to meet and they clearly said yes to it." },
    acceptedLine: { type: "string", description: "Their line saying yes, word for word, when dateAccepted. Otherwise empty." },
    phoneNumber: { type: "string", description: "A phone number they sent, exactly as written. Otherwise empty." },
    askedForCall: {
      type: "boolean",
      description: "True when their newest messages ask the member for a video or voice call, in any words. A joke or a mention of calling is not an ask.",
    },
    wantsToMove: { type: "boolean", description: "True when their new messages send a phone number or a username, ask for the member's, or suggest carrying on in another app such as WhatsApp." },
    wantsToMoveLine: { type: "string", description: "That line of theirs, word for word. Otherwise empty." },
    usernames: {
      type: "array",
      description: "Usernames they gave for themselves in an app, exactly as written. Empty when there are none.",
      items: { type: "object", additionalProperties: false, required: ["app", "username"], properties: { app: { type: "string", description: "instagram, telegram, zalo, viber or whatsapp" }, username: { type: "string" } } },
    },
    suggestedMeeting: { type: "boolean", description: "True when their new messages suggest meeting the member and want an answer. \"We should hang out sometime\" with nothing asked is not." },
    suggestedMeetingLine: { type: "string", description: "That line of theirs, word for word. Otherwise empty." },
    memberSaidYes: { type: "boolean", description: "True when they suggested meeting and the member has clearly said yes to it." },
    wantsOtherDay: { type: "boolean", description: "True when a date is set and their new messages say they can't make it or want another day or time." },
    wantsOtherDayLine: { type: "string", description: "That line of theirs, word for word. Otherwise empty." },
    jokes: { type: "array", items: { type: "string" }, description: "Jokes the two share and both played along with, not already on the list, one short line each. Usually empty." },
    comingUp: {
      type: "array",
      description: "Something of theirs on a clear day soon, such as a job interview on Tuesday. Empty when no day is clear.",
      items: { type: "object", additionalProperties: false, required: ["what", "day"], properties: { what: { type: "string", description: "Two or three words: job interview" }, day: { type: "string", description: "The day as YYYY-MM-DD, worked out from today's date" } } },
    },
    livesInZone: { type: "string", description: "The IANA time zone of the place they said they live now, such as Asia/Ho_Chi_Minh. Empty when they did not say." },
    english: {
      type: "array",
      description: "For each numbered message that is not in English, its number and what it says in plain English. Empty when all are in English.",
      items: { type: "object", additionalProperties: false, required: ["number", "text"], properties: { number: { type: "integer" }, text: { type: "string" } } },
    },
  },
}

export const CHAT_NOTES_SYSTEM = [
  "You read a dating app conversation between a member and someone they matched with, and keep notes for the member.",
  "- Facts: things the other person said about themselves, such as their job, a pet's name, where they grew up or what they are doing this weekend. One short line each, in plain words, like \"Works as a nurse\". Only what they said, never a guess, and nothing about the member.",
  "- Skip any fact already on the list, even worded differently.",
  "- A date: when the member offered a drink, a coffee or to meet, say whether the other person clearly said yes. A maybe, a question back or a change of subject is not a yes.",
  "- A number: only a phone number the other person wrote in the chat, exactly as they wrote it.",
  "- A call: whether their newest messages ask the member for a video or voice call, such as \"want to FaceTime tonight?\". A joke that only mentions calling is not an ask.",
  "- Another app: whether their new messages send a number or a username, ask for the member's, or suggest carrying on elsewhere.",
  "- Meeting: whether they themselves suggest it and wait for an answer, and whether the member said yes. With a date set, whether they now can't make it or want another day.",
  "- Jokes the two share, and anything of theirs on a clear day soon. Only what is in the chat, never a guess.",
  "- What each numbered message says in English, when it is in another language.",
].join("\n")

export function chatNotesText(chat: {
  theirName: string
  facts: string[]
  /** `number` is on the new ones, for their English. */
  messages: Array<{ from: "them" | "me"; text: string; number?: number }>
  dateProposed: boolean
  /** Today on the phone's clock, "2099-01-01", and its weekday. */
  today?: string
  jokes?: string[]
  /** A date is set for later. */
  dateSet?: boolean
  /** How the last date went, and how many of `messages` came before that answer. A yes before it is an old one. */
  lastDate: { went: "well" | "missed"; messages: number } | null
}): string {
  const lines = chat.messages.map((message) => `${message.number === undefined ? "" : `[${message.number}] `}${message.from === "me" ? "Member" : chat.theirName}: ${message.text}`)
  if (chat.lastDate) {
    const what = chat.lastDate.went === "well" ? "The date agreed above has happened." : "The date agreed above did not happen."
    lines.splice(chat.lastDate.messages, 0, `(${what} Only a yes to meeting below this line counts for dateAccepted.)`)
  }
  return [
    `Conversation with ${chat.theirName}.`,
    chat.facts.length ? `Facts already on the list:\n${chat.facts.map((fact) => `- ${fact}`).join("\n")}` : "No facts on the list yet.",
    chat.dateProposed ? "The member has offered a date." : "Date has not seen the member offer a date; say in memberOffered whether they did in their own words.",
    chat.dateSet ? "A date with a day and a time is set, and has not happened yet." : "",
    chat.jokes?.length ? `Jokes already on the list:\n${chat.jokes.map((joke) => `- ${joke}`).join("\n")}` : "",
    chat.today ? `Today is ${chat.today}.` : "",
    ...lines,
  ].join("\n")
}

/** Whether a line the AI quotes is in one of these messages, whatever its spacing and capitals. */
export function saidIn(line: string, messages: string[]): boolean {
  const flat = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim()
  const wanted = flat(line)
  return wanted !== "" && messages.some((text) => flat(text).includes(wanted))
}

/** A number the AI says they sent counts only when its digits are in one of their own messages, so it is never made up. */
export function numberTheySent(number: string, theirMessages: string[]): string {
  const digits = number.replace(/\D/g, "")
  if (digits.length < 7 || digits.length > 15) return ""
  return theirMessages.some((text) => text.replace(/\D/g, "").includes(digits)) ? number.trim().slice(0, 40) : ""
}
