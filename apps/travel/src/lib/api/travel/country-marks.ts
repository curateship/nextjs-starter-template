import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { COUNTRY_MARKS, type CountryMark } from "@/lib/travel/countries"
import { userGet, userPost } from "@/server/guards"
import { listCountryMarks, setCountryMark } from "@/server/travel/country-marks"

const listFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => listCountryMarks(context.user.id))

const setFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ country: z.string().length(2), mark: z.enum(COUNTRY_MARKS).nullable() }))
  .handler(async ({ data, context }) => setCountryMark(context.user.id, data))

/** The countries the person marked by hand on the World map (Travel features 8, part 4). */
export function loadCountryMarks() {
  return listFn()
}
/** Marks a country Been or Want to go, or clears its mark with null. */
export function markCountry(country: string, mark: CountryMark["mark"] | null) {
  return setFn({ data: { country, mark } })
}
