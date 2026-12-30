import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The public Send a tip form (task city-tracker/01, Part 12).
 *
 * A page of its own, so a site can publish its City tracker without taking
 * tips. City tracker's "Send a tip" button shows only while this page and the
 * City tracker page are both on, and the form's endpoint checks the same two.
 *
 * `source: "app"` is left out for the reason `add-listing.page.ts` gives.
 */
export default definePage({
  path: "/send-a-tip",
  name: "Send a tip",
  summary: "The public form for telling the site what is opening, being built or closing. Every tip waits in Admin → City tracker for an answer.",
  layout: "marketing",
  startsOff: true,
})
