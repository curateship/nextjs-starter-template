/**
 * How long an event's free-text fields may be, written once. The record's
 * counter and the server's cut read the same number. Browser-safe on purpose:
 * nothing that reaches the database may live in this file.
 */

/** An event's title. */
export const EVENT_TITLE_MAX = 200

/** The name of a place that is not a listing, like "Trinity Bellwoods Park". */
export const PLACE_NAME_MAX = 200

/** That place's street address. */
export const PLACE_ADDRESS_MAX = 300
