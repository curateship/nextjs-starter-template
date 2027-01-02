import { redirect } from "@tanstack/react-router"
import {
  HouseIcon,
  CalendarDaysIcon,
  ConstructionIcon,
  HashIcon,
  IdCardIcon,
  LandmarkIcon,
  MailIcon,
  NewspaperIcon,
  ShapesIcon,
  SparklesIcon,
  StoreIcon,
  TagIcon,
  TentIcon,
  UsersRoundIcon,
} from "lucide-react"

import {
  defineCatchAllPage,
  definePricingSection,
  type AppOptions,
} from "@/lib/app-options"
import type { DirectoryFrontPageAnswer } from "@/lib/directory/front-page"
import {
  CMS_FRONT_PAGE_ROW_HINTS,
  CMS_FRONT_PAGE_ROW_KEYS,
  CMS_FRONT_PAGE_ROW_LABELS,
} from "@/lib/directory/front-page-kinds"
import { DIRECTORY_AUTOMATION_NODES } from "@/lib/directory/automation-nodes"
import { draftEventsNode } from "@/lib/events/draft-events-step"
import { accountLinks } from "@/lib/my-dashboard/entries"
import { newsletterBlockLabel, newsletterBlockName } from "@/lib/newsletters/block-kinds"
import { NEWSLETTER_BLOCKS } from "@/lib/newsletters/block-types"
import { writeNewsletterNode } from "@/lib/newsletters/write-newsletter-step"
import type { PricingMemberDeals } from "@/lib/promotions/deal-content"

/**
 * The deployment's own address, and nothing else.
 *
 * **The platform's root is the admin's front door.** It used to draw the
 * shell's marketing page, which is the right answer for an app that sells
 * itself and the wrong one here: every site CMS serves has its own address, so
 * nobody reaches the platform's root except the person who runs it. Tyler's
 * call on 25 Sep 2026. It forwards rather than drawing a form of its own,
 * because `/login` already knows how to carry a `?redirect=` and how to send a
 * signed-in reader onward.
 *
 * `/home` rather than `/admin` on purpose: it is the signpost that reads the
 * Admin home route setting, so changing that setting still decides where this
 * lands. It also sends a member to the member home rather than to an admin page
 * they cannot open.
 *
 * **A site's own address answers "not mine"**, and the shell's front page draws
 * that site's rows. Those rows were a builder of CMS's own until 27 Sep 2026,
 * when they moved onto the shell's — one builder, one place, and a site with
 * none draws its header and its footer with nothing between them.
 *
 * `load` is a parameter only so the tests can drive it. The dynamic import is
 * the rule for this file, written at the top of `appOptions` below: reaching an
 * endpoint module while this one is still being read catches the server's
 * guards half-built.
 */
export async function loadDirectoryFrontPageOverride(
  path: string,
  load: () => Promise<DirectoryFrontPageAnswer> = async () => {
    const { loadDirectoryFrontPage } =
      await import("@/lib/api/directory/public")
    return loadDirectoryFrontPage()
  }
) {
  if (path !== "/") return null

  const answer = await load()
  if (answer.host === "site") return null

  // Replace, never push. This address only forwards now, so leaving it in the
  // history turns Back into a bounce straight back out of it.
  throw redirect({ to: answer.signedIn ? "/home" : "/login", replace: true })
}

/**
 * The app's answer for `/`. It claims the address only to forward the
 * deployment's own root; a site's root is answered with "not mine", so the
 * shell's front page draws the site's own rows.
 */
const directoryFrontPage = defineCatchAllPage<never>({
  loader: ({ path }) => loadDirectoryFrontPageOverride(path),
  Component: () => null,
})

/** Which panel edits each of this app's row kinds, and which component draws it. */
const ROW_PANELS = {
  listings: "ListingsRowPanel",
  categories: "CategoriesRowPanel",
  events: "EventsRowPanel",
  deals: "DealsRowPanel",
  posts: "PostsRowPanel",
  properties: "PropertiesRowPanel",
  festivals: "FestivalsRowPanel",
  people: "PeopleRowPanel",
  spotlight: "SpotlightRowPanel",
  roles: "RolesRowPanel",
  tracker: "TrackerRowPanel",
  "tracker-kinds": "TrackerKindsRowPanel",
  "tracker-numbers": "TrackerNumbersRowPanel",
  newsletter: "NewsletterRowPanel",
} as const

/** The picture on each kind's card in the shell's Add row window. */
const ROW_ICONS = {
  listings: StoreIcon,
  categories: ShapesIcon,
  events: CalendarDaysIcon,
  deals: TagIcon,
  posts: NewspaperIcon,
  properties: HouseIcon,
  festivals: TentIcon,
  people: UsersRoundIcon,
  spotlight: SparklesIcon,
  roles: IdCardIcon,
  tracker: ConstructionIcon,
  "tracker-kinds": LandmarkIcon,
  "tracker-numbers": HashIcon,
  newsletter: MailIcon,
} as const

const ROW_CONTENT = {
  listings: "ListingsRowContent",
  categories: "CategoriesRowContent",
  events: "EventsRowContent",
  deals: "DealsRowContent",
  posts: "PostsRowContent",
  properties: "PropertiesRowContent",
  festivals: "FestivalsRowContent",
  people: "PeopleRowContent",
  spotlight: "SpotlightRowContent",
  roles: "RolesRowContent",
  tracker: "TrackerRowContent",
  "tracker-kinds": "TrackerKindsRowContent",
  "tracker-numbers": "TrackerNumbersRowContent",
  newsletter: "NewsletterRowContent",
} as const

/**
 * What this app changes about the shell.
 *
 * Open `src/lib/app-options.ts` for the full list of what can go in here and
 * what each one does. Anything not offered there is a compile error, on
 * purpose: the shell always knows every way an app can deviate from it.
 *
 * The type is written as an annotation rather than `satisfies` so that an empty
 * object still reads as the full shape. Both catch a misspelled option.
 *
 * **Nothing here may import `@/lib/api/*`, or anything that does.** This file is
 * pulled into the automation node registry, which the server's own modules
 * import while they are still starting up — so an endpoint module reached from
 * here builds its server functions in the middle of that, finds the guards
 * half-made, and the app falls over before it serves anything. Reach for an
 * endpoint **inside a loader**, where it is fetched at request time.
 */
export const appOptions: AppOptions = {
  pages: {
    catchAll: directoryFrontPage,
    /**
     * The kinds of row this app adds to the shell's front page builder: its
     * listings, its category cards, its events, its deals, its posts, its
     * properties, its festivals, its people, one of them large, its roles, and
     * City tracker's places, kinds and numbers.
     *
     * Each one is a label, a line saying what it shows, the panel that edits
     * its own fields and the component that draws it. What fills one is the
     * other half and it is server-side, under the same key in
     * `server-options.ts`, because a row of this app's records is a database
     * read that also decides whether the row is drawn at all.
     *
     * Both pointers are dynamic on purpose. An app's screens are not in the
     * bundle of a page that has no such row, and this file may not reach an
     * endpoint module while it is still being read.
     */
    frontPageRowKinds: CMS_FRONT_PAGE_ROW_KEYS.map((key) => ({
      key,
      label: CMS_FRONT_PAGE_ROW_LABELS[key],
      hint: CMS_FRONT_PAGE_ROW_HINTS[key],
      icon: ROW_ICONS[key],
      panel: () =>
        import("@/components/directory/front-page-row-panels").then(
          (module) => ({ default: module[ROW_PANELS[key]] })
        ),
      component: () =>
        import("@/components/directory/public/front-page-row-content").then(
          (module) => ({ default: module[ROW_CONTENT[key]] })
        ),
    })),
    /** The newsletter's sign-up box, while its switch is on, in the left ⋮ of Newsletters or of its own dashboard. */
    footerSection: () => import("@/components/newsletter/page-sign-up-box"),
    /**
     * Under the plans on the Pricing page: the site's members-only deals
     * running now (directory task 50, Part 3). Null, and nothing drawn,
     * while the site sells no paid plan or has none on.
     */
    pricingSection: definePricingSection<PricingMemberDeals>({
      loader: async () => {
        const { loadPricingMemberDeals } =
          await import("@/lib/api/promotions/public")
        return loadPricingMemberDeals()
      },
      component: () =>
        import("@/components/promotions/public/pricing-member-deals").then(
          (module) => ({ default: module.PricingMemberDeals })
        ),
    }),
  },
  automations: {
    // What it does is `server/events/ai-drafts.ts`, registered under the same
    // kind in `server-options.ts`.
    // The directory's four triggers and its email step are
    // `lib/directory/automation-nodes.ts`; what they do is
    // `server/directory/automation-events.ts`.
    // Write newsletter draft is `server/newsletters/write-newsletter-step.ts`.
    nodes: [draftEventsNode, writeNewsletterNode, ...DIRECTORY_AUTOMATION_NODES],
  },
  email: {
    /**
     * The blocks of a newsletter (task newsletters/01, Part 12): a place block
     * for each content type, the Intro, the numbers and Send us something. Only
     * the Newsletters dashboard offers them in its "/" list. Their email HTML is
     * `server/newsletters/email-blocks.ts`, under the same keys in
     * `server-options.ts`.
     */
    blockKinds: NEWSLETTER_BLOCKS.map((kind) => ({
      key: kind,
      label: newsletterBlockLabel(kind),
      nameOf: (content) => newsletterBlockName(kind, content),
      panel: () => import("@/components/newsletters/block-settings").then((module) => ({ default: module.newsletterBlockSettings(kind) })),
      component: () => import("@/components/newsletters/block-drawing").then((module) => ({ default: module.newsletterBlockDrawing(kind) })),
    })),
  },
  settings: {
    // This app's settings are in the left ⋮ of the dashboard each is about
    // (Tyler, 1 Jan 2027: "Move settings in settings page into appropriate 3
    // dot dropdown settings"). These are the three pages they were on.
    moved: {
      directory: { to: "/admin/listings", search: { setting: "settings" } },
      "listing-badges": { to: "/admin/listings", search: { setting: "badges" } },
      newsletters: { to: "/admin/newsletters", search: { setting: "settings" } },
    },
  },
  workspaces: {
    /**
     * **CMS is the app with several sites**, and the shell now assumes one
     * unless told otherwise, so this has to be said out loud. Admins have and
     * switch sites; members have none and reach none.
     */
    whoMayHave: "admins",
    siteBranding: true,
    /**
     * This app builds websites, so its containers are sites. The shell says
     * "workspace" because that is what one is where a container is one
     * person's desk; here every container is a public website with its own
     * domain, and showing an admin both words for one thing is worse than
     * either word alone.
     *
     * Wording only. Addresses, tables and every name in the code stay
     * `workspace`, so a shell update still has something to merge into.
     */
    word: { one: "site", many: "sites" },
  },
  /**
   * The public top bar for somebody signed in (task directory/52, Stage 2): the
   * bell, and links to the two front dashboards in place of Dashboard.
   */
  publicHeader: {
    bell: { feedbackHref: (id) => `/my?feedback=${encodeURIComponent(id)}` },
    accountLinks: async () => {
      const { loadAccountMenu } = await import("@/lib/api/my-dashboard/my-dashboard")
      return accountLinks(await loadAccountMenu())
    },
  },
  notifications: {
    /** Where one of this app's notices goes. Its words are the shell's own row, so they need no asking. */
    detailsFor: async (notices) => {
      const ids = notices.filter((notice) => notice.type === "app_activity").map((notice) => notice.id)
      if (!ids.length) return {}
      const { loadNoticeLinks } = await import("@/lib/api/my-dashboard/my-dashboard")
      const links = await loadNoticeLinks(ids)
      return Object.fromEntries(Object.entries(links).map(([id, href]) => [id, { href }]))
    },
  },
}
