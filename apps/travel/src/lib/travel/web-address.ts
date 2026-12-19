import { TRAVEL_ERRORS } from "@/lib/travel/errors"

/** The longest address a note keeps. */
const MAX_ADDRESS = 1000

/**
 * The web address a person typed into a note's Link, Links or Image block, or
 * a refusal saying what's wrong with it. A bare "whatever.com" gets `https://`
 * put in front (Tyler, 6 Nov 2026: "I shouldnt need to type https:// to enter
 * a link"), and `http://` is read as `https://`.
 */
export function readWebAddress(value: string) {
  const typed = value.trim()
  let url: URL
  try {
    const bare = !/^[a-z][a-z\d+.-]*:\/\//i.test(typed)
    url = new URL(bare ? `https://${typed}` : typed)
    // A bare word such as "ramen" isn't a site: one typed without https:// needs a dot in its name.
    if (bare && !url.hostname.includes(".")) throw new Error("no dot")
  } catch {
    throw new Error(TRAVEL_ERRORS.linkNotAddress)
  }
  if (url.protocol === "http:") url.protocol = "https:"
  if (url.protocol !== "https:") throw new Error(TRAVEL_ERRORS.linkNotHttps)
  if (url.href.length > MAX_ADDRESS) throw new Error(TRAVEL_ERRORS.linkTooLong)
  return url
}
