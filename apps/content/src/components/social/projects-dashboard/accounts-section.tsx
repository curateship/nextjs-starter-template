import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  HandHelpingIcon,
  KeyRoundIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  ScanSearchIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"

import { askAction } from "@/components/content-app/ask-action"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { type ListFilter, useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmWideRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { ViewMenu } from "@/components/shared/view-menu"
import { AccountRecord, accountName, pausedWords } from "@/components/social/accounts/account-record"
import { AccountStatusBadge } from "@/components/social/accounts/account-status-badge"
import { AddAccountDialog } from "@/components/social/accounts/add-account-dialog"
import { HELP_POSTS_WIDTH, HelpPosts } from "@/components/social/accounts/help-posts"
import { RetireForm } from "@/components/social/accounts/retire-form"
import { MediumSignInForm } from "@/components/social/medium/medium-sign-in-button"
import { NetworkIcon } from "@/components/social/network-icon"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  checkRedditAccounts,
  getRedditAccountsErrorMessage,
  loadRedditAccounts,
  markRedditAccountImportant,
  moveRedditAccountToPhone,
  pauseRedditAccounts,
  retireRedditAccounts,
  setRedditAccountPassword,
  setRedditAccountsStatus,
  setRedditAccountTwoFactor,
  type BulkAnswer,
  type RedditAccountRow,
  type RedditAccountsPage,
} from "@/lib/api/social/reddit-accounts"
import { actOnXAccount, getXErrorMessage } from "@/lib/api/social/x"
import { RETIRED_REASON_LABELS, RETIRED_REASONS } from "@/lib/bans/options"
import { commentingAddress } from "@/lib/content-app/commenting-search"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useStartNew } from "@/lib/content-app/start-new"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import {
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_LABELS,
  accountStatusText,
  MISSING_DETAILS,
  MISSING_DETAIL_WORDS,
  UNKNOWN_STATUS_LABEL,
  type AccountStatus,
} from "@/lib/social/account-status"
import { IMPORTANCE_WORDS } from "@/lib/social/importance"
import { isNetwork, NETWORK_NAMES, NETWORKS, type Network } from "@/lib/social/networks"
import { REASON_NOT_RECORDED, type ProjectsSearch } from "@/lib/social/projects-dashboard-search"
import { cn } from "@/lib/utils"

const COLUMNS = ["account", "status", "project", "runsOn", "comments", "last"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "account", many: "accounts" }

/** Status order when sorting: the five in Tyler's order, then never read. */
const STATUS_ORDER: Record<AccountStatus, number> = { warming_up: 0, ready: 1, working: 2, at_risk: 3, banned: 4 }
const ALL = "all"

/** The header's tabs after All: YouTube first, then the other networks in their usual order. */
const TAB_NETWORKS: readonly Network[] = ["youtube", ...NETWORKS.filter((network) => network !== "youtube")]
const time = (value: Date | string | null) => (value ? new Date(value).getTime() : Number.NEGATIVE_INFINITY)
const directionFor = (column: Column) => (column === "last" ? "desc" : "asc")

const folderOf = (row: RedditAccountRow) => row.profile?.folder ?? row.phone?.folder ?? null

/** What a change to many answers, as the list reads it. `reason` is why one is left out. */
const bulkChange = async (answer: Promise<BulkAnswer>, reason: string) => {
  const { completed, skipped } = await answer
  return { done: completed, same: [], kept: skipped.map((id) => ({ id, reason })) }
}

/**
 * The Accounts section (Tyler, 12 Nov 2026): every account on every platform,
 * in the shared list (`RecordsList`; `workspace/docs/reddit/accounts-dashboard.md`).
 *
 * - **Header:** a tab per network, All first, then YouTube, then the rest
 *   (Tyler, 26 Nov 2026: "we need tabs for all the networks starting with
 *   "All" then "Youtube""); search, Select, Filter with its saved views, and
 *   New account.
 * - **Table:** each account's name and platform, its status, project, where
 *   it runs and its last comment or post, under its profile's or phone's
 *   folder when there are folders. A double click on a Reddit account opens
 *   its comments on Sent.
 * - **Right:** the account (`AccountRecord`), which offers what its row does.
 *
 * On a project's page `projectId` narrows the list to that project's accounts.
 */
export function AccountsSection({
  initial,
  projects,
  search,
  projectId,
  frame,
  tabs: networkTabs,
}: {
  initial: RedditAccountsPage
  projects: { id: string; name: string }[]
  search: ProjectsSearch
  projectId: string
  frame: CrmFrame
  /**
   * In Content, a network's own tab row on a project's page, which the
   * Accounts tab sits in (`workspace/docs/content-app.md`, "Voices and
   * Accounts on each network"). It takes the place of the per-network tabs,
   * since the network is fixed there.
   */
  tabs?: React.ReactNode
}) {
  const router = useRouter()
  const setListSearch = useListSearchNavigate()
  const retiredTab = search.show === "retired"
  const [inUsePage, setInUsePage] = React.useState(initial)
  // Read with the retired accounts only once the Retired tab, or a link to a retired account, asks.
  const [allPage, setAllPage] = React.useState<RedditAccountsPage | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const page = retiredTab ? allPage : inUsePage
  const q = search.q ?? ""
  const { sort, direction, toggleSort, pickSort } = useRememberedTableSort<Column>("content-accounts", COLUMNS, { sort: "account", direction: "asc" }, directionFor)
  const [adding, setAdding] = useStartNew("accounts")
  const [runOnX] = useAsyncAction(getXErrorMessage)

  const refresh = React.useCallback(async () => {
    try {
      const [inUse, all] = await Promise.all([loadRedditAccounts(false), allPage || retiredTab ? loadRedditAccounts(true) : null])
      setInUsePage(inUse)
      if (all) setAllPage(all)
      setError(null)
      // The left page's counts and Overview read the route's copy.
      void router.invalidate()
    } catch (failure) {
      setError(getRedditAccountsErrorMessage(failure))
    }
  }, [allPage, retiredTab, router])

  React.useEffect(() => {
    if (!retiredTab || allPage) return
    let live = true
    loadRedditAccounts(true).then(
      (next) => {
        if (live) setAllPage(next)
      },
      (failure: unknown) => {
        if (live) setError(getRedditAccountsErrorMessage(failure))
      }
    )
    return () => {
      live = false
    }
  }, [allPage, retiredTab])

  // A link to a retired account (from the Bans dashboard or a phone's
  // History tab) finds it only with the retired accounts read, so they are
  // read once and the Retired tab opens on it. Until that read is back, the
  // first row does not take the link's place.
  const openId = search.open
  const [lookup, setLookup] = React.useState<"looking" | "done">(() =>
    !retiredTab && openId && !inUsePage.accounts.some((row) => row.id === openId) ? "looking" : "done"
  )
  React.useEffect(() => {
    if (lookup !== "looking") return
    let live = true
    loadRedditAccounts(true)
      .then(
        (next) => {
          if (!live || !next.accounts.some((row) => row.id === openId && row.retiredAt)) return
          setAllPage(next)
          setListSearch({ show: "retired" })
        },
        () => {}
      )
      .finally(() => {
        if (live) setLookup("done")
      })
    return () => {
      live = false
    }
  }, [lookup, openId, setListSearch])

  const accounts = React.useMemo(
    () => (page?.accounts ?? []).filter((row) => Boolean(row.retiredAt) === retiredTab),
    [page, retiredTab]
  )
  const tags = React.useMemo(
    () => [...new Set(accounts.flatMap((row) => row.profile?.tags ?? row.phone?.tags ?? []))].sort((a, b) => a.localeCompare(b)),
    [accounts]
  )

  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const needle = q.trim().toLowerCase()
    return accounts
      .filter((row) => !projectId || row.project?.id === projectId)
      .filter((row) => !search.platform || row.platform === search.platform)
      .filter((row) => !search.status || (search.status === "unknown" ? !row.status.status : row.status.status === search.status))
      .filter((row) => !search.importance || row.importance === search.importance)
      .filter((row) => !search.tag || (row.profile?.tags ?? row.phone?.tags ?? []).includes(search.tag))
      // What it has no copy of, whichever line its row is showing (Features/16, Part 10). A retired account has none.
      .filter((row) => retiredTab || !search.missing || row.missing.includes(search.missing))
      .filter(
        (row) =>
          !retiredTab ||
          !search.reason ||
          row.retiredReason.key === (search.reason === REASON_NOT_RECORDED ? "" : search.reason)
      )
      .filter(
        (row) =>
          !needle ||
          [row.handle, row.project?.name, row.profile?.name, row.phone?.name, row.voice?.name]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(needle))
      )
      .sort((a, b) => {
        // Each folder's accounts together, by the folder's name, and the ones in none last.
        const [one, other] = [folderOf(a)?.name, folderOf(b)?.name]
        if (one !== other) return one === undefined ? 1 : other === undefined ? -1 : one.localeCompare(other)
        switch (sort) {
          case "status":
            return ((a.status.status ? STATUS_ORDER[a.status.status] : 5) - (b.status.status ? STATUS_ORDER[b.status.status] : 5)) * sign
          case "project":
            return (a.project?.name ?? "").localeCompare(b.project?.name ?? "") * sign
          case "runsOn":
            return (a.profile?.name ?? a.phone?.name ?? "").localeCompare(b.profile?.name ?? b.phone?.name ?? "") * sign
          case "comments":
            return ((a.results?.sent ?? -1) - (b.results?.sent ?? -1)) * sign
          case "last":
            return (time(a.lastPostedAt) - time(b.lastPostedAt)) * sign
          default:
            return (a.handle || "~").localeCompare(b.handle || "~") * sign
        }
      })
  }, [accounts, direction, projectId, q, retiredTab, search.importance, search.missing, search.platform, search.reason, search.status, search.tag, sort])

  // With no folder anywhere there are no headings.
  const groups = React.useMemo(() => {
    const folders = [...new Map(rows.flatMap((row) => folderOf(row) ?? []).map((folder) => [folder.id, folder.name]))]
    if (!folders.length) return undefined
    return [
      ...folders.map(([id, label]) => ({ key: id, label, has: (row: RedditAccountRow) => folderOf(row)?.id === id })),
      { key: "none", label: "No folder", has: () => true },
    ]
  }, [rows])

  const openRow = accounts.find((row) => row.id === openId) ?? null
  const filterKey = `${retiredTab}|${q}|${projectId}|${search.platform}|${search.status}|${search.importance}|${search.tag}|${search.reason}|${search.missing}`
  const work = useRecordWork({ describeError: getRedditAccountsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf: accountName,
    search,
    // Waits for the Retired tab's read, and for a link to a retired account to be looked for.
    known: openRow !== null || !page || lookup === "looking",
    filterKey,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getRedditAccountsErrorMessage,
  })

  /** Changes these. An account already retired, or gone, is left out and named. */
  const change = (ids: readonly string[], job: () => Promise<BulkAnswer>, leave = false) =>
    list.changeMany(ids, () => bulkChange(job(), "it is retired or gone already"), { leave })
  const changeThese = (ids: readonly string[], job: () => Promise<BulkAnswer>, leave = false) => void work.run(() => change(ids, job, leave))

  const retireThese = (ids: string[], title: string): RecordAction => ({
    tick: "retire",
    label: "Retire",
    icon: ArchiveIcon,
    destructive: true,
    view: (dropdown) => (
      <RetireForm
        {...dropdown}
        title={title}
        submitLabel={ids.length === 1 ? "Retire account" : "Retire accounts"}
        describeError={getRedditAccountsErrorMessage}
        onRetire={(why) => change(ids, () => retireRedditAccounts(ids, true, why), true)}
      />
    ),
  })

  const bringBack = (ids: string[]): RecordAction => ({
    tick: "back",
    label: "Bring back",
    icon: ArchiveRestoreIcon,
    primary: true,
    act: () => changeThese(ids, () => retireRedditAccounts(ids, false), true),
  })

  /** What can be done to an account, from its row and its own footer. */
  const actionsOf = (row: RedditAccountRow): RecordAction[] => {
    if (row.retiredAt) return [bringBack([row.id])]
    const name = accountName(row)
    const paused = row.paused === "account"
    const act = (job: () => Promise<unknown>) => () => work.act(row.id, job)
    return [
      { tick: "check", label: "Check now", short: "Check", icon: RefreshCwIcon, primary: true, act: act(() => checkRedditAccounts([row.id])) },
      ...(row.platform === "medium" && row.profile
        ? [
            {
              tick: "medium-link",
              label: "Paste a sign-in link",
              short: "Sign in",
              icon: KeyRoundIcon,
              view: (dropdown) => <MediumSignInForm {...dropdown} accountId={row.id} onQueued={() => void refresh()} />,
            } satisfies RecordAction,
          ]
        : []),
      ...(row.platform === "x" && row.profile && row.twoFactor
        ? [
            {
              tick: "x-code",
              label: "Send X's sign-in code",
              short: "Code",
              icon: KeyRoundIcon,
              act: () =>
                void runOnX(async () => {
                  await actOnXAccount(row.id, "code")
                  await refresh()
                }),
            },
          ]
        : []),
      ...(row.platform === "reddit"
        ? [
            {
              tick: "help",
              label: "Help-only posts",
              short: "Help",
              icon: HandHelpingIcon,
              width: HELP_POSTS_WIDTH,
              view: (dropdown) => <HelpPosts {...dropdown} accountId={row.id} />,
            } satisfies RecordAction,
          ]
        : []),
      { tick: "pause", label: paused ? "Resume" : "Pause", icon: paused ? PlayIcon : PauseIcon, act: act(() => pauseRedditAccounts([row.id], !paused)) },
      ...(row.move
        ? [
            { tick: "move-check", label: "Check sign-in", icon: ScanSearchIcon, act: act(() => moveRedditAccountToPhone({ step: "check", accountId: row.id })) },
            { tick: "move-cancel", label: "Cancel move", icon: XIcon, act: act(() => moveRedditAccountToPhone({ step: "cancel", accountId: row.id })) },
          ]
        : []),
      ...(row.phone && row.importance !== "important"
        ? [
            askAction({
              tick: "important",
              label: "Mark important",
              icon: ShieldCheckIcon,
              title: `Mark ${name} important?`,
              description:
                "From now on it runs on a phone only, and Content refuses anything that links it to a throwaway: a shared voice, project or proxy, a throwaway answering it or naming it, or both commenting under one post. Its phone needs a wipe before a throwaway can use it. This can't be undone.",
              confirmLabel: "Mark important",
              describeError: getRedditAccountsErrorMessage,
              work: () => work.work(row.id, () => markRedditAccountImportant(row.id)),
            }),
          ]
        : []),
      ...(row.password.kept === "own" && row.password.saved
        ? [
            askAction({
              tick: "remove-password",
              label: "Remove the password",
              icon: XIcon,
              destructive: true,
              title: `Remove ${name}'s password?`,
              description: "Content forgets it. The account itself doesn't change. This can't be undone.",
              confirmLabel: "Remove password",
              describeError: getRedditAccountsErrorMessage,
              work: () => work.work(row.id, () => setRedditAccountPassword(row.id, null)),
            }),
          ]
        : []),
      ...(row.twoFactor
        ? [
            askAction({
              tick: "remove-authenticator",
              label: "Remove the authenticator",
              icon: XIcon,
              destructive: true,
              title: `Remove ${name}'s authenticator?`,
              description: "Content forgets the secret and can't make its codes any more. Two-factor stays on at the network. This can't be undone.",
              confirmLabel: "Remove authenticator",
              describeError: getRedditAccountsErrorMessage,
              work: () => work.work(row.id, () => setRedditAccountTwoFactor(row.id, null)),
            }),
          ]
        : []),
      retireThese([row.id], `Retire ${name}?`),
    ]
  }

  const filters = useListFilters({
    list: "accounts",
    search,
    fresh: initial,
    describeError: getRedditAccountsErrorMessage,
    filters: [
      { key: "show", label: "Show", any: "In use", options: [["retired", "Retired"]], also: { reason: undefined, missing: undefined, open: undefined } },
      {
        key: "status",
        label: "Status",
        any: "All statuses",
        options: [...ACCOUNT_STATUSES.map((status): [string, string] => [status, ACCOUNT_STATUS_LABELS[status]]), ["unknown", UNKNOWN_STATUS_LABEL]],
      },
      {
        key: "importance",
        label: "Important or throwaway",
        any: "Both",
        options: [
          ["important", IMPORTANCE_WORDS.important],
          ["throwaway", IMPORTANCE_WORDS.throwaway],
        ],
      },
      ...(tags.length ? [{ key: "tag", label: "Tag", any: "All tags", options: tags.map((tag): [string, string] => [tag, tag]) }] : []),
      retiredTab
        ? {
            key: "reason",
            label: "Why it was retired",
            any: "All reasons",
            options: [...RETIRED_REASONS.map((reason): [string, string] => [reason, RETIRED_REASON_LABELS[reason]]), [REASON_NOT_RECORDED, "Not recorded"]],
          }
        : { key: "missing", label: "Missing", any: "All accounts", options: MISSING_DETAILS.map((detail): [string, string] => [detail, MISSING_DETAIL_WORDS[detail]]) },
    ] satisfies ListFilter[],
  })
  const narrowed = Boolean(q.trim()) || filters.count > (retiredTab ? 1 : 0)

  const tabs = [
    { value: ALL, label: "All", count: page ? accounts.filter((row) => !projectId || row.project?.id === projectId).length : undefined },
    ...TAB_NETWORKS.map((network) => ({ value: network, label: NETWORK_NAMES[network] })),
  ]
  const pickTab = (value: string) => setListSearch({ platform: value === ALL ? undefined : (value as Network), open: undefined, page: undefined })

  /** A Reddit account's own page: its comments on Sent, its numbers above them. */
  const openComments = (id: string) => {
    const row = accounts.find((each) => each.id === id)
    // Sent lists a comment in the project its account is in now, so one in no project has nowhere to go.
    if (!row || row.platform !== "reddit" || !row.project) return
    void router.navigate({ to: "/admin/projects", search: commentingAddress("reddit", "comments", { project: row.project.id, sender: row.id }) })
  }

  const middle = (
    <PageList<RedditAccountRow, Column>
      name="content-accounts"
      list={list}
      rows={shown}
      groups={groups}
      tabs={
        networkTabs ?? (
          <>
            {/* The nine tabs from a 1,024px header, the narrowest that holds them beside the buttons; below it
                the same choices are one dropdown, as a project's own Accounts tab has. From 672px the tabs
                ran under the buttons, "Threads" cut by the search icon (polish batch 9, 30 Nov 2026). */}
            <span className="hidden @5xl:contents">
              <DashboardTabs value={search.platform ?? ALL} onValueChange={pickTab} tabs={tabs} />
            </span>
            <span className="shrink-0 @5xl:hidden">
              <ViewMenu value={search.platform ?? ALL} onValueChange={pickTab} choices={tabs} label="Which network" />
            </span>
          </>
        )
      }
      search={{ value: q, label: "Search accounts by name, project, profile or voice" }}
      filter={filters.filter}
      view={filters.view}
      primary={
        <DashboardToolbarButton type="button" onClick={() => setAdding(true)}>
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New account</span>
        </DashboardToolbarButton>
      }
      above={
        error ? (
          <CrmWideRow>
            <ErrorRow message={error} onRetry={() => void refresh()} />
          </CrmWideRow>
        ) : !page ? (
          <CrmWideRow>
            <LoadingRow label="Reading the retired accounts" />
          </CrmWideRow>
        ) : undefined
      }
      main={{
        key: "account",
        label: "Account",
        cell: (row) => ({
          name: accountName(row),
          lead: isNetwork(row.platform) ? <NetworkIcon network={row.platform} /> : undefined,
          // A phone has no room for the columns (Polish/22 Part 51).
          narrow: [pausedWords(row.paused) ?? accountStatusText(row.status), row.project?.name ?? "No project"].join(" · "),
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @md:table-cell"),
          // A paused account's own status follows it when it has one.
          cell: (row) =>
            row.paused ? (
              <span className="flex items-center gap-1.5">
                <StatusLabel tone="quiet">{pausedWords(row.paused)}</StatusLabel>
                {row.status.status ? <AccountStatusBadge view={row.status} line={row.detailsLine} /> : null}
              </span>
            ) : (
              <AccountStatusBadge view={row.status} line={row.detailsLine} />
            ),
        },
        {
          key: "project",
          label: "Project",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"),
          cellClassName: "max-w-48",
          cell: (row) => (row.project ? <span className="block truncate">{row.project.name}</span> : <NoneCell />),
        },
        {
          key: "runsOn",
          label: "Runs on",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell"),
          cellClassName: "max-w-48",
          cell: (row) =>
            row.profile ? (
              <span className="block truncate">{row.profile.name}</span>
            ) : row.phone ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <SmartphoneIcon aria-label="Phone" className="size-3.5 shrink-0" />
                <span className="truncate">{row.phone.name}</span>
              </span>
            ) : (
              <span className="text-destructive">Nowhere</span>
            ),
        },
        // How each Reddit account's comments did, on Reddit's tab (Features task Part 5).
        ...(search.platform === "reddit"
          ? [
              {
                key: "comments" as const,
                label: "Comments",
                className: cn(TIGHT_COLUMN, "hidden md:hidden @5xl:table-cell"),
                cell: (row: RedditAccountRow) => (row.results?.sent ? commentsText(row.results) : <NoneCell />),
              },
            ]
          : []),
        {
          key: "last",
          label: "Last comment or post",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @4xl:table-cell"),
          cell: (row) => <When at={row.lastPostedAt} />,
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      onSortReset={() => pickSort("account", "asc")}
      actions={actionsOf}
      onEnter={openComments}
      bulk={
        retiredTab
          ? { actions: [bringBack(list.ticked)] }
          : {
              picks: [
                {
                  key: "status",
                  label: "Set status",
                  icon: ShieldCheckIcon,
                  content: (menu) => {
                    const pick = (status: AccountStatus | null) => () => {
                      menu.close()
                      changeThese(list.ticked, () => setRedditAccountsStatus(list.ticked, status))
                    }
                    return (
                      <>
                        {/* At risk is worked out on each read from its signs, so it is never set by hand. */}
                        {ACCOUNT_STATUSES.filter((status) => status !== "at_risk").map((status) => (
                          <SelectedMenuRow key={status} onClick={pick(status)}>
                            {ACCOUNT_STATUS_LABELS[status]}
                          </SelectedMenuRow>
                        ))}
                        <SelectedMenuSeparator />
                        <SelectedMenuRow onClick={pick(null)}>Let the app decide</SelectedMenuRow>
                      </>
                    )
                  },
                },
              ],
              actions: [
                { tick: "check", label: "Check now", icon: RefreshCwIcon, act: () => changeThese(list.ticked, () => checkRedditAccounts(list.ticked)) },
                { tick: "pause", label: "Pause", icon: PauseIcon, act: () => changeThese(list.ticked, () => pauseRedditAccounts(list.ticked, true)) },
                { tick: "resume", label: "Resume", icon: PlayIcon, act: () => changeThese(list.ticked, () => pauseRedditAccounts(list.ticked, false)) },
                retireThese(list.ticked, `Retire ${list.these}?`),
              ],
            }
      }
      empty={
        narrowed ? (
          <NoMatches words={q} noun="accounts" onClear={() => setListSearch({ q: undefined, show: search.show, status: undefined, importance: undefined, tag: undefined, reason: undefined, missing: undefined, page: undefined })} />
        ) : retiredTab ? (
          `No retired ${search.platform ? `${NETWORK_NAMES[search.platform]} ` : ""}accounts.`
        ) : (
          <InView>
            <EmptyLine
              line={
                search.platform
                  ? `No ${NETWORK_NAMES[search.platform]} accounts${projectId ? " in this project" : ""} yet.`
                  : projectId
                    ? "No accounts in this project yet. Put one in with its Project line, or make one."
                    : "No accounts yet. Make one, pick where it runs, then sign in there."
              }
              action={<EmptyLineButton label="New account" onClick={() => setAdding(true)} />}
            />
          </InView>
        )
      }
      pager={pager}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Account",
      showLabel: "Show the account",
      content:
        openRow && page ? (
          <AccountRecord key={openRow.id} row={openRow} page={page} projects={projects} actions={actionsOf(openRow)} onChanged={refresh} />
        ) : (
          <EmptyRecord
            title="Account"
            icon={<UsersIcon aria-hidden />}
            loading={!page}
            line={narrowed ? NO_MATCH_LINE : retiredTab ? "No account has been retired." : "Make an account with New account to see it here."}
            hideLabel="Hide the account"
          />
        ),
    },
    windows: (
      <AddAccountDialog
        // Opened again on another network's filter, it starts on that network.
        key={search.platform ?? ALL}
        open={adding}
        initialPlatform={search.platform ?? "reddit"}
        profiles={inUsePage.freeProfiles}
        ruleNotes={inUsePage.ruleNotes}
        phones={inUsePage.freePhones}
        voices={inUsePage.voices}
        // On a network's Accounts tab, a new account joins the project the tab lists.
        intoProject={networkTabs ? projectId : undefined}
        onClose={() => setAdding(false)}
        onAdded={async () => {
          setAdding(false)
          await refresh()
        }}
      />
    ),
  })
}

/** A Reddit account's Comments cell: sent, and removed once any were. */
function commentsText(results: NonNullable<RedditAccountRow["results"]>): string {
  return results.removed ? `${results.sent} sent, ${results.removed} removed` : `${results.sent} sent`
}
