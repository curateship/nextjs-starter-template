import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The public Suggest a person form (task people/01, Part 52).
 *
 * A page of its own, so a site can publish its people without taking
 * suggestions. The People page's "Suggest a person" button shows only while
 * this page, the People page and the switch in Settings → Directory → People
 * are all on, and the form's endpoint checks the same three.
 *
 * `source: "app"` is left out for the reason `add-listing.page.ts` gives.
 */
export default definePage({
  path: "/add-person",
  name: "Suggest a person",
  summary:
    "The public form for suggesting a person, or sending in your own details. Everything sent waits in Admin for a yes or a no.",
  layout: "marketing",
})
