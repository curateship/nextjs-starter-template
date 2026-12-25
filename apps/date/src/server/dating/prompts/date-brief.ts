import { z } from "zod"

/**
 * The brief before a date (part 13): three lines from the chat worth
 * remembering before meeting, picked once when the date is agreed, and three
 * questions to ask in person (part 52 of "features/12").
 */

export const dateBriefAnswer = z.object({ lines: z.array(z.string().max(300)).max(3), questions: z.array(z.string().max(300)).max(3).default([]) })

export const dateBriefJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["lines", "questions"],
  properties: {
    lines: {
      type: "array",
      items: { type: "string" },
      description: "Three short lines, each one thing from the chat worth remembering before the date.",
    },
    questions: {
      type: "array",
      items: { type: "string" },
      description: "Three short questions to ask in person, each following up something they said and not answered in the chat.",
    },
  },
}

export const DATE_BRIEF_SYSTEM = [
  "A member of a dating app is about to meet someone they matched with. From the conversation, pick the three things most worth remembering before the date: a joke you share, something they are looking forward to, a question left open.",
  "- One short line each, in plain words, about the other person or the chat.",
  "- Only what the chat says. Never a guess.",
  "Then three questions worth asking in person, about things they brought up and the chat left open. Short, the way a person would ask them.",
].join("\n")

export function dateBriefText(chat: { theirName: string; messages: Array<{ from: "them" | "me"; text: string }> }): string {
  return [
    `Conversation with ${chat.theirName}.`,
    "",
    ...chat.messages.map((message) => `${message.from === "me" ? "Member" : chat.theirName}: ${message.text}`),
  ].join("\n")
}
