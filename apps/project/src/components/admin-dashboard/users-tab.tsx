import * as React from "react"
import { EyeIcon, Loader2Icon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"

import { AccountQuestion, type AccountAsk, type AccountDone } from "@/components/admin-dashboard/account-actions"
import {
  accountStatusWords,
  describePaidPlans,
  STANDING_DOT,
  targetOfRow,
  viewAsRefusal,
} from "@/components/admin-dashboard/account-words"
import type { AdminFrame } from "@/components/admin-dashboard/admin-dashboard"
import { FilterRow, TagChips } from "@/components/admin-dashboard/list-parts"
import { GrantedPlanCell } from "@/components/admin-dashboard/granted-plan-cell"
import { MemberTagsBox } from "@/components/admin-dashboard/user-details"
import { UserPanel } from "@/components/admin-dashboard/user-panel"
import { AddAccountDropdown } from "@/components/admin/add-account-dropdown"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { DashboardTablePagination } from "@/components/shared/dashboard-table"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { DropdownAt } from "@/components/shared/dropdown-view"
import { FilterPopover } from "@/components/shared/filter-popover"
import { BoxCell, ChoiceCell } from "@/components/shared/table-cells"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { useDropdownAt, type DropdownSpot } from "@/components/shared/use-dropdown-at"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { ACCOUNT_RESTORE_DAYS, isPendingDeletion } from "@/lib/account-deletion"
import type { AdminSearch, AdminUsersSearch, UserSortColumn } from "@/lib/admin-dashboard/admin-search"
import {
  deleteAccountsAsAdmin,
  getAdminUserErrorMessage,
  listAdminAccounts,
  restoreAccountsAsAdmin,
  updateAccountMemberTags,
  updateAccountRole,
  updateAccountStatus,
  type AccountRow,
  type loadAdminUsersPage,
} from "@/lib/api/people/admin-users"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { onSingleClick } from "@/lib/on-single-click"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import { roleLabel, rolesWith } from "@/lib/roles"
import { showErrorToast } from "@/lib/toast/error-toast"

const STATUS_CHOICES: { value: "active" | "suspended"; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
]

/** What the route's loader read for the Users tab: the first page, from the address. */
export type UsersLoaded = Awaited<ReturnType<typeof loadAdminUsersPage>>

/** How long the list waits after the address changes before it asks again. */
const REFETCH_DELAY_MS = 250

const STATUS_FILTER_LABELS: Record<NonNullable<AdminUsersSearch["status"]>, string> = {
  all: "All accounts",
  active: "Active",
  unverified: "Not verified",
  suspended: "Suspended",
  pending_deletion: "Scheduled for deletion",
  locked_out: "Locked out",
}

/**
 * The Admin dashboard's Users tab (Tyler, 8 Nov 2026,
 * `workspace/tasks/features/admin/admin.md` B3 and B4).
 *
 * - **Middle:** every account in the CRM's one header and table shape. The
 *   header has "N selected" while rows are ticked (Restore, Delete), Filter
 *   (Role and Status), Add account and the ⋮ with Search and Mass select.
 *   Email, Role, Plan and Tags drop out as the panel narrows.
 * - **Right:** the person open (`UserPanel`). With no `?open=` it is the first
 *   row, so the panel is never empty while the list has anyone in it.
 *
 * The loader reads the first page from the address. After that the list asks
 * again in place, 250ms after the search, a filter, the sort or the page
 * changes, so typing never reloads the whole tab. Your own row cannot be
 * ticked or deleted.
 */
export function UsersTab({
  loaded,
  search,
  currentUserId,
  heading,
  headingEnd,
  frame,
}: {
  loaded: UsersLoaded
  search: AdminSearch
  currentUserId: string
  heading: React.ReactNode
  /** Last in the header: the button that reopens the right panel. */
  headingEnd: React.ReactNode
  frame: AdminFrame
}) {
  // The reader left only this tab's keys in the address (`readAdminSearch`).
  const listSearch = search as AdminUsersSearch
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = listSearch.q ?? ""
  const role = listSearch.role ?? "all"
  const status = listSearch.status ?? "all"
  const sort: UserSortColumn = listSearch.sort ?? "created"
  const direction = listSearch.direction ?? "desc"
  const page = listSearch.page ?? 1

  const [accounts, setAccounts] = React.useState(loaded.accounts.accounts)
  const [total, setTotal] = React.useState(loaded.accounts.total)
  const [pageSize, setPageSize] = React.useState(loaded.pageSize)
  const [error, setError] = React.useState<string | null>(null)
  // Which list the rows shown were read for. While it differs from the
  // address's, the first row is not yet the list's first row.
  const listKey = `${q}|${role}|${status}|${sort}|${direction}|${page}|${pageSize}`
  const [shownKey, setShownKey] = React.useState(listKey)
  // Goes up after every change, so the open person is read again too.
  const [refreshes, setRefreshes] = React.useState(0)
  const latestRequest = React.useRef(0)

  const refresh = React.useCallback(async () => {
    const request = ++latestRequest.current
    try {
      const result = await listAdminAccounts({ search: q, role, status, page, pageSize, sort, direction })
      if (request !== latestRequest.current) return
      setAccounts(result.accounts)
      setTotal(result.total)
      setError(null)
    } catch (loadError) {
      if (request !== latestRequest.current) return
      setError(getAdminUserErrorMessage(loadError))
    } finally {
      if (request === latestRequest.current) setShownKey(listKey)
    }
  }, [q, role, status, page, pageSize, sort, direction, listKey])

  // The loader already read the first list, so the first run asks nothing.
  const isFirstRender = React.useRef(true)
  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    const timer = setTimeout(() => void refresh(), REFETCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [refresh])

  /**
   * After a change: the list, then the person open, read again. The list
   * first, so a person deleted for good has left the panel before it reads.
   */
  const changed = React.useCallback(async () => {
    await refresh()
    setRefreshes((count) => count + 1)
  }, [refresh])

  // A cell changed in the table: saved, then the list and the person open are read again.
  const [runCell] = useAsyncAction(getAdminUserErrorMessage)
  const saveCell = (work: () => Promise<unknown>) =>
    runCell(async () => {
      await work()
      await changed()
    })

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  // Your own row is never ticked: an admin cannot delete themselves here.
  const selectableIds = accounts.filter((account) => account.id !== currentUserId).map((account) => account.id)
  const ticked = accounts.filter((account) => selection.selected.has(account.id))
  const tickedLeaving = ticked.filter((account) => isPendingDeletion(account)).map((account) => account.id)
  // How many ticked rows are paying, so the bulk question can say what it
  // stops. Ticks clear whenever the list changes, so every one is on this page.
  const tickedPaying = ticked.filter((account) => account.planIsPaid || account.paused).length

  // One dropdown for every question about one person, hung from whatever asked.
  const { shown: asked, show: ask, viewRef: askedRef } = useDropdownAt<AccountAsk>()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [runBulk, bulkBusy] = useAsyncAction(getAdminUserErrorMessage)

  const restoreTicked = () =>
    void runBulk(async () => {
      await restoreAccountsAsAdmin(tickedLeaving)
      selection.clear()
      await changed()
    })

  const deleteTicked = (close: () => void) =>
    void runBulk(async () => {
      await deleteAccountsAsAdmin(ticked.map((account) => account.id))
      // One already scheduled for deletion is gone for good now, so if it was
      // open the panel falls back to the first row.
      const goneOpen = ticked.some((account) => account.id === listSearch.open && isPendingDeletion(account))
      if (goneOpen) setListSearch({ open: undefined })
      close()
      selection.clear()
      await changed()
    })

  /** After something was done to one person: their tick goes, and the list and the panel are read again. */
  const settled = async ({ accountId, goneForGood }: AccountDone) => {
    // Gone for good, they leave the panel, which falls back to the first row.
    if (goneForGood && accountId === listSearch.open) setListSearch({ open: undefined })
    selection.setSelected((current) => {
      if (!current.has(accountId)) return current
      const next = new Set(current)
      next.delete(accountId)
      return next
    })
    await changed()
  }

  const toggleSort = useListSort<UserSortColumn>({ sort, direction }, (column) =>
    column === "created" ? "desc" : "asc"
  )
  const columns: TableHeaderColumn<UserSortColumn>[] = [
    // Name only as wide as it needs and Email takes the rest, as the CRM's
    // Inbox lays out From and Email (Tyler, 8 Nov 2026: "there is a lot more
    // space for the email to show more").
    { key: "name", label: "Name", column: "main", className: "w-px min-w-40" },
    {
      key: "email",
      label: "Email",
      column: "preview",
      // Right-aligned, so the address sits beside the next column rather
      // than leaving the gap after it (Tyler, 8 Nov 2026: "align email to
      // right").
      // The sort button sits at the right edge with its arrow before the word,
      // so "Email" ends where the addresses do. Its floor is 6rem, not 10rem,
      // so a name as long as MainCell's 10rem cap still fits beside Status,
      // Plan and Joined in a 908px middle without running the row's buttons
      // off the edge (Tyler, 25 Nov 2026: "users col got cut off").
      className:
        "hidden w-full max-w-none min-w-24 text-right md:hidden @2xl:table-cell [&_button]:ml-auto [&_button]:w-fit [&_button]:flex-row-reverse",
    },
    // Role and Plan show only once there is room for whole names beside
    // them, as the Inbox's columns do: at @4xl and @3xl a 908px middle left
    // the names 160px and a long one ran the row's buttons off the edge
    // (Tyler, 25 Nov 2026: "users col got cut off"). The role tabs above and
    // the right panel still say both.
    { key: "role", label: "Role", column: "preview", className: "hidden md:hidden @5xl:table-cell" },
    { key: "status", label: "Status", column: "preview" },
    { key: "plan", label: "Plan", column: "preview", className: "hidden md:hidden @4xl:table-cell" },
    { key: "tags", label: "Tags", sortable: false, column: "preview", className: "hidden md:hidden @6xl:table-cell" },
    { key: "created", label: "Joined", column: "meta" },
  ]

  /** What a row offers, in its right-click menu: View as member, Restore, then Delete. */
  const rowMenuItems = (account: AccountRow, at: DropdownSpot): RowMenuItem[] => {
    const target = targetOfRow(account)
    const refusal = viewAsRefusal(target)
    return [
      {
        label: "View as member",
        icon: <EyeIcon className="size-4" />,
        onSelect: () => (refusal ? showErrorToast(refusal) : ask({ kind: "viewAs", account: target }, at)),
      },
      ...(isPendingDeletion(account)
        ? [
            {
              label: "Restore account",
              icon: <RotateCcwIcon className="size-4" />,
              onSelect: () => ask({ kind: "restore", account: target }, at),
            },
          ]
        : []),
      ...(account.id === currentUserId
        ? []
        : [
            {
              label: "Delete account",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => ask({ kind: "delete", account: target }, at),
            },
          ]),
    ]
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  // Role is the header's tabs, so Filter holds Status alone.
  const filterCount = status === "all" ? 0 : 1
  const rightClicked = rightClick ? accounts.find((account) => account.id === rightClick.id) : undefined
  const openId = listSearch.open ?? accounts[0]?.id

  return frame({
    header: (
      <CrmListHeader
        tabs={heading}
        end={headingEnd}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={bulkBusy}
              onClear={selection.clear}
              holdWhileBusy
              contentClassName="w-80"
              pages={{
                delete: {
                  title: `Delete ${ticked.length} ${plural(ticked.length, "account", "accounts")}?`,
                  content: (menu) => (
                    <div className="grid gap-3 p-2">
                      <p className="text-sm text-muted-foreground">
                        {`Those people are signed out everywhere and cannot sign in. You can restore them for ${ACCOUNT_RESTORE_DAYS} days. Any that were already scheduled for deletion are removed for good now.${describePaidPlans(tickedPaying)}`}
                      </p>
                      <div className="-mx-3 -mb-1 flex justify-end gap-2 border-t px-3 pt-2.5 pb-1">
                        <Button type="button" variant="outline" size="sm" disabled={bulkBusy} onClick={menu.close}>
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={bulkBusy}
                          onClick={onSingleClick(() => deleteTicked(menu.close))}
                        >
                          {bulkBusy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                          Delete accounts
                        </Button>
                      </div>
                    </div>
                  ),
                },
              }}
              main={(menu) => (
                <>
                  {tickedLeaving.length ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        restoreTicked()
                      }}
                    >
                      <RotateCcwIcon className="size-4 text-muted-foreground" />
                      Restore {tickedLeaving.length}
                    </SelectedMenuRow>
                  ) : null}
                  <SelectedMenuRow
                    className="text-destructive"
                    page="delete"
                    onClick={() => menu.step("delete")}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        filter={
          <FilterPopover
            // Narrow: a label and a select a row (Tyler, 8 Nov 2026: "filter dropdown is too wide").
            contentClassName="w-60"
            count={filterCount}
            onClear={() => setListSearch({ status: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="admin-users-status" label="Status">
              <Select
                value={status}
                onValueChange={(value) =>
                  setListSearch({ status: value === "all" ? undefined : value, page: undefined })
                }
              >
                <SelectTrigger id="admin-users-status" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_FILTER_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={
          <AddAccountDropdown
            onCreated={refresh}
            trigger={
              <DashboardToolbarButton type="button" aria-label="Add account">
                <PlusIcon className="size-4" />
                <span className="@max-3xl:sr-only">Add account</span>
              </DashboardToolbarButton>
            }
          />
        }
        menuLabel="More for users"
        search={{
          name: "user-search",
          label: "Search accounts",
          placeholder: "Search name or email",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
      />
    ),
    middle: (
      <div className="@container flex min-h-0 flex-1 flex-col">
        <CrmTable<UserSortColumn>
          name="users"
          listKey={listKey}
          usualSort={{ sort: "created", direction: "desc" }}
          onSortReset={() => setListSearch({ sort: undefined, direction: undefined, page: undefined })}
          columns={columns}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          select={
            massSelect
              ? {
                  noun: "accounts",
                  disabled: selectableIds.length === 0,
                  checked: selection.selectAllState(selectableIds),
                  onToggle: () => selection.toggleVisible(selectableIds),
                }
              : null
          }
          empty={
            error ? (
              <span className="grid justify-items-center gap-2">
                {error}
                <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
                  Try again
                </Button>
              </span>
            ) : accounts.length > 0 ? null : q.trim() || filterCount ? (
              <span className="grid justify-items-center gap-2">
                {q.trim() ? `No accounts match "${q.trim()}".` : "No accounts match those filters."}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  // The role is the header's tab, not a filter, so it stays.
                  onClick={() => setListSearch({ q: undefined, status: undefined, page: undefined })}
                >
                  Clear filters
                </Button>
              </span>
            ) : role !== "all" ? (
              `Nobody has the ${roleLabel(role)} role.`
            ) : (
              "No accounts yet."
            )
          }
        >
          {accounts.map((account) => {
            const words = accountStatusWords(account)
            const own = account.id === currentUserId
            return (
              <CrmTableRow
                key={account.id}
                open={account.id === openId}
                label={account.name}
                tick={
                  massSelect
                    ? {
                        shown: true,
                        ticked: selection.selected.has(account.id),
                        none: own,
                        onToggle: (shift: boolean) => selection.toggle(account.id, shift ? selectableIds : undefined),
                      }
                    : null
                }
                onOpen={() => setOpen(account.id)}
                onDelete={own ? undefined : (bin) => ask({ kind: "delete", account: targetOfRow(account) }, bin)}
                onRightClick={(x, y) => setRightClick({ id: account.id, x, y })}
              >
                <MainCell oneLine name={account.name} avatar={{ name: account.name, email: account.email }} lead={<Dot className={STANDING_DOT[words.standing]} label={words.label} />}>
                  {own ? <Chip muted>You</Chip> : null}
                </MainCell>
                <TableCell column="preview" className="hidden w-full max-w-0 min-w-24 text-right md:hidden @2xl:table-cell">
                  <span className="block truncate text-muted-foreground">{account.email}</span>
                </TableCell>
                <TableCell column="preview" className="hidden md:hidden @5xl:table-cell">
                  {/* Your own role and status are plain words here: one wrong
                      click would shut you out of Admin. Details still has them. */}
                  {own ? (
                    <Chip muted={account.role !== "admin"}>{roleLabel(account.role)}</Chip>
                  ) : (
                    <ChoiceCell
                      label={`Role of ${account.name}: ${roleLabel(account.role)}`}
                      value={account.role}
                      options={rolesWith(account.role).map((one) => ({ value: one.id, label: one.label }))}
                      onPick={(role) => saveCell(() => updateAccountRole(account.id, role))}
                    >
                      {(role) => <Chip muted={role !== "admin"}>{roleLabel(role)}</Chip>}
                    </ChoiceCell>
                  )}
                </TableCell>
                <TableCell column="preview">
                  {/* Grey, as every chip in the list but an admin's role (Tyler, 8 Nov 2026: "the status col and these are not gray"). */}
                  {own || isPendingDeletion(account) ? (
                    <Chip muted>{words.label}</Chip>
                  ) : (
                    <ChoiceCell
                      label={`Status of ${account.name}: ${words.label}`}
                      value={account.status === "suspended" ? "suspended" : "active"}
                      options={STATUS_CHOICES}
                      onPick={(status) => saveCell(() => updateAccountStatus(account.id, status))}
                    >
                      {(status) => <Chip muted>{accountStatusWords({ ...account, status }).label}</Chip>}
                    </ChoiceCell>
                  )}
                </TableCell>
                {/* The plan's name alone: whether it was granted or is ending
                    is on the right panel. */}
                <TableCell column="preview" className="hidden md:hidden @4xl:table-cell">
                  <GrantedPlanCell account={account} save={saveCell} />
                </TableCell>
                <TableCell column="preview" className="hidden md:hidden @6xl:table-cell">
                  <BoxCell
                    label={`Tags of ${account.name}: ${account.tags.join(", ") || "none"}`}
                    box={
                      <MemberTagsBox
                        key={account.tags.join("\n")}
                        tags={account.tags}
                        onSave={(tags) => saveCell(() => updateAccountMemberTags(account.id, tags))}
                      />
                    }
                  >
                    <TagChips tags={account.tags} />
                  </BoxCell>
                </TableCell>
                <TableCell column="mutedMeta">{formatDate(account.createdAt)}</TableCell>
              </CrmTableRow>
            )
          })}
        </CrmTable>

        {totalPages > 1 || page > 1 ? (
          <div className="border-t">
            <DashboardTablePagination
              page={page}
              pageSize={pageSize}
              total={total}
              totalPages={totalPages}
              onPageChange={(next) => {
                const clamped = Math.max(1, Math.min(next, totalPages))
                setListSearch({ page: clamped > 1 ? clamped : undefined })
              }}
              onPageSizeChange={(next) => {
                setListSearch({ page: undefined })
                setPageSize(next)
              }}
            />
          </div>
        ) : null}

        {rightClick && rightClicked ? (
          <CrmRowMenu
            key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
            at={rightClick}
            massSelect={{
              on: massSelect,
              onToggle: () => toggleMassSelect(!massSelect && rightClick.id !== currentUserId ? rightClick.id : undefined),
            }}
            items={rowMenuItems(rightClicked, { x: rightClick.x, y: rightClick.y })}
            onClose={() => setRightClick(null)}
          />
        ) : null}
      </div>
    ),
    right: {
      label: "Person",
      content: (
        <UserPanel
          key={openId ?? "none"}
          userId={openId}
          refreshes={refreshes}
          currentUserId={currentUserId}
          onChanged={changed}
          onDone={settled}
        />
      ),
    },
    ids: accounts.map((account) => account.id),
    openId,
    ready: shownKey === listKey,
    windows: asked ? (
      <DropdownAt
        key={asked.nth}
        spot={asked.spot}
        viewRef={askedRef}
        label={`Question about ${asked.what.account.name}`}
        onClose={asked.close}
      >
        <AccountQuestion ask={asked.what} back={false} onLeave={asked.close} onClose={asked.close} onDone={settled} />
      </DropdownAt>
    ) : null,
  })
}
