import { and, eq } from "drizzle-orm"

import { isCountryCode, type CountryMark } from "@/lib/travel/countries"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { travelCountryMarks } from "@/server/travel/schema"

/**
 * The countries a person marked by hand on the World map (Travel features 8,
 * part 4). Each is their own; nobody else reads or changes them.
 */
export async function listCountryMarks(userId: string, database: CustomShellDb = db): Promise<CountryMark[]> {
  return database
    .select({ country: travelCountryMarks.country, mark: travelCountryMarks.mark })
    .from(travelCountryMarks)
    .where(eq(travelCountryMarks.ownerUserId, userId))
}

/** Marks one country, over any mark it had, or clears it with null. */
export async function setCountryMark(
  userId: string,
  input: { country: string; mark: CountryMark["mark"] | null },
  database: CustomShellDb = db
) {
  if (!isCountryCode(input.country)) throw new Error(TRAVEL_ERRORS.unknownCountry)
  const { country, mark } = input
  if (!mark) {
    await database
      .delete(travelCountryMarks)
      .where(and(eq(travelCountryMarks.ownerUserId, userId), eq(travelCountryMarks.country, country)))
    return
  }
  await database
    .insert(travelCountryMarks)
    .values({ ownerUserId: userId, country, mark, createdAt: now() })
    .onConflictDoUpdate({
      target: [travelCountryMarks.ownerUserId, travelCountryMarks.country],
      set: { mark, createdAt: now() },
    })
}
