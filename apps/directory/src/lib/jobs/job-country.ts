/**
 * The country a street address is in, read off the address itself. Google's
 * job details need the place's country (task jobs/01, Part 16), and a site's
 * listings keep only the written address, such as
 * "12 Lakeshore Blvd, Toronto, ON M5V 1A1".
 *
 * Only what an address says for certain counts: a country's name at the end,
 * a Canadian postal code, or a province or state beside its own kind of code.
 * Anything else is null, and the job goes without Google's job details rather
 * than with a guessed country.
 */

const PROVINCES = "AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT"
const PROVINCE_NAMES =
  "Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland(?: and Labrador)?|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Qu[eé]bec|Saskatchewan|Yukon"
const STATES =
  "AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY"

export function countryOfAddress(address: string): string | null {
  const text = address.replace(/\s+/g, " ").trim().replace(/[.,]+$/, "")
  if (!text) return null
  if (/(?:^|[\s,])Canada$/i.test(text)) return "CA"
  if (/(?:^|[\s,])(?:USA|U\.S\.A|United States(?: of America)?)$/i.test(text)) return "US"
  // K1A 0B1: no other country writes one this way.
  if (/\b[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/i.test(text)) return "CA"
  if (new RegExp(`,\\s*(?:${STATES}),? \\d{5}(?:-\\d{4})?$`).test(text)) return "US"
  if (new RegExp(`,\\s*(?:${PROVINCES}|${PROVINCE_NAMES})$`).test(text)) return "CA"
  return null
}

/** The money a job in this country is paid in, or null when we do not know. */
export function currencyOfCountry(country: string | null): string | null {
  return country === "CA" ? "CAD" : country === "US" ? "USD" : null
}
