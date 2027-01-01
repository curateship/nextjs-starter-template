/**
 * Where Travel's screens remember things in this browser. Kept here rather
 * than in the shell's `panelLayoutKey` list, because that list is a shell
 * file and an app never edits one.
 *
 * The number on a layout key is bumped whenever the default widths move, so
 * browsers that kept the old widths start from the new ones.
 */
export const TRIP_PANEL_LAYOUT_KEY = "travel-trip-horizontal-1"

/**
 * Where a trip page was: its open activity, view and filters. One per trip,
 * so arriving at one trip never puts back another trip's filters.
 */
export const tripPlaceKey = (tripId: string) => `travel-trip-place-${tripId}`

/** Board, List, Calendar or Map, remembered per person in this browser. */
export const TRIP_VIEW_KEY = "travel-trip-view"

/** The board's Compact cards switch. */
export const COMPACT_CARDS_KEY = "travel-compact-cards"
export const SLIM_REPEATS_KEY = "travel-slim-repeats"

/** What the Board's cards leave out, on every trip (Travel features 9, part 99). */
export const HIDDEN_CARD_PARTS_KEY = "travel-hidden-card-parts"

/** Whether days are named by their date first, on every trip (Travel features 9, part 101). */
export const DATE_FIRST_KEY = "travel-date-first"

/** The day columns folded shut on a trip. */
export const foldedDaysKey = (tripId: string) => `travel-folded-days-${tripId}`

/** The Trips dashboard's panel widths, with a list on the right (12 Nov 2026). */
export const TRIPS_DASHBOARD_LAYOUT_KEY = "travel-trips-horizontal-1"

/** The Trips dashboard's widths on Overview, which has no right panel. */
export const TRIPS_OVERVIEW_LAYOUT_KEY = "travel-trips-overview-horizontal-1"

/** Where the Trips dashboard was: its section, tab, filters and open trip or place. */
export const TRIPS_PLACE_KEY = "travel-trips-place"

/** Which pins Overview's Map widget shows: each trip's destination, or every place done (Travel features 3, part 12). */
export const TRIPS_MAP_PINS_KEY = "travel-trips-map-pins"

/** Whether Places shows as a list, as pictures or on a map (Travel features 5, part 2, and 11, part 20). */
export const PLACES_VIEW_KEY = "travel-places-view"
/** Whether a trip's lists of places show as pictures, apart from Places' own. */
export const TRIP_PLACES_VIEW_KEY = "travel-trip-places-view"

/** The trip a place was last added to, which Add to a trip starts on (Travel polish 7, part 25). */
export const ADD_TO_TRIP_KEY = "travel-add-to-trip"

/** Places' folds left shut: trips, types, countries and cities. */
export const PLACES_FOLDS_KEY = "travel-places-folds"
/** The two groups of a trip's own places, on every trip alike. */
export const TRIP_PLACES_FOLDS_KEY = "travel-trip-places-folds"

/** The Trips table's folds left shut on one of its tabs, apart from the other tabs' (Travel polish 8, part 24). */
export const tripsFoldsKey = (tab: string) => `travel-trips-folds-${tab}`

/** Whether a trip's Ideas column is hidden behind its eye. */
export const hiddenIdeasKey = (tripId: string) => `travel-hidden-ideas-${tripId}`

/** Whether a trip's Ideas column is pinned to the Board's left edge (Travel polish 8, part 3). */
export const pinnedIdeasKey = (tripId: string) => `travel-pinned-ideas-${tripId}`

/** Whether a trip's days that have passed are hidden on its Board and List. */
export const hiddenPastKey = (tripId: string) => `travel-hidden-past-${tripId}`

/** Whether a trip's Board leaves out the half-hour times (Travel features 9, part 1). */
export const hiddenTimesKey = (tripId: string) => `travel-hidden-times-${tripId}`

/** The days that do the other thing than the rest of a trip's Board with their times (Travel features 9, part 91). */
export const otherTimesKey = (tripId: string) => `travel-other-times-${tripId}`

/** The parts of the day folded on a trip's Board, on every day or on one (Travel features 9, parts 87 and 88). */
export const foldedPartsKey = (tripId: string) => `travel-folded-parts-${tripId}`

/** The Money card's By day or By type (More Travel features part 13). */
export const MONEY_VIEW_KEY = "travel-money-view"

/** The days folded shut on a trip's List tab, apart from the board's folded columns. */
export const listFoldsKey = (tripId: string) => `travel-list-folds-${tripId}`
