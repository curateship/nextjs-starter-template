import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ActivityIcon, ClipboardCopyIcon, GlobeIcon, Loader2Icon, PlayIcon, PlusIcon, RefreshCwIcon, UploadIcon } from "lucide-react"

import { ProxyRecord } from "@/components/anti-detect/proxy-record"
import { NewProxyDropdown } from "@/components/browser/new-proxy-dropdown"
import { ProxyGradeBadge } from "@/components/browser/proxy-grade-badge"
import { ProxyImportDialog } from "@/components/browser/proxy-import-dialog"
import { ProxyReplaceReport } from "@/components/browser/proxy-replace-report"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import { DroppingBadges, NAME_ROOM } from "@/components/content-app/dropping-badges"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip, CrmWideRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { countryName } from "@/lib/account-emails/mailbox"
import type { ProjectReach } from "@/lib/anti-detect/project-reach"
import { holdsJobs } from "@/lib/anti-detect/proxy-overview"
import { proxyTestOf } from "@/lib/anti-detect/rows"
import { PROXY_GRADE_FILTERS, type AntiDetectSearch, type ProxyGradeFilter, type ProxyTest } from "@/lib/anti-detect/search"
import {
  getProxyErrorMessage,
  loadProxies,
  releaseBadProxy,
  removeProxies,
  replaceProxies,
  runProxyTest,
  type ProxyView,
  type ReplaceOutcome,
} from "@/lib/api/browser/proxies"
import { appName } from "@/lib/bans/options"
import { isExpired } from "@/lib/browser/proxy-picks"
import { fullCheckFailedWords, fullCheckSummary, GRADE_RANK, GRADE_WORDS, hasSellerNote, sellerNote } from "@/lib/browser/proxy-quality"
import { addressWords, NOT_CHECKED_YET, PROXY_KIND_LABELS, proxyDeleteWords, proxyUsersText, renewalText } from "@/lib/browser/wording"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { PROXY_KINDS } from "@/lib/social/options"
import { showErrorToast } from "@/lib/toast/error-toast"

const COLUMNS = ["name", "grade", "endpoint", "test", "usedBy", "address", "cost"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "proxy", many: "proxies" }

const GRADE_FILTER_WORDS: Record<ProxyGradeFilter, string> = { ...GRADE_WORDS, unchecked: NOT_CHECKED_YET }

const nameOf = (proxy: ProxyView) => proxy.label || proxy.host

/** The country a proxy comes out in, from its last test, else as typed. */
function countryOf(proxy: ProxyView): string {
  return (proxy.lastTestResult?.ok ? proxy.lastTestResult.country : "") || proxy.country
}

/** Failed first when sorted, then untested, then working. */
const TEST_RANK: Record<ProxyTest, number> = { failed: 0, untested: 1, working: 2 }

function compare(a: ProxyView, b: ProxyView, column: Column): number {
  switch (column) {
    case "endpoint":
      return `${a.host}:${a.port}`.localeCompare(`${b.host}:${b.port}`)
    case "test":
      return TEST_RANK[proxyTestOf(a)] - TEST_RANK[proxyTestOf(b)]
    // Bad first when sorted up, then Watch, then not checked, then Good.
    case "grade":
      return (a.grade ? GRADE_RANK[a.grade] : 1.5) - (b.grade ? GRADE_RANK[b.grade] : 1.5)
    case "usedBy":
      return a.usedBy.length + a.usedByPhones.length - (b.usedBy.length + b.usedByPhones.length)
    case "address":
      return a.addresses.changesToday - b.addresses.changesToday
    // Soonest renewal first when sorting up, then by cost; unset last.
    case "cost":
      return (
        (a.renewsOn ?? "9999").localeCompare(b.renewsOn ?? "9999") ||
        (a.monthlyCost ?? Number.POSITIVE_INFINITY) - (b.monthlyCost ?? Number.POSITIVE_INFINITY)
      )
    default:
      return (a.label || a.host).localeCompare(b.label || b.host)
  }
}

const TEST_WORDS: Record<ProxyTest, string> = { working: "Working", failed: "Failed", untested: NOT_CHECKED_YET }

/**
 * The Anti Detect dashboard's Proxies: every proxy the browser profiles can go
 * out through, with its last test, the profiles using it, its outside address
 * and what it costs, in the shared list (`RecordsList`).
 *
 * - **The header's ⋮** holds Paste in a list and Replace every Bad proxy.
 *   Ticked rows get a Full check, one after another with a progress line, or
 *   are deleted.
 * - **Grade:** Good, Watch or Bad from every quality check
 *   (`workspace/docs/browser/proxy-quality.md`), its reasons on hover.
 * - **Right:** the open proxy (`ProxyRecord`), which offers what its row does.
 */
export function ProxiesSection({
  initial,
  search,
  reach,
  creating,
  onCreating,
  frame,
}: {
  initial: ProxyView[]
  search: AntiDetectSearch
  /** The project picked in the Projects block: only the proxies its profiles and phones go out through. */
  reach: ProjectReach | null
  /** New proxy's form, which the left panel's + opens too. */
  creating: boolean
  onCreating: (open: boolean) => void
  frame: CrmFrame
}) {
  const router = useRouter()
  // Its own copy, read again after a change; a new read of the route replaces it.
  const [proxies, setProxies] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-proxies", COLUMNS, { sort: "name", direction: "asc" })
  const [importing, setImporting] = React.useState(false)
  const [testingIds, setTestingIds] = React.useState<ReadonlySet<string>>(new Set())
  const [checking, setChecking] = React.useState<string | null>(null)
  // What the last Full check, or a copied seller note, came to: a quiet line kept with the list it was said
  // for, so filtering or searching takes it away (Polish/13 Parts 8 and 31).
  const [said, setSaid] = React.useState<{ line: string; listKey: string } | null>(null)
  const [replaced, setReplaced] = React.useState<ReplaceOutcome[] | null>(null)

  /** Reads the proxies again and shows them; the list read, or null when the read failed. */
  const reload = React.useCallback(async () => {
    try {
      const loaded = await loadProxies()
      setProxies(loaded)
      setError(null)
      // The left page's counts and Overview read the route's copy.
      void router.invalidate()
      return loaded
    } catch (failure) {
      setError(getProxyErrorMessage(failure))
      return null
    }
  }, [router, setProxies])
  const refresh = React.useCallback(async () => {
    await reload()
  }, [reload])

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return proxies
      .filter((proxy) => !reach || reach.proxies.has(proxy.id))
      .filter((proxy) => !search.test || proxyTestOf(proxy) === search.test)
      .filter((proxy) => !search.proxyKind || proxy.kind === search.proxyKind)
      .filter((proxy) => !search.grade || (proxy.grade ?? "unchecked") === search.grade)
      .filter((proxy) => !search.proxySeller || proxy.seller === search.proxySeller)
      .filter((proxy) => !search.country || countryOf(proxy) === search.country)
      .filter(
        (proxy) =>
          !needle ||
          proxy.label.toLowerCase().includes(needle) ||
          proxy.host.toLowerCase().includes(needle) ||
          [...proxy.usedBy, ...proxy.usedByPhones].some((user) => user.name.toLowerCase().includes(needle))
      )
      .sort((a, b) => sign * compare(a, b, sort) || nameOf(a).localeCompare(nameOf(b)))
  }, [direction, proxies, q, reach, search.country, search.grade, search.proxyKind, search.proxySeller, search.test, sort])
  const openProxy = proxies.find((proxy) => proxy.id === search.open) ?? null

  const listKey = `${q}|${search.test}|${search.proxyKind}|${search.grade}|${search.proxySeller}|${search.country}|${reach ? [...reach.proxies].join(",") : ""}`
  const work = useRecordWork({ describeError: getProxyErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    search,
    known: openProxy !== null,
    filterKey: listKey,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getProxyErrorMessage,
  })
  const ticked = proxies.filter((proxy) => list.ticked.includes(proxy.id))

  /**
   * One proxy's Full check. A failure pops up, or with `quiet` is handed back for a Full check of several to
   * say once at the end, so no failure replaces another (Polish/13 Part 8).
   */
  async function test(proxy: ProxyView, { quiet = false } = {}): Promise<string | null> {
    setTestingIds((current) => new Set(current).add(proxy.id))
    let failed: string | null = null
    try {
      const result = await runProxyTest(proxy.id)
      if (!result.ok) failed = fullCheckFailedWords(nameOf(proxy), result.error)
      await refresh()
    } catch (failure) {
      failed = fullCheckFailedWords(nameOf(proxy), getProxyErrorMessage(failure))
    } finally {
      setTestingIds((current) => {
        const next = new Set(current)
        next.delete(proxy.id)
        return next
      })
    }
    if (failed && !quiet) showErrorToast(failed)
    return failed
  }

  /**
   * Runs one proxy job with its words on the progress line, and never two at once (Polish/13 Part 24). False when
   * another job was running, so this click did nothing.
   */
  async function oneJob(words: string, job: () => Promise<void>): Promise<boolean> {
    if (checking) return false
    setSaid(null)
    setChecking(words)
    try {
      await job()
    } finally {
      setChecking(null)
    }
    return true
  }

  /**
   * Full check on the ticked rows, one after another, so the progress line counts them off (part 26). Every
   * failure is said in one error at the end, and a line says what they came out as (Polish/13 Part 8).
   */
  async function fullCheck(targets: ProxyView[]) {
    const failures: string[] = []
    const ran = await oneJob(`Checking 1 of ${targets.length}`, async () => {
      for (const [index, proxy] of targets.entries()) {
        setChecking(`Checking ${index + 1} of ${targets.length}: ${nameOf(proxy)}`)
        const failed = await test(proxy, { quiet: true })
        if (failed) failures.push(failed)
      }
    })
    if (!ran) return
    if (failures.length) showErrorToast(failures.join(" "))
    const fresh = await reload()
    if (fresh) {
      const grades = targets.map((target) => fresh.find((proxy) => proxy.id === target.id)?.grade ?? null)
      setSaid({ line: fullCheckSummary(grades), listKey })
    }
  }

  /** Replace it on one proxy, or on every Bad one; the report opens when it is done. */
  function replace(proxy: ProxyView | null) {
    return oneJob(proxy ? `Replacing ${nameOf(proxy)}…` : "Replacing every Bad proxy…", async () => {
      try {
        setReplaced(await replaceProxies(proxy?.id ?? null))
        await refresh()
      } catch (failure) {
        showErrorToast(getProxyErrorMessage(failure))
      }
    })
  }

  function release(proxy: ProxyView) {
    return oneJob(`Releasing ${nameOf(proxy)}'s accounts…`, async () => {
      try {
        await releaseBadProxy(proxy.id)
        await refresh()
      } catch (failure) {
        showErrorToast(getProxyErrorMessage(failure))
      }
    })
  }

  /** The failed checks with their times, ready to paste into the seller's support chat (part 54). */
  async function copyNote(proxy: ProxyView) {
    try {
      await navigator.clipboard.writeText(sellerNote(nameOf(proxy), `${proxy.host}:${proxy.port}`, proxy.lines))
      setSaid({ line: `Copied the note for ${nameOf(proxy)}.`, listKey })
    } catch {
      showErrorToast("This browser would not copy the note.")
    }
  }

  /** Delete, for one proxy or the ticked ones. The question names who goes out through them. */
  const deleteThese = (targets: ProxyView[], title: string) =>
    deleteAction({
      confirmLabel: targets.length === 1 ? "Delete proxy" : "Delete proxies",
      title,
      description: list.withElsewhere(
        proxyDeleteWords(
          [...new Set(targets.flatMap((proxy) => proxy.usedBy.map((user) => user.name)))],
          [...new Set(targets.flatMap((proxy) => proxy.usedByPhones.map((phone) => phone.name)))],
          targets.length > 1
        )
      ),
      describeError: getProxyErrorMessage,
      work: () =>
        list.deleteMany(async () => {
          const ids = targets.map((proxy) => proxy.id)
          await removeProxies(ids)
          return { done: ids, kept: [] }
        }),
    })

  /** What can be done to a proxy, from its row and its own footer. */
  const actionsOf = (proxy: ProxyView): RecordAction[] => [
    {
      tick: "check",
      label: "Full check",
      icon: ActivityIcon,
      primary: true,
      busy: testingIds.has(proxy.id),
      act: () => void test(proxy),
    },
    // Only when a check came back Bad or Watch: there is nothing to tell the seller otherwise (Part 31).
    ...(hasSellerNote(proxy.lines)
      ? [{ tick: "seller-note", label: "Copy a note for the seller", short: "Copy note", icon: ClipboardCopyIcon, act: () => void copyNote(proxy) }]
      : []),
    ...(proxy.usedBy.length ? [{ tick: "replace", label: "Replace it", short: "Replace", icon: RefreshCwIcon, act: () => void replace(proxy) }] : []),
    ...(holdsJobs(proxy)
      ? [{ tick: "release", label: "Release its accounts", short: "Release", icon: PlayIcon, act: () => void release(proxy) }]
      : []),
    deleteThese([proxy], `Delete ${nameOf(proxy)}?`),
  ]

  const sellers = [...new Set(proxies.map((proxy) => proxy.seller).filter(Boolean))].sort()
  const countries = [...new Set(proxies.map(countryOf).filter(Boolean))].sort()
  const filters = useListFilters({
    list: "proxies",
    search,
    clears: { project: undefined },
    fresh: initial,
    describeError: getProxyErrorMessage,
    filters: [
      { key: "test", label: "Last test", any: "All results", options: (Object.keys(TEST_WORDS) as ProxyTest[]).map((test) => [test, TEST_WORDS[test]]) },
      { key: "proxyKind", label: "Kind", any: "All kinds", options: PROXY_KINDS.map((kind) => [kind, PROXY_KIND_LABELS[kind]]) },
      { key: "grade", label: "Grade", any: "All grades", options: PROXY_GRADE_FILTERS.map((grade) => [grade, GRADE_FILTER_WORDS[grade]]) },
      ...(sellers.length ? [{ key: "proxySeller", label: "Seller", any: "All sellers", options: sellers.map((seller): [string, string] => [seller, seller]) }] : []),
      ...(countries.length
        ? [{ key: "country", label: "Country", any: "All countries", options: countries.map((country): [string, string] => [country, countryName(country)]) }]
        : []),
    ],
  })
  const narrowed = Boolean(q.trim() || filters.count || reach)
  const badCount = proxies.filter((proxy) => proxy.grade === "bad").length

  const middle = (
    <div className={`h-full min-h-0 ${NAME_ROOM}`}>
      <RecordsList<ProxyView, Column>
        name="anti-detect-proxies"
        list={list}
        rows={shown}
        heading={{ icon: GlobeIcon, label: "Proxies" }}
        search={{ value: q, label: "Search proxies by name, host or the profiles using them" }}
        filter={filters.filter}
        view={filters.view}
        primary={
          <NewProxyDropdown
            open={creating}
            onOpenChange={onCreating}
            onSaved={async (id) => {
              await refresh()
              list.open(id)
            }}
            trigger={
              <DashboardToolbarButton type="button">
                <PlusIcon className="size-4" />
                <span className="@max-3xl:sr-only">New proxy</span>
              </DashboardToolbarButton>
            }
          />
        }
        menuItems={[
          { label: "Paste in a list", icon: <UploadIcon className="size-4" />, onClick: () => setImporting(true) },
          ...(badCount
            ? [{ label: "Replace every Bad proxy", icon: <RefreshCwIcon className="size-4" />, onClick: () => void replace(null) }]
            : []),
        ]}
        above={
          error ? (
            <CrmWideRow>
              <ErrorRow message={error} onRetry={() => void refresh()} />
            </CrmWideRow>
          ) : checking ? (
            <CrmWideRow>
              <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
                <Loader2Icon className="size-4 animate-spin" />
                {checking}
              </p>
            </CrmWideRow>
          ) : said && said.listKey === listKey ? (
            <CrmWideRow>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {said.line}
              </p>
            </CrmWideRow>
          ) : undefined
        }
        main={{
          key: "name",
          label: "Proxy",
          cell: (proxy) => {
            const bannedOn = Object.keys(proxy.bannedOn).map(appName).sort()
            return {
              lead: <GlobeIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
              name: nameOf(proxy),
              // The red badge first and never dropped; the kind gives way before the name does (`dropping-badges.tsx`).
              children: (
                <>
                  {isExpired(proxy) ? <Chip className="shrink-0 whitespace-nowrap text-destructive">Expired</Chip> : null}
                  {/* Only on a narrow list. From the Grade column's width on, the list leaves it out (Tyler, 10 Dec
                      2026: "this donrt need to be ehre"), and the proxy's own record says "Banned on …". */}
                  {bannedOn.length ? (
                    <Chip className="shrink-0 whitespace-nowrap text-destructive @xl:hidden">
                      Banned<span className="sr-only"> on {bannedOn.join(", ")}</span>
                    </Chip>
                  ) : null}
                  <DroppingBadges>
                    <Chip muted className="hidden shrink-0 whitespace-nowrap @xl:inline-flex">
                      {PROXY_KIND_LABELS[proxy.kind]}
                    </Chip>
                  </DroppingBadges>
                </>
              ),
            }
          },
        }}
        columns={[
          {
            key: "grade",
            label: "Grade",
            className: "hidden md:hidden @xl:table-cell",
            cell: (proxy) => <ProxyGradeBadge grade={proxy.grade} reasons={proxy.gradeReasons} />,
          },
          // Each column comes in at the width where the name, its badges and the three icons still fit beside it.
          {
            key: "endpoint",
            label: "Endpoint",
            className: "hidden md:hidden @[85rem]:table-cell",
            cell: (proxy) => (
              <span className="font-mono text-xs">
                {proxy.host}:{proxy.port}
              </span>
            ),
          },
          {
            key: "test",
            label: "Test",
            className: "hidden md:hidden @[43rem]:table-cell",
            cell: (proxy) =>
              testingIds.has(proxy.id) ? (
                <span className="inline-flex items-center gap-1.5 text-xs">
                  <Loader2Icon className="size-3.5 animate-spin" />
                  Testing
                </span>
              ) : (
                <ProxyTestBadge result={proxy.lastTestResult} compact />
              ),
          },
          {
            key: "usedBy",
            label: "Used by",
            className: "hidden md:hidden @[53rem]:table-cell",
            cellClassName: "max-w-32",
            // One profile or phone by its name, more as a count; the names are in the record's Used by card (polish batch 13).
            cell: (proxy) => <span className="block truncate">{proxyUsersText(proxy) || <NoneCell />}</span>,
          },
          {
            key: "address",
            label: "Outside address",
            className: "hidden md:hidden @[73rem]:table-cell",
            cellClassName: "max-w-40",
            cell: (proxy) => <span className="block truncate text-xs">{addressWords(proxy.addresses)}</span>,
          },
          {
            key: "cost",
            label: "Cost",
            className: "hidden md:hidden @[61rem]:table-cell",
            cell: (proxy) => (
              <>
                <span className="block whitespace-nowrap">{proxy.monthlyCost === null ? <NoneCell /> : `$${proxy.monthlyCost.toFixed(2)} a month`}</span>
                {proxy.renewsOn ? <span className="block text-xs whitespace-nowrap">{renewalText(proxy.renewsOn)}</span> : null}
              </>
            ),
          },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={["check"]}
        bulk={{
          actions: [
            { tick: "check", label: "Full check", icon: ActivityIcon, act: () => void fullCheck(ticked) },
            deleteThese(ticked, `Delete ${list.these}?`),
          ],
        }}
        empty={
          narrowed ? (
            <NoMatches words={q} noun="proxies" onClear={filters.clearAll} />
          ) : (
            // The line names New proxy, so it carries it: on a phone the header's button is "+" alone.
            <InView>
              <EmptyLine
                line="No proxies yet. Add one with New proxy, or paste in a list from the ⋮, so browser profiles can go out through it."
                action={<EmptyLineButton label="New proxy" onClick={() => onCreating(true)} />}
              />
            </InView>
          )
        }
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
      label: "Proxy",
      showLabel: "Show the proxy",
      content: openProxy ? (
        <ProxyRecord key={openProxy.id} proxy={openProxy} actions={actionsOf(openProxy)} onChanged={refresh} />
      ) : (
        <EmptyRecord
          title="Proxy"
          icon={<GlobeIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Add a proxy with New proxy to see it here."}
          hideLabel="Hide the proxy"
        />
      ),
    },
    windows: (
      <>
        <ProxyImportDialog key={importing ? "import-open" : "import-closed"} open={importing} onClose={() => setImporting(false)} onImported={refresh} />
        <ProxyReplaceReport outcomes={replaced} onClose={() => setReplaced(null)} />
      </>
    ),
  })
}
