import { isExpired } from "@/lib/browser/proxy-picks"
import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ActivityIcon, ClipboardCopyIcon, GlobeIcon, Loader2Icon, PlayIcon, PlusIcon, RefreshCwIcon, Trash2Icon, UploadIcon } from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { ProxyRecord } from "@/components/anti-detect/proxy-record"
import { NewProxyDropdown } from "@/components/browser/new-proxy-dropdown"
import { ProxyGradeBadge } from "@/components/browser/proxy-grade-badge"
import { ProxyImportDialog } from "@/components/browser/proxy-import-dialog"
import { ProxyReplaceReport } from "@/components/browser/proxy-replace-report"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { ListHeader } from "@/components/content-app/list-header"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { DroppingBadges, NAME_ROOM } from "@/components/content-app/dropping-badges"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { TableCell } from "@/components/ui/table"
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
import { fullCheckFailedWords, fullCheckSummary, GRADE_RANK, GRADE_WORDS, hasSellerNote, sellerNote } from "@/lib/browser/proxy-quality"
import { appName } from "@/lib/bans/options"
import { addressWords, namesList, PROXY_KIND_LABELS, renewalText } from "@/lib/browser/wording"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { PROXY_KINDS } from "@/lib/social/options"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type Column = "name" | "grade" | "endpoint" | "test" | "usedBy" | "address" | "cost"

const GRADE_FILTER_WORDS: Record<ProxyGradeFilter, string> = { ...GRADE_WORDS, unchecked: "Not checked" }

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
      return a.usedBy.length - b.usedBy.length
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

const TEST_WORDS: Record<ProxyTest, string> = { working: "Working", failed: "Failed", untested: "Not tested yet" }

/**
 * The Anti Detect dashboard's Proxies (Tyler, 12 Nov 2026), where the
 * Proxies screen used to be: every proxy the browser profiles can go out
 * through, with its last test, the profiles using it, its outside address
 * and what it costs, in the dashboard's one header and table shape.
 *
 * - **Header:** search, Select, Filter (Test, Kind, Grade, Seller, Country),
 *   New proxy; its ⋮ holds Paste in a list and Replace every Bad proxy.
 *   Ticked rows get a Full check, one after another with a progress line, or
 *   are deleted.
 * - **Grade:** Good, Watch or Bad from every quality check
 *   (`workspace/docs/browser/proxy-quality.md`), its reasons on hover.
 * - **A row** opens the proxy on the right (`ProxyRecord`), where a dead-proxy
 *   notice in the bell leads. Its actions column tests it and has the bin.
 */
export function ProxiesSection({
  initial,
  search,
  reach,
  frame,
}: {
  initial: ProxyView[]
  search: AntiDetectSearch
  /** The project picked in the Projects block: only the proxies its profiles and phones go out through. */
  reach: ProjectReach | null
  frame: CrmFrame
}) {
  const router = useRouter()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  // Its own copy, read again after a change; a new read of the route replaces it.
  const [proxies, setProxies] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const q = search.q ?? ""

  const [sort, setSort] = React.useState<Column>("name")
  const [direction, setDirection] = React.useState<"asc" | "desc">("asc")
  const toggleSort = (column: Column) => {
    if (column === sort) setDirection(direction === "asc" ? "desc" : "asc")
    else {
      setSort(column)
      setDirection("asc")
    }
  }
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [creating, setCreating] = React.useState(false)
  const [importing, setImporting] = React.useState(false)
  const [deleteTargets, setDeleteTargets] = React.useState<ProxyView[]>([])
  const [deleting, setDeleting] = React.useState(false)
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
          proxy.usedBy.some((user) => user.name.toLowerCase().includes(needle))
      )
      .sort((a, b) => sign * compare(a, b, sort) || (a.label || a.host).localeCompare(b.label || b.host))
  }, [direction, proxies, q, reach, search.country, search.grade, search.proxyKind, search.proxySeller, search.test, sort])
  const ids = rows.map((proxy) => proxy.id)
  const openId = search.open
  const openProxy = proxies.find((proxy) => proxy.id === openId) ?? null

  // The right panel is never left empty: a filter that leaves the open proxy
  // out of the list opens the list's first row instead.
  const firstId = rows[0]?.id
  const openInList = Boolean(openId && rows.some((proxy) => proxy.id === openId))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  const listKey = `${q}|${search.test}|${search.proxyKind}|${search.grade}|${search.proxySeller}|${search.country}|${reach ? [...reach.proxies].join(",") : ""}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const selected = proxies.filter((proxy) => selection.selected.has(proxy.id))
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  /**
   * One proxy's Full check. A failure pops up, or with `quiet` is handed back for a Full check of several to
   * say once at the end, so no failure replaces another (Polish/13 Part 8).
   */
  async function test(proxy: ProxyView, { quiet = false } = {}): Promise<string | null> {
    setTestingIds((current) => new Set(current).add(proxy.id))
    let failed: string | null = null
    try {
      const result = await runProxyTest(proxy.id)
      if (!result.ok) failed = fullCheckFailedWords(proxy.label || proxy.host, result.error)
      await refresh()
    } catch (failure) {
      failed = fullCheckFailedWords(proxy.label || proxy.host, getProxyErrorMessage(failure))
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

  async function remove(targets: ProxyView[]) {
    setDeleting(true)
    try {
      await removeProxies(targets.map((proxy) => proxy.id))
      selection.clear()
      setDeleteTargets([])
      await refresh()
    } catch (failure) {
      showErrorToast(getProxyErrorMessage(failure))
    } finally {
      setDeleting(false)
    }
  }

  /**
   * Runs one proxy job with its words on the progress line, and never two at once (Polish/13 Part 24). False when
   * another job was running, so this press did nothing.
   */
  async function oneJob(words: string, work: () => Promise<void>): Promise<boolean> {
    // One proxy job at a time (Full check, Replace it, Release its accounts): a press while one runs does nothing.
    if (checking) return false
    setSaid(null)
    setChecking(words)
    try {
      await work()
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
        setChecking(`Checking ${index + 1} of ${targets.length}: ${proxy.label || proxy.host}`)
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
    return oneJob(proxy ? `Replacing ${proxy.label || proxy.host}…` : "Replacing every Bad proxy…", async () => {
      try {
        setReplaced(await replaceProxies(proxy?.id ?? null))
        await refresh()
      } catch (failure) {
        showErrorToast(getProxyErrorMessage(failure))
      }
    })
  }

  function release(proxy: ProxyView) {
    return oneJob(`Releasing ${proxy.label || proxy.host}'s accounts…`, async () => {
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
    const name = proxy.label || proxy.host
    const note = sellerNote(name, `${proxy.host}:${proxy.port}`, proxy.lines)
    try {
      await navigator.clipboard.writeText(note)
      setSaid({ line: `Copied the note for ${name}.`, listKey })
    } catch {
      showErrorToast("This browser would not copy the note.")
    }
  }

  /** What a proxy can do, for its right-click menu and its ⋮ on the right. */
  const actionsFor = (proxy: ProxyView): RowMenuItem[] => [
    { label: "Full check", icon: <ActivityIcon className="size-4" />, onSelect: () => void test(proxy) },
    // Only when a check came back Bad or Watch: there is nothing to tell the seller otherwise (Part 31).
    ...(hasSellerNote(proxy.lines)
      ? [{ label: "Copy a note for the seller", icon: <ClipboardCopyIcon className="size-4" />, onSelect: () => void copyNote(proxy) }]
      : []),
    ...(proxy.usedBy.length
      ? [{ label: "Replace it", icon: <RefreshCwIcon className="size-4" />, onSelect: () => void replace(proxy) }]
      : []),
    ...(holdsJobs(proxy)
      ? [{ label: "Release its accounts", icon: <PlayIcon className="size-4" />, onSelect: () => void release(proxy) }]
      : []),
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleteTargets([proxy]) },
  ]

  const losing = Array.from(new Set(deleteTargets.flatMap((proxy) => proxy.usedBy.map((user) => user.name))))
  const filterCount = [search.test, search.proxyKind, search.grade, search.proxySeller, search.country].filter(Boolean).length
  const sellers = [...new Set(proxies.map((proxy) => proxy.seller).filter(Boolean))].sort()
  const countries = [...new Set(proxies.map(countryOf).filter(Boolean))].sort()
  const badCount = proxies.filter((proxy) => proxy.grade === "bad").length

  const middle = (
    <div className={cn("@container flex h-full min-h-0 flex-col overflow-hidden bg-card", NAME_ROOM)}>
      <ListHeader
        tabs={<MiddleHeading icon={GlobeIcon} label="Proxies" />}
        end={<PanelReopenButton side="right" label="Show the proxy" />}
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={deleting}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      void fullCheck(selected)
                    }}
                  >
                    <ActivityIcon className="size-4 text-muted-foreground" />
                    Full check ticked
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      setDeleteTargets(selected)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for proxies"
        menuItems={[
          { label: "Paste in a list", icon: <UploadIcon className="size-4" />, onClick: () => setImporting(true) },
          ...(badCount
            ? [{ label: "Replace every Bad proxy", icon: <RefreshCwIcon className="size-4" />, onClick: () => void replace(null) }]
            : []),
        ]}
        search={{
          name: "proxy-search",
          label: "Search proxies by name, host or the profiles using them",
          placeholder: "Search proxies",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            count={filterCount}
            onClear={() => setListSearch({ test: undefined, proxyKind: undefined, grade: undefined, proxySeller: undefined, country: undefined })}
            save={null}
            contentClassName="w-60"
          >
            <FilterPick
              id="proxies-test"
              label="Last test"
              value={search.test}
              any="Any result"
              options={(Object.keys(TEST_WORDS) as ProxyTest[]).map((test) => [test, TEST_WORDS[test]])}
              onChange={(test) => setListSearch({ test })}
            />
            <FilterPick
              id="proxies-kind"
              label="Kind"
              value={search.proxyKind}
              any="Every kind"
              options={PROXY_KINDS.map((kind) => [kind, PROXY_KIND_LABELS[kind]])}
              onChange={(proxyKind) => setListSearch({ proxyKind })}
            />
            <FilterPick
              id="proxies-grade"
              label="Grade"
              value={search.grade}
              any="Every grade"
              options={PROXY_GRADE_FILTERS.map((grade) => [grade, GRADE_FILTER_WORDS[grade]])}
              onChange={(grade) => setListSearch({ grade })}
            />
            {sellers.length ? (
              <FilterPick
                id="proxies-seller"
                label="Seller"
                value={search.proxySeller}
                any="Every seller"
                options={sellers.map((seller) => [seller, seller])}
                onChange={(proxySeller) => setListSearch({ proxySeller })}
              />
            ) : null}
            {countries.length ? (
              <FilterPick
                id="proxies-country"
                label="Country"
                value={search.country}
                any="Every country"
                options={countries.map((country) => [country, country])}
                onChange={(country) => setListSearch({ country })}
              />
            ) : null}
          </FilterPopover>
        }
        primary={
          <NewProxyDropdown
            open={creating}
            onOpenChange={setCreating}
            onSaved={async (id) => {
              await refresh()
              pick(id)
            }}
            trigger={
              <DashboardToolbarButton type="button">
                <PlusIcon className="size-4" />
                <span className="@max-3xl:sr-only">New proxy</span>
              </DashboardToolbarButton>
            }
          />
        }
      />
      {error ? (
        <div className="px-6 py-3">
          <ErrorRow message={error} onRetry={() => void refresh()} />
        </div>
      ) : null}
      {checking ? (
        <p className="flex items-center gap-2 px-6 py-2 text-sm text-muted-foreground" aria-live="polite">
          <Loader2Icon className="size-4 animate-spin" />
          {checking}
        </p>
      ) : said && said.listKey === listKey ? (
        <p className="px-6 py-2 text-sm text-muted-foreground" aria-live="polite">
          {said.line}
        </p>
      ) : null}
      <CrmTable<Column>
        columns={[
          { key: "name", label: "Proxy", column: "main", className: "min-w-40" },
          { key: "grade", label: "Grade", column: "meta", className: "hidden md:hidden @md:table-cell" },
          // One step later than before the Grade column came, so a 1440 window does not scroll sideways.
          { key: "endpoint", label: "Endpoint", column: "meta", className: "hidden md:hidden @5xl:table-cell" },
          { key: "test", label: "Test", column: "meta", className: "hidden md:hidden @lg:table-cell" },
          { key: "usedBy", label: "Used by", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
          { key: "address", label: "Outside address", column: "meta", className: "hidden md:hidden @5xl:table-cell" },
          { key: "cost", label: "Cost", column: "preview", className: "hidden md:hidden @3xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        actions
        select={
          massSelect
            ? {
                noun: "proxies",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0
            ? null
            : proxies.length
              ? "No proxies match that."
              : (
                  // The line names New proxy, so it carries it: on a phone the header's button is "+" alone.
                  <InView>
                    <EmptyLine
                      line="No proxies yet. Add one with New proxy, or paste in a list from the ⋮, so browser profiles can go out through it."
                      action={<EmptyLineButton label="New proxy" onClick={() => setCreating(true)} />}
                    />
                  </InView>
                )
        }
      >
        {rows.map((proxy) => {
          const name = proxy.label || proxy.host
          const testing = testingIds.has(proxy.id)
          const bannedOn = Object.keys(proxy.bannedOn)
          return (
            <CrmTableRow
              key={proxy.id}
              open={proxy.id === openId}
              label={name}
              tick={{ shown: massSelect, ticked: selection.selected.has(proxy.id), onToggle: () => selection.toggle(proxy.id) }}
              onOpen={() => pick(proxy.id)}
              cog={{
                label: `Full check ${name}`,
                icon: testing ? <Loader2Icon className="size-4 animate-spin" /> : <ActivityIcon className="size-4" />,
                onPress: () => void test(proxy),
              }}
              onDelete={() => setDeleteTargets([proxy])}
              onRightClick={(x, y) => setRightClick({ id: proxy.id, x, y })}
            >
              <MainCell name={name}>
                {/* The red badge first and never dropped; the kind gives way before the name does (`dropping-badges.tsx`). */}
                {isExpired(proxy) ? (
                  <Chip className="shrink-0 whitespace-nowrap text-destructive">Expired</Chip>
                ) : null}
                {/* Beside the name only on a narrow list. From the Grade column's width on, the
                    list leaves it out (Tyler, 10 Dec 2026: "this donrt need to be ehre"), and
                    the proxy's own panel says "Banned on …". */}
                {bannedOn.length ? (
                  <Chip className="shrink-0 whitespace-nowrap text-destructive @md:hidden">
                    Banned on {bannedOn.map(appName).sort().join(", ")}
                  </Chip>
                ) : null}
                <DroppingBadges>
                  <Chip muted className="hidden shrink-0 whitespace-nowrap @xl:inline-flex">
                    {PROXY_KIND_LABELS[proxy.kind]}
                  </Chip>
                </DroppingBadges>
              </MainCell>
              <TableCell column="meta" className="hidden md:hidden @md:table-cell">
                <ProxyGradeBadge grade={proxy.grade} reasons={proxy.gradeReasons} />
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @5xl:table-cell">
                <span className="font-mono text-xs text-muted-foreground">
                  {proxy.host}:{proxy.port}
                </span>
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @lg:table-cell">
                {testing ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2Icon className="size-3.5 animate-spin" />
                    Testing
                  </span>
                ) : (
                  <ProxyTestBadge result={proxy.lastTestResult} compact />
                )}
              </TableCell>
              <TableCell column="meta" className="hidden max-w-48 text-sm md:hidden @2xl:table-cell">
                <span className="block truncate">
                  {/* One profile by its name, more as a count, as the Overview says it; the names are in the panel's
                      Used by card. "Sample profile 1, Sample profile 2 and 1 more" was cut by 145px (polish batch 13). */}
                  {proxy.usedBy.length === 1 ? (
                    proxy.usedBy[0].name
                  ) : proxy.usedBy.length ? (
                    `${proxy.usedBy.length} profiles`
                  ) : (
                    <span className="text-muted-foreground">None</span>
                  )}
                </span>
              </TableCell>
              <TableCell column="meta" className="hidden max-w-56 text-xs text-muted-foreground md:hidden @5xl:table-cell">
                <span className="block truncate">{addressWords(proxy.addresses)}</span>
              </TableCell>
              <TableCell column="preview" className="hidden md:hidden @3xl:table-cell">
                <span className="block whitespace-nowrap">
                  {proxy.monthlyCost === null ? <span className="text-muted-foreground">No cost set</span> : `$${proxy.monthlyCost.toFixed(2)} a month`}
                </span>
                {proxy.renewsOn ? <span className="block text-xs whitespace-nowrap text-muted-foreground">{renewalText(proxy.renewsOn)}</span> : null}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={(() => {
            const proxy = proxies.find((each) => each.id === rightClick.id)
            return proxy ? actionsFor(proxy) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Proxy",
      showLabel: "Show the proxy",
      content: openProxy ? (
        <ProxyRecord
          key={openProxy.id}
          proxy={openProxy}
          testing={testingIds.has(openProxy.id)}
          actions={actionsFor(openProxy)}
          onTest={() => void test(openProxy)}
          onChanged={refresh}
        />
      ) : (
        <EmptyRecord
          title="Proxy"
          icon={<GlobeIcon aria-hidden />}
          line={proxies.length ? "Click a proxy to see it here." : "Add a proxy with New proxy to see it here."}
          hideLabel="Hide the proxy"
        />
      ),
    },
    windows: (
      <>
        <ProxyImportDialog key={importing ? "import-open" : "import-closed"} open={importing} onClose={() => setImporting(false)} onImported={refresh} />
        <ProxyReplaceReport outcomes={replaced} onClose={() => setReplaced(null)} />
        <ConfirmDialog
          open={deleteTargets.length > 0}
          onOpenChange={(next) => {
            if (!next) setDeleteTargets([])
          }}
          title={deleteTargets.length === 1 ? `Delete ${deleteTargets[0].label || deleteTargets[0].host}?` : `Delete ${deleteTargets.length} proxies?`}
          description={
            losing.length
              ? `${namesList(losing)} ${losing.length === 1 ? "uses" : "use"} ${deleteTargets.length === 1 ? "it" : "them"}, and will go out from this computer's own address until given another proxy. An open browser keeps the old proxy until it is closed.`
              : "No browser profile uses them, so nothing else changes."
          }
          confirmLabel={deleteTargets.length === 1 ? "Delete proxy" : "Delete proxies"}
          loading={deleting}
          onConfirm={() => void remove(deleteTargets)}
        />
      </>
    ),
  })
}
