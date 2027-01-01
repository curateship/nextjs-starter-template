import * as React from "react"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import {
  AppWindowIcon,
  BanIcon,
  CalendarIcon,
  FileTextIcon,
  FolderIcon,
  GaugeIcon,
  GlobeIcon,
  HourglassIcon,
  ListXIcon,
  MailIcon,
  MonitorIcon,
  NetworkIcon as OperatorIcon,
  ShapesIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  StoreIcon,
  UndoIcon,
  UserIcon,
} from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { AddressText } from "@/components/content-app/address-text"
import { useListFilters, type ListFilter } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { BanCard } from "@/components/social/accounts/ban-card"
import { NetworkIcon } from "@/components/social/network-icon"
import { banWho } from "@/lib/anti-detect/rows"
import { BAN_SINCE, type AntiDetectSearch } from "@/lib/anti-detect/search"
import type { BanRow, BansPage } from "@/lib/api/bans"
import { getRedditAccountsErrorMessage, letRedditAccountRunAgain } from "@/lib/api/social/reddit-accounts"
import { appName, BAN_KIND_LABELS, BAN_KINDS } from "@/lib/bans/options"
import { checkName, GRADE_WORDS, type ProxyGrade } from "@/lib/browser/proxy-quality"
import { NOT_CHECKED_YET, PROXY_KIND_LABELS } from "@/lib/browser/wording"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { narrowerThan, useBoxWidth } from "@/lib/content-app/use-box-width"
import { formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { isNetwork, NETWORK_NAMES, NETWORKS } from "@/lib/social/networks"
import type { ProxyKind } from "@/lib/social/options"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const COLUMNS = ["account", "at", "app", "kind", "where", "proxy", "email", "appeal", "after"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "ban", many: "bans" }

const DAY_MS = 86_400_000

function compare(a: BanRow, b: BanRow, column: Column): number {
  switch (column) {
    case "app":
      return appName(a.app).localeCompare(appName(b.app))
    case "account":
      return (a.handle || "~").localeCompare(b.handle || "~")
    case "kind":
      return BAN_KIND_LABELS[a.kind].localeCompare(BAN_KIND_LABELS[b.kind])
    case "at":
      return new Date(a.at).getTime() - new Date(b.at).getTime()
    // Every heading sorts, by the words its column shows (Tyler, 1 Dec 2026: "Every table header should be sortable").
    case "where":
      return whereWords(a).localeCompare(whereWords(b))
    case "proxy":
      return proxyWords(a).localeCompare(proxyWords(b))
    case "email":
      return (a.email?.address ?? "~").localeCompare(b.email?.address ?? "~")
    case "appeal":
      return appealWords(a).localeCompare(appealWords(b))
    case "after":
      return afterWords(a).localeCompare(afterWords(b))
    default:
      return new Date(a.at).getTime() - new Date(b.at).getTime()
  }
}

const whereWords = (row: BanRow) => (row.phone ? row.phone.name : (row.profile?.name ?? "Browser profile"))
const proxyWords = (row: BanRow) => (row.proxy ? row.proxy.label : row.simCarrier ? `SIM: ${row.simCarrier}` : "None")

const appealWords = (row: BanRow) =>
  !row.appeal ? "None" : row.appeal.answer === "won" ? "Won" : row.appeal.answer === "lost" ? "Lost" : "Waiting"

/**
 * The kind, with a ban that is recorded and not counted saying so in the same words: "Mailbox disabled · not
 * counted". It was a badge beside the account's name, which left no room for the name (polish batch 7).
 */
const kindWords = (row: BanRow) => (row.counts ? BAN_KIND_LABELS[row.kind] : `${BAN_KIND_LABELS[row.kind]} · not counted`)

/** When, in the words the other lists use ("Yesterday", "3 days ago"); the ban's right panel keeps the exact time. */
const whenWords = (row: BanRow) => listTimeText(row.at)

/** Under this width no column shows, so a row says what happened under its name (`@md`, 28rem). */
const COLUMNS_FROM_PX = 448

const afterWords = (row: BanRow) =>
  row.cleanedUpAt ? "Cleaned up" : row.letRunAt ? "Let run again" : row.looksBackAt ? "Looks back" : row.stopped ? "Stopped" : "Retired"

/**
 * The Anti Detect dashboard's Bans: every ban in one shared list
 * (`RecordsList`), to spot patterns. The brake, the screens Content is asking
 * about and the sellers are on Overview.
 *
 * - **No Select:** nobody changes bans in bulk. The project comes from the
 *   Projects block.
 * - **Right:** the open ban (`BanRecord`): its picture, the screen's words,
 *   the appeal, Clean up or Let it run again, and the phone's last 20 actions
 *   before it.
 */
export function BansSection({
  page,
  search,
  projectId,
  frame,
}: {
  page: BansPage
  search: AntiDetectSearch
  /** The project picked in the Projects block: only its accounts' bans. */
  projectId: string
  frame: CrmFrame
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>(
    "content-bans",
    COLUMNS,
    { sort: "at", direction: "desc" },
    (column) => (column === "at" ? "desc" : "asc")
  )
  // "Last 30 days" counts from when the section was opened, so a list does not shift while it is read.
  const [openedAt] = React.useState(() => Date.now())
  const refresh = React.useCallback(async () => {
    await router.invalidate()
  }, [router])

  const options = React.useMemo(() => {
    const phones = new Map<string, string>()
    const proxies = new Map<string, string>()
    const sellers = new Set<string>()
    const emails = new Map<string, string>()
    for (const row of page.bans) {
      if (row.email?.id) emails.set(row.email.id, row.email.address)
      if (row.phone) phones.set(row.phone.id, row.phone.name)
      if (row.proxy) proxies.set(row.proxy.id, row.proxy.label)
      if (row.seller) sellers.add(row.seller)
    }
    // A value in the address that is not among them stays as a choice, so a filter never changes on its own.
    if (search.phone && !phones.has(search.phone)) phones.set(search.phone, "A phone with no bans")
    if (search.proxy && !proxies.has(search.proxy)) proxies.set(search.proxy, "A proxy with no bans")
    if (search.seller) sellers.add(search.seller)
    if (search.email && !emails.has(search.email)) emails.set(search.email, "An email with no bans")
    const list = (map: Map<string, string>): [string, string][] => [...map].sort((a, b) => a[1].localeCompare(b[1]))
    return {
      phones: list(phones),
      proxies: list(proxies),
      sellers: [...sellers].sort((a, b) => a.localeCompare(b)).map((name): [string, string] => [name, name]),
      emails: list(emails),
    }
  }, [page.bans, search.email, search.phone, search.proxy, search.seller])

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const since = search.since ? openedAt - search.since * DAY_MS : null
    return page.bans
      .filter((row) => {
        if (projectId && row.project?.id !== projectId) return false
        if (search.app && row.app !== search.app) return false
        if (search.kind && row.kind !== search.kind) return false
        if (search.phone && row.phone?.id !== search.phone) return false
        if (search.proxy && row.proxy?.id !== search.proxy) return false
        if (search.seller && row.seller.toLowerCase() !== search.seller.toLowerCase()) return false
        // The email the ban copied when it happened (Emails task, part 1).
        if (search.email && row.email?.id !== search.email) return false
        if (since !== null && new Date(row.at).getTime() < since) return false
        if (!needle) return true
        return [banWho(row), row.seller, row.phone?.name ?? "", row.proxy?.label ?? "", row.words].some((text) =>
          text.toLowerCase().includes(needle)
        )
      })
      .sort((a, b) => sign * compare(a, b, sort))
  }, [direction, openedAt, page.bans, projectId, q, search.app, search.kind, search.email, search.phone, search.proxy, search.seller, search.since, sort])
  const openBan = page.bans.find((row) => row.id === search.open) ?? null

  const filterKey = [q, projectId, search.app, search.kind, search.phone, search.proxy, search.seller, search.since, search.email].join("|")
  const work = useRecordWork({ describeError: getRedditAccountsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf: banWho,
    search,
    known: openBan !== null,
    filterKey,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getRedditAccountsErrorMessage,
  })
  const seen = (key: string, label: string, any: string, choices: [string, string][]): ListFilter[] =>
    choices.length ? [{ key, label, any, options: choices }] : []
  const filters = useListFilters({
    list: "bans",
    search,
    clears: { project: undefined },
    fresh: page,
    describeError: getRedditAccountsErrorMessage,
    filters: [
      { key: "app", label: "App", any: "All apps", options: NETWORKS.map((network) => [network, NETWORK_NAMES[network]]) },
      { key: "kind", label: "Kind", any: "All kinds", options: BAN_KINDS.map((kind) => [kind, BAN_KIND_LABELS[kind]]) },
      ...seen("phone", "Phone", "All phones", options.phones),
      ...seen("proxy", "Proxy", "All proxies", options.proxies),
      ...seen("seller", "Seller", "All sellers", options.sellers),
      ...seen("email", "Email", "All emails", options.emails),
      { key: "since", label: "When", any: "All time", options: BAN_SINCE.map((days) => [String(days), `Last ${days} days`]) },
    ],
  })

  /** What can be done to a ban, from its row and its own footer. It opens in this tab, so it has no arrow. */
  const actionsOf = (row: BanRow): RecordAction[] => {
    const { account } = row
    if (!account) return []
    return [
      {
        tick: "account",
        label: "Open account",
        short: "Account",
        icon: UserIcon,
        primary: true,
        act: () => void navigate({ to: "/admin/projects", search: { section: "accounts", open: account.id } }),
      },
    ]
  }
  const [listBox, listWidth] = useBoxWidth()
  const onPhone = narrowerThan(listWidth, COLUMNS_FROM_PX)
  const narrowed = Boolean(q.trim() || filters.count || projectId)

  const middle = (
    // On a phone the line under a name wraps rather than cutting its date, "2 weeks ..." (Tyler, 19 Dec 2026).
    // The cell is the shell's, so it is asked for from here.
    <div ref={listBox} className="h-full min-h-0 [&_[data-row-name]+span]:line-clamp-none [&_[data-row-name]+span]:break-normal">
      <RecordsList<BanRow, Column>
        name="anti-detect-bans"
        list={list}
        rows={shown}
        heading={{ icon: BanIcon, label: "Bans" }}
        search={{ value: q, label: "Search bans by account, seller, phone, proxy or the screen's words" }}
        filter={filters.filter}
        main={{
          key: "account",
          label: "Account",
          cell: (row) => ({
            lead: isNetwork(row.app) ? <NetworkIcon network={row.app} /> : <BanIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
            name: banWho(row),
            // On a phone, where no column shows, the line under the name says what happened and when.
            line: onPhone ? `${appName(row.app)} · ${kindWords(row)} · ${whenWords(row)}` : undefined,
          }),
        }}
        // Each column is as wide as its words (`TIGHT_COLUMN`) and comes in at the width where it fits beside the
        // account's name with the ones before it, so the name is never squeezed and nothing is cut at the edge.
        columns={[
          { key: "at", label: "When", className: cn(TIGHT_COLUMN, "hidden md:hidden @xl:table-cell"), cellClassName: "whitespace-nowrap text-muted-foreground", cell: whenWords },
          { key: "app", label: "App", className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"), cell: (row) => appName(row.app) },
          {
            key: "kind",
            label: "Kind",
            className: cn(TIGHT_COLUMN, "hidden md:hidden @md:table-cell"),
            cell: (row) => <StatusLabel tone={row.counts ? "wrong" : "quiet"}>{kindWords(row)}</StatusLabel>,
          },
          {
            key: "where",
            label: "Phone or profile",
            className: cn(TIGHT_COLUMN, "hidden md:hidden @4xl:table-cell"),
            cellClassName: "max-w-40",
            cell: (row) => (
              <span className="flex min-w-0 items-center gap-1.5">
                {row.phone ? <SmartphoneIcon className="size-3.5 shrink-0" aria-hidden /> : null}
                <span className="truncate">{whereWords(row)}</span>
              </span>
            ),
          },
          {
            key: "proxy",
            label: "Proxy or SIM",
            className: cn(TIGHT_COLUMN, "hidden md:hidden @7xl:table-cell"),
            cellClassName: "max-w-40",
            cell: (row) => (row.proxy || row.simCarrier ? <span className="block truncate">{proxyWords(row)}</span> : <NoneCell />),
          },
          {
            key: "email",
            label: "Email",
            className: cn(TIGHT_COLUMN, "hidden md:hidden @6xl:table-cell"),
            cellClassName: "max-w-48",
            cell: (row) => (row.email ? <span className="block truncate">{row.email.address}</span> : <NoneCell />),
          },
          { key: "appeal", label: "Appeal", className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell"), cell: (row) => (row.appeal ? appealWords(row) : <NoneCell />) },
          { key: "after", label: "After", className: cn(TIGHT_COLUMN, "hidden md:hidden @7xl:table-cell"), cell: afterWords },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={["account"]}
        bulk={null}
        empty={narrowed ? <NoMatches words={q} noun="bans" onClear={filters.clearAll} /> : "No account has been banned yet."}
        pager={pager}
      />
    </div>
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Ban",
      showLabel: "Show the ban",
      content: openBan ? (
        <BanRecord key={openBan.id} row={openBan} actions={actionsOf(openBan)} onChanged={refresh} />
      ) : (
        <EmptyRecord title="Ban" icon={<BanIcon aria-hidden />} line={narrowed ? NO_MATCH_LINE : "No account has been banned yet."} hideLabel="Hide the ban" />
      ),
    },
  })
}

/** A ban that counts is red, and one only kept on record is grey. */
const KEPT_ON_RECORD = "Kept on record. It does not count toward pausing every account on this app, or keeping the phone off it."

/**
 * One ban on the right, in the shared record: who and where, what the proxy's
 * checks said then (Proxy quality, part 60), then the ban card with its
 * picture, the screen's words, the appeal, Clean up or Let it run again, and
 * the phone's last 20 actions before it. Open the account goes to the account
 * on the Projects dashboard, where its own history is.
 */
function BanRecord({ row, actions, onChanged }: { row: BanRow; actions: RecordAction[]; onChanged: () => Promise<void> }) {
  const name = banWho(row)
  const then = row.proxyAtBan

  async function runAgain() {
    if (!row.account) return
    try {
      await letRedditAccountRunAgain(row.account.id)
      await onChanged()
    } catch (failure) {
      showErrorToast(getRedditAccountsErrorMessage(failure))
    }
  }

  // What the proxy's checks said then. One or two lines never make a tab.
  const ownTab = Boolean(then && (then.kind || then.fraudScore !== null || then.network))
  const proxyLines = then ? (
    <>
      <PropertyFact icon={<ShieldCheckIcon />} label="Proxy's grade" value={then.grade ? GRADE_WORDS[then.grade as ProxyGrade] ?? then.grade : NOT_CHECKED_YET} tone={then.grade ? "plain" : "empty"} />
      {then.kind ? <PropertyFact icon={<ShapesIcon />} label="Proxy's kind" value={PROXY_KIND_LABELS[then.kind as ProxyKind] ?? then.kind} /> : null}
      {then.fraudScore !== null ? <PropertyFact icon={<GaugeIcon />} label="Fraud score" value={`${then.fraudScore} out of 100`} /> : null}
      {then.network ? <PropertyFact icon={<OperatorIcon />} label="Network" value={then.network} /> : null}
      <Fact icon={<ListXIcon />} label="Failing checks" value={then.failedChecks.map(checkName).join(", ")} />
    </>
  ) : null

  return (
    <RecordFrame
      avatar={isNetwork(row.app) ? <NetworkIcon network={row.app} /> : <BanIcon aria-hidden />}
      title={name}
      line={`${appName(row.app)} · ${whenWords(row)}`}
      status={{ label: kindWords(row), dot: STATUS_DOT[row.counts ? "wrong" : "quiet"] }}
      hideLabel="Hide the ban"
      body={
        <>
          <RecordDetails
            storageId="anti-detect-ban-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyFact icon={<AppWindowIcon />} label="App" value={appName(row.app)} />
                    <PropertyFact icon={<BanIcon />} label="Kind" value={kindWords(row)} tip={row.counts ? undefined : KEPT_ON_RECORD} />
                    <PropertyFact icon={<CalendarIcon />} label="When" value={formatDateTime(row.at)} />
                    <PropertyFact icon={row.phone ? <SmartphoneIcon /> : <MonitorIcon />} label={row.phone ? "Phone" : "Profile"} value={whereWords(row)} />
                    <Fact icon={<GlobeIcon />} label="Proxy or SIM" value={row.proxy || row.simCarrier ? proxyWords(row) : null} />
                    <Fact
                      icon={<MailIcon />}
                      label="Email"
                      value={
                        row.email?.id ? (
                          <Link to="/admin/anti-detect" search={{ section: "emails", open: row.email.id }} className="hover:underline">
                            <AddressText text={row.email.address} />
                          </Link>
                        ) : row.email?.address ? (
                          <AddressText text={row.email.address} />
                        ) : null
                      }
                    />
                    <PropertyFact icon={<HourglassIcon />} label="Age then" value={row.ageDays === null ? "Not known" : `${row.ageDays} ${plural(row.ageDays, "day")}`} tone={row.ageDays === null ? "empty" : "plain"} />
                    <PropertyFact icon={<FileTextIcon />} label="Posts that week" value={row.postsWeek.toLocaleString()} tip="In the seven days before the ban." />
                    <Fact icon={<StoreIcon />} label="Seller" value={row.seller} />
                    <Fact icon={<FolderIcon />} label="Project" value={row.project?.name} />
                    <PropertyFact icon={<UndoIcon />} label="After the ban" value={afterWords(row)} />
                    {ownTab ? null : proxyLines}
                  </PropertyRows>
                ),
              },
              ownTab && { key: "proxy", name: "Proxy", lines: <PropertyRows>{proxyLines}</PropertyRows> },
            ]}
          />
          <BanCard
            ban={{
              id: row.id,
              kind: row.kind,
              at: row.at,
              words: row.words,
              hasPicture: row.hasPicture,
              appealedAt: row.appeal?.at ?? null,
              appealNote: row.appeal?.note ?? "",
              appealAnswer: row.appeal?.answer ?? "",
            }}
            accountName={name}
            stopped={row.stopped}
            cleanUpHeldBack={row.cleanUpHeldBack}
            phoneId={row.phone?.id ?? null}
            accountId={row.account?.id ?? null}
            onRunAgain={row.account ? runAgain : null}
            onChanged={onChanged}
            showActionsBefore
          />
        </>
      }
      footer={actions.length ? <RecordFooter kind="anti-detect-ban" defaults={["account"]} label="More for this ban" actions={actions} /> : undefined}
    />
  )
}

/** A line that reads None when there is nothing. */
function Fact({ value, ...look }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return <PropertyFact {...look} value={value || "None"} tone={value ? "plain" : "empty"} />
}
