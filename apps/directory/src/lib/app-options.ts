import type { ComponentType, ReactNode } from "react"

import { appOptions } from "@/app/options"
import type {
  AutomationNodeDescriptor,
  AutomationNodeIcon,
  AutomationPaletteGroup,
} from "@/lib/automations/node-descriptor"
import type {
  AutomationCanvasPanel,
  AutomationCanvasStatus,
} from "@/lib/automations/canvas-panel"
import {
  normalizePublicTheme,
  type PublicTheme,
} from "@/lib/public-theme"
import {
  APP_EMAIL_BLOCK_KEY_PATTERN,
  type AppEmailBlockContent,
} from "@/lib/broadcasts/blocks"
import type { AppFrontPageRowSettings } from "@/lib/pages/front-page"
import type { AppSettingsTab } from "@/lib/settings-tab"
import {
  checkAdminAdditions,
  type AdminAddition,
} from "@/lib/admin-dashboard/admin-additions"
import type { ShellSection, ShellTopRightAppAction } from "@/lib/custom-shell"
import {
  isShellRole,
  ROLE_ID_PATTERN,
  type RoleFeature,
} from "@/lib/role-id"
import { roleMay } from "@/lib/roles"

/**
 * Everything an app built from this shell is allowed to change about it.
 *
 * Apps are made by copying this whole folder, and shell improvements reach them
 * later by merging. A merge only has something to argue about when both sides
 * edited the same file — so an app must never edit a shell file, not even by a
 * line. This type is the way out: the shell owns the list of what can change,
 * and the app writes its answers in `src/app/options.ts`, a file the shell
 * creates once and never touches again. Neither side is ever in the other's
 * file, so the merge has nothing to reconcile.
 *
 * Which makes this type the complete list of ways an app can deviate. Nothing
 * reaches into the shell from outside, and anything not offered here is a
 * compile error rather than a quiet fork. Adding an option is a change made
 * *here*, in custom-shell, with its default equal to today's behaviour; only
 * then can an app use it.
 *
 * Not everything belongs here. A value an admin changes while the app runs is
 * `ShellConfig`; an app option may only supply its starting value when the
 * shell offers that choice explicitly. A value that differs between staging
 * and production of one app is an environment variable. An app option is
 * decided once by whoever builds the app, is the same on every install of it,
 * and changing it means a deploy.
 */
export type AppOptions = {
  /**
   * The public look a fresh install starts with before an admin saves changes.
   * An app names only the fields it wants to change. Saved app-wide values
   * override matching fields, and omitted fields keep the shell's built-in look.
   */
  publicTheme?: Partial<PublicTheme>
  header?: HeaderOptions
  publicHeader?: PublicHeaderOptions
  landing?: LandingOptions
  pages?: PagesOptions
  automations?: AutomationOptions
  email?: EmailOptions
  workspaces?: WorkspaceOptions
  settings?: SettingsOptions
  notifications?: NotificationOptions
  signIn?: SignInOptions
  homeScreen?: HomeScreenOptions
  media?: MediaOptions
  admin?: AdminOptions
  crm?: CrmOptions
  /**
   * The app's own kinds of account, beside the shell's admin and member.
   *
   * Everyone signs in on the one `/login`. What an app role sees is only what
   * its `features` list gives it, and an app role starts with none: no billing,
   * plan or Upgrade, no AI usage, no Feedback, no workspaces, and
   * an Account window holding a name, a photo and a password. The server
   * refuses the same things, not just the screen. Unset means the app has no
   * roles of its own, so every account is an admin or a member, as before.
   */
  roles?: readonly AppRole[]
}

/**
 * One kind of account an app adds, such as Project's `employee` or CMS's
 * `venue_owner`.
 *
 * Nobody signs themselves up into one. The app's own invite makes the account
 * through `inviteAccount` (`src/server/people/invite.ts`), and the site admin
 * can move an existing account onto it from Admin → Users.
 */
export type AppRole = {
  /**
   * Stored in `users.role`. Lower-case letters, numbers and underscores,
   * starting with a letter, at most 50 characters. `admin` and `member` are
   * the shell's own and are refused.
   */
  id: string
  /** What the shell calls it on screen, such as "Employee". */
  label: string
  /** Where this role lands after sign-in, such as "/dashboard". Never /admin. */
  landing: `/${string}`
  /** What of the shell this role gets. Unset or empty gets none of it. */
  features?: readonly RoleFeature[]
  /**
   * The left menu a fresh install gives this role. Settings → Navigation edits
   * it from there, under the role's own heading, and once saved the saved one
   * wins, an empty one included.
   */
  menu: ShellSection[]
}

/** What the shell hands an app-owned control in the signed-in header. */
export type AppHeaderActionProps = { role: string }

/** What the shell hands app-owned navigation on the header's left side. */
export type AppHeaderLeftContentProps = {
  role: string
  fallback: ReactNode
}

export type AppHeaderLeftContent = {
  /** Unset means admins and members. An app role sees it only when named. */
  roles?: readonly string[]
  component: () => Promise<{
    default: ComponentType<AppHeaderLeftContentProps>
  }>
}

/**
 * One app-owned item in the signed-in header's right side.
 *
 * The item carries the stable id, label and icon the shell needs to put it in
 * the draggable Top right menu settings. Its component stays behind a pointer
 * so an app can read its own APIs without putting that feature in every
 * browser bundle.
 */
export type AppHeaderAction = {
  id: string
  label: string
  icon: ComponentType<{ className?: string }>
  /** Unset means admins and members. An app role sees it only when named. */
  roles?: readonly string[]
  /**
   * Folds into the three-dot button at the end of the header row on a phone,
   * instead of staying in the row. Once anything folds, the settings cog
   * folds in with it, its rows drawn under the app's controls.
   *
   * Unset means it keeps its place in the row at every width, which is what
   * every control did before the dropdown existed. An app marks the controls
   * it can live without at a glance, and leaves the ones somebody opens the
   * page to read where they can be read without a press.
   */
  foldsOnPhone?: boolean
  /**
   * Lets Settings → Top right menu move this control between the row and the
   * three-dot dropdown on a phone. The chip gets a phone button saying where
   * it goes, and the saved choice wins over `foldsOnPhone`, which stays where
   * it starts and where Reset puts it back.
   *
   * Unset means the app decides alone. Leave it off a control that only draws
   * in one place, such as one that is drawn somewhere else on a wide screen.
   */
  phoneChoice?: boolean
  /**
   * A line of its own, under its `label` as a heading, at the top of the
   * phone's three-dot dropdown.
   *
   * The dropdown puts the app's controls on one line that slides sideways,
   * which is right for buttons that are all about the same size. A control
   * that is a list of its own — a row of pinned markets, say — reads as part
   * of the buttons beside it there, so it lays out its own line instead.
   * Unset leaves it in the line with the rest, and the option does nothing at
   * all on a wide screen, where the controls are not folded.
   */
  ownSection?: boolean
  component: () => Promise<{
    default: ComponentType<AppHeaderActionProps>
  }>
}

/**
 * Whether a control leaves the row for the three-dot dropdown on a phone.
 *
 * The app's `foldsOnPhone` decides, unless it gave the control a `phoneChoice`
 * and somebody picked a place for it in the Top right menu.
 */
export function appActionFoldsOnPhone(
  item: ShellTopRightAppAction,
  action: AppHeaderAction
) {
  if (action.phoneChoice && typeof item.foldsOnPhone === "boolean") {
    return item.foldsOnPhone
  }
  return action.foldsOnPhone === true
}

/** What the shell hands one app-owned row inside the quick settings menu. */
export type AppQuickSettingProps = { role: string }

/**
 * One app-owned row in the header's settings menu.
 *
 * The menu itself belongs to the shell: the cog, its place in the Top right
 * menu, the panel and the row spacing are the same on every app. What differs
 * is which switches sit under colour mode, and that is all this describes.
 *
 * The row draws itself, because only the app can read and write its own
 * setting — Trade's "Hide profit and loss" is kept in Trade's own preferences
 * and the shell has no business knowing it exists. `QuickSettingSwitch` is the
 * shared control those rows are built from, so an app supplies the behaviour
 * and still cannot invent its own look.
 *
 * The component sits behind a pointer for the same reason a header action
 * does: an app reads its own APIs from inside it, and that code has no place
 * in the bundle of an app with no such row.
 */
export type AppQuickSetting = {
  id: string
  /** Unset means admins and members. An app role sees it only when named. */
  roles?: readonly string[]
  component: () => Promise<{
    default: ComponentType<AppQuickSettingProps>
  }>
}

type HeaderOptions = {
  /** App-owned left navigation. Render the supplied fallback when empty. */
  leftContent?: AppHeaderLeftContent
  /**
   * The app's own controls in the draggable top-right menu, in the order they
   * are written. Unset leaves the signed-in header and its settings exactly as
   * they were.
   */
  rightActions?: readonly AppHeaderAction[]
  /**
   * The app's own switches inside the header's settings menu, in the order
   * they are written. Unset leaves the menu holding colour mode alone, which
   * is what every app starts with.
   */
  quickSettings?: readonly AppQuickSetting[]
}

/** One of the app's own links in the public header's account menu. */
export type PublicAccountLink = {
  label: string
  /** A page of this app, starting with a slash. */
  href: string
  /** A shell icon name, drawn before the label. */
  icon?: string
}

/** What the app adds to the public header for somebody signed in. */
type PublicHeaderOptions = {
  /**
   * Puts the bell beside the account photo. The tray is the signed-in header's
   * own, so the app only says which page shows one piece of feedback, since a
   * public page has no feedback window. Unset draws no bell.
   */
  bell?: { feedbackHref: (feedbackId: string) => string }
  /**
   * The account menu's links for the person who opened it, above the ones an
   * admin saved. They take the place of the shell's own Dashboard link,
   * because an app that answers here knows where this person's dashboard is.
   *
   * Asked in the browser once somebody is known to be signed in, so a visitor
   * costs nothing. It is wording and never a permission: every page a link
   * opens still checks who is asking. Unset, or a failed answer, keeps
   * Dashboard.
   */
  accountLinks?: () => Promise<readonly PublicAccountLink[]>
}

/**
 * The little the shell says about a notice when it asks the app about it: what
 * it is, and the words it already carries.
 *
 * Deliberately not the whole notice row. That type lives in
 * `src/lib/api/notification.ts`, which reaches into the server's inbox module,
 * which reaches back — and this file is imported by the browser. The fields an
 * app actually needs are written out here instead, the same way
 * `notification-types.ts` keeps the words out of the circle.
 *
 * **The words are here so an app can answer about a notice it saved nothing
 * extra for.** An app that starts saving its notices in pieces has a history of
 * notices with no pieces, and those read the app's own sentences back to
 * recover them. Without this the app would have to fetch words the browser is
 * already holding.
 */
export type NoticeToLink = {
  id: string
  type: string
  /** The notice's heading, as the shell stored it. */
  message: string | null
  /** The sentence under it, as the shell stored it. */
  detail: string | null
}

/**
 * One tab in the notification tray, beside the shell's own Unread and All.
 *
 * An app's notices are all one shell type, so without this they arrive as one
 * undifferentiated pile — in Trade a filled order, a crossed trendline and the
 * engine going down all read as "activity in the app". The app names its own
 * tabs here and puts each notice under one of them through `detailsFor`.
 */
export type AppNoticeCategory = {
  /** Matches the `categoryId` the app gives a notice. */
  id: string
  /** The word on the tab. One word, because five tabs share a popover. */
  label: string
}

/**
 * How an app's own notice is drawn, said by the app that wrote it.
 *
 * Everything here is optional, and a notice the app says nothing about looks
 * exactly as it did before this existed: the shell's own wording, the shell's
 * own circle, and no second line. Fill a field and that field is the app's.
 */
export type AppNoticeDetail = {
  /**
   * Where clicking the notice goes. An address inside this app only — anything
   * else is dropped rather than followed, because these strings come out of a
   * database.
   */
  href?: string
  /** Which of the app's own tabs this notice sits under. */
  categoryId?: string
  /**
   * The heading, short enough to live on one line: "Entered $49.91 of CHIP".
   * The shell's own wording is used when this is missing.
   */
  title?: string
  /**
   * The figures under the heading, drawn in a fixed-width font and joined with
   * a middle dot: `["@ 0.04932", "HL1 Grid", "filled"]` becomes
   * "@ 0.04932 · HL1 Grid · filled". Each piece is one fact, so a reader scans
   * down a column of rows and finds the price in the same place every time.
   */
  meta?: readonly string[]
  /** The sentence under the figures, when there is more to say. */
  body?: string
  /** The icon inside the tile on the left. */
  icon?: ComponentType<{ className?: string }>
  /**
   * The tile's colour, as Tailwind classes: `"bg-emerald-500/10 text-emerald-600"`.
   * The app owns this because only the app knows whether its notice is good
   * news. The shell's quiet `bg-secondary` is used when it is missing.
   */
  toneClassName?: string
}

type NotificationOptions = {
  /**
   * Everything the app wants to say about its own notices, asked once per page
   * of notices rather than once per click.
   *
   * The shell knows what its own notices are about — a piece of feedback, a
   * published update, a run waiting for approval — and opens each one, with
   * wording it wrote itself. It cannot know what an app's notices are about.
   * Every Trade notice is one shell type carrying a title and a body, so to the
   * shell they were a pile of identical-looking rows with nowhere to go.
   *
   * Asked while the tray is being read, not when a notice is clicked, so the
   * click itself never waits on a database sitting a second away. The app is
   * handed only the notices now on screen and answers with the ones it
   * recognises. A notice it says nothing about keeps the shell's own behaviour.
   *
   * This runs in the browser, so an app may fetch the plain figures from its
   * own server and add the icon component on the way back.
   */
  /**
   * How one of the app's own notices looks, answered on the spot.
   *
   * **This is what a row is drawn from, and it must not go to a server.** The
   * shell has the notice's own words in its hand already, so an app that can
   * work its heading, figures and tile out of those answers here and every row
   * is right on the first paint. Asking over the network instead meant drawing
   * the plain sentence and redrawing it 378ms later, which read as the old
   * design flashing past — and then a spinner held up to hide it.
   *
   * Return null for a notice the app knows nothing about, and the shell's own
   * look stands.
   */
  describe?: (notice: NoticeToLink) => AppNoticeDetail | null
  /**
   * Anything about its own notices the app can only get from a server, chiefly
   * where each one leads when it is clicked.
   *
   * Asked once per page of notices rather than once per click, so the click
   * itself never waits on a database sitting a second away. What comes back is
   * laid over what `describe` already said, field by field, so a late answer
   * can only add to a drawn row and never blank it.
   */
  detailsFor?: (
    notices: readonly NoticeToLink[]
  ) => Promise<Record<string, AppNoticeDetail>>
  /** The app's own tabs in the tray, in the order they are shown. */
  categories?: readonly AppNoticeCategory[]
}

type SettingsOptions = {
  /**
   * The rows in the app's own Settings card, after the shell's scaffold.
   *
   * For the app's own machinery — the things an admin switches on and off
   * while the app runs, which have nowhere else sensible to live. Trade's
   * trading engine is the first: it runs as its own program, and "is it
   * running, and pause it" is a settings question even though the answer comes
   * off a server rather than out of the config.
   *
   * A tab id the shell already uses is refused out loud, unless it is one of
   * `REPLACEABLE_SETTINGS_TAB_IDS`, where the app's screen takes the shell's
   * place and keeps its position in the card. An id an app used twice is
   * always refused — the second would simply be unreachable, which looks
   * exactly like one that was never written. Each tab points at its panel's
   * file rather than carrying the component; the reason is on the type.
   */
  tabs?: readonly AppSettingsTab[]
  /**
   * Where a Settings page this app used to have lives now, by its old id, so
   * its old address still lands. A dashboard's own settings are in its left ⋮,
   * and `?setting=` opens one row of it (`docs/shell/three-panel-pieces.md`).
   * An id the shell uses, or one that is still a tab, is refused out loud.
   */
  moved?: Readonly<Record<string, { to: string; search?: Record<string, string> }>>
}

/** What an app calls a workspace, singular and plural, in lower case. */
export type WorkspaceWord = { one: string; many: string }

/** Who, if anyone, may have a workspace of their own on this app. */
export type WhoMayHaveWorkspaces = "off" | "admins" | "everyone"

type WorkspaceOptions = {
  /** Allow each public site to override app-wide icons, logos and share images. */
  siteBranding?: boolean
  /**
   * What this app calls a workspace, where somebody can see it.
   *
   * The shell says "workspace" because that is what it is: a container one
   * person works in. An app whose containers are public websites calls them
   * sites, and showing an admin two words for one thing is worse than either
   * word on its own.
   *
   * Only the wording changes. Addresses, tables and every name in the code stay
   * `workspace`, because renaming those would be a fork rather than a setting —
   * and the merge that brings the next shell update has to have something to
   * merge into.
   *
   * Written in lower case; the shell capitalises where a heading needs it.
   */
  word?: WorkspaceWord
  /**
   * Who may have a workspace at all.
   *
   * **This is a decision the app makes in code, not a switch an admin flips.**
   * "This app is one site" is a fact about the app rather than a preference
   * that changes on a Tuesday, and there is nowhere honest to save it as a
   * setting: settings are saved per workspace, so a per-workspace switch
   * governing how many workspaces you may have is circular.
   *
   * - **`"off"`** — the default. One site for the whole deployment, and
   *   everybody signing in is put in it. No switcher is drawn, the
   *   `/workspaces` page refuses, and every create, copy, delete and switch
   *   call is refused for everybody including admins. Hiding the control while
   *   leaving the door open is worse than either, which is why this closes the
   *   door too.
   * - **`"admins"`** — admins have and switch sites; members have none and
   *   reach none. What CMS wants, and it says so.
   * - **`"everyone"`** — an app that genuinely gives each member a workspace of
   *   their own says so deliberately.
   *
   * **`"off"` still means exactly one workspace, never none.** Content is
   * scoped to a workspace throughout the shell — announcements, media,
   * contacts, the site's own styling and sidebar — and a deployment with no
   * workspace at all cannot write any of it. So sign-in still puts a person in
   * the deployment's single site, and creates that site only when none exists
   * yet. It is created owned by nobody, because with one site there is nobody
   * for it to belong to.
   *
   * **The default was `"admins"` until 10 Sep 2026.** Before this option
   * existed every signed-in person was given a workspace on sign-in and every
   * workspace endpoint was open to any member, so the shell's own database
   * collected seven empty rows called "My project" and Trade collected four.
   * Multi-site is the exception, so the exception is the thing an app types.
   */
  whoMayHave?: WhoMayHaveWorkspaces
}

type PagesOptions = {
  /**
   * Lets the app answer an address before the shell's own pages do.
   *
   * `src/routes/$.tsx` is where every address without a route of its own ends
   * up, and today that means one thing: a page an admin wrote. An app whose
   * pages live in a table of its own — a docs tree, a knowledge base, one site
   * out of many — has nowhere to put them without editing that route.
   *
   * So the route asks here first. Returning `null` means "not mine", and the
   * written-page path runs exactly as it did before; anything else is rendered
   * as the app's page. That is deliberately a hook and not a replacement: an
   * app claims the addresses it knows and leaves every other one alone, so
   * admin-written pages keep working underneath it.
   *
   * **`/` is asked too**, with `path` as `"/"`, before the front page renders —
   * an app serving different pages to different domains has to be able to
   * answer the front page as well, and `landing.page` cannot: it is chosen once
   * when the app boots, long before there is a request to look at. Saying "not
   * mine" there leaves the front page exactly as it was.
   *
   * The loader may throw `notFound()` or `redirect()` itself when the app wants
   * to answer an address *and* refuse it — a page that exists but is not for
   * this reader. Falling through to the written pages would say "no such
   * address", which is a different answer.
   *
   * Two things come with going first.
   *
   * **The app owns who may read what it claims.** The written-page path decides
   * that for itself — a page switched off comes back as "missing", a members-only
   * one as a sign-in — and an address the app answers never reaches it. Decide it
   * inside the loader, and answer a page somebody may not see the same way as one
   * that does not exist, or the difference tells them it is there.
   *
   * **An address the app claims hides an admin-written one at the same address.**
   * Claim narrowly — a prefix the app owns, or a lookup that only answers for
   * addresses actually in its own table — so an admin writing `/about` is not
   * quietly overruled by a page nobody remembers claiming.
   */
  catchAll?: CatchAllPage

  /**
   * Extra kinds of row this app adds to the front page builder.
   *
   * The shell's own kinds — text, hero, plans, testimonials, FAQ, questions,
   * logos, screenshots — are always there; these are added to them, and they
   * show up in the row window's "What the row shows" list like any other.
   *
   * Each one brings the two halves a row needs: the panel that edits its own
   * fields, and the component that draws it. What *fills* it is the third half
   * and it is server-side: the reader goes in `src/app/server-options.ts` under
   * the same `key`, because a row of an app's own records is a database read
   * and the browser must not be trusted to say which records.
   *
   * A row of an app kind is stored as one shape — the shell's own row fields,
   * the app's key, and a bag of settings the shell keeps and never reads. So
   * the shell's list of kinds stays closed, and an app can never take a name
   * the shell later wants.
   *
   * Two kinds sharing a key are refused out loud.
   */
  frontPageRowKinds?: readonly AppFrontPageRowKind[]

  /**
   * A part of the app's own on the Pricing page, under the plans.
   *
   * The plans say what each one costs; only the app knows what joining
   * actually gets a member of it, and that is often a list of its own
   * records. Directory puts its members-only deals here, so a visitor who
   * tapped Join to unlock sees what is waiting for them beside the price.
   *
   * The loader runs in the Pricing page's own loader, beside the plans, and
   * answers `null` for "nothing to show this visitor": payments off, nothing
   * to list, or a page they may not see. It reaches the app's endpoints
   * through a dynamic import, for the same reason every loader in this file
   * does. A loader that fails draws nothing rather than taking the plans
   * down with it.
   *
   * The component is a pointer, `() => import(...)`, so the app's screen is
   * only in the bundle of the Pricing page, and only fetched when the loader
   * found something.
   */
  pricingSection?: PricingSection

  /**
   * One thing of the app's own in the public footer, over its last line, on
   * every page that draws the footer. Directory puts its newsletter sign-up box
   * there.
   *
   * A pointer, `() => import(...)`. It reads whatever it needs by itself, after
   * the page has loaded, and draws nothing when it has nothing to show, so no
   * page waits for its footer.
   */
  footerSection?: () => Promise<{ default: ComponentType }>
}

/**
 * The app's part of the Pricing page, the `pages.pricingSection` option above.
 * `definePricingSection` keeps the component's data typed while it is written.
 */
export type PricingSection = {
  loader: () => Promise<unknown | null>
  component: () => Promise<{ default: ComponentType<{ data: unknown }> }>
}

/**
 * Ties the section's loader to its own component, the same as
 * `definePublicPage`. `null` is added here, so the app writes its real type
 * and still answers null freely.
 */
export function definePricingSection<TData>(section: {
  loader: () => Promise<TData | null>
  component: () => Promise<{ default: ComponentType<{ data: TData }> }>
}): PricingSection {
  return section as PricingSection
}

/** What the shell hands an app's editor for one of its own front page rows. */
export type AppFrontPageRowEditorProps = {
  /** This row's saved fields, or an empty object on a new row. */
  settings: AppFrontPageRowSettings
  /** True while the settings window is saving. */
  disabled: boolean
  onChange: (settings: AppFrontPageRowSettings) => void
}

/** What the shell hands an app's component when it draws one of its rows. */
export type AppFrontPageRowProps = {
  heading: string
  intro: string
  /** This row's saved fields. */
  settings: AppFrontPageRowSettings
  /**
   * What the app's server-side reader filled for this row on this request.
   * `null` when the app has no reader for this kind, or the page was drawn
   * without asking for one.
   */
  data: unknown
}

/** One kind of front page row an app adds to the shell's builder. */
export type AppFrontPageRowKind = {
  /** Lower-case letters, numbers and dashes, unique within the app. */
  key: string
  /** What the row window calls it, such as "Listings". */
  label: string
  /** The line under that name, saying what the row shows. */
  hint: string
  /**
   * The picture on this kind's card in the Add row window. Any Lucide icon
   * goes straight through, the same as an automation step's icon and for the
   * same reason: a list of allowed names would live in a shell file, and an
   * app may not edit one. Left out, the card draws the shell's plain block
   * icon.
   */
  icon?: AutomationNodeIcon
  /** The panel that edits this kind's own fields. */
  panel: () => Promise<{
    default: ComponentType<AppFrontPageRowEditorProps>
  }>
  /** What draws the row on the public page. */
  component: () => Promise<{
    default: ComponentType<AppFrontPageRowProps>
  }>
}

type EmailOptions = {
  /**
   * Extra kinds of block this app can put in an email, beside the shell's six.
   *
   * Each one brings the box its cog opens and what the editor draws. What it
   * looks like in an inbox, and the check on what is saved, are the other half
   * and server-side: they go in `src/app/server-options.ts` under the same
   * `key`.
   *
   * **Listing a kind here offers it nowhere.** An editor offers the entries
   * its owner passes to `EmailPage` as `appBlocks`, because only the owner
   * knows which blocks suit that email. The CRM passes none, so a broadcast
   * keeps its six.
   *
   * An app block is stored as one shape, the app's key and a bag of content
   * the shell keeps and never reads. A stored block whose kind the app has
   * stopped offering is kept and left out of the email.
   *
   * Two kinds sharing a key are refused out loud.
   */
  blockKinds?: readonly AppEmailBlockKind[]
}

/**
 * Changes one block. Handed the content as it is at that moment, so an answer
 * that took a while never undoes what was typed while it was on its way.
 */
export type ChangeAppEmailBlock = (
  update: (content: AppEmailBlockContent) => AppEmailBlockContent
) => void

/** What the shell hands the box an app block's cog opens. */
export type AppEmailBlockPanelProps = {
  blockId: string
  content: AppEmailBlockContent
  /** True when the email can no longer be changed, as once it has been sent. */
  disabled: boolean
  onChange: ChangeAppEmailBlock
  /** Takes the block out of the email. */
  onRemove: () => void
}

/** What the shell hands the component that draws an app block in the editor. */
export type AppEmailBlockProps = {
  blockId: string
  content: AppEmailBlockContent
  /** The name the email goes out under. */
  appName: string
  disabled: boolean
  selected: boolean
  onChange: ChangeAppEmailBlock
}

/** One kind of email block an app adds. */
export type AppEmailBlockKind = {
  /** Lower-case letters, numbers and dashes, unique within the app. */
  key: string
  /** What the editor calls it, such as "Events". */
  label: string
  /** A name that depends on how this one is set up, or null for the label. */
  nameOf?: (content: AppEmailBlockContent) => string | null
  /** The whole box its cog opens, heading and all. */
  panel: () => Promise<{ default: ComponentType<AppEmailBlockPanelProps> }>
  /**
   * The block on the email in the editor. It draws the same picture the
   * server's `html` makes, and may add what only the editor shows.
   */
  component: () => Promise<{ default: ComponentType<AppEmailBlockProps> }>
}

type AutomationOptions = {
  /**
   * Extra steps this app adds to the automation palette.
   *
   * The shell's own steps are always there; these are added to them. Each one
   * is an ordinary node descriptor, written in the app's own folder, carrying
   * its own icon and its own settings panel — everything the canvas, the
   * inspector and the compiler need, so none of them has to be told about it
   * separately.
   *
   * What a step *does* is the other half, and it is server-side: the executor
   * goes in `src/app/server-options.ts`, under the same `kind`.
   *
   * A step is only ever added, never replaced. A `kind` or a palette key that
   * the shell already uses is refused out loud rather than quietly winning,
   * because the shell's own flows are built on those names.
   *
   * The settings panel is the one part that goes in a file of its own, and the
   * descriptor points at it — `fields: () => import("./send-sms-panel")`. The
   * reason is on `fields` in `node-descriptor.ts`; the short version is that
   * the engine reads these descriptors, and a panel with a dropdown in it
   * reaches the database. Nothing to remember: that pointer is the only thing
   * the type will accept.
   *
   * A step with a result richer than one sentence uses the matching
   * `runResult: () => import("./send-sms-result")` pointer. Its executor returns
   * a small JSON `output`, and the shell keeps that app-owned view inside the
   * ordinary run row with the status, retries and errors still around it.
   * Large reports stay in an app-owned table; the output carries their id.
   */
  nodes?: readonly AutomationNodeDescriptor[]
  /**
   * Extra headings in the step palette, under the shell's own.
   *
   * An app whose steps are a family of their own — Trade's wallet, coins and
   * ladder — wants them together under a heading that says what they are, not
   * scattered through Actions and Flow. Burying them under Steps means nobody
   * finds them.
   *
   * A heading the shell already uses is refused out loud, and so is a step
   * naming a heading that appears in neither list: a step under a heading
   * nothing declares would simply not be drawn, and a step you cannot find
   * looks exactly like one that was never written.
   */
  paletteGroups?: readonly AutomationPaletteGroup[]
  /**
   * One panel of the app's own on the canvas, under the Run button.
   *
   * For what this app's runs actually produce — a report, a render, a batch —
   * drawn by the app, in the place somebody is already looking when they press
   * Run. The shell's run history stays the same in every app.
   *
   * See the type for why it is a pointer to a file rather than a component.
   */
  canvasPanel?: AutomationCanvasPanel
  /**
   * The app's own controls in the canvas header, on the right beside Run.
   *
   * **This is where every action of the app's own belongs**, and there is no
   * second place. For what a flow IS right now rather than what a run produced,
   * and for anything a person would press about it. Unset means the header is
   * the shell's alone, which is what every app had before this existed.
   *
   * See the type for why it is a pointer to a file rather than a component.
   */
  canvasHeaderStatus?: AutomationCanvasStatus
  /**
   * Whether the shell's Run button appears on the canvas at all.
   *
   * "shown" is the default and is what every app had before this existed. An
   * app sets "hidden" when Run is not an honest word for what its flows do —
   * Trade's are a backtest, or real money being switched on, and it draws both
   * itself in the header beside this button's place.
   *
   * Off, and not replaced in place: a header that is half the shell's buttons
   * and half the app's has two places to look for an action and no line between
   * them. What Run does while it is on stays the shell's business.
   */
  runButton?: "shown" | "hidden"
  /**
   * Which flows offer "Test with one person…". Unset means every flow does, which
   * is what every app did before this existed. Named from when the test picked
   * a member's account; it picks a contact now, and the name stays so no app
   * that sets it breaks.
   *
   * The button runs the flow against one chosen contact, which is the right
   * way to try a welcome sequence and a meaningless thing to offer a flow with
   * nobody in it at all. The shell cannot tell the two apart: it would have to
   * know what an app's own steps are about. Trade's backtest is exactly that —
   * it walks a strategy over price history, and there is nobody to test it
   * with.
   *
   * Deciding from the kinds of step on the canvas rather than per app, because
   * one app has both: Trade's backtest flow has no member, and its ordinary
   * flows still do.
   */
  memberTest?: {
    appliesTo: (nodeKinds: readonly string[]) => boolean
  }
}

/**
 * How the app opens once someone adds it to a phone's home screen. Every app
 * can be added, with the name and logo set in Settings; these only say where
 * it opens and what the home screen calls it (`src/lib/home-screen.ts`).
 */
type HomeScreenOptions = {
  /**
   * The page the home-screen icon opens, such as "/dashboard". Unset opens
   * the front page. A signed-out visitor is sent to sign in from there as
   * usual, then lands on it.
   */
  startPath?: `/${string}`
  /**
   * The name under the icon, when the app's name is too long for it. Phones
   * cut it after about 12 characters. Unset uses the app's name.
   */
  shortName?: string
  /**
   * Puts the app in a phone's share menu once it is on the home screen, so a
   * link shared from another app opens this page with it. The phone opens
   * `path` with `?url=`, `?text=` and `?title=`, whichever the sharing app
   * filled in. Unset leaves the app out of the share menu. Only Android's
   * Chrome offers this; an iPhone never lists a web app there.
   */
  shareTarget?: { path: `/${string}` }
}

/**
 * The app's own blocks and widgets on the Admin dashboard
 * (`src/lib/admin-dashboard/admin-additions.ts` says what each entry holds,
 * and `docs/shell/admin-blocks-and-widgets.md` how to write one). Unset adds
 * none, so the dashboard is the shell's alone.
 */
type AdminOptions = {
  /** "/" blocks on the Admin page, after the shell's. */
  blocks?: readonly AdminAddition[]
  /** Overview widgets, offered after the shell's nine. */
  widgets?: readonly AdminAddition[]
}

/**
 * The app's own widgets on the CRM dashboard's Overview, written as Admin's
 * are (`admin-additions.ts`). The shell has none of its own there yet, so
 * unset leaves the CRM's Overview with nothing to pick.
 */
type CrmOptions = {
  widgets?: readonly AdminAddition[]
}

type MediaOptions = {
  /**
   * The biggest video one upload may be, in bytes. Unset is 5GB. `"bucket"`
   * lifts it to the most the R2 bucket holds in one file, just under 5TB,
   * which is Video's answer. `videoMaxBytes()` in
   * `src/lib/media/media-upload.ts` reads it for the browser and the server.
   */
  videoMaxBytes?: number | "bucket"
}

type SignInOptions = {
  /**
   * The frame drawn around the shell's signed-out pages, in place of the
   * public site's header and footer: sign in, register, forgot and reset
   * password, verify email, the sign-in link, change email and its undo,
   * reporting an unwanted sign-in, and maintenance.
   *
   * The form stays the shell's: its fields, Google, passkeys, the checks and
   * every redirect are unchanged. Only what surrounds the card is the app's,
   * for an app whose product has a look of its own that a visitor should not
   * see break at the sign-in page. The frame is handed the card as children
   * and decides where it sits.
   *
   * Loaded on demand, because a frame draws the app's own chrome and that
   * reaches server functions; imported from here it would be built while the
   * options module is still loading. Unset keeps the public site's frame.
   */
  frame?: () => Promise<{
    default: ComponentType<{ children: ReactNode }>
  }>
}

type LandingOptions = {
  /**
   * Replaces `/` outright.
   *
   * The whole page, not just the component: the shell's own front page fetches
   * the public plans in its loader, and an app that sells nothing should never
   * make that call at all, let alone throw the answer away.
   */
  page?: PublicPage
}

/** The `<head>` bits a page contributes — the same shape TanStack's `head` wants. */
type PageHead = { meta?: Array<Record<string, string>> }

/**
 * A whole public page: how it loads, what it puts in `<head>`, and what it
 * draws. Kept together because a route needs all three to come from the same
 * place — a replacement that only swapped the component would still be running
 * the shell's loader behind it.
 *
 * `head` is handed what the loader returned, so a title can be part of the
 * page rather than a second fetch. It is an argument the function may simply
 * not take: a head that ignores its data is written `() => ({ ... })` and is
 * still a valid one, which is why every head that existed before this argument
 * did keeps working untouched.
 */
export type PublicPage = {
  head?: (context: { loaderData: unknown }) => PageHead
  loader?: () => Promise<unknown>
  Component: ComponentType<{ data: unknown }>
}

/**
 * A page the app answers arbitrary addresses with — the `pages.catchAll`
 * option above.
 *
 * Unlike `PublicPage` the loader is compulsory and takes the address being
 * asked for, because the whole job here is deciding whether this address is
 * the app's at all. `null` is that answer, and it is the only way to give it.
 */
export type CatchAllPage = {
  loader: (context: { path: string }) => Promise<unknown | null>
  head?: (context: { data: unknown }) => PageHead
  Component: ComponentType<{ data: unknown }>
}

/**
 * Ties a page's loader to its own component so each page keeps its real types
 * while it is being written.
 *
 * The cast is the one place those types are dropped, and it is deliberate: the
 * route file has to render whichever page is in use, so it needs a single shape
 * to render. A page's own `Component` still sees exactly what its own `loader`
 * returns.
 */
export function definePublicPage<TData = undefined>(page: {
  head?: (context: { loaderData: TData }) => PageHead
  loader?: () => Promise<TData>
  Component: ComponentType<{ data: TData }>
}): PublicPage {
  return page as PublicPage
}

/**
 * The same idea as `definePublicPage`, for the catch-all page, and for the same
 * reason: the route renders whichever page is in use and needs one shape, while
 * the app's own component keeps the type its own loader returns.
 *
 * `TData` is what the app answers *with*; the `null` that means "not mine" is
 * added here, so the app writes its real type and still returns null freely.
 */
export function defineCatchAllPage<TData>(page: {
  loader: (context: { path: string }) => Promise<TData | null>
  head?: (context: { data: TData }) => PageHead
  Component: ComponentType<{ data: TData }>
}): CatchAllPage {
  return page as CatchAllPage
}

/*
 * The readers below are the only place an option's default is written, which is
 * what keeps app options from becoming a fourth place `ShellConfig` gets
 * defaulted. Call sites read through these; they never reach into `appOptions`
 * and write their own `?? something`.
 *
 * Two rules keep them safe, and both exist because an app's options file will
 * import an app component, which imports shell components, which can import
 * this file — a genuine circle:
 *
 *   1. Every reader is a `function`, never a `const`. Function declarations are
 *      hoisted, so a module caught mid-circle still gets a working one; a const
 *      read during boot throws.
 *   2. Shell code calls these inside a component or a loader, never at the top
 *      level of a module. Route files are the exception — nothing imports them
 *      back, so the circle cannot reach them.
 */

/** The app's frame for the signed-out pages, or null to keep the public one. */
export function signInFrameLoader(
  options: AppOptions = appOptions
): SignInOptions["frame"] | null {
  return options.signIn?.frame ?? null
}

/**
 * The app's replacement front page, or null to keep the shell's.
 *
 * Deliberately not "the landing page with a default" — a default here would
 * pull every page module into this file and rebuild the very circle the rules
 * above are about. Page defaults live at the route, as one `??`.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour. Written this way so that check keeps
 * working inside an app that has set the option — a test reading that app's own
 * answers could only ever assert what the app already says.
 */
export function landingPageOverride(
  options: AppOptions = appOptions
): PublicPage | null {
  return options.landing?.page ?? null
}

/** The app's starting public look, or the shell's when the app says nothing. */
export function appPublicTheme(options: AppOptions = appOptions): PublicTheme {
  return normalizePublicTheme(options.publicTheme)
}

/**
 * Whether a header item with this `roles` list is for this role. Unset means
 * admins and members, as it always has. An app role sees an item only when
 * the app names it, so a new role never inherits a control by accident.
 */
function roleListed(roles: readonly string[] | undefined, role: string) {
  return roles ? roles.includes(role) : isShellRole(role)
}

/** Left navigation for this role, or null to keep the shell's usual links. */
export function appHeaderLeftContentForRole(
  role: string,
  options: AppOptions = appOptions
): AppHeaderLeftContent | null {
  const action = options.header?.leftContent
  if (!action || !roleListed(action.roles, role)) return null
  return action
}

/** The bell in the public header, or null for a header without one. */
export function appPublicBell(options: AppOptions = appOptions) {
  return options.publicHeader?.bell ?? null
}

/** The app's account menu links for whoever is signed in, or null to keep Dashboard. */
export async function appPublicAccountLinks(
  options: AppOptions = appOptions
): Promise<readonly PublicAccountLink[] | null> {
  const links = await options.publicHeader?.accountLinks?.()
  return links?.length ? links : null
}

/**
 * The kinds of front page row this app adds, in the order it wrote them.
 *
 * Two kinds sharing a key would draw one of them twice under one name and both
 * answer to the same saved rows, so that is said out loud on the first read
 * rather than shipped as a builder that misbehaves. A key that is not a plain
 * lower-case name is refused for the same reason: it is stored in a settings
 * row and read back by pattern.
 */
export function appFrontPageRowKinds(
  options: AppOptions = appOptions
): readonly AppFrontPageRowKind[] {
  const kinds = options.pages?.frontPageRowKinds ?? []

  const seen = new Set<string>()
  for (const kind of kinds) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(kind.key)) {
      throw new Error(
        `"${kind.key}" is not a front page row key. Use lower-case letters, numbers and dashes.`
      )
    }
    if (seen.has(kind.key)) {
      throw new Error(
        `Two front page row kinds both call themselves "${kind.key}". Each one needs its own key.`
      )
    }
    seen.add(kind.key)
  }

  return kinds
}

/** One of the app's row kinds by its key, or null when the app has no such kind. */
export function appFrontPageRowKind(
  key: string,
  options: AppOptions = appOptions
): AppFrontPageRowKind | null {
  return appFrontPageRowKinds(options).find((kind) => kind.key === key) ?? null
}

/**
 * The kinds of email block this app adds, in the order it wrote them. A bad
 * key or one used twice is said out loud, for the same reasons as a front page
 * row's above.
 */
export function appEmailBlockKinds(
  options: AppOptions = appOptions
): readonly AppEmailBlockKind[] {
  const kinds = options.email?.blockKinds ?? []

  const seen = new Set<string>()
  for (const kind of kinds) {
    if (!APP_EMAIL_BLOCK_KEY_PATTERN.test(kind.key)) {
      throw new Error(
        `"${kind.key}" is not an email block key. Use lower-case letters, numbers and dashes.`
      )
    }
    if (seen.has(kind.key)) {
      throw new Error(
        `Two email block kinds both call themselves "${kind.key}". Each one needs its own key.`
      )
    }
    seen.add(kind.key)
  }

  return kinds
}

/** One of the app's email block kinds by its key, or null when it has no such kind. */
export function appEmailBlockKind(
  key: string,
  options: AppOptions = appOptions
): AppEmailBlockKind | null {
  return appEmailBlockKinds(options).find((kind) => kind.key === key) ?? null
}

/**
 * The app's controls on the signed-in header, in the order the app wrote them.
 *
 * Two controls sharing an id would draw one of them twice under one key and
 * would both answer to the same saved row in the Top right menu, so that is
 * said out loud on the first read rather than shipped as a header that
 * misbehaves. The quick settings rows below are checked the same way.
 */
export function appHeaderRightActions(
  options: AppOptions = appOptions
): readonly AppHeaderAction[] {
  const actions = options.header?.rightActions ?? []

  const seen = new Set<string>()
  for (const action of actions) {
    if (seen.has(action.id)) {
      throw new Error(
        `Two header controls both call themselves "${action.id}". Each one needs its own id.`
      )
    }
    seen.add(action.id)
  }

  return actions
}

/** The app-owned header items for this role, in the app's order. */
export function appHeaderRightActionsForRole(
  role: string,
  options: AppOptions = appOptions
): readonly AppHeaderAction[] {
  return appHeaderRightActions(options).filter((action) =>
    roleListed(action.roles, role)
  )
}

/**
 * The app's rows for the header's settings menu, in the order the app wrote
 * them and filtered to who is looking.
 *
 * Two rows sharing an id would draw one of them twice under one key, so that
 * is said out loud on the first read rather than shipped as a menu that
 * misbehaves. The role filter is the header action's: a row about somebody's
 * own screen is for everybody, a row about how the app runs is usually an
 * admin's, and the app says which by naming roles.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means a menu of colour mode alone.
 */
export function appQuickSettingsForRole(
  role: string,
  options: AppOptions = appOptions
): readonly AppQuickSetting[] {
  const rows = options.header?.quickSettings ?? []

  const seen = new Set<string>()
  for (const row of rows) {
    if (seen.has(row.id)) {
      throw new Error(
        `Two quick settings both call themselves "${row.id}". Each one needs its own id.`
      )
    }
    seen.add(row.id)
  }

  return rows.filter((row) => roleListed(row.roles, role))
}

/**
 * The app's page for addresses nothing else claims, or null to leave the
 * catch-all exactly as the shell wrote it.
 *
 * Null rather than a default page, for the same reason as the front page above:
 * a default here would pull a page module into this file and rebuild the import
 * circle the rules above exist to avoid.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function catchAllOverride(
  options: AppOptions = appOptions
): CatchAllPage | null {
  return options.pages?.catchAll ?? null
}

/** The app's own part of the public footer, or null for the shell's footer alone. */
export function appFooterSection(options: AppOptions = appOptions) {
  return options.pages?.footerSection ?? null
}

/** The app's part of the Pricing page, or null for the plans alone. */
export function appPricingSection(
  options: AppOptions = appOptions
): PricingSection | null {
  return options.pages?.pricingSection ?? null
}

/**
 * The steps this app adds to the automation palette, or none.
 *
 * Read by `node-registry.ts`, which adds them to the shell's own list the first
 * time anything asks for it — never while modules are still loading, because
 * an app's node imports app components which import shell components which
 * import this file.
 */
export function appAutomationNodes(
  options: AppOptions = appOptions
): readonly AutomationNodeDescriptor[] {
  return options.automations?.nodes ?? []
}

/**
 * The app's own palette headings, or none.
 *
 * Handed back as they are: whether a heading clashes with one of the shell's is
 * decided in `node-registry.ts`, where the shell's own list lives, so there is
 * one place that knows every heading rather than two that half do.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function appPaletteGroups(
  options: AppOptions = appOptions
): readonly AutomationPaletteGroup[] {
  return options.automations?.paletteGroups ?? []
}

/**
 * The app's own canvas panel, or none.
 *
 * Nothing is drawn when an app has not asked for one, which is every app by
 * default.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function appCanvasPanel(
  options: AppOptions = appOptions
): AutomationCanvasPanel | null {
  return options.automations?.canvasPanel ?? null
}

/**
 * The app's status chip for the canvas header, or null when it has none.
 *
 * Null is the default and means the header is exactly what it has always been.
 */
export function appCanvasHeaderStatus(
  options: AppOptions = appOptions
): AutomationCanvasStatus | null {
  return options.automations?.canvasHeaderStatus ?? null
}

/**
 * Whether the shell's Run button is drawn on the canvas.
 *
 * True unless the app says otherwise, so an app that has never heard of this
 * option behaves exactly as it did before.
 */
export function appShowsRunButton(options: AppOptions = appOptions): boolean {
  return (options.automations?.runButton ?? "shown") === "shown"
}

/**
 * Whether this flow offers "Test with one person…".
 *
 * True unless the app says otherwise, so an app that has never heard of this
 * option behaves exactly as it did before.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function appOffersMemberTest(
  nodeKinds: readonly string[],
  options: AppOptions = appOptions
): boolean {
  return options.automations?.memberTest?.appliesTo(nodeKinds) ?? true
}

/**
 * The shell ids an app is allowed to claim for itself.
 *
 * These are exactly the rows in the App settings card, and they are all about
 * somebody other than the admin: the members who sign in, and the visitors who
 * do not. The shell can scaffold both and cannot be right about either for
 * every app. Pomodoro draws its own member sidebar from its own list, so the
 * shell's member Navigation screen there edits settings no page of its reads.
 * CMS gives each site its own domain, which is a different question about
 * public navigation than a one-site app has.
 *
 * A tab with one of these ids replaces the shell's screen in that same place
 * rather than being refused, and keeps the row's position.
 *
 * **Claiming a row does not move the data.** `ShellConfig` still holds
 * `publicTheme`, `publicNavigation`, `memberSections` and the rest, and the
 * shell's `PublicPageFrame` and sidebar are still what draw from them. A
 * replacement screen has to write those same fields; one that writes somewhere
 * of its own is a settings screen that changes nothing.
 *
 * Nothing on Platform settings is claimable. An app with a different idea of
 * what General settings or Payments should be is not an app on this shell.
 */
export const REPLACEABLE_SETTINGS_TAB_IDS: readonly string[] = [
  "member-navigation",
  "public-navigation",
  "public-styling",
  "public-seo",
  "public-social",
]

/** Where an app's old Settings page went, or null for one that never moved. */
export function movedAppSettingsTab(tab: string, options: AppOptions = appOptions) {
  const moved = options.settings?.moved
  return moved && Object.hasOwn(moved, tab) ? moved[tab]! : null
}

/**
 * The app's own Settings tabs, or none.
 *
 * The refusals live here rather than on the screen because they are about the
 * answers themselves, not about drawing them: a tab calling itself `general`
 * would silently replace the shell's, and two app tabs sharing an id would
 * leave one of them unreachable. Both are said out loud on the first read.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function appSettingsTabs(
  options: AppOptions = appOptions,
  shellIds: readonly string[] = []
): readonly AppSettingsTab[] {
  const tabs = options.settings?.tabs ?? []

  const seen = new Set<string>()
  for (const tab of tabs) {
    if (
      shellIds.includes(tab.id) &&
      !REPLACEABLE_SETTINGS_TAB_IDS.includes(tab.id)
    ) {
      throw new Error(
        `"${tab.id}" is one of the shell's own Settings tabs. An app's own tab needs an id the shell isn't already using.`
      )
    }
    if (seen.has(tab.id)) {
      throw new Error(
        `Two Settings tabs both call themselves "${tab.id}". Each one needs its own id.`
      )
    }
    seen.add(tab.id)
  }
  for (const id of Object.keys(options.settings?.moved ?? {})) {
    if (seen.has(id) || shellIds.includes(id)) {
      throw new Error(`The Settings tab "${id}" is still there, so its address can't go somewhere else.`)
    }
  }

  return tabs
}

/**
 * The app's own Admin "/" blocks, or none. `shellKeys` are the shell's own
 * blocks' keys, which an app's may not reuse.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour.
 */
export function appAdminBlocks(
  shellKeys: readonly string[],
  options: AppOptions = appOptions
): readonly AdminAddition[] {
  return checkAdminAdditions("block", options.admin?.blocks ?? [], shellKeys)
}

/** The app's own Overview widgets, or none, checked as the blocks are. */
export function appAdminWidgets(
  shellKeys: readonly string[],
  options: AppOptions = appOptions
): readonly AdminAddition[] {
  return checkAdminAdditions("widget", options.admin?.widgets ?? [], shellKeys)
}

/** The app's own CRM Overview widgets, or none, checked as Admin's are. */
export function appCrmWidgets(options: AppOptions = appOptions): readonly AdminAddition[] {
  return checkAdminAdditions("widget", options.crm?.widgets ?? [], [], "CRM")
}

/**
 * Who may have a workspace on this app — see `workspaces.whoMayHave` above.
 *
 * Defaults to off: one site, and an app with several says so. The reason is
 * written on the option itself.
 *
 * The argument is only ever passed by the tests, so the check that an unset
 * option still means "off" keeps working inside an app that has set it.
 */
export function whoMayHaveWorkspaces(
  options: AppOptions = appOptions
): WhoMayHaveWorkspaces {
  return options.workspaces?.whoMayHave ?? "off"
}

/** Whether this person may have a workspace at all, on this app. */
export function mayHaveWorkspace(
  user: { role: string } | null | undefined,
  options: AppOptions = appOptions
): boolean {
  if (!user) return false

  const who = whoMayHaveWorkspaces(options)
  if (who === "off") return false
  // Everyone means admins and members. An app role has a workspace only when
  // its app gave it the switcher too.
  if (who === "everyone") return roleMay(user.role, "workspaces", options)
  return user.role === "admin"
}

/**
 * What this app calls a workspace — "workspace" unless it says otherwise.
 *
 * Read inside a component, never at the top of a module: an app's options file
 * imports app components, which import shell components, which import this one.
 *
 * The argument is only ever passed by the tests, so the check that an unset
 * option still says "workspace" keeps working inside an app that has set it.
 */
export function workspaceWord(options: AppOptions = appOptions): WorkspaceWord {
  return options.workspaces?.word ?? { one: "workspace", many: "workspaces" }
}

/** The same word with its first letter raised, for a heading or a button. */
export function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/**
 * What the app says about its own notices, or nothing when it has no answer.
 *
 * An app that never set the option, which is every app by default, returns an
 * empty answer and every notice behaves exactly as it did before this existed.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export async function appNotificationDetails(
  notices: readonly NoticeToLink[],
  options: AppOptions = appOptions
): Promise<Record<string, AppNoticeDetail>> {
  const ask = options.notifications?.detailsFor
  if (!ask || notices.length === 0) return {}
  return await ask(notices)
}

/**
 * How the app would draw one of its own notices, worked out on the spot from
 * the words the shell is already holding. Nothing for an app that has not said.
 */
export function appNoticeDescription(
  notice: NoticeToLink,
  options: AppOptions = appOptions
): AppNoticeDetail | null {
  return options.notifications?.describe?.(notice) ?? null
}

/**
 * The app's own tabs in the notification tray, or none.
 *
 * An app with no categories leaves the tray with the two tabs it always had.
 */
export function appNoticeCategories(
  options: AppOptions = appOptions
): readonly AppNoticeCategory[] {
  return options.notifications?.categories ?? []
}

/** App-wide branding stays the default unless the app builds distinct sites. */
export function appUsesSiteBranding(options: AppOptions = appOptions) {
  return options.workspaces?.siteBranding ?? false
}

/**
 * The app's own roles, checked once on every read.
 *
 * A role that reuses the shell's `admin` or `member`, or another role's id,
 * would quietly change what those accounts see, so it is refused out loud. An
 * id outside the stored pattern could never be saved, and a landing page
 * inside `/admin` would send the role to a door that refuses it.
 */
export function appRoles(options: AppOptions = appOptions): readonly AppRole[] {
  const roles = options.roles ?? []

  const seen = new Set<string>(["admin", "member"])
  for (const role of roles) {
    if (!ROLE_ID_PATTERN.test(role.id)) {
      throw new Error(
        `"${role.id}" is not a role id. Use lower-case letters, numbers and underscores, starting with a letter.`
      )
    }
    if (seen.has(role.id)) {
      throw new Error(
        `The role "${role.id}" is declared twice, or is one of the shell's own. Each role needs its own id.`
      )
    }
    if (role.landing === "/admin" || role.landing.startsWith("/admin/")) {
      throw new Error(
        `The role "${role.id}" lands on ${role.landing}, which only admins may open.`
      )
    }
    seen.add(role.id)
  }

  return roles
}

/** Where the home-screen icon opens, and the name under it. */
export function appHomeScreen(options: AppOptions = appOptions) {
  return {
    startPath: options.homeScreen?.startPath ?? "/",
    shortName: options.homeScreen?.shortName?.trim() || null,
    sharePath: sameSitePath(options.homeScreen?.shareTarget?.path),
  }
}

/** A path on this site, or null: "//elsewhere" or "/\\elsewhere" would send a phone's share to another host. */
function sameSitePath(path: string | undefined): string | null {
  return path && path.startsWith("/") && !/^\/[\\/]/.test(path) ? path : null
}
