import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The Festivals page's one declaration (task events/38). A festival's own page
 * at /festivals/<address> follows this page's on/off switch, the same way a
 * guide follows the Guides page's. Both follow the Events page's as well,
 * because every line on a festival leads to an event.
 *
 * Declaring it here is also what stops an admin writing a page at /festivals:
 * the written-page check refuses any address a declared page already answers
 * on.
 *
 * `source: "app"` is left out for the reason `directory.page.ts` gives.
 */
export default definePage({
  path: "/festivals",
  name: "Festivals",
  summary: "This site's published festivals, from Admin → Events → Festivals.",
  layout: "marketing",
})
