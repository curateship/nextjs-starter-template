import { createErrorMessage } from "@/lib/api/error-message"
import { passReaderWritten } from "@/lib/social/refusal-words"

/**
 * What a failure of the Numbers task says to the reader, and what it is
 * (`workspace/docs/phone-numbers.md`). The server throws sentences, not
 * codes, so the two lists below are where a failure gets its kind. No server
 * code is in this file, so a screen and its test read it as it is.
 */

/** The words of a refusal written for the reader, passed through as they are. */
const READER_WRITTEN = [
  "the ⋮ of Anti Detect, under Numbers",
  "TextVerified said:",
  "SMSPool said:",
  "TextVerified did not",
  "SMSPool did not",
  "TextVerified would not",
  "TextVerified signed in",
  "TextVerified took the order",
  "TextVerified refused it",
  "SMSPool refused it",
  "SMSPool sent an answer",
  "TextVerified has no",
  "SMSPool has no",
  "TextVerified sent a link",
  "is asking Content to slow down",
  "That number is not there any more",
  "That account is not there any more",
  "That phone is not there any more",
  "That browser profile is not there any more",
  "Important accounts run on a phone",
  "has its own SIM",
  "This account is retired",
  "Pick where the account runs",
  "Pick a proxy for it first",
  "That is finished or was dropped already",
  "Numbers are bought for",
  "This number was used by a banned",
  "price went up",
  "and Content refused it",
  "is not cancelled",
  "not waiting for a code",
  "Only a rented number renews",
  "so it keeps that number",
  "TextVerified's Email is the one",
]

/**
 * The refusals above that are the service faltering, not a no: it would not
 * sign in, asked for a pause, or sent an answer that can't be read. Asking
 * again may work, so the price box offers Try again under them.
 */
const SERVICE_FALTERED = [
  "TextVerified would not",
  "TextVerified signed in",
  "SMSPool sent an answer",
  "is asking Content to slow down",
]

/** The sentence when something said why, or "" when nothing did. */
const explain = passReaderWritten(
  createErrorMessage(
    {
      EMPTY_KEY: "Paste a key first.",
      ENCRYPTION_NOT_CONFIGURED: "The server has no encryption key set, so a key can't be saved. Set CUSTOM_SHELL_SECRET_ENCRYPTION_KEY first.",
    },
    ""
  )
)

/**
 * A failure in words, and what it is. `refused` is a no with its reason, such
 * as no key saved: asking again changes nothing. `failed` is a read
 * that did not come back, or a service that faltered: asking again may work.
 */
export type NumbersFailure = { kind: "refused" | "failed"; message: string }

export function numbersFailure(error: unknown): NumbersFailure {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  if (SERVICE_FALTERED.some((words) => message.includes(words))) return { kind: "failed", message }
  const said = READER_WRITTEN.some((words) => message.includes(words)) ? message : explain(error)
  return said ? { kind: "refused", message: said } : { kind: "failed", message: "Something went wrong with the numbers. Check your connection and try again." }
}

export function getNumbersErrorMessage(error: unknown): string {
  return numbersFailure(error).message
}
