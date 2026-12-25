import { z } from "zod"

/**
 * The small questions about one chat (task "features/12"): what a message of
 * theirs meant (part 41), where the chat stands (part 54), and what the older
 * messages of a long one said (part 43). Each is asked on a click, but for the
 * summary, which keeps long chats cheap.
 */

type Line = { from: "them" | "me"; text: string }

const conversation = (theirName: string, messages: Line[]) => messages.map((message) => `${message.from === "me" ? "Member" : theirName}: ${message.text}`)

export const meaningAnswer = z.object({ meaning: z.string().max(600) })
export const meaningJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["meaning"],
  properties: { meaning: { type: "string", description: "One or two plain sentences on what the message meant: the slang, the joke or the tone." } },
}
export const MEANING_SYSTEM = [
  "A member of a dating app asks what one message from someone they matched with meant. Say it in one or two plain sentences: the slang, the joke, or how it was likely meant.",
  "- Use the chat around it. Do not advise the member and do not write an answer to it.",
  "- When it means just what it says, say so.",
].join("\n")
export function meaningText(theirName: string, messages: Line[], message: string): string {
  return [`Conversation with ${theirName}.`, "", ...conversation(theirName, messages), "", `What did this message mean? "${message}"`].join("\n")
}

export const catchUpAnswer = z.object({ stands: z.string().max(300), wanted: z.string().max(300), open: z.string().max(300) })
export const catchUpJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["stands", "wanted", "open"],
  properties: {
    stands: { type: "string", description: "Where the chat stands now, in one short sentence." },
    wanted: { type: "string", description: "What the other person last wanted or asked, in one short sentence." },
    open: { type: "string", description: "What is still open between the two, in one short sentence. Say that nothing is, when nothing is." },
  },
}
export const CATCH_UP_SYSTEM = "A member of a dating app comes back to a chat and wants to know where it stands. Say it in three short, plain sentences, from the chat alone and never a guess. Do not advise the member."
export function catchUpText(theirName: string, messages: Line[], summary: string): string {
  return [`Conversation with ${theirName}.`, summary ? `Before the messages below:\n${summary}` : "", "", ...conversation(theirName, messages)].join("\n")
}

export const summaryAnswer = z.object({ summary: z.string().max(3_000) })
export const summaryJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary"],
  properties: { summary: { type: "string", description: "Under 250 words, in short lines." } },
}
export const SUMMARY_SYSTEM = [
  "You shorten the older part of a dating app conversation, so whoever writes the member's next message knows what was said without reading it all.",
  "- Keep what the other person said about themselves, what the member told them about the member, and what the two agreed or left open.",
  "- Say who said each thing. Short lines, only what is in the chat, never a guess. Under 250 words.",
].join("\n")
export function summaryText(theirName: string, messages: Line[], before: string): string {
  return [`Conversation with ${theirName}.`, before ? `The summary so far, of what came before these messages:\n${before}` : "", "", ...conversation(theirName, messages)].join("\n")
}
