import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The City tracker page's one declaration (task city-tracker/01, Part 8). A
 * place's page at /city-tracker/<address>, and every status, kind, month,
 * year and neighbourhood page under it, follow this page's on/off switch
 * rather than having their own. No menu link is added by itself, the rule
 * Deals, Events, Jobs, Real estate and People follow.
 *
 * `startsOff`: a site has no City tracker until its admin switches it on in
 * Admin → Pages.
 *
 * `source: "app"` is left out for the reason `directory.page.ts` gives.
 */
export default definePage({
  path: "/city-tracker",
  name: "City tracker",
  summary: "What is opening, closing and under construction, from Admin → City tracker.",
  layout: "marketing",
  startsOff: true,
})
