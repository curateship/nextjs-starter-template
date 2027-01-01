import * as React from "react"
import { ArrowLeftIcon, Loader2Icon, RefreshCwIcon } from "lucide-react"

import { When } from "@/components/content-app/when"
import { listTimeText } from "@/lib/content-app/list-time"
import { OUTLINED_TOOLBAR } from "@/components/content-app/list-header"
import { CrmGroupRow, CrmTable, CrmTableRow, Dot, DOT, MainCell, useFolds } from "@/components/crm/crm-table"
import { IconNameHint } from "@/components/content-app/icon-name-hint"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { DashboardToolbarButton, DashboardToolbarSearch } from "@/components/shared/dashboard-toolbar"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Hint } from "@/components/social/hint"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell } from "@/components/ui/table"
import { loadInbox, mailboxErrorMessage, openMessage, readMailNow, searchMailbox, type InboxRow, type MailboxInbox, type OpenMessage } from "@/lib/api/mailboxes"
import { groupByDay } from "@/lib/account-emails/mail"
import { initialsFor } from "@/lib/crm/inbox-time"
import { formatDateTime } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** How often the inbox is asked again while a read is on its way, and while nothing is. */
const READING_MS = 2_000
const QUIET_MS = 30_000
/** Opening the inbox reads the mailbox again, unless it was read this recently. */
const FRESH_MS = 2 * 60_000

/** Said while the profile's browser is asked for anything: a read, a search or a message. */
const BROWSER_OPENS_FIRST = "The browser opens first when it is shut, which takes a minute or two."

type Found = { query: string; rows: InboxRow[] | null; error: string | null }

/**
 * One mailbox in the middle panel of Emails, in place of the list
 * (`workspace/docs/mailbox-inbox.md`). It looks like the CRM's inbox and gets
 * its mail another way: the profile's own browser reads the provider's page,
 * so Google and Microsoft only ever see the profile's proxy.
 *
 * The list is what the last read saw. A search and an open message are asked
 * of the browser there and then, and neither is saved. A message shows as
 * text, with no pictures, because loading one would tell the sender. Going
 * back from one, the list is where it was, with that message's row marked.
 *
 * Drawn with the email's id as its key, so another mailbox starts afresh.
 */
export function MailboxInboxPanel({
  emailId,
  address,
  message,
  onMessageClosed,
  onBack,
  onChanged,
}: {
  emailId: string
  address: string
  /** The message the address names, from a row of Newest mail. One clicked here is not in the address. */
  message?: string
  /** That message was closed, so the address stops naming it. */
  onMessageClosed: () => void
  /** Back to the list of emails. */
  onBack: () => void
  /** A read finished, so the list's counts and the record's cards have news. */
  onChanged: () => Promise<void>
}) {
  const [inbox, setInbox] = React.useState<MailboxInbox | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState(false)
  const [text, setText] = React.useState("")
  const [found, setFound] = React.useState<Found | null>(null)
  const [open, setOpen] = React.useState<{ key: string; row: InboxRow; query: string } | null>(null)
  // The message last open, whose row is marked once the list is back.
  const [lastKey, setLastKey] = React.useState<string | null>(null)
  const folds = useFolds()
  const searching = React.useRef<AbortController | null>(null)

  const onChangedRef = React.useRef(onChanged)
  React.useEffect(() => {
    onChangedRef.current = onChanged
  })

  const read = React.useCallback(async () => {
    try {
      const next = await loadInbox(emailId)
      setInbox(next)
      setError(null)
      return next
    } catch (failure) {
      setError(mailboxErrorMessage(failure))
      return null
    }
  }, [emailId])

  const readNow = React.useCallback(async () => {
    setAsking(true)
    try {
      await readMailNow({ emailId })
      await read()
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    } finally {
      setAsking(false)
    }
  }, [emailId, read])

  // Opening the inbox reads the mailbox, once.
  React.useEffect(() => {
    let live = true
    const start = async () => {
      const first = await read()
      if (!live || !first?.profile || !first.inbox || first.reading) return
      if (first.readAt && Date.now() - new Date(first.readAt).getTime() < FRESH_MS) return
      await readNow()
    }
    void start()
    return () => {
      live = false
      searching.current?.abort()
    }
  }, [read, readNow])

  const reading = Boolean(inbox?.reading)
  React.useEffect(() => {
    const timer = setInterval(() => void read(), reading ? READING_MS : QUIET_MS)
    return () => clearInterval(timer)
  }, [read, reading])
  const wasReading = React.useRef(false)
  React.useEffect(() => {
    if (wasReading.current && !reading) void onChangedRef.current()
    wasReading.current = reading
  }, [reading])

  function clearSearch() {
    searching.current?.abort()
    searching.current = null
    setText("")
    setFound(null)
  }

  async function search(query: string) {
    if (!query) {
      clearSearch()
      return
    }
    searching.current?.abort()
    const asked = new AbortController()
    searching.current = asked
    setFound({ query, rows: null, error: null })
    try {
      const rows = await searchMailbox(emailId, query, asked.signal)
      if (!asked.signal.aborted) setFound({ query, rows, error: null })
    } catch (failure) {
      if (!asked.signal.aborted) setFound({ query, rows: null, error: mailboxErrorMessage(failure) })
    }
  }

  /** An opened message is read at the provider, so its dot goes without waiting for the next read. */
  function markRead(key: string) {
    const read = (rows: InboxRow[]) => rows.map((row) => (row.key === key ? { ...row, unread: false } : row))
    setInbox((current) => (current ? { ...current, rows: read(current.rows) } : current))
    setFound((current) => (current?.rows ? { ...current, rows: read(current.rows) } : current))
  }

  const shown = open ?? (message ? { key: message, row: inbox?.rows.find((row) => row.key === message) ?? null, query: "" } : null)
  const messageOpen = Boolean(shown)

  // The list keeps its place while a message has the panel. The table owns its scroller, so it is found from this panel's own box.
  const box = React.useRef<HTMLDivElement>(null)
  const scrolledTo = React.useRef(0)
  React.useLayoutEffect(() => {
    if (messageOpen) return
    const scroller = scrollerIn(box.current)
    if (scroller) scroller.scrollTop = scrolledTo.current
    // A read that came in meanwhile can have moved the row.
    scroller?.querySelector("tr[aria-current=true]")?.scrollIntoView({ block: "nearest" })
  }, [messageOpen])

  if (shown) {
    return (
      <MessageView
        key={shown.key}
        emailId={emailId}
        messageKey={shown.key}
        row={shown.row}
        query={shown.query}
        profileName={inbox?.profile?.name ?? null}
        onRead={() => {
          markRead(shown.key)
          if (shown.row?.unread !== false) void onChanged()
        }}
        onBack={() => {
          setLastKey(shown.key)
          setOpen(null)
          if (message) onMessageClosed()
        }}
      />
    )
  }

  const rows = found ? (found.rows ?? []) : (inbox?.rows ?? [])
  const typed = text.trim()
  const searchRunning = Boolean(found && !found.rows && !found.error)
  const busy = asking || reading || searchRunning
  return (
    <div ref={box} className={cn("@container flex h-full min-h-0 flex-col overflow-hidden bg-card", NAMES_FIT)}>
      <DashboardCardHeader className={OUTLINED_TOOLBAR}>
        <PanelReopenButton side="left" label="Show the menu" />
        <Hint label="Back to the emails">
          <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Back to the emails" onClick={onBack}>
            <ArrowLeftIcon />
          </Button>
        </Hint>
        <h2 className={cn("min-w-0 flex-1 truncate", dashboardCardHeadingClassName)}>{address}</h2>
        {/* Asked on Enter, not as it is typed: each search is a trip through the profile's browser. */}
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault()
            void search(typed)
          }}
        >
          <DashboardToolbarSearch
            name="mailbox-search"
            inputClassName="w-28 @lg:w-44"
            aria-label="Search this mailbox. Press Enter to search."
            placeholder="Search mail"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              if (!event.target.value) clearSearch()
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") clearSearch()
            }}
          />
        </form>
        {/* With a search showing, the search is what is read again: the newest mail is not on the screen. */}
        <IconNameHint label="Read now">
          <DashboardToolbarButton type="button" variant="outline" disabled={busy} onClick={() => void (found ? search(found.query) : readNow())}>
            {busy ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
            <span className="@max-3xl:sr-only">Read now</span>
          </DashboardToolbarButton>
        </IconNameHint>
        <PanelReopenButton side="right" label="Show the email" />
      </DashboardCardHeader>
      {error ? (
        <div className="px-6 py-3">
          <ErrorRow message={error} onRetry={() => void read()} />
        </div>
      ) : null}
      {found?.error ? (
        <div className="px-6 py-3">
          <ErrorRow message={found.error} onRetry={() => void search(found.query)} />
        </div>
      ) : null}
      {typed && typed !== found?.query ? (
        <PanelLine>{`Press Enter to search for "${typed}"`}</PanelLine>
      ) : found ? (
        searchRunning ? <PanelLine>{`Searching in ${inbox?.profile?.name ?? "the profile's browser"}. ${BROWSER_OPENS_FIRST}`}</PanelLine> : null
      ) : inbox ? (
        <InboxLine inbox={inbox} />
      ) : null}
      <CrmTable<"who" | "words" | "when">
        name="anti-detect-mailbox"
        columns={[
          { key: "who", label: "From", sortable: false, column: "main", className: "w-px min-w-40" },
          { key: "words", label: "Email", sortable: false, column: "preview", className: "table-cell w-full max-w-none min-w-24 @2xl:min-w-40" },
          { key: "when", label: "When", sortable: false, column: "meta" },
        ]}
        sort="when"
        direction="desc"
        onSort={() => {}}
        actions={false}
        empty={rows.length ? null : emptyWords(inbox, found, error)}
      >
        {groupByDay(rows).map((group) => (
          <React.Fragment key={group.key}>
            <CrmGroupRow label={group.label} count={group.rows.length} folded={folds.folded(group.key)} onToggle={() => folds.toggle(group.key)} />
            {folds.folded(group.key)
              ? null
              : group.rows.map((row) => {
                  const who = row.senderName || row.senderAddress
                  return (
                    <CrmTableRow
                      key={row.key}
                      open={row.key === lastKey}
                      label={`the message from ${who}`}
                      onOpen={() => {
                        scrolledTo.current = scrollerIn(box.current)?.scrollTop ?? 0
                        setOpen({ key: row.key, row, query: found?.query ?? "" })
                      }}
                    >
                      <MainCell
                        oneLine
                        name={who}
                        avatar={{ name: row.senderName, email: row.senderAddress }}
                        strong={row.unread}
                        lead={<Dot className={row.unread ? DOT.unread : DOT.read} label={row.unread ? "Unread" : "Read"} />}
                      />
                      {/* `table-cell` keeps the subject on a phone, where a preview column is dropped: a list of senders alone says nothing. */}
                      <TableCell column="preview" className="table-cell w-full max-w-0 min-w-24 @2xl:min-w-40">
                        <span className={cn("block truncate", row.unread ? "text-foreground" : "text-muted-foreground")}>
                          {row.subject || "No subject"}
                          {row.preview ? <span className="text-muted-foreground"> {row.preview}</span> : null}
                        </span>
                      </TableCell>
                      <TableCell column="mutedMeta"><When at={row.receivedAt} /></TableCell>
                    </CrmTableRow>
                  )
                })}
          </React.Fragment>
        ))}
      </CrmTable>
    </div>
  )
}

/**
 * The dashboard gives every list's first column all the spare width. Here the
 * subject needs it, so the sender's column goes back to the width of its names.
 */
const NAMES_FIT = "[&_td[data-column=main]]:w-px! [&_td[data-column=main]]:max-w-none!"

const scrollerIn = (box: HTMLElement | null) => box?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null

/** The one line under the panel's header. */
function PanelLine({ red = false, children }: { red?: boolean; children: React.ReactNode }) {
  return <p className={cn("border-b px-4 py-2 text-sm [overflow-wrap:anywhere]", red ? "text-destructive" : "text-muted-foreground")}>{children}</p>
}

/** When it was read and in whose browser, or why it was not. */
function InboxLine({ inbox }: { inbox: MailboxInbox }) {
  if (!inbox.profile || !inbox.inbox) return null
  if (inbox.error && !inbox.reading) return <PanelLine red>{inbox.error}</PanelLine>
  if (inbox.reading && !inbox.programRunning) return <PanelLine red>The read waits: the browser program is not running. The Jobs page says how to start it.</PanelLine>
  return (
    <PanelLine>
      {inbox.reading
        ? `Reading it in ${inbox.profile.name}. ${BROWSER_OPENS_FIRST}`
        : inbox.readAt
          ? `Last read in ${inbox.profile.name}: ${listTimeText(inbox.readAt)}. The newest 50 messages.`
          : `Not read yet. Read now opens it in ${inbox.profile.name}.`}
    </PanelLine>
  )
}

function emptyWords(inbox: MailboxInbox | null, found: Found | null, error: string | null): React.ReactNode {
  if (found?.error) return "The search did not finish."
  if (found && !found.rows) return <LoadingRow label={`Searching the mailbox for "${found.query}"`} />
  if (found) return `No message matches "${found.query}".`
  if (!inbox) return error ? "The inbox could not be opened." : <LoadingRow label="Opening the inbox" />
  if (!inbox.inbox) return "Content reads Gmail and Outlook mailboxes only."
  if (!inbox.profile) return "Make or sign in to this mailbox in a browser profile first. It is read there, never from the server."
  if (inbox.reading) return <LoadingRow label="Reading the mailbox" />
  return inbox.readAt ? "The mailbox is empty." : "Nothing has been read yet."
}

/** Whether a key pressed there belongs to a box being typed in. */
const typingIn = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"))

/** One message, read live in the profile's browser and shown as text. Escape goes back, as the arrow does. */
function MessageView({
  emailId,
  messageKey,
  row,
  query,
  profileName,
  onRead,
  onBack,
}: {
  emailId: string
  messageKey: string
  /** Its row in the list, or null while the list has not been read or no longer holds it. */
  row: InboxRow | null
  query: string
  /** The profile whose browser opens it, once known. */
  profileName: string | null
  /** It opened, so the provider has marked it read. A message that did not open keeps its dot. */
  onRead: () => void
  onBack: () => void
}) {
  const [message, setMessage] = React.useState<OpenMessage | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tries, setTries] = React.useState(0)
  // Kept in a ref: a fresh function each render would send the browser for the message again.
  const calls = React.useRef({ onRead, onBack })
  React.useEffect(() => {
    calls.current = { onRead, onBack }
  })
  React.useEffect(() => {
    const asked = new AbortController()
    openMessage(emailId, messageKey, query, asked.signal).then(
      (next) => {
        if (asked.signal.aborted) return
        setMessage(next)
        calls.current.onRead()
      },
      (failure: unknown) => {
        if (!asked.signal.aborted) setError(mailboxErrorMessage(failure))
      }
    )
    return () => asked.abort()
  }, [emailId, messageKey, query, tries])

  // On the window, since the row that was clicked is gone and nothing here holds the focus. An open menu or window takes Escape first.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || typingIn(event.target)) return
      event.preventDefault()
      calls.current.onBack()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const address = message?.senderAddress || row?.senderAddress || ""
  const name = message?.senderName || row?.senderName || ""
  const who = name || address || "Message"
  const initials = initialsFor(name, address)
  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <DashboardCardHeader className={OUTLINED_TOOLBAR}>
        <PanelReopenButton side="left" label="Show the menu" />
        <Hint label="Back to the inbox">
          <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Back to the inbox" onClick={onBack}>
            <ArrowLeftIcon />
          </Button>
        </Hint>
        <Avatar aria-hidden className="shrink-0">
          <AvatarFallback className="text-xs font-medium">{initials}</AvatarFallback>
        </Avatar>
        <span className="grid min-w-0 flex-1 leading-tight">
          <h2 className="font-heading truncate text-[0.891rem] font-medium">{who}</h2>
          {address && address !== who ? <span className="truncate text-xs text-muted-foreground">{address}</span> : null}
        </span>
        <PanelReopenButton side="right" label="Show the email" />
      </DashboardCardHeader>
      {message || error ? null : <PanelLine>{`Opening the message in ${profileName ?? "the profile's browser"}. ${BROWSER_OPENS_FIRST}`}</PanelLine>}
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid gap-1 p-4">
          {message || row ? <p className="text-center text-xs text-muted-foreground">{message?.subject || row?.subject || "No subject"}</p> : null}
          {row?.receivedAt ? <p className="py-3 text-center text-xs text-muted-foreground">{formatDateTime(row.receivedAt)}</p> : null}
          {error ? (
            <ErrorRow
              message={error}
              onRetry={() => {
                setError(null)
                setTries((count) => count + 1)
              }}
            />
          ) : message ? (
            <article className="flex w-full min-w-0 items-start gap-2">
              <Avatar aria-hidden className="size-7">
                <AvatarFallback className="text-[0.5625rem] font-medium">{initials}</AvatarFallback>
              </Avatar>
              <div className="max-w-[85%] min-w-0 rounded-2xl bg-muted px-3.5 py-2.5 text-sm">
                <p className="break-words whitespace-pre-wrap">{message.text || "This message has no words in it."}</p>
              </div>
            </article>
          ) : (
            <LoadingRow label="Opening the message in the profile's browser" />
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
