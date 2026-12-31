import {
  bigint,
  boolean,
  date,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core"

import type { CountryMark } from "@/lib/travel/countries"
import {
  DEFAULT_TRIP_HOURS,
  type DayInfo,
  type DayPart,
  type OpeningHours,
  type PhotoCredit,
  type Place,
  type TravelMode,
  type TripHours,
  type TripStatus,
} from "@/lib/travel/rules"
import type { DaySkip, OffDays, OnlyCity, OverlapOk, OwnTime, RepeatRule } from "@/lib/travel/repeat-rules"
import type { TripCoverImage } from "@/lib/travel/trip-cover"
import { customShellUsers } from "@/server/schema"

/**
 * Travel's own tables, kept apart from the shell's `src/server/schema.ts` on
 * purpose: that file belongs to the shell and editing it would fork this app
 * off future shell merges. The SQL that creates them is
 * `drizzle/0098_travel_trip_planner.sql`; this file only describes them to
 * the query builder.
 */

const userRef = () => customShellUsers.id
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull()
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull()
const cents = (name: string) => bigint(name, { mode: "number" })
/** A place's city, and the address it was read from, on an activity and a saved place (`drizzle/0148_travel_place_city.sql`; `src/lib/travel/city.ts`). */
const cityColumns = () => ({
  city: text("city"),
  cityCountry: varchar("city_country", { length: 2 }),
  cityFor: text("city_for"),
  /** Typed by hand, so it is never read over. */
  cityByHand: boolean("city_by_hand").notNull().default(false),
})

export const travelTrips = pgTable("travel_trips", {
  id: varchar("id", { length: 36 }).primaryKey(),
  ownerUserId: varchar("owner_user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  name: text("name").notNull(),
  destination: text("destination"),
  /** The destination's country as two letters, and the destination it was looked up for (`drizzle/0140_travel_trip_country.sql`). */
  destinationCountry: varchar("destination_country", { length: 2 }),
  destinationCountryFor: text("destination_country_for"),
  /** Where the destination is, for the Trips map, and the destination that was looked up for (`drizzle/0150_travel_trip_destination_point.sql`). */
  destinationLat: doublePrecision("destination_lat"),
  destinationLng: doublePrecision("destination_lng"),
  destinationPointFor: text("destination_point_for"),
  days: smallint("days").notNull(),
  startDate: date("start_date", { mode: "string" }),
  currency: varchar("currency", { length: 3 }).notNull(),
  timeZone: text("time_zone"),
  /** The time zone came from the destination, not from Trip settings, so a new destination may change it (`drizzle/0105_travel_time_zone_guessed.sql`). */
  timeZoneGuessed: boolean("time_zone_guessed").notNull().default(false),
  budgetCents: cents("budget_cents"),
  status: varchar("status", { length: 16 }).$type<TripStatus>().notNull(),
  /** A picture's address, `"sky"` for the drawn sky, or null for none. */
  coverUrl: text("cover_url"),
  coverCredit: jsonb("cover_credit").$type<PhotoCredit>(),
  /** The trip's own cover pictures, its tiles in Trip settings (`drizzle/0137_travel_trip_cover_images.sql`). */
  coverImages: jsonb("cover_images").$type<TripCoverImage[]>().notNull().default([]),
  dayInfo: jsonb("day_info").$type<DayInfo[]>().notNull(),
  /** The editor's own document as JSON text, or "" (`drizzle/0100_travel_misc.sql`). */
  description: text("description").notNull(),
  /** Lock blocks: the description reads only until it's unlocked (`drizzle/0108_travel_trip_blocks_lock.sql`). */
  descriptionLocked: boolean("description_locked").notNull().default(false),
  travelMode: varchar("travel_mode", { length: 16 }).$type<TravelMode>().notNull(),
  /** The hours of a day the trip plans in, read through `readTripHours` (`drizzle/0142_travel_trip_hours.sql`). */
  hours: jsonb("hours").$type<TripHours>().notNull().default(DEFAULT_TRIP_HOURS),
  tags: text("tags").array().notNull(),
  calendarToken: varchar("calendar_token", { length: 64 }),
  /** Whether the phone calendar has the trip's repeats (`drizzle/0144_travel_repeats.sql`). */
  repeatsOnPhone: boolean("repeats_on_phone").notNull().default(true),
  /** The type ids the phone calendar leaves out, "none" for no type (`drizzle/0147_travel_phone_types.sql`). */
  phoneTypesOff: jsonb("phone_types_off").$type<string[]>().notNull().default([]),
  isSample: boolean("is_sample").notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  /** When the trip went into the Trips table's bin, or null (`drizzle/0102_travel_trip_bin.sql`). */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const travelActivityTypes = pgTable("travel_activity_types", {
  id: varchar("id", { length: 36 }).primaryKey(),
  ownerUserId: varchar("owner_user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  name: varchar("name", { length: 40 }).notNull(),
  icon: varchar("icon", { length: 40 }).notNull(),
  color: varchar("color", { length: 16 }).notNull(),
  builtin: varchar("builtin", { length: 16 }),
  position: integer("position").notNull(),
})

export const travelActivities = pgTable("travel_activities", {
  id: varchar("id", { length: 36 }).primaryKey(),
  tripId: varchar("trip_id", { length: 36 })
    .notNull()
    .references(() => travelTrips.id, { onDelete: "cascade" }),
  day: smallint("day"),
  position: integer("position").notNull(),
  title: text("title").notNull(),
  typeId: varchar("type_id", { length: 36 }).references(() => travelActivityTypes.id, {
    onDelete: "set null",
  }),
  startTime: varchar("start_time", { length: 5 }),
  /** Morning, afternoon, evening or night, for a card with no start time (`drizzle/0101_travel_day_part.sql`). */
  dayPart: varchar("day_part", { length: 12 }).$type<DayPart>(),
  durationMinutes: integer("duration_minutes"),
  nights: smallint("nights"),
  place: jsonb("place").$type<Place>(),
  ...cityColumns(),
  openingHours: jsonb("opening_hours").$type<OpeningHours>(),
  website: text("website"),
  menuUrl: text("menu_url"),
  phone: varchar("phone", { length: 40 }),
  /** The editor's own document as JSON text, or "" (`drizzle/0099_travel_remove_booking_and_journal.sql`). */
  notes: text("notes").notNull(),
  costCents: cents("cost_cents"),
  done: boolean("done").notNull(),
  rating: smallint("rating"),
  goAgain: boolean("go_again").notNull(),
  /** Must do (More Travel features part 4): AI plans around it, and it warns when still in Ideas once the trip is on. */
  mustDo: boolean("must_do").notNull(),
  /** Its start time stays as it is until it is changed by hand (Travel features 9, part 62; `drizzle/0145_travel_activity_lock.sql`). */
  locked: boolean("locked").notNull().default(false),
  overlapOk: jsonb("overlap_ok").$type<OverlapOk>(),
  photoUrl: text("photo_url"),
  photoCredit: jsonb("photo_credit").$type<PhotoCredit>(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/** An activity's city, for a read that takes only some of its columns. */
export const activityCity = {
  city: travelActivities.city,
  cityCountry: travelActivities.cityCountry,
  cityFor: travelActivities.cityFor,
  cityByHand: travelActivities.cityByHand,
}

/**
 * A repeat activity: one row, never a card a day (Travel features 9, stage 2;
 * `drizzle/0144_travel_repeats.sql`). `src/lib/travel/repeats.ts` says which
 * days it is on.
 */
export const travelRepeats = pgTable("travel_repeats", {
  id: varchar("id", { length: 36 }).primaryKey(),
  tripId: varchar("trip_id", { length: 36 })
    .notNull()
    .references(() => travelTrips.id, { onDelete: "cascade" }),
  /** The same on both halves of a repeat "From this day on" has cut in two. */
  seriesId: varchar("series_id", { length: 36 }).notNull(),
  title: text("title").notNull(),
  typeId: varchar("type_id", { length: 36 }).references(() => travelActivityTypes.id, { onDelete: "set null" }),
  rule: jsonb("rule").$type<RepeatRule>().notNull(),
  place: jsonb("place").$type<Place>(),
  openingHours: jsonb("opening_hours").$type<OpeningHours>(),
  website: text("website"),
  menuUrl: text("menu_url"),
  phone: varchar("phone", { length: 40 }),
  notes: text("notes").notNull(),
  costCents: cents("cost_cents"),
  costOnce: boolean("cost_once").notNull().default(false),
  rating: smallint("rating"),
  goAgain: boolean("go_again").notNull().default(false),
  photoUrl: text("photo_url"),
  photoCredit: jsonb("photo_credit").$type<PhotoCredit>(),
  color: varchar("color", { length: 16 }),
  skipHolidays: boolean("skip_holidays").notNull().default(true),
  skipFlights: boolean("skip_flights").notNull().default(true),
  skipClosed: boolean("skip_closed").notNull().default(true),
  skipRain: boolean("skip_rain").notNull().default(false),
  onlyCity: jsonb("only_city").$type<OnlyCity>(),
  onPhone: boolean("on_phone").notNull().default(true),
  inBar: boolean("in_bar").notNull().default(true),
  bookOver: boolean("book_over").notNull().default(false),
  locked: boolean("locked").notNull().default(false),
  offDays: jsonb("off_days").$type<OffDays>().notNull().default([]),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/** Where one day differs from its repeat: a row for that day and time, and none for a day that doesn't. */
export const travelRepeatDays = pgTable(
  "travel_repeat_days",
  {
    repeatId: varchar("repeat_id", { length: 36 })
      .notNull()
      .references(() => travelRepeats.id, { onDelete: "cascade" }),
    day: smallint("day").notNull(),
    slot: smallint("slot").notNull(),
    added: boolean("added").notNull().default(false),
    shown: boolean("shown").notNull().default(false),
    skip: varchar("skip", { length: 8 }).$type<DaySkip>(),
    rain: smallint("rain"),
    ownTime: jsonb("own_time").$type<OwnTime>(),
    done: boolean("done").notNull().default(false),
    notes: text("notes").notNull().default(""),
    ticks: jsonb("ticks").$type<string[]>(),
    overlapOk: jsonb("overlap_ok").$type<OverlapOk>(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.repeatId, table.day, table.slot] })]
)

/**
 * A card's photos after its first, in the order its row shows them (Travel
 * features 3, part 5; `drizzle/0104_travel_activity_photos.sql`). The first
 * photo is the card's own `photoUrl`, the one the board shows. Each photo is a
 * card's or a repeat's, never both (`drizzle/0144_travel_repeats.sql`).
 */
export const travelActivityPhotos = pgTable("travel_activity_photos", {
  id: varchar("id", { length: 36 }).primaryKey(),
  activityId: varchar("activity_id", { length: 36 }).references(() => travelActivities.id, { onDelete: "cascade" }),
  repeatId: varchar("repeat_id", { length: 36 }).references(() => travelRepeats.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  credit: jsonb("credit").$type<PhotoCredit>(),
  position: integer("position").notNull(),
  createdAt: createdAt(),
})

/** A trip's notes, from the note icon beside its cog (`drizzle/0100_travel_misc.sql`). */
export const travelTripNotes = pgTable("travel_trip_notes", {
  id: varchar("id", { length: 36 }).primaryKey(),
  tripId: varchar("trip_id", { length: 36 })
    .notNull()
    .references(() => travelTrips.id, { onDelete: "cascade" }),
  /** The editor's own document as JSON text, or "". */
  body: text("body").notNull(),
  /** When the note went into the trip's bin, or null (Travel features 4, part 6; `drizzle/0107_travel_trip_note_bin_and_pin.sql`). */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  /** When the note was pinned to the top of the list, or null (Travel features 4, part 7). */
  pinnedAt: timestamp("pinned_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const travelSavedPlaces = pgTable("travel_saved_places", {
  id: varchar("id", { length: 36 }).primaryKey(),
  ownerUserId: varchar("owner_user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  title: text("title").notNull(),
  typeId: varchar("type_id", { length: 36 }).references(() => travelActivityTypes.id, {
    onDelete: "set null",
  }),
  place: jsonb("place").$type<Place>(),
  ...cityColumns(),
  website: text("website"),
  menuUrl: text("menu_url"),
  phone: varchar("phone", { length: 40 }),
  notes: text("notes").notNull(),
  photoUrl: text("photo_url"),
  photoCredit: jsonb("photo_credit").$type<PhotoCredit>(),
  /** Been here: visited before Travel, so it counts as been to with no trip (`drizzle/0139_travel_saved_place_been.sql`). */
  been: boolean("been").notNull().default(false),
  /** When the place went into Places' bin, or null (`drizzle/0126_travel_trips_dashboard.sql`). */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: createdAt(),
})

/** A saved place's city, for a read that takes only some of its columns. */
export const savedPlaceCity = {
  city: travelSavedPlaces.city,
  cityCountry: travelSavedPlaces.cityCountry,
  cityFor: travelSavedPlaces.cityFor,
  cityByHand: travelSavedPlaces.cityByHand,
}

/**
 * Each person's left page on the Trips dashboard and their Overview's widget
 * layout (`drizzle/0126_travel_trips_dashboard.sql`). No row: the starting
 * blocks and widgets.
 */
export const travelTripsPages = pgTable("travel_trips_pages", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(userRef, { onDelete: "cascade" }),
  /** The editor's own document as JSON text, or "". */
  body: text("body").notNull(),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull(),
  locked: boolean("locked").notNull(),
  /** Overview's widget layout as the shell's grid stores it, or null for the starting one. */
  widgets: jsonb("widgets"),
  /** The Dashboards block's sections left out and their dragged order (`TripsSections`). */
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown }>().notNull(),
  updatedAt: updatedAt(),
})

/** Countries marked by hand on the World map, one row per person and country (`drizzle/0141_travel_country_marks.sql`). */
export const travelCountryMarks = pgTable(
  "travel_country_marks",
  {
    ownerUserId: varchar("owner_user_id", { length: 36 })
      .notNull()
      .references(userRef, { onDelete: "cascade" }),
    country: varchar("country", { length: 2 }).notNull(),
    mark: varchar("mark", { length: 8 }).$type<CountryMark["mark"]>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.ownerUserId, table.country] })]
)

export const travelRouteTimes = pgTable(
  "travel_route_times",
  {
    fromKey: text("from_key").notNull(),
    toKey: text("to_key").notNull(),
    mode: varchar("mode", { length: 16 }).$type<TravelMode>().notNull(),
    minutes: integer("minutes").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.fromKey, table.toKey, table.mode] })]
)

export const travelSampleGiven = pgTable("travel_sample_given", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(userRef, { onDelete: "cascade" }),
  givenAt: timestamp("given_at", { withTimezone: true }).notNull(),
})

export const travelNavigationAdded = pgTable("travel_navigation_added", {
  scope: varchar("scope", { length: 80 }).primaryKey(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
})

/** How many Google lookups each person used each day, in UTC (Travel features 4, part 4; `drizzle/0106_travel_google_lookups.sql`). */
export const travelGoogleLookups = pgTable(
  "travel_google_lookups",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(userRef, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    lookups: integer("lookups").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })]
)
