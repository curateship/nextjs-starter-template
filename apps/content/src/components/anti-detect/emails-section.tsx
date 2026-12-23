import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { FolderCogIcon, FolderIcon, InboxIcon, KeyRoundIcon, MailIcon, MailXIcon, MailCheckIcon, MonitorIcon, PlusIcon, ShieldCheckIcon, TagIcon, Trash2Icon } from "lucide-react"

import { EmailRecord } from "@/components/anti-detect/email-record"
import { MAKE_EMAIL_ICON } from "@/components/anti-detect/email-task-strip"
import { MailboxInboxPanel } from "@/components/anti-detect/mailbox-inbox"
import { MakeEmailDialog } from "@/components/anti-detect/make-email-dialog"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { ListHeader } from "@/components/content-app/list-header"
import { ProfileGroupsDialog } from "@/components/browser/profile-groups-dialog"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { DroppingBadges, NAME_ROOM } from "@/components/content-app/dropping-badges"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { Hint } from "@/components/social/hint"
import { NetworkIcon } from "@/components/social/network-icon"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TableCell } from "@/components/ui/table"
import { isEmailAddress } from "@/lib/account-emails/mailbox"
import { EMAIL_STATE_LABELS, EMAIL_STATES, emailInState, emailNetworks, hasBan, isFree, mailboxPlaces, profilesWithEmail } from "@/lib/account-emails/words"
import { BACK_TO_LIST, NO_GROUP, type AntiDetectSearch } from "@/lib/anti-detect/search"
import {
  addEmail,
  changeEmailFolderOrLabel,
  getEmailsErrorMessage,
  groupTickedEmails,
  loadEmailsPage,
  markEmailDisabled,
  removeEmails,
  type EmailsPage,
  type EmailView,
} from "@/lib/api/account-emails"
import type { ProfileRow } from "@/lib/api/browser/profiles"
import { changeInMailbox, mailboxErrorMessage, openMailbox } from "@/lib/api/mailboxes"
import { bannedOnWords } from "@/lib/bans/options"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { formatTimeAgo } from "@/lib/format/format-time"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { isNetwork, NETWORK_NAMES, NETWORKS } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type Column = "address" | "accounts" | "networks" | "banned" | "used" | "mail"

/** How often the page is read again while a mailbox is being read or a link opened. */
const POLL_MS = 3_000

function compare(a: EmailView, b: EmailView, column: Column): number {
  switch (column) {
    case "accounts":
      return a.accounts.length - b.accounts.length
    case "networks":
      return emailNetworks(a).length - emailNetworks(b).length
    // The most bans first when sorting down.
    case "banned":
      return Object.values(a.bannedOn).reduce((sum, count) => sum + count, 0) - Object.values(b.bannedOn).reduce((sum, count) => sum + count, 0)
    // Most new mail first when sorting down.
    case "mail":
      return a.mail.unread - b.mail.unread
    // Never used last.
    case "used":
      return (a.lastUsedAt ? new Date(a.lastUsedAt).getTime() : 0) - (b.lastUsedAt ? new Date(b.lastUsedAt).getTime() : 0)
    default:
      return a.address.localeCompare(b.address)
  }
}

/** The Groups window's words for emails: their own folders and labels, apart from the profiles'. */
const EMAIL_GROUPS = {
  change: changeEmailFolderOrLabel,
  message: getEmailsErrorMessage,
  description: "A folder groups emails. A label says where an email has got to: Aged, Spare, Sold, or a word of your own.",
}

/**
 * The Anti Detect dashboard's Emails (workspace/tasks/Emails/01-emails-dashboard.md;
 * Tyler, 29 Nov 2026: "Add an dashboard called "Emails" this dashboard list
 * all the emails that connect to what accounts, wether this email connects to
 * certain acconts that are banned"), in the dashboard's one header and table
 * shape.
 *
 * - **Header:** search, Mass select, Filter (Which, Network, Folder, Label,
 *   Tag), New email, which types an address in or makes one in a profile
 *   (`MakeEmailDialog`); the ⋮ holds Folders and labels. Ticked rows move to a
 *   folder, take a label or a tag, or are deleted.
 * - **A row** says the email, how many accounts and on which networks, what
 *   it was banned on and when it was last used, and opens on the right
 *   (`EmailRecord`).
 * - **An inbox** (`?inbox=`) takes the list's place in the middle, with a back
 *   arrow (`MailboxInboxPanel`).
 * - **Projects block:** a project picked shows only the emails its accounts use.
 */
export function EmailsSection({
  initial,
  search,
  projectId,
  profiles,
  onNewProfile,
  frame,
}: {
  initial: EmailsPage
  search: AntiDetectSearch
  /** The project picked in the Projects block, or ''. */
  projectId: string
  /** Every browser profile, for Make an email. */
  profiles: readonly Pick<ProfileRow, "id" | "name" | "proxy">[]
  /** Opens Profiles' New profile, for Make an email with no profile to make one in. */
  onNewProfile: () => void
  frame: CrmFrame
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const [page, setPage] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const q = search.q ?? ""

  const [sort, setSort] = React.useState<Column>("address")
  const [direction, setDirection] = React.useState<"asc" | "desc">("asc")
  const toggleSort = (column: Column) => {
    if (column === sort) setDirection(direction === "asc" ? "desc" : "asc")
    else {
      setSort(column)
      setDirection(column === "address" ? "asc" : "desc")
    }
  }
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [busy, setBusy] = React.useState(false)
  const [deleteTargets, setDeleteTargets] = React.useState<EmailView[]>([])
  const [disableTarget, setDisableTarget] = React.useState<EmailView | null>(null)
  const [groupsOpen, setGroupsOpen] = React.useState(false)
  const [tagging, setTagging] = React.useState(false)
  const [tagText, setTagText] = React.useState("")
  const [creating, setCreating] = React.useState(false)
  const [newAddress, setNewAddress] = React.useState("")
  const [newInvalid, setNewInvalid] = React.useState(false)
  // New email asks first: type an address in, or make one.
  const [typing, setTyping] = React.useState(false)
  const [making, setMaking] = React.useState(false)

  const refresh = React.useCallback(async () => {
    try {
      setPage(await loadEmailsPage())
      setError(null)
      // The left page's counts and Overview read the route's copy.
      void router.invalidate()
    } catch (failure) {
      setError(getEmailsErrorMessage(failure))
    }
  }, [router, setPage])

  // A mailbox being read, or a link on its way to be opened, is the browser
  // program's work, so the page is read again until it is done.
  const working = page.emails.some((email) => email.mail.reading || email.mail.links.some((link) => link.opening))
  React.useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [working, refresh])

  const tags = React.useMemo(() => [...new Set(page.emails.flatMap((email) => email.tags))].sort(), [page.emails])

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return page.emails
      .filter((email) => !projectId || email.accounts.some((account) => account.project?.id === projectId))
      .filter((email) => !search.emailState || emailInState(email, search.emailState))
      .filter((email) => !search.app || email.accounts.some((account) => account.platform === search.app))
      .filter((email) => !search.folder || (search.folder === NO_GROUP ? !email.folder : email.folder?.id === search.folder))
      .filter((email) => !search.label || (search.label === NO_GROUP ? !email.label : email.label?.id === search.label))
      .filter((email) => !search.tag || email.tags.includes(search.tag))
      .filter(
        (email) =>
          !needle ||
          email.address.toLowerCase().includes(needle) ||
          email.accounts.some((account) => account.handle.toLowerCase().includes(needle))
      )
      .sort((a, b) => sign * compare(a, b, sort) || a.address.localeCompare(b.address))
  }, [direction, page.emails, projectId, q, search.app, search.emailState, search.folder, search.label, search.tag, sort])
  const ids = rows.map((email) => email.id)
  const openId = search.open
  const openEmail = page.emails.find((email) => email.id === openId) ?? null

  // The right panel is never left empty: a filter that leaves the open email
  // out of the list opens the list's first row instead.
  const firstId = rows[0]?.id
  const openInList = Boolean(openId && rows.some((email) => email.id === openId))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  // Each a step of its own in the history, so the browser's Back button returns to the list.
  const showInbox = (id: string) => void navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, open: id, inbox: id, message: undefined }) })
  // Opened from an email, the browser's back arrow returns to that email.
  const showBrowser = (profileId: string, fromEmail?: string) => {
    void navigate({ to: "/admin/anti-detect", search: { section: "profiles", open: profileId, browser: profileId, ...(fromEmail ? { fromEmail } : {}) } })
  }
  const inboxShown = openEmail && search.inbox === openEmail.id ? openEmail : null

  /** Work in a mailbox's own profile, whose browser then shows. */
  async function inProfile(emailId: string, work: () => Promise<{ profileId: string }>): Promise<void> {
    try {
      showBrowser((await work()).profileId, emailId)
      // The profile's right panel names the work that was just started.
      void router.invalidate()
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    }
  }

  const listKey = `${q}|${search.emailState}|${search.app}|${search.folder}|${search.label}|${search.tag}|${projectId}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const selected = page.emails.filter((email) => selection.selected.has(email.id))
  const selectedIds = selected.map((email) => email.id)
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  /** One change, then the list read again; a refusal keeps everything as it was and says why. */
  async function run(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true)
    try {
      await work()
      await refresh()
      return true
    } catch (failure) {
      showErrorToast(getEmailsErrorMessage(failure))
      return false
    } finally {
      setBusy(false)
    }
  }

  /** A bulk change in one request; only what was not done is said. */
  async function bulk(work: () => Promise<{ completed: string[]; skipped: string[] }>, verb: string): Promise<boolean> {
    return run(async () => {
      const result = await work()
      selection.clear()
      if (result.skipped.length) {
        showErrorToast(describeBulkResult({ done: result.completed.length, kept: result.skipped.length, one: "email", many: "emails", verb, keptReason: "gone already" }))
      }
    })
  }

  async function create() {
    if (!isEmailAddress(newAddress)) {
      setNewInvalid(true)
      showErrorToast("That is not an email address. Type it as name@example.com.")
      return
    }
    setBusy(true)
    try {
      const { id } = await addEmail(newAddress)
      setNewAddress("")
      setCreating(false)
      await refresh()
      pick(id)
    } catch (failure) {
      showErrorToast(getEmailsErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  /** What an email can do, for its right-click menu and its ⋮ on the right. */
  const actionsFor = (email: EmailView): RowMenuItem[] => [
    ...(email.webInbox
      ? [
          { label: "Show inbox", icon: <InboxIcon className="size-4" />, onSelect: () => showInbox(email.id) },
          // On two profiles or more, one row each, as the Mailbox card's own button asks.
          ...(email.mailboxProfiles.length > 1
            ? mailboxPlaces(email).map((place) => ({
                label: `Open mailbox in ${place.words}`,
                icon: <MonitorIcon className="size-4" />,
                onSelect: () => void inProfile(email.id, () => openMailbox(email.id, place.id)),
              }))
            : [{ label: "Open mailbox", icon: <MonitorIcon className="size-4" />, onSelect: () => void inProfile(email.id, () => openMailbox(email.id)) }]),
          { label: "Change password", icon: <KeyRoundIcon className="size-4" />, onSelect: () => void inProfile(email.id, () => changeInMailbox(email.id, "password")) },
          { label: "Set recovery", icon: <ShieldCheckIcon className="size-4" />, onSelect: () => void inProfile(email.id, () => changeInMailbox(email.id, "recovery")) },
        ]
      : []),
    email.disabledAt
      ? { label: "Mark as working", icon: <MailCheckIcon className="size-4" />, onSelect: () => void run(() => markEmailDisabled(email.id, false)) }
      : { label: "Mark as disabled", icon: <MailXIcon className="size-4" />, onSelect: () => setDisableTarget(email) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleteTargets([email]) },
  ]

  const groupOptions = (list: { id: string; name: string }[], none: string): [string, string][] => [
    [NO_GROUP, none],
    ...list.map((one): [string, string] => [one.id, one.name]),
  ]
  const filterCount = [search.emailState, search.app, search.folder, search.label, search.tag].filter(Boolean).length
  const inUse = (email: EmailView) => email.accounts.filter((account) => account.state !== "retired").length

  const middle = inboxShown ? (
    <MailboxInboxPanel
      key={`inbox-${inboxShown.id}`}
      emailId={inboxShown.id}
      address={inboxShown.address}
      message={search.message}
      onMessageClosed={() => setListSearch({ message: undefined })}
      onBack={() => setListSearch(BACK_TO_LIST)}
      onChanged={refresh}
    />
  ) : (
    <div className={cn("@container flex h-full min-h-0 flex-col overflow-hidden bg-card", NAME_ROOM)}>
      <ListHeader
        tabs={<MiddleHeading icon={MailIcon} label="Emails" />}
        end={<PanelReopenButton side="right" label="Show the email" />}
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={busy}
              onClear={selection.clear}
              pages={{
                folder: {
                  title: "Move to folder",
                  content: (menu) => (
                    <>
                      {page.folders.map((folder) => (
                        <SelectedMenuRow
                          key={folder.id}
                          onClick={() => {
                            menu.close()
                            void bulk(() => groupTickedEmails(selectedIds, { folderId: folder.id }), "moved")
                          }}
                        >
                          {folder.name}
                        </SelectedMenuRow>
                      ))}
                      {page.folders.length ? <SelectedMenuSeparator /> : null}
                      <SelectedMenuRow
                        onClick={() => {
                          menu.close()
                          void bulk(() => groupTickedEmails(selectedIds, { folderId: null }), "moved")
                        }}
                      >
                        No folder
                      </SelectedMenuRow>
                    </>
                  ),
                },
                label: {
                  title: "Set label",
                  content: (menu) => (
                    <>
                      {page.labels.map((one) => (
                        <SelectedMenuRow
                          key={one.id}
                          onClick={() => {
                            menu.close()
                            void bulk(() => groupTickedEmails(selectedIds, { labelId: one.id }), "labelled")
                          }}
                        >
                          {one.name}
                        </SelectedMenuRow>
                      ))}
                      {page.labels.length ? <SelectedMenuSeparator /> : null}
                      <SelectedMenuRow
                        onClick={() => {
                          menu.close()
                          void bulk(() => groupTickedEmails(selectedIds, { labelId: null }), "labelled")
                        }}
                      >
                        No label
                      </SelectedMenuRow>
                    </>
                  ),
                },
              }}
              main={(menu) => (
                <>
                  <SelectedMenuRow page="folder" onClick={() => menu.step("folder")}>
                    <FolderIcon className="size-4 text-muted-foreground" />
                    Move to folder
                  </SelectedMenuRow>
                  <SelectedMenuRow page="label" onClick={() => menu.step("label")}>
                    <TagIcon className="size-4 text-muted-foreground" />
                    Set label
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      setTagging(true)
                    }}
                  >
                    <TagIcon className="size-4 text-muted-foreground" />
                    Add tag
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
        menuLabel="More for emails"
        menuItems={[{ label: "Folders and labels", icon: <FolderCogIcon className="size-4" />, onClick: () => setGroupsOpen(true) }]}
        search={{
          name: "email-search",
          label: "Search emails by address or by the accounts on them",
          placeholder: "Search emails",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            count={filterCount}
            onClear={() => setListSearch({ emailState: undefined, app: undefined, folder: undefined, label: undefined, tag: undefined })}
            save={null}
            contentClassName="w-60"
          >
            <FilterPick
              id="emails-state"
              label="Which"
              value={search.emailState}
              any="Every email"
              options={EMAIL_STATES.map((state) => [state, EMAIL_STATE_LABELS[state]])}
              onChange={(emailState) => setListSearch({ emailState })}
            />
            <FilterPick
              id="emails-network"
              label="Network"
              value={search.app}
              any="Every network"
              options={NETWORKS.map((network) => [network, NETWORK_NAMES[network]])}
              onChange={(app) => setListSearch({ app })}
            />
            <FilterPick
              id="emails-folder"
              label="Folder"
              value={search.folder}
              any="All folders"
              options={groupOptions(page.folders, "No folder")}
              onChange={(folder) => setListSearch({ folder })}
            />
            <FilterPick
              id="emails-label"
              label="Label"
              value={search.label}
              any="All labels"
              options={groupOptions(page.labels, "No label")}
              onChange={(label) => setListSearch({ label })}
            />
            {tags.length ? (
              <FilterPick
                id="emails-tag"
                label="Tag"
                value={search.tag}
                any="All tags"
                options={tags.map((tag) => [tag, tag])}
                onChange={(tag) => setListSearch({ tag })}
              />
            ) : null}
          </FilterPopover>
        }
        primary={
          <NewRecordDropdown
            label="New email"
            open={creating}
            onOpenChange={(next) => {
              setCreating(next)
              if (next) setTyping(false)
            }}
            choices={
              typing ? undefined : (
                <div role="menu" aria-label="New email" className="grid">
                  <Button type="button" role="menuitem" variant="ghost" className="w-full justify-start gap-2 px-2 font-normal" onClick={() => setTyping(true)}>
                    <MailIcon className="size-4 text-muted-foreground" />
                    Type an address
                  </Button>
                  <Button
                    type="button"
                    role="menuitem"
                    variant="ghost"
                    className="w-full justify-start gap-2 px-2 font-normal [&_svg]:text-muted-foreground"
                    onClick={() => {
                      setCreating(false)
                      setMaking(true)
                    }}
                  >
                    {MAKE_EMAIL_ICON}
                    Make an email
                  </Button>
                </div>
              )
            }
            submitLabel="Create email"
            busy={busy}
            onSubmit={() => void create()}
            trigger={
              <DashboardToolbarButton type="button">
                <PlusIcon className="size-4" />
                <span className="@max-3xl:sr-only">New email</span>
              </DashboardToolbarButton>
            }
          >
            <div className="grid gap-2">
              <Label htmlFor="new-email-address">Email address</Label>
              <Input
                id="new-email-address"
                type="email"
                autoComplete="off"
                autoFocus
                placeholder="name@example.com"
                value={newAddress}
                aria-invalid={newInvalid || undefined}
                onChange={(event) => {
                  setNewAddress(event.target.value)
                  setNewInvalid(false)
                }}
              />
            </div>
          </NewRecordDropdown>
        }
      />
      {error ? (
        <div className="px-6 py-3">
          <ErrorRow message={error} onRetry={() => void refresh()} />
        </div>
      ) : null}
      <CrmTable<Column>
        columns={[
          { key: "address", label: "Email", column: "main", className: "min-w-48" },
          { key: "accounts", label: "Accounts", column: "meta", className: "hidden md:hidden @lg:table-cell" },
          { key: "networks", label: "Networks", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
          { key: "banned", label: "Banned on", column: "meta", className: "hidden md:hidden @3xl:table-cell" },
          { key: "used", label: "Last used", column: "preview", className: "hidden md:hidden @4xl:table-cell" },
          // The last to come and the first to go as the middle narrows (Emails task 02, part 15).
          { key: "mail", label: "New mail", column: "meta", className: "hidden md:hidden @5xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        actions
        select={
          massSelect
            ? {
                noun: "emails",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0
            ? null
            : page.emails.length
              ? "No emails match that."
              : (
                  // The line names New email, so it carries it: on a phone the header's button is "+" alone.
                  <InView>
                    <EmptyLine
                      line="No email saved yet. Click New email to type an address in, or pick Make an email there to make one in a browser profile. An email typed when you add an account shows here too."
                      action={<EmptyLineButton label="New email" onClick={() => { setTyping(false); setCreating(true) }} />}
                    />
                  </InView>
                )
        }
      >
        {rows.map((email) => {
          const networks = emailNetworks(email)
          const banned = bannedOnWords(email.bannedOn)
          return (
            <CrmTableRow
              key={email.id}
              open={email.id === openId}
              label={email.address}
              tick={{ shown: massSelect, ticked: selection.selected.has(email.id), onToggle: () => selection.toggle(email.id) }}
              onOpen={() => pick(email.id)}
              cog={false}
              onDelete={() => setDeleteTargets([email])}
              onRightClick={(x, y) => setRightClick({ id: email.id, x, y })}
            >
              <MainCell name={email.address}>
                {/* Mailbox disabled never drops; the rest give way before the address does, Banned last
                    (`dropping-badges.tsx`). */}
                {email.disabledAt ? <Chip className="shrink-0 whitespace-nowrap text-destructive">Mailbox disabled</Chip> : null}
                <DroppingBadges>
                  {hasBan(email) ? <Chip className="shrink-0 whitespace-nowrap text-destructive @3xl:hidden">Banned</Chip> : null}
                  {email.mail.warnedAt ? <Chip className="shrink-0 whitespace-nowrap text-amber-600 dark:text-amber-400">At risk</Chip> : null}
                  {email.young ? <Chip className="hidden shrink-0 whitespace-nowrap text-amber-600 @xl:inline-flex dark:text-amber-400">Young</Chip> : null}
                  {isFree(email) ? <Chip muted className="hidden shrink-0 whitespace-nowrap @xl:inline-flex">Free</Chip> : null}
                  {email.label ? <Chip muted className="hidden shrink-0 whitespace-nowrap @2xl:inline-flex">{email.label.name}</Chip> : null}
                </DroppingBadges>
              </MainCell>
              <TableCell column="meta" className="hidden md:hidden @lg:table-cell">
                <span className="text-sm whitespace-nowrap">
                  {email.accounts.length ? (
                    `${email.accounts.length} ${email.accounts.length === 1 ? "account" : "accounts"}${inUse(email) < email.accounts.length ? `, ${inUse(email)} in use` : ""}`
                  ) : (
                    <span className="text-muted-foreground">None</span>
                  )}
                </span>
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @2xl:table-cell">
                {networks.length ? (
                  <span className="flex items-center gap-1.5" aria-label={networks.map((network) => (isNetwork(network) ? NETWORK_NAMES[network] : network)).join(", ")}>
                    {networks.map((network) => (isNetwork(network) ? <NetworkIcon key={network} network={network} /> : null))}
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">None</span>
                )}
              </TableCell>
              <TableCell column="meta" className="hidden max-w-56 md:hidden @3xl:table-cell">
                <span className={banned ? "block truncate text-sm text-destructive" : "block truncate text-sm text-muted-foreground"}>{banned || "None"}</span>
              </TableCell>
              <TableCell column="preview" className="hidden md:hidden @4xl:table-cell">
                <span className="block text-sm whitespace-nowrap text-muted-foreground">{email.lastUsedAt ? formatTimeAgo(email.lastUsedAt) : "Never"}</span>
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @5xl:table-cell">
                <NewMail email={email} />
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
            const email = page.emails.find((each) => each.id === rightClick.id)
            return email ? actionsFor(email) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const stopping = disableTarget ? disableTarget.accounts.filter((account) => account.state === "in_use").length : 0

  return frame({
    ids,
    // The inbox comes to the front on a phone, from the record's own button too.
    showMiddleFor: `${listKey}|${inboxShown?.id ?? ""}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Email",
      showLabel: "Show the email",
      content: openEmail ? (
        <EmailRecord
          key={openEmail.id}
          email={openEmail}
          page={page}
          actions={actionsFor(openEmail)}
          onShowInbox={() => showInbox(openEmail.id)}
          onOpenMailbox={(profileId) => inProfile(openEmail.id, () => openMailbox(openEmail.id, profileId))}
          onShowBrowser={(profileId) => showBrowser(profileId, openEmail.id)}
          onChanged={refresh}
        />
      ) : (
        <EmptyRecord
          title="Email"
          icon={<MailIcon aria-hidden />}
          line={page.emails.length ? "Click an email to see its accounts here." : "Add an email with New email to see it here."}
          hideLabel="Hide the email"
        />
      ),
    },
    windows: (
      <>
        {making ? (
          <MakeEmailDialog
            profiles={profiles}
            withEmail={profilesWithEmail(page.emails)}
            onClose={() => setMaking(false)}
            onNewProfile={onNewProfile}
            onStarted={(profileId) => {
              showBrowser(profileId)
              void router.invalidate()
            }}
          />
        ) : null}
        <ProfileGroupsDialog
          open={groupsOpen}
          folders={page.folders}
          labels={page.labels}
          groups={EMAIL_GROUPS}
          onClose={() => setGroupsOpen(false)}
          onChanged={() => refresh()}
        />
        <ConfirmDialog
          open={tagging}
          onOpenChange={(next) => {
            if (!next) {
              setTagging(false)
              setTagText("")
            }
          }}
          title={`Add a tag to ${selected.length} ${selected.length === 1 ? "email" : "emails"}?`}
          description="An email that already has the tag, or already has twenty, is left as it is."
          confirmLabel="Add tag"
          destructive={false}
          loading={busy}
          // Never greyed while the box is empty: a press says what is missing (Polish/14 Part 30).
          onConfirm={async () => {
            if (!tagText.trim()) {
              showErrorToast("Type a tag first.")
              return
            }
            if (await bulk(() => groupTickedEmails(selectedIds, { addTag: tagText.trim() }), "tagged")) {
              setTagging(false)
              setTagText("")
            }
          }}
        >
          <div className="grid gap-2 pt-4">
            <Label htmlFor="bulk-email-tag">Tag</Label>
            <Input id="bulk-email-tag" value={tagText} onChange={(event) => setTagText(event.target.value)} />
          </div>
        </ConfirmDialog>
        <ConfirmDialog
          open={Boolean(disableTarget)}
          onOpenChange={(next) => {
            if (!next) setDisableTarget(null)
          }}
          title={`Mark ${disableTarget?.address ?? "the email"} as disabled?`}
          description={
            stopping
              ? `Its ${stopping === 1 ? "account stops" : `${stopping} accounts stop`} at once, and each waits for Let it run again on the Accounts dashboard. Nothing restarts by itself.`
              : "No account in use is on it, so nothing stops. It takes no new account until it is marked working again."
          }
          confirmLabel="Mark as disabled"
          loading={busy}
          onConfirm={async () => {
            const target = disableTarget
            if (target && (await run(() => markEmailDisabled(target.id, true)))) setDisableTarget(null)
          }}
        />
        <ConfirmDialog
          open={deleteTargets.length > 0}
          onOpenChange={(next) => {
            if (!next) setDeleteTargets([])
          }}
          title={deleteTargets.length === 1 ? `Delete ${deleteTargets[0].address}?` : `Delete ${deleteTargets.length} emails?`}
          description="Their accounts keep running with no email, and every ban keeps the address it happened on, so Bans still says where it was. Its history, password and folders go with it."
          confirmLabel={deleteTargets.length === 1 ? "Delete email" : "Delete emails"}
          loading={busy}
          onConfirm={async () => {
            if (await bulk(() => removeEmails(deleteTargets.map((email) => email.id)), "deleted")) setDeleteTargets([])
          }}
        />
      </>
    ),
  })
}

/** The New mail cell: the unread count, or why there is none. Nothing rings for a failed read, so this is where the list says it. */
function NewMail({ email }: { email: EmailView }) {
  const { mail } = email
  const failed = Boolean(email.webInbox && mail.error && !mail.reading)
  const [words, why] = !email.webInbox
    ? ["Can't be read", "Content reads Gmail and Outlook only"]
    : failed
      ? ["Read failed", mail.error]
      : mail.readAt
        ? [mail.unread || "None", `Last read: ${formatTimeAgo(mail.readAt)}`]
        : ["Not read", "Not read yet"]
  return (
    <Hint label={why}>
      <span className={cn("text-sm whitespace-nowrap tabular-nums", failed ? "text-destructive" : (!mail.readAt || !mail.unread) && "text-muted-foreground")}>{words}</span>
    </Hint>
  )
}
