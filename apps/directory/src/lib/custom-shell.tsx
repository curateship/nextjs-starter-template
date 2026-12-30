import type { SkyCity } from "@/lib/notes/sky-city"
import {
  DynamicIcon,
  iconNames,
  type IconName as DynamicLucideIconName,
} from "lucide-react/dynamic"
import {
  createDefaultPageOverrides,
  type ShellPageOverrides,
} from "@/lib/pages/page-visibility"
import {
  createDefaultPublicNavigation,
  type PublicNavigationItem,
  type PublicNavigationLink,
} from "@/lib/pages/public-navigation"
import {
  createDefaultPublicHeader,
  type PublicHeader,
} from "@/lib/pages/public-header"
import {
  createDefaultPublicBreadcrumbs,
  type PublicBreadcrumbs,
} from "@/lib/pages/public-breadcrumbs"
import {
  createDefaultPublicUserPanel,
  type PublicUserPanel,
} from "@/lib/pages/public-user-panel"
import {
  createDefaultPublicSeo,
  createDefaultPublicSystemCopy,
  DEFAULT_SOCIAL_CARD_TYPE,
  type PublicSeo,
  type PublicSystemCopy,
  type SocialCardType,
} from "@/lib/pages/public-metadata"
import {
  createDefaultPublicTheme,
  publicThemeColorProblem,
  type PublicTheme,
} from "@/lib/public-theme"
import type { PublicThemePreset } from "@/lib/public-theme-presets"
import type { PublicFontAsset } from "@/lib/public-font"
import type { PublicSocialLink } from "@/lib/pages/public-social"
import {
  createDefaultPublicHeaderActions,
  type PublicHeaderAction,
} from "@/lib/pages/public-header-actions"
import {
  DEFAULT_FAVICON_MODE,
  type FaviconMode,
  type PublicFaviconSet,
} from "@/lib/favicon"
import {
  createDefaultStyling,
  type ShellStyling,
} from "@/lib/layout/styling-values"
import { DEFAULT_SIDEBAR_WIDTH } from "@/lib/layout/sidebar-width"
import { ROLE_ID_PATTERN, type Role } from "@/lib/role-id"
import { DEFAULT_TOAST_SECONDS } from "@/lib/toast/toast-seconds"
import {
  createDefaultNotificationTypeVisibility,
  type NotificationTypeVisibility,
} from "@/lib/notification-types"
import {
  AppWindowIcon,
  BarChart3Icon,
  BellIcon,
  BookOpenIcon,
  BriefcaseBusinessIcon,
  CalendarIcon,
  ClipboardCheckIcon,
  CreditCardIcon,
  FolderOpenIcon,
  GlobeIcon,
  HeartPulseIcon,
  ImageIcon,
  InboxIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  MailIcon,
  MessageSquarePlusIcon,
  PackageIcon,
  PaletteIcon,
  PanelsTopLeftIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TagIcon,
  TypeIcon,
  UsersIcon,
  WorkflowIcon,
  type LucideIcon,
} from "lucide-react"

export const iconMeta = {
  layoutDashboard: {
    label: "Dashboard",
    icon: LayoutDashboardIcon,
  },
  bookOpen: {
    label: "Book open",
    icon: BookOpenIcon,
  },
  package: {
    label: "Package",
    icon: PackageIcon,
  },
  inbox: {
    label: "Inbox",
    icon: InboxIcon,
  },
  folderOpen: {
    label: "Folder open",
    icon: FolderOpenIcon,
  },
  mail: {
    label: "Mail",
    icon: MailIcon,
  },
  bell: {
    label: "Notifications",
    icon: BellIcon,
  },
  calendar: {
    label: "Calendar",
    icon: CalendarIcon,
  },
  tag: {
    label: "Tag",
    icon: TagIcon,
  },
  image: {
    label: "Image",
    icon: ImageIcon,
  },
  settings: {
    label: "Settings",
    icon: SettingsIcon,
  },
  barChart3: {
    label: "Analytics",
    icon: BarChart3Icon,
  },
  clipboardCheck: {
    label: "Checklist",
    icon: ClipboardCheckIcon,
  },
  creditCard: {
    label: "Credit card",
    icon: CreditCardIcon,
  },
  heartPulse: {
    label: "Health",
    icon: HeartPulseIcon,
  },
  globe: {
    label: "Globe",
    icon: GlobeIcon,
  },
  users: {
    label: "Users",
    icon: UsersIcon,
  },
  workflow: {
    label: "Workflow",
    icon: WorkflowIcon,
  },
  appWindow: {
    label: "App window",
    icon: AppWindowIcon,
  },
  briefcaseBusiness: {
    label: "Briefcase",
    icon: BriefcaseBusinessIcon,
  },
  palette: {
    label: "Palette",
    icon: PaletteIcon,
  },
  type: {
    label: "Type",
    icon: TypeIcon,
  },
  panelsTopLeft: {
    label: "Panels",
    icon: PanelsTopLeftIcon,
  },
  library: {
    label: "Library",
    icon: LibraryIcon,
  },
  slidersHorizontal: {
    label: "Sliders",
    icon: SlidersHorizontalIcon,
  },
  shieldCheck: {
    label: "Shield",
    icon: ShieldCheckIcon,
  },
  sparkles: {
    label: "Sparkles",
    icon: SparklesIcon,
  },
  messageSquarePlus: {
    label: "Feedback",
    icon: MessageSquarePlusIcon,
  },
} satisfies Record<string, { label: string; icon: LucideIcon }>

export type IconKey = keyof typeof iconMeta
export type ShellIcon = IconKey | string

const dynamicLucideIconNames = new Set<string>(iconNames)

export function isIconKey(value?: string): value is IconKey {
  return Boolean(value && Object.prototype.hasOwnProperty.call(iconMeta, value))
}

export function normalizeDynamicLucideIconName(
  value: string
): DynamicLucideIconName | undefined {
  const cleaned = value
    .trim()
    .replace(/^https?:\/\/lucide\.dev\/icons\//i, "")
    .replace(/[?#].*$/, "")
    .replace(/Icon$/, "")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([a-zA-Z])([0-9])/g, "$1-$2")
    .replace(/[\s_]+/g, "-")
    .toLowerCase()

  return dynamicLucideIconNames.has(cleaned)
    ? (cleaned as DynamicLucideIconName)
    : undefined
}

export function isDynamicLucideIconName(
  value?: string
): value is DynamicLucideIconName {
  return Boolean(value && dynamicLucideIconNames.has(value))
}

export function getShellIconLabel(value?: ShellIcon) {
  if (!value) return "No icon"
  if (isIconKey(value)) return iconMeta[value].label
  if (isDynamicLucideIconName(value)) return getDynamicLucideIconLabel(value)
  return "Custom icon"
}

function getDynamicLucideIconLabel(value: string) {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

/** What a spacer between child links shows: a line, a dot, or only a gap. */
export const SHELL_SPACER_STYLES = ["line", "dot", "empty"] as const

export type ShellSpacerStyle = (typeof SHELL_SPACER_STYLES)[number]

export type ShellChildItem = {
  id: string
  label: string
  href: string
  /**
   * Set on a spacer, which sections off a group of child links and is not a
   * link itself. Its label and address stay blank, so whatever looks for links
   * passes over it.
   */
  spacer?: ShellSpacerStyle
  icon?: ShellIcon
  /** Switched off in navigation. Absent on older saved links means visible. */
  visible?: boolean
  /** Who sees this item. Absent means everyone. */
  roles?: Role[]
}

export type ShellItem = {
  type: "item"
  id: string
  label: string
  href: string
  icon: ShellIcon
  visible: boolean
  /** Who sees this item. Absent means everyone. */
  roles?: Role[]
  children?: ShellChildItem[]
}

export function isAdminHref(href: string | undefined) {
  // The page alone: `/admin?tab=x` and `/admin#top` are still the admin page.
  const path = href?.trim().split(/[?#]/)[0]
  return Boolean(path && (path === "/admin" || path.startsWith("/admin/")))
}

/**
 * Navigation is saved per workspace, so a stale or hand-edited entry could
 * still point at an admin page. Members never see those, whatever is stored,
 * and the /admin route guard refuses them a second time server-side.
 */
export function canSeeShellEntry(
  entry: { href?: string; roles?: Role[] },
  role: string
) {
  if (role === "admin") {
    return true
  }
  if (entry.roles?.length && !entry.roles.includes(role)) {
    return false
  }

  return !isAdminHref(entry.href)
}

/** Older saved child links have no visibility field, so only `false` hides. */
export function isShellEntryVisible(entry: { visible?: boolean }) {
  return entry.visible !== false
}

/**
 * A link or child link with no label has nothing to render but its icon, so it
 * would show up in the sidebar and the header shortcuts as a nameless row that
 * still takes a click. New links start blank on purpose, so keep them out of
 * the navigation until they are named. They stay listed in Sidebar settings as
 * a placeholder row, which is where you finish them. Dividers are exempt — a
 * label-less divider is just a rule.
 *
 * `label` is typed as required, but stored sections are read back from jsonb
 * with only an Array.isArray check (`parseWorkspaceSettings`), so a legacy or
 * hand-edited row can still arrive without one. Treat that as unnamed rather
 * than throwing on `.trim()` mid-render.
 */
export function isShellEntryNamed(entry: { label?: string }) {
  return Boolean(entry.label?.trim())
}

/**
 * The child links this person is shown, with the spacers between them. A link
 * holding nothing but spacers has no child links to section off, so it comes
 * back with none.
 */
export function shownShellChildren(
  children: ShellChildItem[] | undefined,
  role: string
) {
  const shown = children?.filter(
    (child) =>
      child.spacer ||
      (isShellEntryVisible(child) &&
        canSeeShellEntry(child, role) &&
        isShellEntryNamed(child))
  )
  return shown?.some((child) => !child.spacer) ? shown : undefined
}

/**
 * What a sidebar section with no name is called. Unlike a link, a nameless
 * section still shows in the sidebar, so it needs a name to show — and the
 * sidebar, the settings placeholder and the delete confirmation all have to
 * use the same one, which is why it lives here instead of in all three.
 */
export const UNTITLED_SECTION_LABEL = "Untitled section"

/**
 * Is this link the page we are on? Both the sidebar and the header's shortcut
 * row ask, so the rule lives here once — two copies drifted apart and the
 * header's kept the bug the sidebar's had already fixed.
 *
 * The blank check is the whole reason this is worth sharing. A new link starts
 * with no address, and `"".startsWith`-style prefix matching would say a blank
 * address matches every page — which made one unfinished link's children turn
 * up in the header on every screen in the app.
 */
export function isActiveShellHref(href: string | undefined, currentPath: string) {
  const link = href?.trim()
  if (!link) return false

  return link === currentPath || (link !== "/" && currentPath.startsWith(`${link}/`))
}

export type ShellDivider = {
  type: "divider"
  id: string
  label: string
}

export type ShellEntry = ShellItem | ShellDivider

export type ShellSection = {
  id: string
  title: string
  entries: ShellEntry[]
}

export const TOP_RIGHT_NAVIGATION_ITEM_IDS = [
  "feedback",
  "settings",
  "notifications",
] as const

export type ShellTopRightNavigationItemId =
  (typeof TOP_RIGHT_NAVIGATION_ITEM_IDS)[number]

/**
 * One of the three fixed header controls. It can be reordered and switched
 * off, but never renamed, re-iconed or deleted — switching it off is how it is
 * removed, and it stays in the editor with a "Hidden" pill so it can come back.
 */
export type ShellTopRightBuiltIn = {
  type: "builtIn"
  id: ShellTopRightNavigationItemId
  visible: boolean
  /**
   * Links drawn inside the Settings cog's panel, under its settings rows.
   * Only the `settings` item carries them, and they go wherever the cog goes:
   * a hidden cog hides them, and on a phone they fold into the three dots with
   * it. Each role's menu has its own list, the same way it has its own row.
   */
  links?: ShellTopRightLink[]
}

/** An app-owned control that shares the fixed controls' order and visibility. */
export type ShellTopRightAppAction = {
  type: "app"
  id: string
  visible: boolean
  /**
   * Where it goes on a phone, chosen in the Top right menu: true for the
   * three-dot dropdown, false for the row. Unset follows the app's own
   * `foldsOnPhone`, and it is read only for a control with `phoneChoice`.
   */
  foldsOnPhone?: boolean
}

/**
 * A link an admin added to the header row: a name, an icon and an address,
 * rendered like the Feedback button. Unlike a built-in it has no hidden state —
 * it is deleted outright instead.
 */
export type ShellTopRightLink = {
  type: "link"
  id: string
  label: string
  href: string
  icon: ShellIcon
}

export type ShellTopRightNavigationItem =
  | ShellTopRightBuiltIn
  | ShellTopRightAppAction
  | ShellTopRightLink

export function isShellTopRightLink(
  item: ShellTopRightNavigationItem
): item is ShellTopRightLink {
  return item.type === "link"
}

/**
 * What the three built-ins are called and drawn as in the editor. The header
 * itself renders the real controls, not these — this is only how the chips in
 * Settings → Top right menu present them.
 */
export const topRightBuiltInMeta: Record<
  ShellTopRightNavigationItemId,
  { label: string; icon: LucideIcon }
> = {
  feedback: { label: "Feedback", icon: MessageSquarePlusIcon },
  settings: { label: "Settings", icon: SettingsIcon },
  notifications: { label: "Notifications", icon: BellIcon },
}

export type ShellConfig = {
  appName: string
  /**
   * The name of the site the reader is in — read from that site's own row and
   * written back to it, so this is how a site is renamed from Settings. It is
   * *not* an app-wide value that overrides anything; the switcher draws every
   * row from its own name.
   */
  workspaceName: string
  dashboardRowsPerPage: number
  /** How many seconds a success message stays on screen. Failures ignore it. */
  toastSeconds: number
  /**
   * Most top-bar links to draw before the rest fold into a "more" menu. Zero
   * means no limit, which is what every install had before this setting.
   */
  topLeftNavLimit: number
  /** What the top left of an admin's header shows. See ShellTopLeftMode. */
  topLeftMode: ShellTopLeftMode
  /** The same choice for members, made separately (Tyler, 13 Oct 2026). */
  memberTopLeftMode: ShellTopLeftMode
  /**
   * The one shortcuts row an admin builds. Admins and members whose choice is
   * Shortcuts both see it, members without its admin links.
   */
  topLeftShortcuts: ShellTopLeftShortcut[]
  // Draggable, per-workspace sidebar width in px. See lib/layout/sidebar-width.ts.
  sidebarWidth: number
  /** Route the home page (/) and /admin open for an admin; empty = Settings. */
  adminRoute: string
  /**
   * Route the home page opens for everybody else. Empty falls back to the first
   * link in the sidebar an admin built for them.
   */
  memberHomeRoute: string
  /**
   * The city whose real sunrise and sunset the cover sky follows, found by
   * name in Settings → General (`src/lib/notes/sky-city.ts`). Null: fixed
   * hours on the viewer's clock.
   */
  skyCity: SkyCity | null
  /** App-wide browser-tab image selected from the media library. */
  favicon: string
  /** Image overrides for the current site. Empty uses app-wide branding. */
  /** The one picture this site is branded with, or empty to use the app's. */
  workspaceLogo: string
  workspaceShareImage: string
  /** Optional app-wide browser-tab image for dark browser chrome. */
  faviconDark: string
  /** Server-generated PNG sizes for the selected favicon images. */
  faviconSet: PublicFaviconSet | null
  /** Which of the two versions of the logo the browser tab shows. */
  faviconMode: FaviconMode
  /**
   * App-wide brand image drawn above the signed-out pages (sign in, register,
   * reset, pricing). A media-library URL, empty for no logo. It is app-wide for
   * the same reason as the favicon: these pages load before anybody has signed
   * in or picked a workspace.
   */
  logo: string
  /**
   * The same brand image redrawn for a dark background, used only while the
   * visitor is in dark mode. Optional: empty means the one logo above is shown
   * on both backgrounds, which is exactly how the app behaved before this
   * existed. A global for the same reason as `logo`.
   */
  logoDark: string
  /** App-wide image used by link previews for every public page. */
  shareImage: string
  /** Server-written version added to the share image URL after replacement. */
  shareImageVersion: string
  /** The compact or large-image X card used by every public page. */
  socialCardType: SocialCardType
  /** App-wide X account name, stored without the leading @. */
  socialHandle: string
  /** Home-page metadata and the fallback description for public pages. */
  publicSeo: PublicSeo
  /** Editable headings and bodies for the public 404 and maintenance pages. */
  publicSystemCopy: PublicSystemCopy
  /** App-wide on one-site apps; saved per workspace when domains enable multisite. */
  publicNavigation: PublicNavigationItem[]
  /** App-wide on one-site apps; saved per workspace when domains enable multisite. */
  publicFooter: PublicNavigationLink[]
  publicFooterSocial: PublicSocialLink[]
  /** The order of the controls at the right of the public header. */
  publicHeaderActions: PublicHeaderAction[]
  /** The short line shown beneath the public footer links. */
  publicFooterCopyright: string
  /** App-wide layout choices for the signed-out header. */
  publicHeader: PublicHeader
  /** Which kinds of public page show the "Home / Page" trail. */
  publicBreadcrumbs: PublicBreadcrumbs
  /** The public header's Sign in and Register buttons and signed-in links. */
  publicUserPanel: PublicUserPanel
  /** Public font and corners, plus the active public site's brand colour. */
  publicTheme: PublicTheme
  /** The admin's own saved public looks, applied from the Styling tab. */
  publicThemePresets: PublicThemePreset[]
  /** One app-wide uploaded WOFF2 font, or null when none has been added. */
  publicFont: PublicFontAsset | null
  /** The signed-in admin's own header row, saved on their workspace. */
  topRightNavigation: ShellTopRightNavigationItem[]
  /**
   * The header row every member sees, built by an admin and saved app-wide —
   * the same one-list-in-one-place rule as memberSections, and for the same
   * reason: members used to get a private frozen copy nobody could edit.
   */
  memberTopRightNavigation: ShellTopRightNavigationItem[]
  /** The signed-in admin's own sidebar, saved on their workspace. */
  sections: ShellSection[]
  /**
   * The sidebar every member sees, built by an admin and saved app-wide rather
   * than per person. Members used to get a private copy of the starter links
   * the first time they signed in, which nobody — not even an admin — could
   * then edit.
   */
  memberSections: ShellSection[]
  /**
   * The left menu of each app role, keyed by the role's id, built by an admin
   * and saved app-wide like `memberSections`. A role with no saved menu gets
   * the `menu` its app declared. Ids the app no longer declares are kept, so
   * a role switched off and back on finds its menu again.
   */
  roleSections: Record<Role, ShellSection[]>
  /**
   * Whether a browser holds a connection open so the bell lights up the moment
   * something happens. Off, the bell still updates — just on its slow check
   * instead, up to a minute later. App-wide, and here rather than in an
   * environment variable so it can be switched off without a redeploy.
   */
  liveNotifications: boolean
  /**
   * Whether passkeys are a way in. Off, the sign-in page has no passkey button,
   * Account → Security has no Passkeys card, and the server refuses passkey
   * sign-ins and new passkeys. Saved passkeys are kept, so switching it back on
   * makes them work again. App-wide, because the sign-in page is drawn before
   * anyone has picked a site.
   */
  passkeySignIn: boolean
  /** Which kinds appear in members' notification lists and unread counts. */
  notificationTypes: NotificationTypeVisibility
  /** App-wide lockout: members see the maintenance page, admins keep working. */
  maintenance: ShellMaintenance
  /** App-wide stop on every automation run. See ShellAutomationPause. */
  automationPause: ShellAutomationPause
  /** App-wide limits on how long a sign-in lasts. See ShellSessionPolicy. */
  sessionPolicy: ShellSessionPolicy
  /**
   * What has been changed about individual public pages, keyed by address. A
   * page with no entry is untouched and behaves as the shell ships it — see
   * `lib/pages/page-visibility.ts`.
   */
  pages: ShellPageOverrides
  /** Per-workspace visual styling: spacing, card border, backgrounds. */
  styling: ShellStyling
}

export const DASHBOARD_ROWS_PER_PAGE_OPTIONS = [10, 20, 25, 50] as const
export const DEFAULT_DASHBOARD_ROWS_PER_PAGE = 10

/** Zero is "show them all" and heads the list, because it is the default. */
export const TOP_LEFT_NAV_LIMIT_OPTIONS = [0, 3, 4, 5, 6, 7, 8] as const
export const DEFAULT_TOP_LEFT_NAV_LIMIT = 0

/**
 * A saved limit is only honoured if it is one of the offered choices. Anything
 * else — a row written before this setting existed, or a hand-edited value —
 * falls back to showing every link, which is how the top bar always behaved.
 */
export function normalizeTopLeftNavLimit(value: unknown): number {
  return TOP_LEFT_NAV_LIMIT_OPTIONS.includes(
    value as (typeof TOP_LEFT_NAV_LIMIT_OPTIONS)[number]
  )
    ? (value as number)
    : DEFAULT_TOP_LEFT_NAV_LIMIT
}

/**
 * What the top left of the signed-in header shows.
 *
 * - `sidebar`: the current sidebar section's links, which is all it ever
 *   showed before this choice existed, so it is the default.
 * - `breadcrumb`: where you are, built from the sidebar.
 * - `shortcuts`: the admin's one fixed row of links, the same on every page.
 */
export const TOP_LEFT_MODES = ["sidebar", "breadcrumb", "shortcuts"] as const
export type ShellTopLeftMode = (typeof TOP_LEFT_MODES)[number]
export const DEFAULT_TOP_LEFT_MODE: ShellTopLeftMode = "sidebar"

export const topLeftModeLabels: Record<ShellTopLeftMode, string> = {
  sidebar: "Left menu links",
  breadcrumb: "Breadcrumb",
  shortcuts: "Shortcuts",
}

/** A row saved before this choice existed has no value: Sidebar links. */
export function normalizeTopLeftMode(value: unknown): ShellTopLeftMode {
  return TOP_LEFT_MODES.includes(value as ShellTopLeftMode)
    ? (value as ShellTopLeftMode)
    : DEFAULT_TOP_LEFT_MODE
}

/** One link in the shortcuts row. Switched off, it stays in the editor. */
export type ShellTopLeftShortcut = {
  id: string
  label: string
  href: string
  icon: ShellIcon
  visible: boolean
}

/**
 * Reads the saved row back, keeping its order. Anything that is not a
 * well-formed link is dropped, and a link saved without `visible` reads as on.
 */
export function normalizeTopLeftShortcuts(
  value: unknown
): ShellTopLeftShortcut[] {
  if (!Array.isArray(value)) return []

  const seenIds = new Set<string>()
  const kept: ShellTopLeftShortcut[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue
    const item = raw as Partial<ShellTopLeftShortcut>
    if (
      typeof item.id !== "string" ||
      !item.id ||
      seenIds.has(item.id) ||
      typeof item.label !== "string" ||
      typeof item.href !== "string" ||
      typeof item.icon !== "string"
    ) {
      continue
    }
    seenIds.add(item.id)
    kept.push({
      id: item.id,
      label: item.label,
      href: item.href,
      icon: item.icon,
      visible: item.visible !== false,
    })
  }
  return kept
}

/**
 * The shortcuts this person sees: switched on, finished (a name and an
 * address), and never an admin page for a member, whatever is saved.
 */
export function shortcutsForRole(
  shortcuts: ShellTopLeftShortcut[],
  role: string
): ShellTopLeftShortcut[] {
  return shortcuts.filter(
    (shortcut) =>
      shortcut.visible &&
      isShellEntryNamed(shortcut) &&
      Boolean(shortcut.href.trim()) &&
      canSeeShellEntry(shortcut, role)
  )
}

// ---------------------------------------------------------------------------
// Maintenance mode (Settings → General). App-wide, not per-workspace: it is the
// front door for everybody, so it lives in the global settings row.

export type ShellMaintenance = {
  enabled: boolean
}

export function createDefaultMaintenance(): ShellMaintenance {
  return { enabled: false }
}

/**
 * A saved value can predate this setting or have been hand-edited in the
 * database, and the maintenance page is the one screen a locked-out member can
 * reach — so anything that is not clearly a flag and a string reads as "off".
 */
export function normalizeMaintenance(value: unknown): ShellMaintenance {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return createDefaultMaintenance()
  }

  return { enabled: (value as Partial<ShellMaintenance>).enabled === true }
}


// ---------------------------------------------------------------------------
// The automations kill switch (Automations page). App-wide like maintenance
// mode, and in the same global settings row: one flow misbehaving at eleven at
// night is stopped in one click rather than by pausing flows one at a time.
//
// Nothing is thrown away while it is on. A run that was part-way through stays
// exactly where it stopped and carries on from there when you switch it back
// off — see `server/automations/pause.ts` for the whole rule in one place.

export type ShellAutomationPause = {
  enabled: boolean
  /**
   * The name of the admin who last flipped it, either way, and when — the
   * record of the flip. Empty on an install where nobody ever has.
   *
   * This app has no activity log any more (the table was dropped in migration
   * 0009), so the record of who stopped everything and when lives on the switch
   * itself and is shown on screen while it is on.
   */
  changedBy: string
  /** When they flipped it, as an ISO timestamp. Empty when nobody ever has. */
  changedAt: string
}

/** A name longer than this is not a name; it is somebody pasting an essay. */
export const MAX_AUTOMATION_PAUSE_NAME_LENGTH = 120

export function createDefaultAutomationPause(): ShellAutomationPause {
  return { enabled: false, changedBy: "", changedAt: "" }
}

/**
 * A saved value can predate this setting or have been hand-edited in the
 * database. Only a real `true` stops the engine — anything else reads as
 * running, because a junk value in the row silently freezing every automation
 * is far worse than one that is ignored.
 */
export function normalizeAutomationPause(value: unknown): ShellAutomationPause {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return createDefaultAutomationPause()
  }

  const pause = value as Partial<ShellAutomationPause>
  return {
    enabled: pause.enabled === true,
    changedBy:
      typeof pause.changedBy === "string"
        ? pause.changedBy.slice(0, MAX_AUTOMATION_PAUSE_NAME_LENGTH)
        : "",
    changedAt: typeof pause.changedAt === "string" ? pause.changedAt : "",
  }
}


// ---------------------------------------------------------------------------
// Session policy (the Sessions card on General settings). App-wide like
// maintenance mode, and
// written only by its own confirmed save (server/auth/session-policy.ts) — never by
// the settings page's auto-save, so a stale page cannot quietly loosen it.

export type ShellSessionPolicy = {
  /** Longest a sign-in can last, in days. 0 = no limit. */
  maxAgeDays: number
  /** How long someone can be away before they are signed out, in minutes. 0 = never. */
  idleMinutes: number
}

/** The choices the Security tab offers for how long a sign-in lasts. */
export const SESSION_MAX_AGE_DAY_OPTIONS = [0, 1, 7, 30, 90, 365] as const

/** The choices for how long someone can be away before being signed out. */
export const SESSION_IDLE_MINUTE_OPTIONS = [
  0, 15, 30, 60, 240, 480, 1440, 10080,
] as const

/**
 * The shortest idle limit allowed anywhere, not just in the dropdown. The
 * idle clock is only written once a minute (see server/auth/security.ts), so a
 * shorter limit would sign out people who are actively clicking around. A
 * hand-edited row or crafted save below it is raised to it.
 */
export const MIN_SESSION_IDLE_MINUTES = 15

/** Both limits off — exactly how the app behaved before this setting existed. */
export function createDefaultSessionPolicy(): ShellSessionPolicy {
  return { maxAgeDays: 0, idleMinutes: 0 }
}

/**
 * A saved value can predate this setting or have been hand-edited in the
 * database. Anything that is not a whole non-negative number reads as "off",
 * because a junk value must never sign the whole app out.
 */
export function normalizeSessionPolicy(value: unknown): ShellSessionPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return createDefaultSessionPolicy()
  }

  const policy = value as Partial<ShellSessionPolicy>
  const idleMinutes = normalizePolicyNumber(policy.idleMinutes)
  return {
    maxAgeDays: normalizePolicyNumber(policy.maxAgeDays),
    idleMinutes:
      idleMinutes === 0
        ? 0
        : Math.max(idleMinutes, MIN_SESSION_IDLE_MINUTES),
  }
}

function normalizePolicyNumber(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : 0
}

export function createDefaultTopRightNavigation(
  appActionIds: readonly string[] = []
): ShellTopRightNavigationItem[] {
  return [
    ...appActionIds.map((id) => ({
      type: "app" as const,
      id,
      visible: true,
    })),
    ...TOP_RIGHT_NAVIGATION_ITEM_IDS.map((id) => ({
      type: "builtIn" as const,
      id,
      visible: true,
    })),
  ]
}

/**
 * Why the settings auto-save is refusing to write, worded as the end of the
 * header's "Not saved" line, or null when it will write. Two things stop it: a
 * workspace name the server rejects, and a half-typed colour the public site
 * could not render. Both are edited on one tab and break saving on every tab,
 * so the header is the only warning that reaches the person who broke it.
 */
export function shellConfigSaveRefusal(config: ShellConfig): string | null {
  if (!config.workspaceName.trim()) {
    return "add a workspace name"
  }
  const colour = publicThemeColorProblem(config.publicTheme)
  return colour ? `fix the ${colour} in Admin \u2192 Styling \u2192 Public` : null
}

/**
 * The same refusal turned into its own sentence, for a toast on a button whose
 * work depended on that save. A button that ran, spun and changed nothing is
 * worse than one that says why.
 */
export function shellConfigSaveRefusalSentence(refusal: string): string {
  return `${refusal.charAt(0).toUpperCase()}${refusal.slice(1)} first.`
}

export function createDefaultShellConfig(): ShellConfig {
  return {
    appName: "",
    workspaceName: "",
    dashboardRowsPerPage: DEFAULT_DASHBOARD_ROWS_PER_PAGE,
    toastSeconds: DEFAULT_TOAST_SECONDS,
    topLeftNavLimit: DEFAULT_TOP_LEFT_NAV_LIMIT,
    topLeftMode: DEFAULT_TOP_LEFT_MODE,
    memberTopLeftMode: DEFAULT_TOP_LEFT_MODE,
    topLeftShortcuts: [],
    sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
    adminRoute: "",
    memberHomeRoute: "",
    skyCity: null,
    favicon: "",
    workspaceLogo: "",
    workspaceShareImage: "",
    faviconDark: "",
    faviconSet: null,
    faviconMode: DEFAULT_FAVICON_MODE,
    logo: "",
    logoDark: "",
    shareImage: "",
    shareImageVersion: "",
    socialCardType: DEFAULT_SOCIAL_CARD_TYPE,
    socialHandle: "",
    publicSeo: createDefaultPublicSeo(),
    publicSystemCopy: createDefaultPublicSystemCopy(),
    publicNavigation: createDefaultPublicNavigation(),
    publicFooter: [],
    publicFooterSocial: [],
    publicHeaderActions: createDefaultPublicHeaderActions(),
    publicFooterCopyright: "",
    publicHeader: createDefaultPublicHeader(),
    publicBreadcrumbs: createDefaultPublicBreadcrumbs(),
    publicUserPanel: createDefaultPublicUserPanel(),
    publicTheme: createDefaultPublicTheme(),
    publicThemePresets: [],
    publicFont: null,
    topRightNavigation: createDefaultTopRightNavigation(),
    // Like memberSections below: the real starting point for a fresh install,
    // handed out only while the settings row has never held a member list.
    memberTopRightNavigation: createDefaultTopRightNavigation(),
    sections: [],
    // Unlike `sections`, which a workspace fills in when it is created, this is
    // the real starting point — a fresh install has no settings row to read it
    // from, and members would otherwise open the app to nothing at all.
    memberSections: createDefaultMemberSections(),
    roleSections: {},
    liveNotifications: true,
    passkeySignIn: true,
    notificationTypes: createDefaultNotificationTypeVisibility(),
    maintenance: createDefaultMaintenance(),
    automationPause: createDefaultAutomationPause(),
    sessionPolicy: createDefaultSessionPolicy(),
    pages: createDefaultPageOverrides(),
    styling: createDefaultStyling(),
  }
}

/**
 * What a brand-new install offers members before an admin has built anything.
 *
 * Deliberately short: their own home page is the one place in this app a
 * member can go. It is a starting point, not a rule — an admin can rename it,
 * add to it or empty the list out entirely, and an empty list stays empty.
 */
export function createDefaultMemberSections(): ShellSection[] {
  return [
    {
      id: "section-member-home",
      title: "Home",
      entries: [
        {
          type: "item",
          id: "item-member-home",
          label: "Home",
          href: "/home",
          icon: "house",
          visible: true,
        },
      ],
    },
  ]
}

/**
 * The saved role menus, keeping every entry that is a role id holding a list.
 * Anything else in the row, such as a hand-edited value, is dropped rather
 * than drawn. Saved is saved per role, an empty list included.
 */
export function normalizeRoleSections(
  value: unknown
): Record<Role, ShellSection[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter(
      ([role, sections]) => ROLE_ID_PATTERN.test(role) && Array.isArray(sections)
    )
  )
}

/**
 * Reads whatever the row holds back into the two-way union, keeping the saved
 * order. A built-in is matched by its id alone, so a row saved in the old
 * `{ id, visible }` shape — before links existed — reads exactly the same as
 * one saved by the editor. Anything that is neither a known built-in nor a
 * well-formed link is dropped, and any built-in missing from the saved list is
 * appended, so the three fixed controls can be hidden but never lost.
 */
export function normalizeTopRightNavigation(
  items: unknown,
  appActionIds: readonly string[] = []
): ShellTopRightNavigationItem[] {
  const fallback = createDefaultTopRightNavigation(appActionIds)
  if (!Array.isArray(items)) {
    return fallback
  }

  const builtInIds = new Set<string>(TOP_RIGHT_NAVIGATION_ITEM_IDS)
  const appIds = new Set(appActionIds)
  const seenIds = new Set<string>()
  const kept: ShellTopRightNavigationItem[] = []

  for (const raw of items) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue
    const item = raw as Partial<ShellTopRightLink> & { visible?: unknown }
    if (typeof item.id !== "string" || !item.id) continue
    // The colour-mode button became the Settings cog, which holds colour mode
    // and the app's own switches. A row saved as `theme` is that same control
    // under its old name, so it keeps the place and the on-or-off it was left
    // in rather than being dropped and added again at the end.
    const id = item.id === "theme" ? "settings" : item.id
    if (seenIds.has(id)) continue

    if (builtInIds.has(id)) {
      seenIds.add(id)
      const links =
        id === "settings"
          ? normalizeTopRightLinks((raw as { links?: unknown }).links)
          : []
      kept.push({
        type: "builtIn",
        id: id as ShellTopRightNavigationItemId,
        // Missing reads as shown: hiding is a deliberate saved `false`.
        visible: item.visible !== false,
        ...(links.length ? { links } : {}),
      })
      continue
    }

    if (appIds.has(id)) {
      seenIds.add(id)
      const { foldsOnPhone } = raw as { foldsOnPhone?: unknown }
      kept.push({
        type: "app",
        id,
        visible: item.visible !== false,
        // Only a saved choice is carried. Unset is how the app's own default
        // keeps applying, so nothing is written until somebody picks.
        ...(typeof foldsOnPhone === "boolean" ? { foldsOnPhone } : {}),
      })
      continue
    }

    const link = asTopRightLink(raw)
    if (link) {
      seenIds.add(id)
      kept.push(link)
    }
  }

  const missing = fallback.filter((item) => !seenIds.has(item.id))
  return [
    ...missing.filter((item) => item.type === "app"),
    ...kept,
    ...missing.filter((item) => item.type !== "app"),
  ]
}

/** A saved link row, or null when it is missing a part a link needs. */
function asTopRightLink(raw: unknown): ShellTopRightLink | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const item = raw as Partial<ShellTopRightLink>
  if (
    item.type !== "link" ||
    typeof item.id !== "string" ||
    !item.id ||
    typeof item.label !== "string" ||
    typeof item.href !== "string" ||
    typeof item.icon !== "string"
  ) {
    return null
  }
  return {
    type: "link",
    id: item.id,
    label: item.label,
    href: item.href,
    icon: item.icon,
  }
}

/** The Settings cog's saved links, malformed and repeated ones dropped. */
function normalizeTopRightLinks(raw: unknown): ShellTopRightLink[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw.flatMap((one) => {
    const link = asTopRightLink(one)
    if (!link || seen.has(link.id)) return []
    seen.add(link.id)
    return [link]
  })
}

/**
 * The links a header draws for this person: named, with an address, and never
 * an admin page for anybody but an admin. The same rules the sidebar renders
 * by, for the row and the cog alike.
 */
export function isTopRightLinkShown(link: ShellTopRightLink, role: string) {
  return (
    isShellEntryNamed(link) &&
    Boolean(link.href.trim()) &&
    canSeeShellEntry(link, role)
  )
}

/** The cog's links, read off the `settings` item of a top right menu. */
export function settingsCogLinks(
  items: readonly ShellTopRightNavigationItem[]
): ShellTopRightLink[] {
  const cog = items.find(
    (item) => item.type === "builtIn" && item.id === "settings"
  )
  return cog?.type === "builtIn" ? (cog.links ?? []) : []
}

export function isShellItem(entry: ShellEntry): entry is ShellItem {
  return entry.type === "item"
}

export function renderShellIcon(icon: ShellIcon | undefined, className = "size-4") {
  if (isIconKey(icon)) {
    const Icon = iconMeta[icon].icon
    return <Icon className={className} />
  }

  if (isDynamicLucideIconName(icon)) {
    return (
      <DynamicIcon
        name={icon}
        className={className}
        fallback={() => <ImageIcon className={className} />}
      />
    )
  }

  const Icon = ImageIcon
  return <Icon className={className} />
}
