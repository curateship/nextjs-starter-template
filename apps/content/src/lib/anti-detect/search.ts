import { EMAIL_STATES, type EmailState } from "@/lib/account-emails/words"
import { readAppSetting, type AppSetting } from "@/lib/content-app/app-settings"
import { isBanKind, type BanKind } from "@/lib/bans/options"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readPageSize } from "@/lib/content-app/page-size"
import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { isNetwork, type Network } from "@/lib/social/networks"
import { NUMBER_KINDS, NUMBER_SERVICES, type NumberKind, type NumberService } from "@/lib/phone-numbers/options"
import { PHONE_KINDS, type PhoneKind, type PhoneStatus } from "@/lib/phones/options"
import { NO_GROUP, PHONE_STATUS_FILTERS, RACK_GROUPS, RACK_LIST_TABS, type RackGroup, type RackListTab } from "@/lib/phones/rack-search"
import { PROXY_KINDS, type ProxyKind } from "@/lib/social/options"

/**
 * What the Anti Detect dashboard's address holds (Tyler, 12 Nov 2026: "now
 * comebine the 4 antidect dashboard into one 3 panel dashboard like we did
 * here"), so a reload, Back, a bell notice or a pasted link opens the same
 * section, project, filters and open row. A first visit lands on Profiles;
 * after that the bare `/admin/anti-detect` goes back to where it was.
 */

/**
 * Emails joined on 29 Nov 2026 (workspace/tasks/Emails/01-emails-dashboard.md, part 1),
 * and Numbers after it (workspace/tasks/Numbers/01-texted-code-numbers.md, part 7).
 */
export const ANTI_DETECT_SECTIONS = ["overview", "profiles", "proxies", "phones", "bans", "emails", "numbers"] as const
export type AntiDetectSection = (typeof ANTI_DETECT_SECTIONS)[number]

/** A section the Dashboards block can hide or move: every one but Overview. */
export type AntiDetectListSection = Exclude<AntiDetectSection, "overview">
export const ANTI_DETECT_LIST_SECTIONS: readonly AntiDetectListSection[] = ["profiles", "proxies", "phones", "bans", "emails", "numbers"]

export const ANTI_DETECT_SECTION_LABELS: Record<AntiDetectSection, string> = {
  overview: "Overview",
  profiles: "Profiles",
  proxies: "Proxies",
  phones: "Phones",
  bans: "Bans",
  emails: "Emails",
  numbers: "Numbers",
}

/** Numbers' Filter: a number some account was banned on, or none. */
export const NUMBER_BAN_FILTERS = ["banned", "clean"] as const
export type NumberBanFilter = (typeof NUMBER_BAN_FILTERS)[number]

/** Proxies' Filter: how the last test went. */
const PROXY_TESTS = ["working", "failed", "untested"] as const
export type ProxyTest = (typeof PROXY_TESTS)[number]

/** Proxies' Filter: the grade, or not checked yet (`workspace/docs/browser/proxy-quality.md`). */
export const PROXY_GRADE_FILTERS = ["good", "watch", "bad", "unchecked"] as const
export type ProxyGradeFilter = (typeof PROXY_GRADE_FILTERS)[number]

/** Bans' When: only bans this many days old or newer. */
export const BAN_SINCE = [7, 30, 90] as const
export type BanSince = (typeof BAN_SINCE)[number]

/** A Folder, Label or Rack filter's value for "none of them", the same the phones' filters use. */
export { NO_GROUP }

export type AntiDetectSearch = {
  /**
   * The section showing. Absent only on the bare address, which goes back
   * to the last section and row; every link names its section, Profiles
   * too, so a link never lands wherever the dashboard was left.
   */
  section?: AntiDetectSection
  /** One project, picked in the Projects block: every section shows only what its accounts use. */
  project?: string
  /** The row open on the right. */
  open?: string
  /** Words to find, in the section showing. */
  q?: string
  /** The page of a long list, and how many rows a page has when not the rows per page setting. */
  page?: number
  size?: number
  /**
   * Profiles: the profile whose browser shows in the middle, in place of the
   * list. Always the open row's id, so any other row opening brings the list back.
   */
  browser?: string
  /**
   * Profiles: the email whose ⋮ opened that browser, so its back arrow
   * returns to the email (Polish/19 Part 5). Only beside `browser`.
   */
  fromEmail?: string
  /**
   * Emails: the email whose mailbox shows in the middle, in place of the list.
   * Always the open row's id, as `browser` is.
   */
  inbox?: string
  /**
   * Emails: the message open in that mailbox, by the provider's own key, when
   * a link named one (Polish/19 Part 33). Only beside `inbox`.
   */
  message?: string
  /** Profiles: only the ones no email was made on or seen signed in on. */
  profileEmail?: "none"
  /** Profiles: one folder's id, or `NO_GROUP`. */
  folder?: string
  /** Profiles: one label's id, or `NO_GROUP`. */
  label?: string
  /** Profiles: one tag. */
  tag?: string
  /** Proxies: how the last test went. */
  test?: ProxyTest
  /** Proxies: one kind. */
  proxyKind?: ProxyKind
  /** Proxies: one grade. */
  grade?: ProxyGradeFilter
  /** Proxies: one seller, as typed on the proxy (Bans' own is `seller`). */
  proxySeller?: string
  /** Proxies: one country it comes out in, two letters. */
  country?: string
  /**
   * Phones: one rack's phones, or `NO_GROUP` for the phones on no rack
   * (Tyler, 12 Nov 2026: "in phones dashboard can be filtered by racks").
   */
  rack?: string
  /** Phones: the Wall or Jobs tab, a picked rack's own. */
  list?: RackListTab
  /** Phones: one status, kind, carrier; only phones needing a wipe; or only phones an app banned an account on. */
  status?: PhoneStatus
  phoneKind?: PhoneKind
  carrier?: string
  wipe?: "needed"
  banned?: Network
  /** Phones: rows under a heading per status or per kind. */
  group?: RackGroup
  /** Bans and Emails: one app. */
  app?: Network
  /** Bans: one kind, as bell notices and old links name it. */
  kind?: BanKind
  /** Bans: one phone, one proxy or one seller. */
  phone?: string
  proxy?: string
  seller?: string
  /** Bans: the last 7, 30 or 90 days. */
  since?: BanSince
  /** Bans: the bans that happened on one email. */
  email?: string
  /**
   * Emails: banned, clean, free, disabled or young. Their network is `app`,
   * and their folder, label and tag are Profiles' own three words, each read
   * in the section showing.
   */
  emailState?: EmailState
  /** Numbers: banned or clean, one-time or rented, and which service. Their network is `app`. */
  numberBans?: NumberBanFilter
  numberKind?: NumberKind
  numberService?: NumberService
  /** The setting the left ⋮ opens on, once: it leaves the address as it opens (`where-settings-live.md`). */
  settings?: AppSetting
}

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The longest message key the server takes (`openMessage` in `lib/api/mailboxes.ts`). */
const MESSAGE_KEY_MAX = 300

/** What each row of the Dashboards block keeps of its own, so it opens with the filters it was left with. */
export const ANTI_DETECT_FILTERS = [
  "size",
  "profileEmail",
  "folder",
  "label",
  "tag",
  "test",
  "proxyKind",
  "grade",
  "proxySeller",
  "country",
  "rack",
  "list",
  "status",
  "phoneKind",
  "carrier",
  "wipe",
  "banned",
  "group",
  "app",
  "kind",
  "since",
  "emailState",
  "numberBans",
  "numberKind",
  "numberService",
] as const satisfies readonly (keyof AntiDetectSearch)[]

/** The browser or the inbox taking the list's place, all put away: a patch that brings the list back. */
export const BACK_TO_LIST = { browser: undefined, fromEmail: undefined, inbox: undefined, message: undefined } satisfies Partial<AntiDetectSearch>

const id = (value: unknown) => (typeof value === "string" && ID.test(value) ? value : undefined)

/** The address read safely: anything unknown falls back to the default. */
export function readAntiDetectSearch(search: Record<string, unknown>): AntiDetectSearch {
  const out: AntiDetectSearch = {}
  const section = readOneOf(search.section, ANTI_DETECT_SECTIONS)
  if (section) out.section = section
  const settings = readAppSetting(search.settings, "anti-detect")
  if (settings) out.settings = settings
  const project = id(search.project)
  if (project) out.project = project
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const browser = id(search.browser)
  if (browser && browser === out.open) out.browser = browser
  const fromEmail = id(search.fromEmail)
  if (fromEmail && out.browser) out.fromEmail = fromEmail
  const inbox = id(search.inbox)
  if (inbox && inbox === out.open) out.inbox = inbox
  if (out.inbox && typeof search.message === "string" && search.message && search.message.length <= MESSAGE_KEY_MAX) out.message = search.message
  if (search.profileEmail === "none") out.profileEmail = "none"
  const q = readSearchText(search.q)
  if (q) out.q = q
  const page = readPage(search.page)
  if (page) out.page = page
  const size = readPageSize(search.size)
  if (size) out.size = size
  const folder = search.folder === NO_GROUP ? NO_GROUP : id(search.folder)
  if (folder) out.folder = folder
  const label = search.label === NO_GROUP ? NO_GROUP : id(search.label)
  if (label) out.label = label
  const tag = readSearchText(search.tag)
  if (tag) out.tag = tag
  const test = readOneOf(search.test, PROXY_TESTS)
  if (test) out.test = test
  const proxyKind = readOneOf(search.proxyKind, PROXY_KINDS)
  if (proxyKind) out.proxyKind = proxyKind
  const grade = readOneOf(search.grade, PROXY_GRADE_FILTERS)
  if (grade) out.grade = grade
  const proxySeller = readSearchText(search.proxySeller)
  if (proxySeller && proxySeller.length <= 120) out.proxySeller = proxySeller
  if (typeof search.country === "string" && /^[A-Z]{2}$/.test(search.country)) out.country = search.country
  const rack = search.rack === NO_GROUP ? NO_GROUP : id(search.rack)
  if (rack) out.rack = rack
  const list = readOneOf(search.list, RACK_LIST_TABS)
  if (list) out.list = list
  const status = readOneOf(search.status, PHONE_STATUS_FILTERS)
  if (status) out.status = status
  const phoneKind = readOneOf(search.phoneKind, PHONE_KINDS)
  if (phoneKind) out.phoneKind = phoneKind
  const carrier = readSearchText(search.carrier)
  if (carrier && carrier.length <= 120) out.carrier = carrier
  if (search.wipe === "needed") out.wipe = "needed"
  if (isNetwork(search.banned)) out.banned = search.banned
  const group = readOneOf(search.group, RACK_GROUPS)
  if (group) out.group = group
  if (isNetwork(search.app)) out.app = search.app
  if (isBanKind(search.kind)) out.kind = search.kind
  const phone = id(search.phone)
  if (phone) out.phone = phone
  const proxy = id(search.proxy)
  if (proxy) out.proxy = proxy
  const seller = readSearchText(search.seller)
  if (seller && seller.length <= 120) out.seller = seller
  const since = Number(search.since)
  if ((BAN_SINCE as readonly number[]).includes(since)) out.since = since as BanSince
  const email = id(search.email)
  if (email) out.email = email
  const emailState = readOneOf(search.emailState, EMAIL_STATES)
  if (emailState) out.emailState = emailState
  const numberBans = readOneOf(search.numberBans, NUMBER_BAN_FILTERS)
  if (numberBans) out.numberBans = numberBans
  const numberKind = readOneOf(search.numberKind, NUMBER_KINDS)
  if (numberKind) out.numberKind = numberKind
  const numberService = readOneOf(search.numberService, NUMBER_SERVICES)
  if (numberService) out.numberService = numberService
  return out
}

export function antiDetectSectionOf(search: AntiDetectSearch): AntiDetectSection {
  return search.section ?? "profiles"
}

/**
 * The address for a section picked in the Dashboards block: a fresh start in
 * that section, keeping only the project picked in the Projects block.
 */
export function antiDetectSectionSearch(section: AntiDetectSection, keep: Partial<AntiDetectSearch> = {}): AntiDetectSearch {
  return { section, ...keep }
}
