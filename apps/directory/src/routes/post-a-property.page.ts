import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The public Post a property form, for an owner or a landlord with no listing
 * (task real-estate/01, Part 13).
 *
 * A page of its own, so a site can show its properties without taking any
 * from the public. The Real estate page's "Post a property" button shows only
 * while this page is on and there is a price the site can charge. Turning it
 * off on the Pages screen is how a site says no, and the form's endpoint then
 * refuses too.
 *
 * `startsOff`: it starts off with the Real estate page, which Tyler picked as
 * "Off to start with" on 22 Dec 2026. A site that switches Real estate on
 * takes nothing from the public until it switches this page on as well.
 *
 * `source: "app"` is left out for the reason `add-listing.page.ts` gives.
 */
export default definePage({
  path: "/post-a-property",
  name: "Post a property",
  summary:
    "The public form an owner or a landlord posts a property through. Each one is paid for, and waits in Admin for a yes or a no.",
  layout: "marketing",
  startsOff: true,
})
