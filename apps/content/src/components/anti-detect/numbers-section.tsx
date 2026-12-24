import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CircleXIcon, SettingsIcon, SmartphoneIcon, TimerOffIcon } from "lucide-react"

import { NumberRecord } from "@/components/anti-detect/number-record"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { ListHeader } from "@/components/content-app/list-header"
import { DroppingBadges, NAME_ROOM } from "@/components/content-app/dropping-badges"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { StopRenewingDialog } from "@/components/phone-numbers/stop-renewing-dialog"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ErrorRow } from "@/components/ui/error-row"
import { TableCell } from "@/components/ui/table"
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
import { describeBulkResult } from "@/lib/format/bulk-result"
import { formatDate } from "@/lib/format/format-time"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import {
  NUMBER_KIND_LABELS,
  NUMBER_KINDS,
  NUMBER_SERVICE_NAMES,
  NUMBER_SERVICES,
  NUMBER_STATUS_LABELS,
  numberWords,
  refundNotConfirmedWords,
} from "@/lib/phone-numbers/options"
import { NETWORK_NAMES, NETWORKS } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** How often the list is read again while a number waits for its code. The server asks the service itself. */
const POLL_MS = 5_000

type Column = "number" | "country" | "service" | "kind" | "accounts" | "banned" | "renews"
const COLUMNS: readonly Column[] = ["number", "country", "service", "kind", "accounts", "banned", "renews"]
const startsOn = (column: Column) => (column === "renews" || column === "country" || column === "service" || column === "kind" ? "asc" : "desc")

const BAN_FILTER_LABELS: Record<NumberBanFilter, string> = { banned: "Banned on an app", clean: "Clean" }

const banCount = (number: NumberView) => Object.values(number.bannedOn).reduce((sum, count) => sum + count, 0)

function compare(a: NumberView, b: NumberView, column: Column): number {
  switch (column) {
    case "country":
      return countryName(a.country).localeCompare(countryName(b.country))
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
 * code, the accounts on it and the apps it was banned on, laid out as Emails
 * is. A number is bought from an account's Get a number box, never here, so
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
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const [page, setPage] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const q = search.q ?? ""

  // The newest first, as bought.
  const { sort, direction, toggleSort } = useRememberedTableSort<Column>("content-numbers", COLUMNS, { sort: "number", direction: "asc" }, startsOn)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [busy, setBusy] = React.useState(false)
  // The rentals Stop renewing was clicked for, and whether from the ticks.
  const [stopping, setStopping] = React.useState<{ numbers: NumberView[]; ticked: boolean } | null>(null)
  const [stopOpen, setStopOpen] = React.useState(false)
  const askStop = (numbers: NumberView[], ticked: boolean) => {
    setStopping({ numbers, ticked })
    setStopOpen(true)
  }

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
  const ids = rows.map((number) => number.id)
  const openId = search.open
  const openNumber = page.numbers.find((number) => number.id === openId) ?? null

  // The right panel is never left empty: a filter that leaves the open number out opens the first row instead.
  const firstId = rows[0]?.id
  const openInList = Boolean(openId && rows.some((number) => number.id === openId))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }
  const listKey = `${q}|${search.numberBans}|${search.numberKind}|${search.numberService}|${search.app}|${projectId}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const selectedIds = page.numbers.filter((number) => selection.selected.has(number.id)).map((number) => number.id)
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  /** Stop renewing or Cancel on every ticked number; only what was not done is said. */
  async function bulk(action: "stop" | "cancel") {
    setBusy(true)
    try {
      const result = await actOnTickedNumbers(selectedIds, action)
      selection.clear()
      const unconfirmed = page.numbers.filter((number) => result.unconfirmed.includes(number.id)).map((number) => number.service)
      const said = [
        result.skipped.length
          ? describeBulkResult({
              done: result.completed.length,
              kept: result.skipped.length,
              one: "number",
              many: "numbers",
              verb: action === "stop" ? "stopped renewing" : "cancelled",
              keptReason: action === "stop" ? "not a rental that renews" : "not waiting for a code",
            })
          : "",
        unconfirmed.length ? refundNotConfirmedWords(unconfirmed) : "",
      ].filter(Boolean)
      if (said.length) showErrorToast(said.join(" "))
      await refresh()
    } catch (failure) {
      showErrorToast(getNumbersErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function run(work: () => Promise<unknown>) {
    try {
      await work()
      await refresh()
    } catch (failure) {
      showErrorToast(getNumbersErrorMessage(failure))
    }
  }

  async function cancel(number: NumberView) {
    const { refunded } = await cancelNumber(number.id)
    if (!refunded) showErrorToast(refundNotConfirmedWords([number.service]))
  }

  /** Every ticked rental that renews is asked about; with none ticked, the answer says why nothing stopped. */
  function askStopTicked() {
    const numbers = page.numbers.filter((number) => selection.selected.has(number.id) && number.kind === "rented" && number.status === "active")
    if (numbers.length) askStop(numbers, true)
    else void bulk("stop")
  }

  async function stop() {
    if (!stopping) return
    if (stopping.ticked) await bulk("stop")
    else {
      setBusy(true)
      await run(() => stopRenewingNumber(stopping.numbers[0].id))
      setBusy(false)
    }
    setStopOpen(false)
  }

  /** What a number can do, for its right-click menu and its ⋮ on the right. */
  const actionsFor = (number: NumberView): RowMenuItem[] => [
    ...(number.status === "waiting"
      ? [{ label: "Cancel", icon: <CircleXIcon className="size-4" />, onSelect: () => run(() => cancel(number)) }]
      : []),
    ...(number.kind === "rented" && number.status === "active"
      ? [{ label: "Stop renewing", icon: <TimerOffIcon className="size-4" />, onSelect: () => askStop([number], false) }]
      : []),
  ]

  const filterCount = [search.numberBans, search.numberKind, search.numberService, search.app].filter(Boolean).length
  const noKeys = page.services.every((service) => !service.configured)

  const middle = (
    <div className={cn("@container flex h-full min-h-0 flex-col overflow-hidden bg-card", NAME_ROOM)}>
      <ListHeader
        tabs={<MiddleHeading icon={SmartphoneIcon} label="Numbers" />}
        end={<PanelReopenButton side="right" label="Show the number" />}
        selected={
          massSelect && selectedIds.length ? (
            <SelectedMenu
              count={selectedIds.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      askStopTicked()
                    }}
                  >
                    <TimerOffIcon className="size-4 text-muted-foreground" />
                    Stop renewing
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      void bulk("cancel")
                    }}
                  >
                    <CircleXIcon className="size-4 text-muted-foreground" />
                    Cancel
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for numbers"
        menuItems={[
          {
            label: "Keys and balances",
            icon: <SettingsIcon className="size-4" />,
            onClick: () => void router.navigate({ to: "/admin/settings/$tab", params: { tab: "numbers" } }),
          },
        ]}
        search={{
          name: "number-search",
          label: "Search numbers by their digits or by the accounts on them",
          placeholder: "Search numbers",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            count={filterCount}
            onClear={() => setListSearch({ numberBans: undefined, numberKind: undefined, numberService: undefined, app: undefined })}
            save={null}
            contentClassName="w-60"
          >
            <FilterPick
              id="numbers-bans"
              label="Which"
              value={search.numberBans}
              any="Every number"
              options={NUMBER_BAN_FILTERS.map((which) => [which, BAN_FILTER_LABELS[which]])}
              onChange={(numberBans) => setListSearch({ numberBans })}
            />
            <FilterPick
              id="numbers-kind"
              label="Kind"
              value={search.numberKind}
              any="Every kind"
              options={NUMBER_KINDS.map((kind) => [kind, NUMBER_KIND_LABELS[kind]])}
              onChange={(numberKind) => setListSearch({ numberKind })}
            />
            <FilterPick
              id="numbers-service"
              label="Service"
              value={search.numberService}
              any="Every service"
              options={NUMBER_SERVICES.map((service) => [service, NUMBER_SERVICE_NAMES[service]])}
              onChange={(numberService) => setListSearch({ numberService })}
            />
            <FilterPick
              id="numbers-network"
              label="Network"
              value={search.app}
              any="Every network"
              options={NETWORKS.map((network) => [network, NETWORK_NAMES[network]])}
              onChange={(app) => setListSearch({ app })}
            />
          </FilterPopover>
        }
      />
      {error ? (
        <div className="px-6 py-3">
          <ErrorRow message={error} onRetry={() => void refresh()} />
        </div>
      ) : null}
      <CrmTable<Column>
        columns={[
          { key: "number", label: "Number", column: "main", className: "min-w-48" },
          { key: "country", label: "Country", column: "meta", className: "hidden md:hidden @lg:table-cell" },
          { key: "service", label: "Service", column: "meta", className: "hidden md:hidden @4xl:table-cell" },
          { key: "kind", label: "Kind", column: "meta", className: "hidden md:hidden @5xl:table-cell" },
          { key: "accounts", label: "Accounts", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
          { key: "banned", label: "Banned on", column: "meta", className: "hidden md:hidden @3xl:table-cell" },
          { key: "renews", label: "Renews", column: "preview", className: "hidden md:hidden @6xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? {
                noun: "numbers",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : page.numbers.length ? (
            "No numbers match that."
          ) : (
            <InView>
              <EmptyLine
                line={
                  noKeys
                    ? "No number bought yet. Paste a TextVerified or SMSPool key in Settings, Numbers, then click Get a number on an account's right panel."
                    : "No number bought yet. Click Get a number on an account's right panel, or when you add an account, and it shows here."
                }
                action={
                  <EmptyLineButton
                    label="Keys and balances"
                    icon={<SettingsIcon className="size-4" />}
                    onClick={() => void router.navigate({ to: "/admin/settings/$tab", params: { tab: "numbers" } })}
                  />
                }
              />
            </InView>
          )
        }
      >
        {rows.map((number) => {
          const banned = bannedOnWords(number.bannedOn)
          const inUse = number.accounts.filter((account) => account.state !== "retired").length
          return (
            <CrmTableRow
              key={number.id}
              open={number.id === openId}
              label={numberWords(number.digits)}
              tick={{ shown: massSelect, ticked: selection.selected.has(number.id), onToggle: () => selection.toggle(number.id) }}
              onOpen={() => pick(number.id)}
              cog={false}
              onRightClick={(x, y) => setRightClick({ id: number.id, x, y })}
            >
              <MainCell name={numberWords(number.digits)}>
                <DroppingBadges>
                  {banned ? <Chip className="shrink-0 whitespace-nowrap text-destructive @3xl:hidden">Banned</Chip> : null}
                  {number.status === "waiting" ? <Chip muted className="shrink-0 whitespace-nowrap">{NUMBER_STATUS_LABELS.waiting}</Chip> : null}
                </DroppingBadges>
              </MainCell>
              <TableCell column="meta" className="hidden md:hidden @lg:table-cell">
                <span className="text-sm whitespace-nowrap">{countryName(number.country)}</span>
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @4xl:table-cell">
                <span className="text-sm whitespace-nowrap">{NUMBER_SERVICE_NAMES[number.service]}</span>
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @5xl:table-cell">
                <span className="text-sm whitespace-nowrap">{NUMBER_KIND_LABELS[number.kind]}</span>
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @2xl:table-cell">
                <span className="text-sm whitespace-nowrap">
                  {number.accounts.length ? (
                    `${number.accounts.length} ${number.accounts.length === 1 ? "account" : "accounts"}${inUse < number.accounts.length ? `, ${inUse} in use` : ""}`
                  ) : (
                    <span className="text-muted-foreground">None</span>
                  )}
                </span>
              </TableCell>
              <TableCell column="meta" className="hidden max-w-56 md:hidden @3xl:table-cell">
                <span className={banned ? "block truncate text-sm text-destructive" : "block truncate text-sm text-muted-foreground"}>{banned || "None"}</span>
              </TableCell>
              <TableCell column="preview" className="hidden md:hidden @6xl:table-cell">
                <span className="block text-sm whitespace-nowrap text-muted-foreground">{renewsWords(number)}</span>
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
            const number = page.numbers.find((each) => each.id === rightClick.id)
            return number ? actionsFor(number) : []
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
      label: "Number",
      showLabel: "Show the number",
      content: openNumber ? (
        <NumberRecord key={openNumber.id} number={openNumber} actions={actionsFor(openNumber)} />
      ) : (
        <EmptyRecord
          title="Number"
          icon={<SmartphoneIcon aria-hidden />}
          line={page.numbers.length ? "Click a number to see its accounts here." : "A number bought with Get a number on an account's right panel shows here."}
          hideLabel="Hide the number"
        />
      ),
    },
    windows: (
      <StopRenewingDialog open={stopOpen} numbers={stopping?.numbers ?? []} loading={busy} onClose={() => setStopOpen(false)} onConfirm={() => void stop()} />
    ),
  })
}

