import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The Awards page's one declaration: the site's readers' choice votes, from
 * Admin → Listings → Votes. A vote's own page at /awards/<address> follows
 * this page's on/off switch rather than having one of its own, the way a
 * guide follows the Guides page's. No menu link is added by itself, the same
 * rule Deals and Events follow.
 *
 * `source: "app"` is left out for the reason `directory.page.ts` gives.
 */
export default definePage({
  path: "/awards",
  name: "Awards",
  summary: "This site's readers' choice votes and their winners, from Admin → Listings → Votes.",
  layout: "marketing",
})
