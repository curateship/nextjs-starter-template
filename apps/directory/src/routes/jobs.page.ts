import { definePage } from "@/lib/pages/page-descriptor"

/**
 * The Jobs page's one declaration. A job's own page at /jobs/<address>
 * follows this page's on/off switch rather than having one of its own, the
 * same way an event follows the Events page's. No menu link is added by
 * itself, the rule Deals and Events follow.
 *
 * `source: "app"` is left out for the reason `directory.page.ts` gives.
 */
export default definePage({
  path: "/jobs",
  name: "Jobs",
  summary: "This site's open jobs, from Admin → Jobs.",
  layout: "marketing",
})
