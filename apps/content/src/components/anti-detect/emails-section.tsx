import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { BanIcon, FolderCogIcon, InboxIcon, KeyRoundIcon, MailCheckIcon, MailIcon, MailXIcon, MonitorIcon, PlusIcon, ShieldCheckIcon, XIcon } from "lucide-react"

import { When } from "@/components/content-app/when"
import { listTimeText } from "@/lib/content-app/list-time"
import { EmailRecord } from "@/components/anti-detect/email-record"
import { MAKE_EMAIL_ICON } from "@/components/anti-detect/email-task-strip"
import { MailboxInboxPanel } from "@/components/anti-detect/mailbox-inbox"
import { MakeEmailDialog } from "@/components/anti-detect/make-email-dialog"
import { ProfileGroupsDialog } from "@/components/browser/profile-groups-dialog"
import { askAction } from "@/components/content-app/ask-action"
import { bulkSorting } from "@/components/content-app/bulk-sorting"
import { DroppingBadges, NAME_ROOM } from "@/components/content-app/dropping-badges"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { groupOptions, useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip, CrmWideRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { Hint } from "@/components/social/hint"
import { NetworkIcon } from "@/components/social/network-icon"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { isEmailAddress } from "@/lib/account-emails/mailbox"
import { EMAIL_STATE_LABELS, EMAIL_STATES, emailInState, emailNetworks, emailStatus, mailboxPlaces, profilesWithEmail } from "@/lib/account-emails/words"
import { BACK_TO_LIST, NO_GROUP, type AntiDetectSearch } from "@/lib/anti-detect/search"
import {
  addEmail,
  changeEmailFolderOrLabel,
  getEmailsErrorMessage,
  groupTickedEmails,
  loadEmailsPage,
  markEmailDisabled,
  removeEmails,
  saveEmail,
  type EmailsPage,
  type EmailView,
} from "@/lib/api/account-emails"
import type { ProfileRow } from "@/lib/api/browser/profiles"
import { changeInMailbox, mailboxErrorMessage, openMailbox } from "@/lib/api/mailboxes"
import { bannedOnWords } from "@/lib/bans/options"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { isNetwork, NETWORK_NAMES, NETWORKS } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const COLUMNS = ["address", "status", "accounts", "networks", "banned", "used", "mail"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "email", many: "emails" }

/** Worst first, for the Status column. */
const STATUS_ORDER: StatusTone[] = ["wrong", "waiting", "coming", "live", "quiet"]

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
    case "status":
      return STATUS_ORDER.indexOf(emailStatus(a).tone) - STATUS_ORDER.indexOf(emailStatus(b).tone)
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
 * certain acconts that are banned"), in the shared list (`RecordsList`).
 *
 * - **New email** types an address in or makes one in a profile
 *   (`MakeEmailDialog`). The header's ⋮ holds Folders and labels. Ticked rows
 *   move to a folder, take a label or a tag, or are deleted.
 * - **Right:** the open email (`EmailRecord`), which offers what its row does.
 * - **An inbox** (`?inbox=`) takes the list's place in the middle, with a back
 *   arrow (`MailboxInboxPanel`).
 * - **Projects block:** a project picked shows only the emails its accounts use.
 */
export function EmailsSection({
  initial,
  search,
  projectId,
  profiles,
  creating,
  onCreating,
  onNewProfile,
  frame,
}: {
  initial: EmailsPage
  search: AntiDetectSearch
  /** The project picked in the Projects block, or ''. */
  projectId: string
  /** Every browser profile, for Make an email. */
  profiles: readonly Pick<ProfileRow, "id" | "name" | "proxy">[]
  /** New email's form, which the left panel's + opens too. */
  creating: boolean
  onCreating: (open: boolean) => void
  /** Opens Profiles' New profile, for Make an email with no profile to make one in. */
  onNewProfile: () => void
  frame: CrmFrame
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const [page, setPage] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>(
    "content-emails",
    COLUMNS,
    { sort: "address", direction: "asc" },
    (column) => (column === "address" || column === "status" ? "asc" : "desc")
  )
  const [groupsOpen, setGroupsOpen] = React.useState(false)
  const [newAddress, setNewAddress] = React.useState("")
  const [newInvalid, setNewInvalid] = React.useState(false)
  // New email asks first: type an address in, or make one.
  const [typing, setTyping] = React.useState(false)
  const [making, setMaking] = React.useState(false)
  const [add, adding] = useAsyncAction(getEmailsErrorMessage)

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
  const openEmail = page.emails.find((email) => email.id === search.open) ?? null

  const filterKey = `${q}|${search.emailState}|${search.app}|${search.folder}|${search.label}|${search.tag}|${projectId}`
  const work = useRecordWork({ describeError: getEmailsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf: (email) => email.address,
    search,
    known: openEmail !== null,
    filterKey,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getEmailsErrorMessage,
  })
  const filters = useListFilters({
    list: "emails",
    search,
    clears: { project: undefined },
    fresh: initial,
    describeError: getEmailsErrorMessage,
    filters: [
      { key: "emailState", label: "Status", any: "All emails", options: EMAIL_STATES.map((state) => [state, EMAIL_STATE_LABELS[state]]) },
      { key: "app", label: "Network", any: "All networks", options: NETWORKS.map((network) => [network, NETWORK_NAMES[network]]) },
      { key: "folder", label: "Folder", any: "All folders", options: groupOptions(NO_GROUP, "No folder", page.folders) },
      { key: "label", label: "Label", any: "All labels", options: groupOptions(NO_GROUP, "No label", page.labels) },
      ...(tags.length ? [{ key: "tag", label: "Tag", any: "All tags", options: tags.map((tag): [string, string] => [tag, tag]) }] : []),
    ],
  })

  // Each a step of its own in the history, so the browser's Back button returns to the list.
  const showInbox = (id: string) => void navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, open: id, inbox: id, message: undefined }) })
  // Opened from an email, the browser's back arrow returns to that email.
  const showBrowser = (profileId: string, fromEmail?: string) => {
    void navigate({ to: "/admin/anti-detect", search: { section: "profiles", open: profileId, browser: profileId, ...(fromEmail ? { fromEmail } : {}) } })
  }
  const inboxShown = openEmail && search.inbox === openEmail.id ? openEmail : null

  /** Work in a mailbox's own profile, whose browser then shows. */
  async function inProfile(emailId: string, start: () => Promise<{ profileId: string }>): Promise<void> {
    try {
      showBrowser((await start()).profileId, emailId)
      // The profile's right panel names the work that was just started.
      void router.invalidate()
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    }
  }

  /** What the server left alone was gone already. */
  const sortTicked = async (change: Parameters<typeof groupTickedEmails>[1]) => bulkChange(await groupTickedEmails(list.ticked, change))

  async function create() {
    if (!isEmailAddress(newAddress)) {
      setNewInvalid(true)
      showErrorToast("That is not an email address. Type it as name@example.com.")
      return
    }
    await add(async () => {
      const { id } = await addEmail(newAddress)
      setNewAddress("")
      onCreating(false)
      await refresh()
      list.open(id)
    })
  }

  const deleteThese = (ids: string[], title: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete email" : "Delete emails",
      title,
      description:
        ids.length === 1
          ? "Its accounts keep running with no email, and every ban keeps the address it happened on, so Bans still says where it was. Its history, password and folder go with it."
          : "Their accounts keep running with no email, and every ban keeps the address it happened on, so Bans still says where it was. Their history, passwords and folders go with them.",
      describeError: getEmailsErrorMessage,
      work: () => list.changeMany(ids, async () => bulkChange(await removeEmails(ids)), { leave: true, could: "could not be deleted" }),
    })

  const forget = (email: EmailView, which: "password" | "totpSecret") => {
    const password = which === "password"
    const label = password ? "Remove the password" : "Remove the authenticator"
    const provider = email.webInbox === "outlook" ? "Microsoft" : email.webInbox === "gmail" ? "Google" : "the provider"
    return askAction({
      tick: password ? "remove-password" : "remove-authenticator",
      label,
      icon: XIcon,
      destructive: true,
      title: `Remove the ${password ? "password" : "authenticator"} of ${email.address}?`,
      description: password
        ? "Content forgets it, and this can't be undone. One that Content made is kept nowhere else, so copy it from Sign-in first if you still need it."
        : `Content forgets its secret and stops showing its codes. This can't be undone, and ${provider} never shows the same secret again.`,
      confirmLabel: label,
      describeError: getEmailsErrorMessage,
      work: () => work.work(email.id, () => saveEmail(email.id, { [which]: "" })),
    })
  }

  /** What can be done to an email, from its row and its own footer. */
  const actionsOf = (email: EmailView): RecordAction[] => {
    const stopping = email.accounts.filter((account) => account.state === "in_use").length
    return [
      ...(email.webInbox
        ? [
            { tick: "inbox", label: "Show inbox", short: "Inbox", icon: InboxIcon, primary: true, act: () => showInbox(email.id) },
            // On two profiles or more, one row each, as the Mailbox card's own button asks.
            ...(email.mailboxProfiles.length > 1
              ? mailboxPlaces(email).map((place) => ({
                  tick: `mailbox-${place.id}`,
                  label: `Open mailbox in ${place.words}`,
                  icon: MonitorIcon,
                  act: () => void inProfile(email.id, () => openMailbox(email.id, place.id)),
                }))
              : [{ tick: "mailbox", label: "Open mailbox", short: "Mailbox", icon: MonitorIcon, act: () => void inProfile(email.id, () => openMailbox(email.id)) }]),
            { tick: "change-password", label: "Change password", icon: KeyRoundIcon, act: () => void inProfile(email.id, () => changeInMailbox(email.id, "password")) },
            { tick: "set-recovery", label: "Set recovery", icon: ShieldCheckIcon, act: () => void inProfile(email.id, () => changeInMailbox(email.id, "recovery")) },
          ]
        : []),
      {
        tick: "bans",
        label: "Open bans",
        short: "Bans",
        icon: BanIcon,
        act: () => void navigate({ to: "/admin/anti-detect", search: { section: "bans", email: email.id } }),
      },
      email.disabledAt
        ? { tick: "disabled", label: "Mark as working", icon: MailCheckIcon, act: () => work.act(email.id, () => markEmailDisabled(email.id, false)) }
        : askAction({
            tick: "disabled",
            label: "Mark as disabled",
            icon: MailXIcon,
            title: `Mark ${email.address} as disabled?`,
            description: stopping
              ? `Its ${stopping === 1 ? "account stops" : `${stopping} accounts stop`} at once, and each waits for Let it run again on the Accounts dashboard. Nothing restarts by itself.`
              : "No account in use is on it, so nothing stops. It takes no new account until it is marked working again.",
            confirmLabel: "Mark as disabled",
            describeError: getEmailsErrorMessage,
            work: () => work.work(email.id, () => markEmailDisabled(email.id, true)),
          }),
      ...(email.hasPassword ? [forget(email, "password")] : []),
      ...(email.hasAuthenticator ? [forget(email, "totpSecret")] : []),
      deleteThese([email.id], `Delete ${email.address}?`),
    ]
  }

  const narrowed = Boolean(q.trim() || filters.count || projectId)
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
    <div className={`h-full min-h-0 ${NAME_ROOM}`}>
      <RecordsList<EmailView, Column>
        name="anti-detect-emails"
        list={list}
        rows={shown}
        heading={{ icon: MailIcon, label: "Emails" }}
        search={{ value: q, label: "Search emails by address or by the accounts on them" }}
        filter={filters.filter}
        view={filters.view}
        primary={
          <NewRecordDropdown
            label="New email"
            open={creating}
            onOpenChange={(next) => {
              onCreating(next)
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
                      onCreating(false)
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
            busy={adding}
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
        menuItems={[{ label: "Folders and labels", icon: <FolderCogIcon className="size-4" />, onClick: () => setGroupsOpen(true) }]}
        above={
          error ? (
            <CrmWideRow>
              <ErrorRow message={error} onRetry={() => void refresh()} />
            </CrmWideRow>
          ) : undefined
        }
        main={{
          key: "address",
          label: "Email",
          cell: (email) => ({
            lead: <MailIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
            name: email.address,
            children: email.label ? (
              <DroppingBadges>
                <Chip muted className="hidden shrink-0 whitespace-nowrap @2xl:inline-flex">
                  {email.label.name}
                </Chip>
              </DroppingBadges>
            ) : null,
          }),
        }}
        columns={[
          {
            key: "status",
            label: "Status",
            className: "hidden md:hidden @md:table-cell",
            cell: (email) => {
              const { label, tone } = emailStatus(email)
              return <StatusLabel tone={tone}>{label}</StatusLabel>
            },
          },
          {
            key: "accounts",
            label: "Accounts",
            className: "hidden md:hidden @xl:table-cell",
            cellClassName: "whitespace-nowrap",
            cell: (email) =>
              email.accounts.length ? (
                `${email.accounts.length} ${email.accounts.length === 1 ? "account" : "accounts"}${inUse(email) < email.accounts.length ? `, ${inUse(email)} in use` : ""}`
              ) : (
                <NoneCell />
              ),
          },
          {
            key: "networks",
            label: "Networks",
            className: "hidden md:hidden @2xl:table-cell",
            cell: (email) => {
              const networks = emailNetworks(email)
              if (!networks.length) return <NoneCell />
              return (
                <span className="flex items-center gap-1.5" aria-label={networks.map((network) => (isNetwork(network) ? NETWORK_NAMES[network] : network)).join(", ")}>
                  {networks.map((network) => (isNetwork(network) ? <NetworkIcon key={network} network={network} /> : null))}
                </span>
              )
            },
          },
          {
            key: "banned",
            label: "Banned on",
            className: "hidden md:hidden @3xl:table-cell",
            cellClassName: "max-w-56",
            cell: (email) => {
              const banned = bannedOnWords(email.bannedOn)
              return banned ? <span className="block truncate">{banned}</span> : <NoneCell />
            },
          },
          {
            key: "used",
            label: "Last used",
            className: "hidden md:hidden @4xl:table-cell",
            cellClassName: "whitespace-nowrap text-muted-foreground",
            cell: (email) => <When at={email.lastUsedAt} />,
          },
          // The last to come and the first to go as the middle narrows (Emails task 02, part 15).
          { key: "mail", label: "New mail", className: "hidden md:hidden @5xl:table-cell", cell: (email) => <NewMail email={email} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={["inbox"]}
        bulk={{
          picks: bulkSorting({
            folders: page.folders,
            labels: page.labels,
            onFolder: (folderId) => list.change(() => sortTicked({ folderId })),
            onLabel: (labelId) => list.change(() => sortTicked({ labelId })),
            onTag: (tag) => list.changeMany(list.ticked, () => sortTicked({ addTag: tag })),
            these: list.these,
            tagTip: "An email that already has the tag, or already has twenty, is left as it is.",
            describeError: getEmailsErrorMessage,
          }),
          actions: [deleteThese(list.ticked, `Delete ${list.these}?`)],
        }}
        empty={
          narrowed ? (
            <NoMatches words={q} noun="emails" onClear={filters.clearAll} />
          ) : (
            // The line names New email, so it carries it: on a phone the header's button is "+" alone.
            <InView>
              <EmptyLine
                line="No email saved yet. Click New email to type an address in, or pick Make an email there to make one in a browser profile. An email typed when you add an account shows here too."
                action={
                  <EmptyLineButton
                    label="New email"
                    onClick={() => {
                      setTyping(false)
                      onCreating(true)
                    }}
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
    // The inbox comes to the front on a phone, from the record's own button too.
    showMiddleFor: `${list.listKey}|${inboxShown?.id ?? ""}`,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Email",
      showLabel: "Show the email",
      content: openEmail ? (
        <EmailRecord
          key={openEmail.id}
          email={openEmail}
          page={page}
          actions={actionsOf(openEmail)}
          onShowInbox={() => showInbox(openEmail.id)}
          onOpenMailbox={(profileId) => inProfile(openEmail.id, () => openMailbox(openEmail.id, profileId))}
          onShowBrowser={(profileId) => showBrowser(profileId, openEmail.id)}
          onChanged={refresh}
        />
      ) : (
        <EmptyRecord
          title="Email"
          icon={<MailIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Add an email with New email to see it here."}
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
      </>
    ),
  })
}

const bulkChange = ({ completed, skipped }: { completed: string[]; skipped: string[] }) => ({
  done: completed,
  same: [],
  kept: skipped.map((id) => ({ id, reason: "it is gone already" })),
})

/** The New mail cell: the unread count, or why there is none. Nothing rings for a failed read, so this is where the list says it. */
function NewMail({ email }: { email: EmailView }) {
  const { mail } = email
  const failed = Boolean(email.webInbox && mail.error && !mail.reading)
  const [words, why] = !email.webInbox
    ? ["Can't be read", "Content reads Gmail and Outlook only"]
    : failed
      ? ["Read failed", mail.error]
      : mail.readAt
        ? [mail.unread || "None", `Last read: ${listTimeText(mail.readAt)}`]
        : ["Not read yet", "Its first read comes within a day"]
  return (
    <Hint label={why}>
      <span className={cn("text-sm whitespace-nowrap tabular-nums", failed ? "text-destructive" : (!mail.readAt || !mail.unread) && "text-muted-foreground")}>{words}</span>
    </Hint>
  )
}
