import * as React from "react"
import {
  BanIcon,
  BotIcon,
  CalendarRangeIcon,
  CircleDotIcon,
  ClockIcon,
  LayoutTemplateIcon,
  MailCheckIcon,
  MailIcon,
  PenLineIcon,
  SendIcon,
  SkipForwardIcon,
  SquareDashedIcon,
  Trash2Icon,
  Undo2Icon,
  UsersIcon,
} from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { BroadcastStatusPanel } from "@/components/broadcasts/broadcast-status-panel"
import { SaveTemplateView } from "@/components/broadcasts/save-template-view"
import { SendBroadcastDialog } from "@/components/broadcasts/send-broadcast-dialog"
import { SendTestView } from "@/components/broadcasts/send-test-view"
import { BROADCAST_STATUS_LABELS, broadcastProgress } from "@/components/crm/broadcast-records"
import { DOT } from "@/components/crm/crm-table"
import { EmailDetails, FromNameRow } from "@/components/crm/email-details"
import { EmailPage } from "@/components/crm/email-page"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { useOpenBroadcast } from "@/components/crm/use-open-broadcast"
import { NewsletterEditorContext } from "@/components/newsletters/newsletter-editor"
import { showInEmail, ToCheck } from "@/components/newsletters/to-check"
import { useDraftEditor } from "@/components/newsletters/use-draft-editor"
import { ActionQuestion } from "@/components/shared/action-question"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PropertyDate, PropertyFact } from "@/components/shared/property-rows"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { cancelBroadcastScheduleSend, deleteBroadcasts, getBroadcast, getBroadcastErrorMessage, loadBroadcastBlockDefaults, sendTestEmail, type BroadcastDetail } from "@/lib/api/email/broadcasts"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { loadNewsletterChanges, loadNewsletterDetails, skipNewsletter, type NewsletterDetails, type PlaceChange } from "@/lib/api/newsletters/newsletters"
import { addNewsletterTemplate, loadNewsletterEditor } from "@/lib/api/newsletters/templates"
import { loadSegmentChoices } from "@/lib/api/people/contact-segments"
import { newsletterBlockEntries } from "@/lib/newsletters/block-kinds"
import { placesIn } from "@/lib/newsletters/block-types"
import { emailBytes, footerProblem, unknownNames, withWhoIsWriting } from "@/lib/newsletters/check"
import { whoIsWriting } from "@/lib/newsletters/settings"
import { describeAudienceFilter } from "@/lib/broadcasts/blocks"
import { formatDateTime } from "@/lib/format/format-time"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

const NO_CHANGES: (PlaceChange & { stamp: string })[] = []

/** What every open newsletter and template reads once: the shell's own blocks as this site starts them, and what the site offers. */
export function useNewsletterEditorReads() {
  const defaults = useLoad(loadBroadcastBlockDefaults, getBroadcastErrorMessage, { remember: "newsletter-block-defaults" })
  const choices = useLoad(loadNewsletterEditor, getNewsletterErrorMessage, { remember: "newsletter-editor-choices" })
  const entries = React.useMemo(() => newsletterBlockEntries(choices.data?.open ?? []), [choices.data])
  // As the ⋮ has them now, so an answer just given there counts at once.
  const live = useSiteSettings().data?.newsletters
  const current = React.useMemo(
    () => choices.data && (live ? { ...choices.data, businessName: live.businessName, address: live.address, banned: live.banned, model: live.model } : choices.data),
    [choices.data, live]
  )
  return { blockDefaults: defaults.data ?? {}, choices: current, choicesError: choices.error, readChoices: choices.retry, entries }
}

const WRITTEN_BY: Record<NewsletterDetails["writtenBy"], string> = {
  admin: "You, with Write a draft",
  automation: "A flow in Automations",
  copy: "A copy",
}

/**
 * One newsletter on the right (task newsletters/01, Part 5): its Details, what to
 * check, then the email in the shell's own editor, saving itself as it is typed.
 * A sent one can't be changed and shows how the send went.
 */
export function DraftRecord({
  draftId,
  at,
  myAddress,
  openForm,
  onListChanged,
  onDeleted,
}: {
  draftId: string
  /** The block to go to, when a line of Needs you led here. */
  at?: string
  /** The signed-in address, which Send a test starts on. */
  myAddress: string
  openForm: RecordWork["openForm"]
  onListChanged: () => void
  onDeleted: () => Promise<void>
}) {
  const email = useLoad(() => getBroadcast(draftId), getNewsletterErrorMessage, { keys: [draftId] })
  const details = useLoad(() => loadNewsletterDetails(draftId), getNewsletterErrorMessage, { keys: [draftId] })
  if (!email.data || !details.data) {
    const error = email.error ?? details.error
    return (
      <EmptyRecord
        hideLabel="Hide the newsletter"
        title="Newsletter"
        icon={error ? <MailIcon aria-hidden /> : null}
        line={error ?? ""}
        loading={!error}
      />
    )
  }
  return (
    <OpenDraft initial={email.data} details={details.data} at={at} myAddress={myAddress} openForm={openForm} onListChanged={onListChanged} onDetailsChanged={details.retry} onDeleted={onDeleted} />
  )
}

function OpenDraft({
  initial,
  details,
  at,
  myAddress,
  openForm,
  onListChanged,
  onDetailsChanged,
  onDeleted,
}: {
  initial: BroadcastDetail
  details: NewsletterDetails
  at?: string
  myAddress: string
  openForm: RecordWork["openForm"]
  onListChanged: () => void
  /** What it cost, or whether it is skipped, is not what Details says any more. */
  onDetailsChanged: () => void
  onDeleted: () => Promise<void>
}) {
  const { broadcast, fields, change, saveNow, adopt, editable } = useOpenBroadcast(initial, onListChanged)
  useOpenForm(openForm, initial.id, saveNow)
  const navigate = useNavigate()
  const { blockDefaults, choices, choicesError, readChoices, entries } = useNewsletterEditorReads()
  const segments = useLoad(loadSegmentChoices, getBroadcastErrorMessage, { remember: "newsletter-segments" })
  const [run] = useAsyncAction(getNewsletterErrorMessage)
  const [reviewing, setReviewing] = React.useState(false)
  const [askChanged, setAskChanged] = React.useState(false)
  const draft = broadcast.status === "draft"
  const skipped = draft && details.skippedAt !== null

  const blocksRef = React.useRef(fields.blocks)
  React.useLayoutEffect(() => {
    blocksRef.current = fields.blocks
  })
  // Each change is kept with the place as it was then. A place filled again since has a new stamp, so its line goes.
  const read = useLoad(
    async () => {
      const stamps = new Map(placesIn(blocksRef.current).map(({ place }) => [place.key, place.stamp]))
      return (await loadNewsletterChanges(initial.id)).map((each) => ({ ...each, stamp: stamps.get(each.key) ?? "" }))
    },
    getNewsletterErrorMessage,
    { keys: [initial.id] }
  )
  const changes = React.useMemo(() => {
    const now = new Map(placesIn(fields.blocks).map(({ place }) => [place.key, place.stamp]))
    return editable ? (read.data ?? NO_CHANGES).filter((each) => now.get(each.key) === each.stamp) : NO_CHANGES
  }, [read.data, fields.blocks, editable])

  // New words go through Review and send, so one that has been through it takes none (Tyler: "Its always a draft and review").
  const locked = draft
    ? null
    : broadcast.status === "scheduled"
      ? 'This newsletter is scheduled. Click "Do not send it" first, and it is reviewed again before it goes out.'
      : "This newsletter is already going out."
  const { editor, changeBlocks, writeWithAi, writing } = useDraftEditor({ draftId: initial.id, blocks: fields.blocks, change, choices, changes, locked, saveNow, onSpent: onDetailsChanged })
  // What is on its way would land after the review, or undo what is changed meanwhile.
  const busy = writing || editor.busy.size > 0

  // The blocks draw themselves a moment after the panel opens.
  React.useEffect(() => {
    if (!at) return
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      if (showInEmail(at) || tries > 20) clearInterval(timer)
    }, 150)
    return () => clearInterval(timer)
  }, [at])

  // Needs you counts the names and the changes, so putting one right reads it again once it is saved.
  const saved = broadcast.blocks
  const left = React.useMemo(() => {
    const stamps = new Map(placesIn(saved).map(({ place }) => [place.key, place.stamp]))
    return unknownNames(saved).length + (read.data ?? NO_CHANGES).filter((each) => stamps.get(each.key) === each.stamp).length
  }, [saved, read.data])
  const leftWas = React.useRef<number | null>(null)
  const listChanged = React.useRef(onListChanged)
  React.useEffect(() => {
    listChanged.current = onListChanged
  })
  React.useEffect(() => {
    if (!read.data) return
    if (leftWas.current !== null && leftWas.current !== left) listChanged.current()
    leftWas.current = left
  }, [left, read.data])

  const who = choices && { businessName: choices.businessName, address: choices.address }
  const bytes = React.useMemo(
    () => emailBytes(fields.blocks, { preheader: fields.preheader, appName: choices?.siteName ?? "" }),
    [fields.blocks, fields.preheader, choices]
  )

  /** Opens Review and send, or says what has to be put right first (Parts 23 and 42). */
  const review = async () => {
    if (busy) return showErrorToast("Part of this draft is still being written. Try again in a moment.")
    if (!who) {
      if (choicesError) readChoices()
      return showErrorToast(choicesError ?? "Still reading who is writing. Try again in a moment.")
    }
    if (!whoIsWriting(who)) {
      return showErrorToast("Add who is writing and a mailing address first.", {
        label: "Open it",
        onClick: () => void navigate({ to: "/admin/newsletters", search: (now) => ({ ...now, setting: "who" }) }),
      })
    }
    const marked = unknownNames(fields.blocks)
    if (marked.length) return showErrorToast(`${marked[0].words} matches nothing on the site. Link it, remove it or click "It's fine" under To check first.`)
    const problem = footerProblem(fields.blocks)
    if (problem && !fields.blocks.some((block) => block.kind === "footer")) return showErrorToast(problem)
    // The lines were typed after this draft was written, so its Footer gets them now.
    if (problem) change((current) => ({ ...current, blocks: withWhoIsWriting(current.blocks, who) }))
    if (!(await saveNow())) return
    if (changes.length) setAskChanged(true)
    else setReviewing(true)
  }

  const actions: RecordAction[] = []
  // Send is the button that finishes the job, so nobody can hide it.
  if (draft) actions.push({ tick: "review", label: "Review and send", short: "Send", icon: SendIcon, primary: true, pinned: true, act: () => void review() })
  if (broadcast.status === "scheduled") {
    actions.push({
      tick: "review",
      label: "Do not send it",
      short: "Stop",
      icon: BanIcon,
      primary: true,
      act: () => void run(async () => adopt(await cancelBroadcastScheduleSend(broadcast.id))),
    })
  }
  if (editable) {
    actions.push({
      tick: "test",
      label: "Send a test",
      short: "Test",
      icon: MailCheckIcon,
      view: (dropdown) => <SendTestView {...dropdown} send={(toEmail) => sendTestEmail(broadcast.id, toEmail)} defaultAddress={myAddress} beforeSend={saveNow} />,
    })
  }
  actions.push({
    tick: "template",
    label: "Save as a template",
    short: "Template",
    icon: LayoutTemplateIcon,
    view: (dropdown) => (
      <SaveTemplateView
        {...dropdown}
        blocks={fields.blocks}
        tip="It keeps the blocks, their order and their settings. The places and the Intro's words are left out."
        keep={(name, blocks) => addNewsletterTemplate({ name, blocks })}
        onSaved={onListChanged}
      />
    ),
  })
  if (draft) {
    actions.push(
      {
        tick: "skip",
        label: skipped ? "Bring back" : "Skip this draft",
        short: skipped ? "Bring back" : "Skip",
        icon: skipped ? Undo2Icon : SkipForwardIcon,
        act: () =>
          void run(async () => {
            await skipNewsletter(broadcast.id, !skipped)
            onDetailsChanged()
            onListChanged()
          }),
      },
      {
        tick: "delete",
        label: "Delete",
        icon: Trash2Icon,
        destructive: true,
        view: (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={broadcast.subject ? `Delete ${quoteOneLine(broadcast.subject)}?` : "Delete this draft?"}
            description="The draft goes for good, with everything changed in it. The places in it stay on the site."
            confirmLabel="Delete"
            destructive
            describeError={getBroadcastErrorMessage}
            work={async () => {
              await deleteBroadcasts([broadcast.id])
              await onDeleted()
            }}
          />
        ),
      }
    )
  }

  const segmentNames = React.useMemo(() => Object.fromEntries((segments.data ?? []).map((one) => [one.id, one.name])), [segments.data])
  const started = !draft && broadcast.status !== "scheduled"

  return (
    <NewsletterEditorContext.Provider value={editor}>
      <RecordFrame
        hideLabel="Hide the newsletter"
        avatar={<MailIcon aria-hidden />}
        title={fields.subject}
        status={{ label: skipped ? "Skipped" : BROADCAST_STATUS_LABELS[broadcast.status], dot: skipped ? DOT.quiet : DOT.broadcast[broadcast.status] }}
        bare
        body={
          <EmailPage
            fields={fields}
            change={change}
            blockDefaults={blockDefaults}
            editable={editable && !writing}
            appBlocks={entries}
            details={
              <EmailDetails
                storageId="newsletters-details"
                rows={
                  <>
                    <PropertyFact icon={<CircleDotIcon />} label="Status" value={skipped ? "Skipped" : BROADCAST_STATUS_LABELS[broadcast.status]} tone={broadcast.status === "paused" ? "missing" : "plain"} />
                    {broadcast.status === "scheduled" && broadcast.scheduled_at ? (
                      <PropertyFact icon={<ClockIcon />} label="Goes out" value={<PropertyDate value={broadcast.scheduled_at} time />} />
                    ) : broadcast.status === "sending" || broadcast.status === "paused" ? (
                      <PropertyFact icon={<ClockIcon />} label="So far" value={broadcastProgress(broadcast)} />
                    ) : null}
                    <PropertyFact icon={<LayoutTemplateIcon />} label="Template" value={details.templateName || "Deleted"} tone={details.templateName ? "plain" : "empty"} />
                    <PropertyFact icon={<CalendarRangeIcon />} label="Covers" value={details.covers} />
                    <PropertyFact
                      icon={<PenLineIcon />}
                      label="Written"
                      value={<PropertyDate value={details.writtenAt} time />}
                      tip={`${WRITTEN_BY[details.writtenBy]}${details.testRun ? ", as a test run" : ""}.`}
                    />
                    <PropertyFact
                      icon={<SquareDashedIcon />}
                      label="Left out"
                      value={details.leftOut.join(", ") || "None"}
                      tone={details.leftOut.length ? "plain" : "empty"}
                      tip="Blocks of the template that had nothing to show when this was written."
                    />
                    <PropertyFact icon={<BotIcon />} label="The AI cost" value={dollars(details.costCents)} tip="Every rewrite and swap is added in." />
                    <PropertyFact
                      icon={<UsersIcon />}
                      label="Goes to"
                      value={describeAudienceFilter(broadcast.audienceFilter, segmentNames)}
                      tip="Who gets it is picked in Review and send, with how many people that is."
                    />
                    <FromNameRow value={fields.fromName} onCommit={editable ? (fromName) => change((current) => ({ ...current, fromName })) : undefined} />
                  </>
                }
              >
                {editable ? (
                  <ToCheck
                    blocks={fields.blocks}
                    changes={changes}
                    banned={choices?.banned ?? []}
                    who={who}
                    withoutAi={details.withoutAi}
                    bytes={bytes}
                    writing={writing}
                    busy={busy}
                    changeBlocks={changeBlocks}
                    onFillAgain={(blockId) => void editor.fillAgain(blockId)}
                    onWriteWithAi={() => void writeWithAi(fields)}
                  />
                ) : null}
              </EmailDetails>
            }
            above={
              started ? (
                <div className="overflow-hidden rounded-lg bg-muted/40 ring-1 ring-border">
                  <BroadcastStatusPanel broadcast={broadcast} segmentNames={segmentNames} onUpdated={adopt} />
                </div>
              ) : null
            }
          />
        }
        footer={<RecordFooter kind="newsletter" defaults={["review", "test"]} label="More for this newsletter" actions={actions} />}
      />
      <SendBroadcastDialog open={reviewing} onOpenChange={setReviewing} broadcast={broadcast} segments={segments.data ?? []} onUpdated={adopt} />
      <QuestionDropdown
        open={askChanged}
        onOpenChange={setAskChanged}
        title="Changed since this was written"
        description={
          <ul className="grid gap-1">
            {changes.map(({ key, what }) => (
              <li key={key}>
                {placesIn(fields.blocks).find(({ place }) => place.key === key)?.place.name} {what}
              </li>
            ))}
          </ul>
        }
        confirmLabel="Review and send"
        cancelLabel="Go back"
        onConfirm={() => {
          setAskChanged(false)
          // The question hands the keyboard back as it goes, and a box already open then would shut.
          setTimeout(() => setReviewing(true), 50)
        }}
      />
    </NewsletterEditorContext.Provider>
  )
}

/** "$0.09". A cost under half a cent is still a cost. */
export const dollars = (cents: number) => (cents > 0 && cents < 0.5 ? "Under $0.01" : `$${(cents / 100).toFixed(2)}`)

/** "Goes Dec 31, 9:00 AM" and the like, for the list's Progress. */
export function newsletterProgress(row: { status: string; scheduledAt: Date | null; totalSent: number; totalRecipients: number; totalFailed: number }) {
  if (row.status === "draft") return "Not sent yet"
  if (row.status === "scheduled" && row.scheduledAt) return `Goes ${formatDateTime(row.scheduledAt)}`
  return `${row.totalSent} of ${row.totalRecipients} sent${row.totalFailed ? `, ${row.totalFailed} did not go through` : ""}`
}
