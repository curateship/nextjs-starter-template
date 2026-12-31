import * as React from "react"
import {
  CircleDotIcon,
  ClockIcon,
  CopyIcon,
  HistoryIcon,
  LayoutTemplateIcon,
  MailCheckIcon,
  MailIcon,
  SendIcon,
  StarIcon,
  Trash2Icon,
  TypeIcon,
  UsersIcon,
} from "lucide-react"

import { BroadcastStatusPanel } from "@/components/broadcasts/broadcast-status-panel"
import { SaveTemplateView } from "@/components/broadcasts/save-template-view"
import { SendBroadcastDialog } from "@/components/broadcasts/send-broadcast-dialog"
import { SendTestView } from "@/components/broadcasts/send-test-view"
import { deleteBroadcastsQuestion, deleteTemplatesQuestion } from "@/components/crm/delete-questions"
import { EmailDetails, FromNameRow } from "@/components/crm/email-details"
import { EmailPage, useEmailDraft, type EmailEditableFields } from "@/components/crm/email-page"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { ActionQuestion } from "@/components/shared/action-question"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PropertyDate, PropertyFact, PropertyMenuRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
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
import { formatDateTime } from "@/lib/format/format-time"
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
 * - **Body:** Details, then the email (`EmailPage`). Details has the From
 *   name, who it goes to and the template. Who it goes to is picked on the
 *   way out, in Review and send, so nobody sends to the wrong people by a
 *   stale setting.
 * - **On top:** the state and the counts. **Footer:** Review and send, and
 *   the ⋮ with Send a test, Save as a template, Make a copy and Delete.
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
  /** The saved templates, for Details → Template. Read when it opens. */
  templates: () => Promise<BroadcastTemplateItem[]>
  /** The list beside it is read again: a subject, a status or a count changed. */
  onListChanged: () => void
  onCopy: (broadcastId: string) => void
  /** Deletes it, once its question has been answered. */
  onDelete: (item: BroadcastListItem) => Promise<void>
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
      <EmptyRecord hideLabel="Hide the broadcast" title="Broadcast" icon={<MailIcon aria-hidden />} line="This broadcast could not be opened." />
    ) : (
      <EmptyRecord hideLabel="Hide the broadcast" title="Broadcast" icon={null} line="" loading />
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
  /** Deletes it, once its question has been answered. */
  onDelete: (item: BroadcastListItem) => Promise<void>
}) {
  const [broadcast, setBroadcast] = React.useState(initial)
  const [incoming, setIncoming] = React.useState(() => fieldsOf(initial))
  const [version, setVersion] = React.useState(0)
  const [sendOpen, setSendOpen] = React.useState(false)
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

  const readTemplates = () => {
    if (templateList !== null) return
    void templates()
      .then(setTemplateList)
      .catch(() => setTemplateList([]))
  }

  const actions: RecordAction[] = [
    {
      tick: "test",
      label: "Send a test",
      short: "Test",
      icon: MailCheckIcon,
      view: (dropdown) => (
        <SendTestView
          {...dropdown}
          send={(toEmail) => sendTestEmail(broadcast.id, toEmail)}
          defaultAddress={myAddress}
          beforeSend={saveNow}
        />
      ),
    },
    {
      tick: "template",
      label: "Save as a template",
      short: "Template",
      icon: LayoutTemplateIcon,
      view: (dropdown) => <SaveTemplateView {...dropdown} blocks={fields.blocks} onSaved={() => setTemplateList(null)} />,
    },
    {
      tick: "copy",
      label: "Make a copy",
      short: "Copy",
      icon: CopyIcon,
      // The copy is read from the server, so what is typed goes there first.
      act: () => void saveNow().then((saved) => saved && onCopy(broadcast.id)),
    },
    {
      tick: "delete",
      label: "Delete",
      icon: Trash2Icon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          {...deleteBroadcastsQuestion([broadcast])}
          describeError={getBroadcastErrorMessage}
          work={() => onDelete(broadcast)}
        />
      ),
    },
  ]
  if (broadcast.status === "draft" || broadcast.status === "scheduled") {
    actions.unshift({
      tick: "send",
      label: "Review and send",
      short: "Send",
      icon: SendIcon,
      primary: true,
      // Saves what is typed first, so what goes out is what is on screen.
      act: () => void saveNow().then((saved) => saved && setSendOpen(true)),
    })
  }

  return (
    <>
      <RecordFrame
        hideLabel="Hide the broadcast"
        avatar={<MailIcon aria-hidden />}
        // Its subject as typed, and nothing in its place when empty (Tyler,
        // 13 Dec 2026: "there should not be any fallbacks when its empty.
        // there is no such thing as broadcast name. only subject").
        title={fields.subject}
        bare
        body={
          <EmailPage
            fields={fields}
            change={change}
            blockDefaults={blockDefaults}
            editable={editable}
            details={
              <EmailDetails
                storageId="crm-broadcast-details"
                rows={
                  <>
                    <PropertyFact
                      icon={<CircleDotIcon />}
                      label="Status"
                      value={BROADCAST_STATUS_LABELS[broadcast.status]}
                      tone={broadcast.status === "paused" ? "missing" : "plain"}
                    />
                    {/* A draft has none, and a sent one has its numbers right under this. */}
                    {broadcast.status === "scheduled" && broadcast.scheduled_at ? (
                      <PropertyFact
                        icon={<ClockIcon />}
                        label="Goes out"
                        value={<PropertyDate value={broadcast.scheduled_at} time />}
                      />
                    ) : broadcast.status === "sending" || broadcast.status === "paused" ? (
                      <PropertyFact icon={<ClockIcon />} label="So far" value={broadcastProgress(broadcast)} />
                    ) : null}
                    <FromNameRow
                      value={fields.fromName}
                      onCommit={editable ? (fromName) => change((current) => ({ ...current, fromName })) : undefined}
                    />
                    <PropertyFact
                      icon={<UsersIcon />}
                      label="Goes to"
                      value={describeAudienceFilter(broadcast.audienceFilter, segmentNames)}
                      tip="Who gets it is picked on the way out, in Review and send, with how many people that is."
                    />
                    {editable ? (
                      <PropertyMenuRow
                        icon={<LayoutTemplateIcon />}
                        label="Template"
                        value="Switch"
                        tone="empty"
                        tip="Its blocks take the place of this email's. The subject and preview line stay."
                        onOpen={readTemplates}
                        empty={
                          templateList === null
                            ? "Reading your templates."
                            : "No templates yet. Save a broadcast as a template first."
                        }
                        options={(templateList ?? []).map((template) => ({
                          value: template.id,
                          label: <span className="max-w-64 truncate">{template.name}</span>,
                        }))}
                        selected=""
                        onPick={(templateId) => {
                          const template = templateList?.find((entry) => entry.id === templateId)
                          if (!template) return
                          // An empty email takes it at once; a written one asks first.
                          if (fields.blocks.length) setTemplateToUse(template)
                          else applyTemplate(template)
                        }}
                      />
                    ) : null}
                  </>
                }
              />
            }
            // Once it has started going out, where it has got to sits above
            // the email and scrolls with it (Tyler, 10 Dec 2026: "Take the
            // sending tab out and just put that whole Ui and replace the
            // sending summary in the right panel").
            above={
              broadcast.status === "sending" || broadcast.status === "paused" || broadcast.status === "sent" ? (
                <div className="overflow-hidden rounded-lg bg-muted/40 ring-1 ring-border">
                  <BroadcastStatusPanel broadcast={broadcast} segmentNames={segmentNames} onUpdated={adopt} />
                </div>
              ) : null
            }
          />
        }
        footer={<RecordFooter kind="broadcast" defaults={["send"]} label="More for this broadcast" actions={actions} />}
      />
      <SendBroadcastDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        broadcast={broadcast}
        segments={segments}
        onUpdated={adopt}
      />
      <QuestionDropdown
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
    </>
  )
}

/**
 * One saved template on the right, edited where it is (Tyler, 13 Dec 2026:
 * "Im not able to edit the template"). Its blocks save themselves 700ms after
 * the last change, as a broadcast's do; broadcasts already started from it
 * keep their own copy. A template has no subject, so the subject card is drawn
 * and can't be typed in.
 *
 * - **Body:** Details, its name and when it changed, then the email.
 * - **On top:** the block count. **Footer:** New broadcast from it, which
 *   opens New broadcast with this template picked, to type the subject, and
 *   the ⋮ with Send a test, Make default and Delete.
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
  /** Deletes it, once its question has been answered. */
  onDelete: () => Promise<void>
  /** Opens New broadcast with this template picked. */
  onUse: () => void
}) {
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

  const rename = (next: string) => {
    if (!next) {
      showErrorToast("Give the template a name.")
      return false
    }
    void updateBroadcastTemplate({ templateId, name: next })
      .then((saved) => {
        setName(saved.name)
        changedRef.current()
      })
      .catch((error) => showErrorToast(getBroadcastErrorMessage(error)))
  }

  return (
    <RecordFrame
      hideLabel="Hide the template"
      avatar={<LayoutTemplateIcon aria-hidden />}
      title={name}
      line={template.isDefault ? "Every new broadcast starts from this one" : null}
      bare
      body={
        <EmailPage
          fields={fields}
          change={change}
          blockDefaults={blockDefaults}
          editable
          subjectReadOnly
          details={
            <EmailDetails
              storageId="crm-template-details"
              rows={
                <>
                  <PropertyTextRow icon={<TypeIcon />} label="Name" value={name} onCommit={rename} />
                  <PropertyFact
                    icon={<HistoryIcon />}
                    label="Changed"
                    value={<PropertyDate value={template.updated_at} />}
                  />
                </>
              }
            />
          }
        />
      }
      footer={
        <RecordFooter
          kind="template"
          defaults={["use"]}
          label="More for this template"
          actions={[
            {
              tick: "use",
              label: "New broadcast from it",
              short: "Use it",
              icon: MailIcon,
              primary: true,
              // Saved first, so the broadcast starts from what is on screen.
              act: () => void saveNow().then((saved) => saved && onUse()),
            },
            {
              tick: "test",
              label: "Send a test",
              short: "Test",
              icon: MailCheckIcon,
              view: (dropdown) => (
                <SendTestView
                  {...dropdown}
                  send={(toEmail) => sendTemplateTestEmail(templateId, toEmail)}
                  defaultAddress={myAddress}
                  beforeSend={saveNow}
                />
              ),
            },
            {
              tick: "default",
              label: template.isDefault ? "Stop being the default" : "Make default",
              short: template.isDefault ? "Not default" : "Default",
              icon: StarIcon,
              act: () => onMakeDefault(!template.isDefault),
            },
            {
              tick: "delete",
              label: "Delete",
              icon: Trash2Icon,
              destructive: true,
              view: (dropdown) => (
                <ActionQuestion
                  {...dropdown}
                  {...deleteTemplatesQuestion([{ name, isDefault: template.isDefault }])}
                  describeError={getBroadcastErrorMessage}
                  work={onDelete}
                />
              ),
            },
          ]}
        />
      }
    />
  )
}
