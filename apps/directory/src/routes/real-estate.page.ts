import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The Real estate page's one declaration. A property's own page at
 * /real-estate/<address> follows this page's on/off switch rather than having
 * one of its own, the same way a job follows the Jobs page's. No menu link is
 * added by itself, the rule Deals, Events and Jobs follow.
 *
 * `startsOff`: Tyler picked "Off to start with" on 22 Dec 2026, so a site has
 * no Real estate page until its admin switches it on in Admin → Pages. Jobs,
 * Deals and Events start on.
 *
 * `source: "app"` is left out for the reason `directory.page.ts` gives.
 */
export default definePage({
  path: "/real-estate",
  name: "Real estate",
  summary: "This site's properties for sale and for rent, from Admin → Real estate.",
  layout: "marketing",
  startsOff: true,
})
