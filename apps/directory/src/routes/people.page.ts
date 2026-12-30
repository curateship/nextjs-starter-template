import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The People page's one declaration (task people/01, Part 8). A person's page
 * at /people/<address> and a role's at /people/role/<address> follow this
 * page's on/off switch rather than having their own. No menu link is added by
 * itself, the rule Deals, Events, Jobs and Real estate follow.
 *
 * `startsOff`: a site has no People page until its admin switches it on in
 * Admin → Pages, as Tyler chose for Real estate.
 *
 * `source: "app"` is left out for the reason `directory.page.ts` gives.
 */
export default definePage({
  path: "/people",
  name: "People",
  summary: "This site's people, from Admin → People.",
  layout: "marketing",
  startsOff: true,
})
