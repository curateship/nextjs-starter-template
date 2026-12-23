import * as React from "react"
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CopyIcon,
  HourglassIcon,
  ListOrderedIcon,
  Loader2Icon,
  MailIcon,
  MoreVerticalIcon,
  ChevronRightIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
  UsersIcon,
  ZapIcon,
} from "lucide-react"
import { Link } from "@tanstack/react-router"

import { ActionRow, TextPickRow } from "@/components/crm/crm-record-menu"
import { SequenceEmailSummary } from "@/components/broadcasts/sequence-email-summary"
import { EmailPage, type EmailEditableFields } from "@/components/crm/email-page"
import { SequenceStatsCard, useSequenceStats } from "@/components/crm/sequence-stats"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { keepOpenForInnerBoxes, PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FieldLabel } from "@/components/ui/field-label"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Meter } from "@/components/ui/meter"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  getSequenceErrorMessage,
  saveSequence,
  sendSequenceTestEmail,
  type SequenceItem,
} from "@/lib/api/email/sequences"
import { WAIT_MAX_DAYS } from "@/lib/automations/nodes/wait"
import { inUnit, waitLimit } from "@/lib/broadcasts/sequence-wait"
import type { BroadcastBlockDefaults } from "@/lib/broadcasts/blocks"
import {
  describeSequenceWait,
  newSequenceEmail,
  SEQUENCE_MAX_EMAILS,
  sequenceProblems,
  type SequenceEmail,
  type SequenceSteps,
  type SequenceWait,
} from "@/lib/broadcasts/sequence-graph"
import { formatCount } from "@/lib/format/format-number"
import { plural } from "@/lib/format/plural"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import type { SequenceEmailStats } from "@/server/email/sequence-stats"

type Draft = { name: string; steps: SequenceSteps }

/** When an email goes, as its row and its header say it. */
function whenOf(email: SequenceEmail, index: number) {
  return index === 0 ? "Right away" : describeSequenceWait(email.wait)
}

/**
 * One sequence on the right (`workspace/docs/email/sequences.md`): its emails
 * in order, each opening in the newsletter editor, and the automations that
 * send it. The name, Make a copy and Delete are in its ⋮; the footer says
 * whether every email is ready and how many people are in it. Who gets it,
 * and when, is set in an automation's Send sequence step.
 *
 * Everything typed saves 700ms after the last change, the name and the
 * emails together, as one save of the sequence.
 */
export function SequenceRecord({
  initial,
  blockDefaults,
  onListChanged,
  onCopy,
  onDelete,
}: {
  initial: SequenceItem
  blockDefaults: BroadcastBlockDefaults
  onListChanged: () => void
  onCopy: (id: string) => void
  onDelete: (item: SequenceItem) => void
}) {
  const [sequence, setSequence] = React.useState(initial)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [openEmailId, setOpenEmailId] = React.useState<string | null>(null)
  const [testing, setTesting] = React.useState(false)
  // An email and everything written in it go with no way back, so Delete
  // asks first, naming the email.
  const [deleteEmailId, setDeleteEmailId] = React.useState<string | null>(null)
  const { stats, error: statsError, reload: reloadStats } = useSequenceStats(initial.id)

  const listChangedRef = React.useRef(onListChanged)
  React.useEffect(() => {
    listChangedRef.current = onListChanged
  })

  // The server's last word, for comparing a save against without a state updater.
  const shownRef = React.useRef(initial)
  const show = React.useCallback((next: SequenceItem) => {
    shownRef.current = next
    setSequence(next)
  }, [])

  const save = React.useCallback(
    async (next: Draft) => {
      const before = shownRef.current
      const saved = await saveSequence({ id: initial.id, name: next.name, steps: next.steps })
      show(saved)
      // The list shows the name and how many emails, so it is read again only when those move.
      if (before.name !== saved.name || before.steps?.emails.length !== saved.steps?.emails.length) {
        listChangedRef.current()
      }
    },
    [initial.id, show]
  )
  const { value: draft, change, saveNow } = useAutoSave<Draft | null>(
    initial.steps ? { name: initial.name, steps: initial.steps } : null,
    {
      save: (next) => (next ? save(next) : Promise.resolve()),
      describeError: getSequenceErrorMessage,
    }
  )

  if (!draft) {
    return (
      <RecordFrame
        avatar={<ListOrderedIcon aria-hidden />}
        title={sequence.name}
        hideLabel="Hide the sequence"
        body={
          <p className="py-6 text-center text-sm text-muted-foreground">
            This sequence's steps were changed somewhere other than this tab, so they cannot be shown as a list of emails.
          </p>
        }
      />
    )
  }

  const steps = draft.steps
  const editSteps = (update: (current: SequenceSteps) => SequenceSteps) =>
    change((current) => (current ? { ...current, steps: update(current.steps) } : current))
  const editEmail = (id: string, update: (email: SequenceEmail) => SequenceEmail) =>
    editSteps((current) => ({ ...current, emails: current.emails.map((email) => (email.id === id ? update(email) : email)) }))

  const addEmail = (afterIndex: number) => {
    if (steps.emails.length >= SEQUENCE_MAX_EMAILS) {
      showErrorToast(`A sequence holds up to ${SEQUENCE_MAX_EMAILS} emails.`)
      return
    }
    const made = newSequenceEmail(false)
    editSteps((current) => {
      const emails = [...current.emails]
      emails.splice(afterIndex + 1, 0, made)
      return { ...current, emails }
    })
    setOpenEmailId(made.id)
  }
  const moveEmail = (index: number, by: -1 | 1) =>
    editSteps((current) => {
      const emails = [...current.emails]
      const [moved] = emails.splice(index, 1)
      emails.splice(index + by, 0, moved!)
      return { ...current, emails: settleFirstWait(emails) }
    })
  const askToDeleteEmail = (id: string) => {
    if (steps.emails.length === 1) {
      showErrorToast("A sequence needs at least one email. Delete the sequence from its ⋮ instead.")
      return
    }
    setDeleteEmailId(id)
  }
  const removeEmail = (id: string) => {
    editSteps((current) => ({ ...current, emails: settleFirstWait(current.emails.filter((email) => email.id !== id)) }))
    if (openEmailId === id) setOpenEmailId(null)
  }
  const deleteIndex = steps.emails.findIndex((email) => email.id === deleteEmailId)
  const deleteSubject = deleteIndex >= 0 ? steps.emails[deleteIndex]!.subject.trim() : ""
  const deleteDialog = (
    <ConfirmDialog
      open={deleteIndex >= 0}
      onOpenChange={(open) => {
        if (!open) setDeleteEmailId(null)
      }}
      title={`Delete email ${deleteIndex + 1}${deleteSubject ? `, "${deleteSubject}"` : ""}?`}
      description="The email and everything written in it go for good. People already past it in the sequence are not affected."
      confirmLabel="Delete"
      destructive
      onConfirm={() => {
        if (deleteEmailId) removeEmail(deleteEmailId)
        setDeleteEmailId(null)
      }}
    />
  )

  const openIndex = steps.emails.findIndex((email) => email.id === openEmailId)
  const openEmail = openIndex >= 0 ? steps.emails[openIndex]! : null

  // What would stop the Send sequence step, first problem first. An
  // automation that reaches a sequence with one stops there and says so.
  const problems = sequenceProblems(steps)

  // One email, as on screen, to the admin's own address. Saves first, so the
  // test is what was just typed. Like a system email's test, a good send says
  // nothing; only a failure does.
  const sendTest = async (emailId: string) => {
    setTesting(true)
    try {
      if (!(await saveNow())) return
      const result = await sendSequenceTestEmail(initial.id, emailId)
      if (!result.ok) showErrorToast(result.error ?? "The test send did not go through.")
    } catch (error) {
      showErrorToast(getSequenceErrorMessage(error))
    } finally {
      setTesting(false)
    }
  }
  const testButtonInner = (
    <>
      {testing ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
      {testing ? "Sending…" : "Send myself a test"}
    </>
  )
  const footer = (
    <>
      <FooterState>
        <UsersIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <Badge variant={problems.length ? "destructive" : "secondary"}>{problems.length ? "Not ready" : "Ready"}</Badge>
        <span className="truncate text-muted-foreground">
          {problems.length
            ? problems[0]
            : `${sequence.in_progress} in progress, ${sequence.finished} finished`}
        </span>
      </FooterState>
      {openEmail ? (
        // An open email is the one tested.
        <Button type="button" size="sm" variant="outline" disabled={testing} onClick={() => void sendTest(openEmail.id)}>
          {testButtonInner}
        </Button>
      ) : (
        // On the list, the admin picks which email.
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="outline" disabled={testing}>
              {testButtonInner}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {steps.emails.map((email, index) => (
              <DropdownMenuItem key={email.id} onSelect={() => void sendTest(email.id)}>
                <MailIcon className="size-4 text-muted-foreground" />
                <span className="truncate">
                  Email {index + 1}
                  {email.subject.trim() ? `: ${email.subject.trim()}` : ""}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  )

  if (openEmail) {
    const fields: EmailEditableFields = openEmail
    // Its numbers once it has gone to somebody or somebody is waiting for it.
    // An email nobody has reached has nothing to sum up, so nothing is drawn.
    const openStats = stats?.byEmail[`email-${openEmail.id}`]
    const summary =
      stats && openStats && (openStats.sent || openStats.failed || openStats.waiting) ? openStats : null
    return (
      <>
      <RecordFrame
        avatar={
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label="Back to the emails" className="flex size-6 items-center justify-center rounded-md hover:bg-muted hover:text-foreground" onClick={() => setOpenEmailId(null)}>
                <ArrowLeftIcon />
              </button>
            </TooltipTrigger>
            <TooltipContent>Back to the emails</TooltipContent>
          </Tooltip>
        }
        title={`Email ${openIndex + 1} of ${steps.emails.length}`}
        line={whenOf(openEmail, openIndex)}
        hideLabel="Hide the sequence"
        bare
        actions={
          <TabbedMenu
            label="Email menu"
            align="end"
            width="20.4rem"
            open={menuOpen}
            onOpenChange={setMenuOpen}
            tabs={[
              {
                value: "general",
                label: "General",
                content: (
                  <div className="grid gap-4 p-3">
                    <PickGroup title="Email">
                      <TextPickRow
                        label="Subject"
                        value={openEmail.subject}
                        placeholder="What this email is about"
                        onCommit={(subject) => editEmail(openEmail.id, (email) => ({ ...email, subject }))}
                      />
                      <TextPickRow
                        label="Preview line"
                        value={openEmail.preheader}
                        placeholder="The grey line the inbox shows next to it"
                        onCommit={(preheader) => editEmail(openEmail.id, (email) => ({ ...email, preheader }))}
                      />
                      <TextPickRow
                        label="From name"
                        value={openEmail.fromName}
                        placeholder="Blank uses the site's"
                        onCommit={(fromName) => editEmail(openEmail.id, (email) => ({ ...email, fromName }))}
                      />
                    </PickGroup>
                    {openIndex > 0 ? (
                      <PickGroup title="When">
                        <WaitRow wait={openEmail.wait} onChange={(wait) => editEmail(openEmail.id, (email) => ({ ...email, wait }))} />
                      </PickGroup>
                    ) : null}
                    <div className="grid">
                      <ActionRow
                        destructive
                        icon={<Trash2Icon className="size-4" />}
                        onClick={() => {
                          setMenuOpen(false)
                          askToDeleteEmail(openEmail.id)
                        }}
                      >
                        Delete this email
                      </ActionRow>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        }
        body={
          <EmailPage
            fields={fields}
            change={(update) => editEmail(openEmail.id, (email) => ({ ...email, ...update(email) }))}
            blockDefaults={blockDefaults}
            editable
            onOpenSettings={() => setMenuOpen(true)}
            // Where the email has got to sits above it and scrolls with it,
            // as a newsletter's send summary does (Tyler, 12 Dec 2026).
            above={
              stats && summary ? (
                <div className="overflow-hidden rounded-lg bg-muted/40 ring-1 ring-border">
                  {/* Keyed by the email, so moving to another email starts its
                      list, its error and its Load more afresh. */}
                  <SequenceEmailSummary
                    key={openEmail.id}
                    sequenceId={initial.id}
                    sequenceName={draft.name}
                    emailId={openEmail.id}
                    subject={openEmail.subject}
                    when={whenOf(openEmail, openIndex)}
                    stats={summary}
                    people={stats.people}
                  />
                </div>
              ) : undefined
            }
          />
        }
        footer={footer}
      />
      {deleteDialog}
      </>
    )
  }

  return (
    <>
    <RecordFrame
      avatar={<ListOrderedIcon aria-hidden />}
      title={draft.name}
      line={`${steps.emails.length} ${plural(steps.emails.length, "email")}`}
      hideLabel="Hide the sequence"
      actions={
        <TabbedMenu
          label="Sequence menu"
          align="end"
          width="20.4rem"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          tabs={[
            {
              value: "general",
              label: "General",
              content: (
                <div className="grid gap-4 p-3">
                  <PickGroup title="Sequence" after={<p className="px-0.5 text-xs text-muted-foreground">Only you see the name.</p>}>
                    <TextPickRow
                      label="Name"
                      value={draft.name}
                      onCommit={(name) => name && change((current) => (current ? { ...current, name } : current))}
                    />
                  </PickGroup>
                  <div className="grid">
                    <ActionRow
                      icon={<CopyIcon className="size-4" />}
                      onClick={() => {
                        setMenuOpen(false)
                        // The copy is read from the server, so what is typed goes there first.
                        void saveNow().then((saved) => saved && onCopy(sequence.id))
                      }}
                    >
                      Make a copy
                    </ActionRow>
                    <div aria-hidden className="-mx-3 my-1.5 border-t" />
                    <ActionRow
                      destructive
                      icon={<Trash2Icon className="size-4" />}
                      onClick={() => {
                        setMenuOpen(false)
                        onDelete(sequence)
                      }}
                    >
                      Delete
                    </ActionRow>
                  </div>
                </div>
              ),
            },
          ]}
        />
      }
      body={
        <>
          <SequenceStatsCard stats={stats} error={statsError} onRetry={reloadStats} />
          <PanelCard
            icon={<MailIcon />}
            storageId="crm-sequence-emails"
            title="Emails"
            meta={steps.emails.length}
            action={
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Add an email at the end" onClick={() => addEmail(steps.emails.length - 1)}>
                    <PlusIcon className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Add an email at the end</TooltipContent>
              </Tooltip>
            }
          >
            {/* The list is measured, so a row knows when the panel is too
                narrow for the count to sit beside the subject. */}
            <ol className="@container -mx-1 grid">
              {steps.emails.map((email, index) => (
                <EmailRow
                  key={email.id}
                  email={email}
                  index={index}
                  count={steps.emails.length}
                  stats={stats ? (stats.byEmail[`email-${email.id}`] ?? null) : undefined}
                  people={stats?.people ?? 0}
                  onOpen={() => setOpenEmailId(email.id)}
                  onWait={(wait) => editEmail(email.id, (current) => ({ ...current, wait }))}
                  onAddAfter={() => addEmail(index)}
                  onMove={(by) => moveEmail(index, by)}
                  onDelete={() => askToDeleteEmail(email.id)}
                />
              ))}
            </ol>
          </PanelCard>
          <PanelCard icon={<ZapIcon />} storageId="crm-sequence-used-by" title="Used by" meta={sequence.used_by.length}>
            {sequence.used_by.length ? (
              <ul className="-mx-1 grid">
                {sequence.used_by.map((flow) => (
                  <li key={flow.id}>
                    <Link
                      to="/admin/automations"
                      search={{ open: flow.id, full: true }}
                      className="flex items-center gap-2 rounded-md px-1 py-2 text-sm hover:bg-muted/60"
                    >
                      <span className="min-w-0 flex-1 truncate">{flow.name}</span>
                      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No automation sends this yet. Add a Send sequence step to one in Automations.
              </p>
            )}
          </PanelCard>
        </>
      }
      footer={footer}
    />
    {deleteDialog}
    </>
  )
}

/** The first email always goes when they join, so a move or a delete clears its wait. */
function settleFirstWait(emails: SequenceEmail[]) {
  return emails.map((email, index) =>
    index === 0 && email.wait.amount !== 0
      ? { ...email, wait: { amount: 0, unit: "days" as const } }
      : index > 0 && email.wait.amount === 0
        ? { ...email, wait: { amount: 2, unit: "days" as const } }
        : email
  )
}

/**
 * One email in the list, drawn to Tyler's picture of 13 Dec 2026 ("redesign
 * the sequence email"): its number, the subject over when it goes, how many
 * it went to over a small grey bar, then its ⋮. Pressing the row opens the
 * email, where the rest of its numbers are; its ⋮ changes the wait, adds one
 * after, moves it or deletes it.
 */
function EmailRow({
  email,
  index,
  count,
  stats,
  people,
  onOpen,
  onWait,
  onAddAfter,
  onMove,
  onDelete,
}: {
  email: SequenceEmail
  index: number
  count: number
  /** Its numbers; null when none has gone, undefined while they load. */
  stats: SequenceEmailStats | null | undefined
  /** Everyone started on the sequence, which the bar is out of. */
  people: number
  onOpen: () => void
  onWait: (wait: SequenceWait) => void
  onAddAfter: () => void
  onMove: (by: -1 | 1) => void
  onDelete: () => void
}) {
  const [waitOpen, setWaitOpen] = React.useState(false)
  const handingOver = React.useRef(false)
  return (
    // The count and the ⋮ sit level with the subject, not half way down the
    // row (Tyler, 13 Dec 2026: "the right 2 col should align top so it looks
    // even"). The number stays in the middle of the row.
    <li className="group/email flex items-start gap-1 rounded-md pr-1 hover:bg-muted/60">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-2 pl-1 text-left" onClick={onOpen}>
        <span aria-hidden className="flex size-6.5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">
          {index + 1}
        </span>
        {/* The count sits beside the subject in a list 240px wide or more,
            and under it in a narrower one, so a subject is never cut down to
            a word. `EmailSent` turns at the same width. */}
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-y-1.5 @min-[15rem]:flex @min-[15rem]:items-start @min-[15rem]:gap-x-3">
          <span className="grid min-w-0 @min-[15rem]:flex-1">
            <span className={email.subject.trim() ? "truncate text-sm" : "truncate text-sm text-muted-foreground"}>
              {email.subject.trim() || "No subject yet"}
            </span>
            <span className="truncate text-xs text-muted-foreground">{whenOf(email, index)}</span>
          </span>
          {stats !== undefined ? <EmailSent sent={stats?.sent ?? 0} failed={stats?.failed ?? 0} people={people} /> : null}
        </span>
      </button>
      <WaitPopover open={waitOpen} onOpenChange={setWaitOpen} wait={email.wait} onChange={onWait}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`More for email ${index + 1}`}>
              <MoreVerticalIcon className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            // As wide as its longest line, so "Add an email after" stays on one.
            className="w-max"
            // Closing, the menu hands focus back to its ⋮, which is outside the
            // wait box, and the box takes that as a click away and shuts at once.
            onCloseAutoFocus={(event) => {
              if (!handingOver.current) return
              handingOver.current = false
              event.preventDefault()
            }}
          >
            {index > 0 ? (
              <DropdownMenuItem
                onSelect={() => {
                  handingOver.current = true
                  setWaitOpen(true)
                }}
              >
                <HourglassIcon className="size-4" />
                Change the wait
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={onAddAfter}>
              <PlusIcon className="size-4" />
              Add an email after
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(-1)}>
              <ArrowUpIcon className="size-4" />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === count - 1} onSelect={() => onMove(1)}>
              <ArrowDownIcon className="size-4" />
              Move down
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon className="size-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </WaitPopover>
    </li>
  )
}

/**
 * How many an email went to, over a bar of that out of everyone in the
 * sequence: the total the open email's summary uses, so the two bars agree.
 * An email that has gone to nobody reads "0 sent" in grey over an empty bar.
 * Beside the subject the count ends where the bar ends, as in the picture;
 * under the subject, in a narrow list, both start where the subject starts.
 */
function EmailSent({ sent, failed, people }: { sent: number; failed: number; people: number }) {
  // People join at any time, so more can have been sent it than are counted in.
  const total = Math.max(people, sent + failed)
  return (
    // The count's line is as tall as the subject's, and the 6px under it
    // puts the bar half way down the line that says when the email goes.
    <span className="grid min-w-12 justify-items-start gap-1.5 justify-self-start @min-[15rem]:shrink-0 @min-[15rem]:justify-items-end">
      <span className={cn("text-[13px] leading-5 whitespace-nowrap tabular-nums", !sent && "text-muted-foreground")}>
        {formatCount(sent)} sent
      </span>
      <Meter
        value={sent}
        max={total}
        tone="muted"
        size="sm"
        label="Sent"
        valueText={`${formatCount(sent)} of ${formatCount(total)} people in the sequence`}
      />
    </span>
  )
}

/**
 * The wait's two fields: how many, and hours or days. Each change saves.
 * Switching the unit keeps the length (72 hours becomes 3 days), and a number
 * that isn't a wait, or is longer than the limit, is marked and said, not
 * quietly put back.
 */
function WaitFields({ wait, onChange }: { wait: SequenceWait; onChange: (wait: SequenceWait) => void }) {
  const id = React.useId()
  // Kept in step with the saved wait, so a change made elsewhere shows here.
  const [text, setText] = useSyncedDraft(String(wait.amount))
  const [invalid, setInvalid] = React.useState(false)
  const commit = () => {
    const amount = Number(text)
    if (!Number.isInteger(amount) || amount < 1) {
      setInvalid(true)
      showErrorToast(`Type a whole number of ${wait.unit}, 1 or more.`)
      return
    }
    if (amount > waitLimit(wait.unit)) {
      setInvalid(true)
      showErrorToast(`A wait can be up to ${WAIT_MAX_DAYS} days (${WAIT_MAX_DAYS * 24} hours).`)
      return
    }
    setInvalid(false)
    if (amount !== wait.amount) onChange({ ...wait, amount })
  }
  return (
    <div className="grid gap-1.5">
      <FieldLabel htmlFor={id} hint={`Counted from the email before it. Up to ${WAIT_MAX_DAYS} days.`}>
        Wait before it
      </FieldLabel>
      <div className="flex gap-2">
        <Input
          id={id}
          type="number"
          min={1}
          inputMode="numeric"
          className="w-24"
          value={text}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setText(event.target.value)
            setInvalid(false)
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
          }}
        />
        <Select value={wait.unit} onValueChange={(unit) => {
          // The box takes the converted saved number, so its mark goes too.
          setInvalid(false)
          onChange(inUnit(wait, unit as SequenceWait["unit"]))
        }}>
          <SelectTrigger className="flex-1" aria-label="Hours or days">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="hours">{plural(wait.amount, "hour")}</SelectItem>
            <SelectItem value="days">{plural(wait.amount, "day")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

/** The wait as a row of the email's ⋮. */
function WaitRow({ wait, onChange }: { wait: SequenceWait; onChange: (wait: SequenceWait) => void }) {
  return (
    <PickRow label="Wait" value={describeSequenceWait(wait)}>
      <WaitFields wait={wait} onChange={onChange} />
    </PickRow>
  )
}

/**
 * The wait opened from an email row's ⋮. It hangs from the ⋮ itself, so it
 * drops down from the button that was pressed, as the menu did.
 */
function WaitPopover({
  open,
  onOpenChange,
  wait,
  onChange,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  wait: SequenceWait
  onChange: (wait: SequenceWait) => void
  /** The row's ⋮ menu, which the box hangs from. */
  children: React.ReactNode
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        {/* 6px down, so the 28px ⋮ is centred on the subject's line. */}
        <span className="mt-1.5 inline-flex shrink-0">{children}</span>
      </PopoverAnchor>
      <PopoverContent align="end" collisionPadding={16} onInteractOutside={keepOpenForInnerBoxes} className="w-[min(18rem,calc(100vw-2rem))] p-3">
        <WaitFields wait={wait} onChange={onChange} />
      </PopoverContent>
    </Popover>
  )
}
