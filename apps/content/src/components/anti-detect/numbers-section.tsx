import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CircleXIcon, CopyIcon, SettingsIcon, SmartphoneIcon, TimerOffIcon } from "lucide-react"

import { NumberRecord } from "@/components/anti-detect/number-record"
import { openSettingHere } from "@/components/content-app/app-settings/open-setting"
import { askAction } from "@/components/content-app/ask-action"
import { copyText } from "@/components/content-app/copy-text"
import { NAME_ROOM } from "@/components/content-app/dropping-badges"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmWideRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { stopRenewingWords } from "@/components/phone-numbers/stop-renewing-dialog"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { countryName } from "@/lib/account-emails/mailbox"
import { NUMBER_BAN_FILTERS, type AntiDetectSearch, type NumberBanFilter } from "@/lib/anti-detect/search"
import {
  actOnTickedNumbers,
  cancelNumber,
  getNumbersErrorMessage,
  loadNumbersPage,
  stopRenewingNumber,
  type NumbersPage,
  type NumberView,
} from "@/lib/api/phone-numbers"
import { bannedOnWords } from "@/lib/bans/options"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { formatDate } from "@/lib/format/format-time"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import {
  NUMBER_KIND_LABELS,
  NUMBER_KINDS,
  NUMBER_SERVICE_NAMES,
  NUMBER_SERVICES,
  numberStatus,
  numberWords,
  refundNotConfirmedWords,
} from "@/lib/phone-numbers/options"
import { NETWORK_NAMES, NETWORKS } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often the list is read again while a number waits for its code. The server asks the service itself. */
const POLL_MS = 5_000

const COLUMNS = ["number", "status", "country", "service", "kind", "accounts", "banned", "renews"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "number", many: "numbers" }

const startsOn = (column: Column) => (column === "renews" || column === "country" || column === "service" || column === "kind" || column === "status" ? "asc" : "desc")

const BAN_FILTER_LABELS: Record<NumberBanFilter, string> = { banned: "Banned on an app", clean: "Clean" }

const banCount = (number: NumberView) => Object.values(number.bannedOn).reduce((sum, count) => sum + count, 0)

function compare(a: NumberView, b: NumberView, column: Column): number {
  switch (column) {
    case "country":
      return countryName(a.country).localeCompare(countryName(b.country))
    case "status":
      return numberStatus(a).label.localeCompare(numberStatus(b).label)
    case "service":
      return a.service.localeCompare(b.service)
    case "kind":
      return a.kind.localeCompare(b.kind)
    case "accounts":
      return a.accounts.length - b.accounts.length
    case "banned":
      return banCount(a) - banCount(b)
    // The soonest renewal or end first when sorting up; a number with none last.
    case "renews":
      return (a.endsAt ? new Date(a.endsAt).getTime() : Number.MAX_SAFE_INTEGER) - (b.endsAt ? new Date(b.endsAt).getTime() : Number.MAX_SAFE_INTEGER)
    default:
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  }
}

/** When a rental renews or ends, in the table's words; empty for a one-time number. */
function renewsWords(number: NumberView): string {
  if (number.kind !== "rented") return ""
  const day = number.endsAt ? formatDate(number.endsAt) : ""
  if (number.status === "active") return day ? `Renews ${day}` : "Renews monthly"
  if (number.status === "ending") return day ? `Ends ${day}, not renewing` : "Not renewing"
  return "Ended"
}

/**
 * Anti Detect's Numbers (`workspace/docs/phone-numbers.md`; Tyler, 14 Dec
 * 2026: "Numbers in Anti Detect"): every phone number bought for a texted
 * code, the accounts on it and the apps it was banned on, in the shared
 * list (`RecordsList`). A number is bought from an account's Get a number box, never here, so
 * there is no New button; and it is never deleted, because the ban it carries
 * is the point.
 */
export function NumbersSection({
  initial,
  search,
  projectId,
  frame,
}: {
  initial: NumbersPage
  search: AntiDetectSearch
  /** The project picked in the Projects block, or ''. */
  projectId: string
  frame: CrmFrame
}) {
  const router = useRouter()
  const [page, setPage] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const q = search.q ?? ""

  // The newest first, as bought.
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-numbers", COLUMNS, { sort: "number", direction: "asc" }, startsOn)
  const refresh = React.useCallback(async () => {
    try {
      setPage(await loadNumbersPage())
      setError(null)
      void router.invalidate()
    } catch (failure) {
      setError(getNumbersErrorMessage(failure))
    }
  }, [router, setPage])

  // While a number waits, its code shows here with no reload. A read that fails keeps the list and tries again.
  const waiting = page.numbers.some((number) => number.status === "waiting")
  React.useEffect(() => {
    if (!waiting) return
    let live = true
    const timer = setInterval(() => {
      loadNumbersPage().then(
        (next) => {
          if (live) setPage(next)
        },
        () => undefined
      )
    }, POLL_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [waiting, setPage])

  const rows = React.useMemo(() => {
    const needle = q.replace(/[^\p{L}\p{N}_]/gu, "").toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return page.numbers
      .filter((number) => !projectId || number.accounts.some((account) => account.project?.id === projectId))
      .filter((number) => !search.numberBans || (search.numberBans === "banned" ? banCount(number) > 0 : banCount(number) === 0))
      .filter((number) => !search.numberKind || number.kind === search.numberKind)
      .filter((number) => !search.numberService || number.service === search.numberService)
      .filter((number) => !search.app || number.accounts.some((account) => account.platform === search.app))
      .filter(
        (number) =>
          !needle ||
          number.digits.includes(needle) ||
          number.accounts.some((account) => account.handle.toLowerCase().includes(needle))
      )
      .sort((a, b) => sign * compare(a, b, sort) || compare(a, b, "number"))
  }, [direction, page.numbers, projectId, q, search.app, search.numberBans, search.numberKind, search.numberService, sort])
  const openNumber = page.numbers.find((number) => number.id === search.open) ?? null

  const filterKey = `${q}|${search.numberBans}|${search.numberKind}|${search.numberService}|${search.app}|${projectId}`
  const work = useRecordWork({ describeError: getNumbersErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf: (number) => numberWords(number.digits),
    search,
    known: openNumber !== null,
    filterKey,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getNumbersErrorMessage,
  })
  const filters = useListFilters({
    list: "numbers",
    search,
    clears: { project: undefined },
    fresh: initial,
    describeError: getNumbersErrorMessage,
    filters: [
      { key: "numberBans", label: "Bans", any: "All numbers", options: NUMBER_BAN_FILTERS.map((which) => [which, BAN_FILTER_LABELS[which]]) },
      { key: "numberKind", label: "Kind", any: "All kinds", options: NUMBER_KINDS.map((kind) => [kind, NUMBER_KIND_LABELS[kind]]) },
      { key: "numberService", label: "Service", any: "All services", options: NUMBER_SERVICES.map((service) => [service, NUMBER_SERVICE_NAMES[service]]) },
      { key: "app", label: "Network", any: "All networks", options: NETWORKS.map((network) => [network, NETWORK_NAMES[network]]) },
    ],
  })

  /** Stop renewing or Cancel on every ticked number; only what was not done is said. */
  async function bulk(action: "stop" | "cancel") {
    const result = await actOnTickedNumbers(list.ticked, action)
    const unconfirmed = page.numbers.filter((number) => result.unconfirmed.includes(number.id)).map((number) => number.service)
    if (unconfirmed.length) showErrorToast(refundNotConfirmedWords(unconfirmed))
    const reason = action === "stop" ? "it is not a rental that renews" : "it is not waiting for a code"
    return { done: result.completed, same: [], kept: result.skipped.map((id) => ({ id, reason })) }
  }

  async function cancel(number: NumberView) {
    const { refunded } = await cancelNumber(number.id)
    if (!refunded) showErrorToast(refundNotConfirmedWords([number.service]))
  }

  /** What can be done to a number, from its row and its own footer. Nothing in Content starts one renewing again, so that asks. */
  const actionsOf = (number: NumberView): RecordAction[] => [
    ...(number.status === "waiting"
      ? [{ tick: "cancel", label: "Cancel", icon: CircleXIcon, primary: true, busy: work.busy, act: () => work.act(number.id, () => cancel(number)) }]
      : []),
    ...(number.kind === "rented" && number.status === "active"
      ? [
          askAction({
            tick: "stop-renewing",
            label: "Stop renewing",
            icon: TimerOffIcon,
            destructive: true,
            ...stopRenewingWords([number]),
            describeError: getNumbersErrorMessage,
            work: () => work.work(number.id, () => stopRenewingNumber(number.id)),
          }),
        ]
      : []),
    {
      tick: "copy-number",
      label: "Copy the number",
      short: "Copy",
      icon: CopyIcon,
      act: () => void copyText(number.digits, "This browser would not copy. Select the number and copy it by hand."),
    },
  ]

  const renewing = page.numbers.filter((number) => list.ticked.includes(number.id) && number.kind === "rented" && number.status === "active")
  const noKeys = page.services.every((service) => !service.configured)
  const narrowed = Boolean(q.trim() || filters.count || projectId)
  const openKeys = () => void openSettingHere("numbers")

  const middle = (
    <div className={`h-full min-h-0 ${NAME_ROOM}`}>
      <RecordsList<NumberView, Column>
        name="anti-detect-numbers"
        list={list}
        rows={shown}
        heading={{ icon: SmartphoneIcon, label: "Numbers" }}
        search={{ value: q, label: "Search numbers by their digits or by the accounts on them" }}
        filter={filters.filter}
        menuItems={[{ label: "Keys and balances", icon: <SettingsIcon className="size-4" />, onClick: openKeys }]}
        above={
          error ? (
            <CrmWideRow>
              <ErrorRow message={error} onRetry={() => void refresh()} />
            </CrmWideRow>
          ) : undefined
        }
        main={{
          key: "number",
          label: "Number",
          cell: (number) => ({
            lead: <SmartphoneIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
            name: numberWords(number.digits),
          }),
        }}
        columns={[
          {
            key: "status",
            label: "Status",
            className: "hidden md:hidden @md:table-cell",
            cell: (number) => {
              const { label, tone } = numberStatus(number)
              return <StatusLabel tone={tone}>{label}</StatusLabel>
            },
          },
          { key: "country", label: "Country", className: "hidden md:hidden @xl:table-cell", cellClassName: "whitespace-nowrap", cell: (number) => countryName(number.country) },
          {
            key: "accounts",
            label: "Accounts",
            className: "hidden md:hidden @2xl:table-cell",
            cellClassName: "whitespace-nowrap",
            cell: (number) => {
              const inUse = number.accounts.filter((account) => account.state !== "retired").length
              if (!number.accounts.length) return <NoneCell />
              return `${number.accounts.length} ${number.accounts.length === 1 ? "account" : "accounts"}${inUse < number.accounts.length ? `, ${inUse} in use` : ""}`
            },
          },
          {
            key: "banned",
            label: "Banned on",
            className: "hidden md:hidden @3xl:table-cell",
            cellClassName: "max-w-56",
            cell: (number) => {
              const banned = bannedOnWords(number.bannedOn)
              return banned ? <span className="block truncate">{banned}</span> : <NoneCell />
            },
          },
          { key: "service", label: "Service", className: "hidden md:hidden @4xl:table-cell", cellClassName: "whitespace-nowrap", cell: (number) => NUMBER_SERVICE_NAMES[number.service] },
          { key: "kind", label: "Kind", className: "hidden md:hidden @5xl:table-cell", cellClassName: "whitespace-nowrap", cell: (number) => NUMBER_KIND_LABELS[number.kind] },
          {
            key: "renews",
            label: "Renews",
            className: "hidden md:hidden @6xl:table-cell",
            cellClassName: "whitespace-nowrap text-muted-foreground",
            cell: (number) => renewsWords(number) || <NoneCell />,
          },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={["copy-number"]}
        bulk={{
          actions: [
            renewing.length
              ? list.ask({
                  tick: "stop-renewing",
                  label: "Stop renewing",
                  icon: TimerOffIcon,
                  destructive: true,
                  ...stopRenewingWords(renewing),
                  job: () => list.changeMany(list.ticked, () => bulk("stop")),
                })
              : { tick: "stop-renewing", label: "Stop renewing", icon: TimerOffIcon, refusal: "None of the ticked numbers is a rental that renews." },
            { tick: "cancel", label: "Cancel", icon: CircleXIcon, act: () => list.change(() => bulk("cancel")) },
          ],
        }}
        empty={
          narrowed ? (
            <NoMatches words={q} noun="numbers" onClear={filters.clearAll} />
          ) : (
            <InView>
              <EmptyLine
                line={
                  noKeys
                    ? "No number bought yet. Paste a TextVerified or SMSPool key in the ⋮ of Anti Detect, under Numbers, then click Get a number on an account's right panel."
                    : "No number bought yet. Click Get a number on an account's right panel, or when you add an account, and it shows here."
                }
                action={
                  <EmptyLineButton
                    label="Keys and balances"
                    icon={<SettingsIcon className="size-4" />}
                    onClick={openKeys}
                  />
                }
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
      label: "Number",
      showLabel: "Show the number",
      content: openNumber ? (
        <NumberRecord key={openNumber.id} number={openNumber} actions={actionsOf(openNumber)} />
      ) : (
        <EmptyRecord
          title="Number"
          icon={<SmartphoneIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "A number bought with Get a number on an account's right panel shows here."}
          hideLabel="Hide the number"
        />
      ),
    },
  })
}
