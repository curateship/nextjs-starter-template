/**
 * What the dashboards say when something can't be done. The server throws them
 * and the browser shows them, so they are here and not beside the code that
 * throws: a file under `src/server` named by the browser's half of
 * `src/lib/api` stops the production build.
 */

export const SEAT_ALREADY_GONE = "You are not on the list for that event any more."

export const APPLICATION_ALREADY_GONE = "That application is not here any more."

export const MESSAGE_GONE = "That message is no longer here."

export const REPORT_GONE = "That report has been dealt with already."

export const CANNOT_SAY_CLOSED = "Only a listing that is on the site can be reported as closed."

export const QUESTION_ERRORS = {
  empty: "Write your question first.",
  noAnswer: "Write an answer first.",
  gone: "Somebody has already answered this one, or its owner took it back.",
  waiting: "You have five questions waiting already. The admin answers them first.",
} as const

export const NO_RECEIPT = "Stripe has no receipt for that purchase."

export const NOT_WAITABLE = "That spot is not sold out any more. Look again, and you can feature it now."
