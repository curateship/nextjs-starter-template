import * as React from "react"
import {
  CopyIcon,
  LayoutTemplateIcon,
  MailIcon,
  SendIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react"

import { BroadcastStatusPanel } from "@/components/broadcasts/broadcast-status-panel"
import { SendBroadcastDialog } from "@/components/broadcasts/send-broadcast-dialog"
import { SendTestPopover } from "@/components/broadcasts/send-test-popover"
import { SaveTemplateDialog } from "@/components/broadcasts/template-dialogs"
import { ActionRow, TextPickRow } from "@/components/crm/crm-record-menu"
import { EmailPage, useEmailDraft, type EmailEditableFields } from "@/components/crm/email-page"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { PickGroup, PickMenuRow, RowButton } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DisabledReason } from "@/components/ui/disabled-reason"
import {
  getBroadcast,
  getBroadcastErrorMessage,
  sendTemplateTestEmail,
  sendTestEmail,
  updateBroadcast,
  updateBroadcastTemplate,
  type BroadcastDetail,
  type BroadcastListItem,
  type BroadcastTemplateItem,
} from "@/lib/api/email/broadcasts"
import type { SegmentChoice } from "@/lib/api/people/contact-segments"
import { describeAudienceFilter, type BroadcastBlockDefaults } from "@/lib/broadcasts/blocks"
import { describeNextBatch } from "@/lib/broadcasts/drip"
import { formatDate, formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"

export const BROADCAST_STATUS_LABELS: Record<BroadcastListItem["status"], string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  sending: "Sending",
  paused: "Paused",
  sent: "Sent",
}

/** How far along a send is, in plain numbers rather than a percentage. */
export function broadcastProgress(item: BroadcastListItem) {
  if (item.status === "draft") return "Not sent yet"
  if (item.status === "scheduled" && item.scheduled_at) return `Goes ${formatDateTime(item.scheduled_at)}`
  const failed = item.totalFailed > 0 ? `, ${item.totalFailed} did not go through` : ""
  // A paced send sits at the same numbers for half an hour at a time, which
  // reads as stuck. Saying when the next batch goes makes it read as waiting.
  const next = item.status === "sending" ? describeNextBatch(item.next_batch_at) : null
  return `${item.totalSent} of ${item.totalRecipients} sent${failed}${next ? `, ${next}` : ""}`
}

const POLL_MS = 5000
const SLEEPING_POLL_MS = 30_000
const EDITABLE_STATUSES = new Set(["draft", "scheduled", "paused"])

function fieldsOf(detail: BroadcastDetail): EmailEditableFields {
  return {
    subject: detail.subject,
    preheader: detail.preheader,
    fromName: detail.fromName ?? "",
    blocks: detail.blocks,
  }
}

/**
 * One broadcast on the CRM's right panel, written there (Part C4; Tyler,
 * 7 Nov 2026: "The right panel stays as the panel to open email
 * conversations and broadcast email editor", then "not linked it outside").
 *
 * - **Title:** its subject as typed, the same words the list shows.
 * - **⋮, General:** the subject, the preview line and the From name, then
 *   Switch template, Send a test, Save as a template, Make a copy, and
 *   Delete in red.
 * - **⋮, Audience:** who it goes to. It is picked on the way out, in Review
 *   and send, so nobody sends to the wrong people by a stale setting.
 * - **⋮, Sending:** where the send has got to, one line per address.
 * - **Body:** the email (`EmailPage`).
 * - **Footer:** the state and the counts, and Review and send.
 */
export function BroadcastRecord({
  broadcastId,
  myAddress,
  segments,
  blockDefaults,
  templates,
  onListChanged,
  onCopy,
  onDelete,
}: {
  broadcastId: string
  /** The signed-in address, which "Send a test" starts on. */
  myAddress: string
  segments: SegmentChoice[]
  blockDefaults: BroadcastBlockDefaults
  /** The saved templates, for "Switch template". Read when the ⋮ opens. */
  templates: () => Promise<BroadcastTemplateItem[]>
  /** The list beside it is read again: a subject, a status or a count changed. */
  onListChanged: () => void
  onCopy: (broadcastId: string) => void
  onDelete: (item: BroadcastListItem) => void
}) {
  const [detail, setDetail] = React.useState<BroadcastDetail | null>(null)
  const [failed, setFailed] = React.useState(false)
  React.useEffect(() => {
    let cancelled = false
    getBroadcast(broadcastId)
      .then((read) => {
        if (!cancelled) setDetail(read)
      })
      .catch((error) => {
        if (cancelled) return
        setFailed(true)
        showErrorToast(getBroadcastErrorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [broadcastId])

  if (!detail) {
    return failed ? (
      <EmptyRecord title="Broadcast" icon={<MailIcon aria-hidden />} line="This broadcast could not be opened." hideLabel="Hide the broadcast" />
    ) : (
      <EmptyRecord title="Broadcast" icon={null} line="" loading hideLabel="Hide the broadcast" />
    )
  }
  return (
    <OpenBroadcast
      initial={detail}
      myAddress={myAddress}
      segments={segments}
      blockDefaults={blockDefaults}
      templates={templates}
      onListChanged={onListChanged}
      onCopy={onCopy}
      onDelete={onDelete}
    />
  )
}

function OpenBroadcast({
  initial,
  myAddress,
  segments,
  blockDefaults,
  templates,
  onListChanged,
  onCopy,
  onDelete,
}: {
  initial: BroadcastDetail
  myAddress: string
  segments: SegmentChoice[]
  blockDefaults: BroadcastBlockDefaults
  templates: () => Promise<BroadcastTemplateItem[]>
  onListChanged: () => void
  onCopy: (broadcastId: string) => void
  onDelete: (item: BroadcastListItem) => void
}) {
  const [broadcast, setBroadcast] = React.useState(initial)
  const [incoming, setIncoming] = React.useState(() => fieldsOf(initial))
  const [version, setVersion] = React.useState(0)
  const [sendOpen, setSendOpen] = React.useState(false)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [saveTemplateOpen, setSaveTemplateOpen] = React.useState(false)
  const [templateList, setTemplateList] = React.useState<BroadcastTemplateItem[] | null>(null)
  const segmentNames = React.useMemo(
    () => Object.fromEntries(segments.map((one) => [one.id, one.name])),
    [segments]
  )
  const editable = EDITABLE_STATUSES.has(broadcast.status)

  const listChangedRef = React.useRef(onListChanged)
  React.useEffect(() => {
    listChangedRef.current = onListChanged
  })

  // The subject is the list's name for it, so a new one reads the list again.
  const savedSubject = React.useRef(initial.subject)
  const save = React.useCallback(
    async (next: EmailEditableFields) => {
      const saved = await updateBroadcast({
        broadcastId: initial.id,
        subject: next.subject,
        preheader: next.preheader,
        fromName: next.fromName.trim() || null,
        blocks: next.blocks,
      })
      setBroadcast(saved)
      if (saved.subject !== savedSubject.current) {
        savedSubject.current = saved.subject
        listChangedRef.current()
      }
    },
    [initial.id]
  )
  const { fields, change, saveNow } = useEmailDraft({ incoming, version, onSave: save })

  // A template picked over an email that already has blocks waits here for
  // a yes, because it replaces every block.
  const [templateToUse, setTemplateToUse] = React.useState<BroadcastTemplateItem | null>(null)
  const applyTemplate = (template: BroadcastTemplateItem) => {
    change((current) => ({ ...current, blocks: template.blocks }))
  }

  /** Takes the server's copy as the truth, boxes and all. */
  const adopt = React.useCallback((next: BroadcastDetail) => {
    savedSubject.current = next.subject
    setBroadcast(next)
    setIncoming(fieldsOf(next))
    setVersion((current) => current + 1)
    listChangedRef.current()
  }, [])

  // A send in progress moves on its own, so its numbers are read again while
  // it runs: every 5 seconds, or every 30 while it sleeps between batches.
  const nextBatchAt = broadcast.next_batch_at
  React.useEffect(() => {
    if (broadcast.status !== "sending" && broadcast.status !== "scheduled") return
    const sleeping = nextBatchAt !== null && new Date(nextBatchAt).getTime() - Date.now() > 60_000
    const timer = setInterval(
      () => {
        getBroadcast(broadcast.id)
          .then((read) => {
            if (EDITABLE_STATUSES.has(read.status)) setBroadcast(read)
            else adopt(read)
          })
          .catch(() => undefined)
      },
      sleeping ? SLEEPING_POLL_MS : POLL_MS
    )
    return () => clearInterval(timer)
  }, [adopt, broadcast.id, broadcast.status, nextBatchAt])

  const openMenu = (open: boolean) => {
    setMenuOpen(open)
    if (open && templateList === null) {
      void templates()
        .then(setTemplateList)
        .catch(() => setTemplateList([]))
    }
  }

  const canSend = broadcast.status === "draft" || broadcast.status === "scheduled"

  return (
    <>
      <RecordFrame
        avatar={<MailIcon aria-hidden />}
        // Its subject as typed, and nothing in its place when empty (Tyler,
        // 13 Dec 2026: "there should not be any fallbacks when its empty.
        // there is no such thing as broadcast name. only subject").
        title={fields.subject}
        hideLabel="Hide the broadcast"
        bare
        actions={
          <TabbedMenu
            label="Broadcast menu"
            align="end"
            width="20.4rem"
            open={menuOpen}
            onOpenChange={openMenu}
            tabs={[
              {
                value: "general",
                label: "General",
                content: (
                  <div className="grid gap-4 p-3">
                    {editable ? (
                      <PickGroup title="Email">
                        <TextPickRow
                          label="Subject"
                          value={fields.subject}
                          placeholder="What this email is about"
                          onCommit={(subject) => change((current) => ({ ...current, subject }))}
                        />
                        <TextPickRow
                          label="Preview line"
                          value={fields.preheader}
                          placeholder="The grey line the inbox shows next to it"
                          onCommit={(preheader) => change((current) => ({ ...current, preheader }))}
                        />
                        <TextPickRow
                          label="From name"
                          value={fields.fromName}
                          placeholder="Blank uses the site's"
                          onCommit={(fromName) => change((current) => ({ ...current, fromName }))}
                        />
                      </PickGroup>
                    ) : (
                      // Gone out, so what went is shown as it went. Nothing opens.
                      <PickGroup title="Email">
                        <ReadOnlyRow label="Subject" value={fields.subject} />
                        <ReadOnlyRow label="Preview line" value={fields.preheader} />
                        <ReadOnlyRow label="From name" value={fields.fromName} />
                      </PickGroup>
                    )}
                    {editable ? (
                      <PickGroup title="Template">
                        <DisabledReason
                          className="flex w-full rounded-none"
                          disabled={!templateList?.length}
                          reason={
                            templateList === null
                              ? "Reading your templates."
                              : "No templates yet. Save a broadcast as a template first."
                          }
                        >
                          <PickMenuRow
                            label="Switch template"
                            value={templateList === null ? "Reading…" : "Pick one"}
                            empty
                            options={(templateList ?? []).map((template) => ({
                              value: template.id,
                              label: <span className="max-w-64 truncate">{template.name}</span>,
                            }))}
                            selected=""
                            disabled={!templateList?.length}
                            onPick={(templateId) => {
                              const template = templateList?.find((entry) => entry.id === templateId)
                              if (!template) return
                              // An empty email takes it at once; a written one asks first.
                              if (fields.blocks.length) setTemplateToUse(template)
                              else applyTemplate(template)
                            }}
                          />
                        </DisabledReason>
                      </PickGroup>
                    ) : null}
                    <div className="grid">
                      <SendTestPopover
                        send={(toEmail) => sendTestEmail(broadcast.id, toEmail)}
                        defaultAddress={myAddress}
                        beforeSend={saveNow}
                      />
                      <ActionRow
                        icon={<LayoutTemplateIcon className="size-4" />}
                        onClick={() => {
                          setMenuOpen(false)
                          setSaveTemplateOpen(true)
                        }}
                      >
                        Save as a template
                      </ActionRow>
                      <ActionRow
                        icon={<CopyIcon className="size-4" />}
                        onClick={() => {
                          setMenuOpen(false)
                          onCopy(broadcast.id)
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
                          onDelete(broadcast)
                        }}
                      >
                        Delete
                      </ActionRow>
                    </div>
                  </div>
                ),
              },
              {
                value: "audience",
                label: "Audience",
                content: (
                  <div className="grid gap-3 p-4 text-sm">
                    <p className="text-[15px]">{describeAudienceFilter(broadcast.audienceFilter, segmentNames)}</p>
                    <p className="text-muted-foreground">
                      Who gets it is picked on the way out, in Review and send, with how many people that is.
                    </p>
                  </div>
                ),
              },
            ]}
          />
        }
        body={
          <EmailPage
            fields={fields}
            change={change}
            blockDefaults={blockDefaults}
            editable={editable}
            onOpenSettings={() => openMenu(true)}
            // Once it has started going out, where it has got to sits above
            // the email and scrolls with it (Tyler, 10 Dec 2026: "Take the
            // sending tab out and just put that whole Ui and replace the
            // sending summary in the right panel").
            above={
              broadcast.status === "sending" ||
              broadcast.status === "paused" ||
              broadcast.status === "sent" ? (
                <div className="overflow-hidden rounded-lg bg-muted/40 ring-1 ring-border">
                  <BroadcastStatusPanel broadcast={broadcast} segmentNames={segmentNames} onUpdated={adopt} />
                </div>
              ) : undefined
            }
          />
        }
        footer={
          <>
            <FooterState>
              <SendIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <Badge variant={broadcast.status === "paused" ? "destructive" : "secondary"}>
                {BROADCAST_STATUS_LABELS[broadcast.status]}
              </Badge>
              <span className="truncate text-muted-foreground">{broadcastProgress(broadcast)}</span>
            </FooterState>
            {canSend ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  // Saves what is typed first, so what goes out is what is on screen.
                  void saveNow().then((saved) => {
                    if (saved) setSendOpen(true)
                  })
                }}
              >
                <SendIcon className="size-4" />
                Review and send
              </Button>
            ) : null}
          </>
        }
      />
      <SendBroadcastDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        broadcast={broadcast}
        segments={segments}
        onUpdated={adopt}
      />
      <ConfirmDialog
        open={templateToUse !== null}
        onOpenChange={(open) => {
          if (!open) setTemplateToUse(null)
        }}
        title="Replace this email?"
        description={`Every block in this email is replaced with "${templateToUse?.name ?? ""}". The subject and preview line stay.`}
        confirmLabel="Replace it"
        destructive
        onConfirm={() => {
          if (templateToUse) applyTemplate(templateToUse)
          setTemplateToUse(null)
        }}
      />
      <SaveTemplateDialog
        open={saveTemplateOpen}
        onOpenChange={setSaveTemplateOpen}
        blocks={fields.blocks}
        onSaved={() => setTemplateList(null)}
      />
    </>
  )
}

/** A field of a broadcast that has gone out: shown, not changed. */
function ReadOnlyRow({ label, value }: { label: string; value: string }) {
  return <RowButton label={label} value={value.trim() || "None"} empty={!value.trim()} disabled open={false} />
}

/**
 * One saved template on the right, edited where it is (Tyler, 13 Dec 2026:
 * "Im not able to edit the template"). Its blocks save themselves 700ms after
 * the last change, as a broadcast's do; broadcasts already started from it
 * keep their own copy. A template has no subject, so the subject card is drawn
 * and can't be typed in.
 *
 * - **⋮:** Name, Send a test, Make default, and Delete in red. One list, no
 *   tab bar (Tyler, 13 Dec 2026, picked "No lone tab in template ⋮").
 * - **Footer:** the block count and New broadcast from it, which opens New
 *   broadcast with this template picked, to type the subject.
 */
export function TemplateRecord({
  template,
  blockDefaults,
  myAddress,
  onChanged,
  onMakeDefault,
  onDelete,
  onUse,
}: {
  template: BroadcastTemplateItem
  blockDefaults: BroadcastBlockDefaults
  /** The signed-in address, which "Send a test" starts on. */
  myAddress: string
  /** A rename or a new block count landed: the list beside it is read again. */
  onChanged: () => void
  onMakeDefault: (isDefault: boolean) => void
  onDelete: () => void
  /** Opens New broadcast with this template picked. */
  onUse: () => void
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  // The name as last saved here, so a rename shows before the list is read again.
  const [name, setName] = React.useState(template.name)
  const changedRef = React.useRef(onChanged)
  React.useEffect(() => {
    changedRef.current = onChanged
  })

  // Read once: the list's later copies of this template must not reset what is
  // being typed, so only this panel's own saves move it on.
  const [incoming] = React.useState<EmailEditableFields>(() => ({
    subject: "",
    preheader: "",
    fromName: "",
    blocks: template.blocks,
  }))
  const templateId = template.id
  // The list shows how many blocks it has, so a save that changes the count
  // reads the list again. Typing inside a block doesn't: the whole CRM page
  // would be read on every pause.
  const savedCount = React.useRef(template.blocks.length)
  const save = React.useCallback(
    async (next: EmailEditableFields) => {
      await updateBroadcastTemplate({ templateId, blocks: next.blocks })
      if (next.blocks.length !== savedCount.current) {
        savedCount.current = next.blocks.length
        changedRef.current()
      }
    },
    [templateId]
  )
  const { fields, change, saveNow } = useEmailDraft({ incoming, version: 0, onSave: save })

  const rename = async (next: string) => {
    if (!next.trim()) {
      showErrorToast("Give the template a name.")
      return
    }
    try {
      const saved = await updateBroadcastTemplate({ templateId, name: next })
      setName(saved.name)
      changedRef.current()
    } catch (error) {
      showErrorToast(getBroadcastErrorMessage(error))
    }
  }

  return (
    <RecordFrame
      avatar={<LayoutTemplateIcon aria-hidden />}
      title={name}
      line={template.isDefault ? "Every new broadcast starts from this one" : `Changed ${formatDate(template.updated_at)}`}
      hideLabel="Hide the template"
      bare
      actions={
        <TabbedMenu
          label="Template menu"
          align="end"
          width="20.4rem"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          hideLoneTab
          tabs={[
            {
              value: "general",
              label: "General",
              content: (
                <div className="grid gap-4 p-3">
                  <PickGroup title="Template">
                    <TextPickRow label="Name" value={name} onCommit={(next) => void rename(next)} />
                  </PickGroup>
                  <div className="grid">
                    <SendTestPopover
                      send={(toEmail) => sendTemplateTestEmail(templateId, toEmail)}
                      defaultAddress={myAddress}
                      beforeSend={saveNow}
                    />
                    <ActionRow
                      icon={<StarIcon className="size-4" />}
                      onClick={() => {
                        setMenuOpen(false)
                        onMakeDefault(!template.isDefault)
                      }}
                    >
                      {template.isDefault ? "Stop being the default" : "Make default"}
                    </ActionRow>
                    <div aria-hidden className="-mx-3 my-1.5 border-t" />
                    <ActionRow
                      destructive
                      icon={<Trash2Icon className="size-4" />}
                      onClick={() => {
                        setMenuOpen(false)
                        onDelete()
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
        <EmailPage
          fields={fields}
          change={change}
          blockDefaults={blockDefaults}
          editable
          subjectReadOnly
        />
      }
      footer={
        <>
          <FooterState>
            <span className="truncate text-muted-foreground">
              {fields.blocks.length} {plural(fields.blocks.length, "block")}
            </span>
          </FooterState>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              // Saved first, so the broadcast starts from what is on screen.
              void saveNow().then((saved) => {
                if (saved) onUse()
              })
            }}
          >
            <MailIcon className="size-4" />
            New broadcast from it
          </Button>
        </>
      }
    />
  )
}
