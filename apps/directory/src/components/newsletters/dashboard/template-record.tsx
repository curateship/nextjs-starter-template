import * as React from "react"
import { CopyIcon, HistoryIcon, LayoutTemplateIcon, MailCheckIcon, PenLineIcon, StarIcon, Trash2Icon, TypeIcon } from "lucide-react"

import { SendTestView } from "@/components/broadcasts/send-test-view"
import { EmailDetails } from "@/components/crm/email-details"
import { EmailPage, useEmailDraft, type EmailEditableFields } from "@/components/crm/email-page"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { useNewsletterEditorReads } from "@/components/newsletters/dashboard/draft-record"
import { WriteDraftView } from "@/components/newsletters/dashboard/write-draft"
import { NewsletterEditorContext, type TemplateEditor } from "@/components/newsletters/newsletter-editor"
import { ActionQuestion } from "@/components/shared/action-question"
import { PropertyDate, PropertyFact } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordFooter } from "@/components/shared/record-footer"
import { getBroadcastErrorMessage, setDefaultBroadcastTemplate, updateBroadcastTemplate } from "@/lib/api/email/broadcasts"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { tryNewsletterPrompt } from "@/lib/api/newsletters/open-draft"
import { addNewsletterTemplate, loadNewsletterTemplate, loadTemplateView, sendNewsletterTemplateTest, type NewsletterTemplate } from "@/lib/api/newsletters/templates"
import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { newsletterBlocksOf } from "@/lib/newsletters/block-types"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The template a draft written today would start from can't go: nothing else would take its place. */
export const MAIN_STAYS = "This is the main template. Make another one main first."

/** What a deleted template asks, the same from a row and from its record. */
export const deleteTemplateQuestion = (names: string[]) => ({
  title: names.length === 1 ? `Delete ${quoteOneLine(names[0])}?` : `Delete ${names.length} templates?`,
  description: "Drafts and newsletters written from it stay as they are.",
  confirmLabel: "Delete",
})

type Props = {
  templateId: string
  myAddress: string
  onChanged: () => Promise<unknown>
  onCopied: (id: string) => Promise<unknown>
  onDelete: () => Promise<void>
  onDraftStarted: (job: NewsletterJobRow) => void
}

/**
 * One template on the right (task newsletters/01, Part 11), in the editor a draft
 * uses. Its blocks show what a draft written today would hold (Part 24), which is
 * read again a moment after a block is moved or set differently, and never kept.
 */
export function TemplateRecord(props: Props) {
  const read = useLoad(() => loadNewsletterTemplate(props.templateId), getNewsletterErrorMessage, { keys: [props.templateId] })
  if (!read.data) {
    return (
      <EmptyRecord
        hideLabel="Hide the template"
        title="Template"
        icon={read.error ? <LayoutTemplateIcon aria-hidden /> : null}
        line={read.error ?? ""}
        loading={!read.error}
      />
    )
  }
  return <OpenTemplate {...props} template={read.data} onReadAgain={read.retry} />
}

/** What the filling depends on. Words, colours and prompts don't change which places a block shows. */
const fillingKey = (blocks: BroadcastBlock[]) =>
  JSON.stringify(newsletterBlocksOf(blocks).map(({ id, kind, content }) => [id, kind, content.count, content.from, content.narrow, content.show]))

/** The value once it has stayed the same for a moment. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = React.useState(value)
  React.useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

function OpenTemplate({ template, templateId, myAddress, onChanged, onCopied, onDelete, onDraftStarted, onReadAgain }: Props & { template: NewsletterTemplate; onReadAgain: () => void }) {
  const [name, setName] = React.useState(template.name)
  const { blockDefaults, choices, entries } = useNewsletterEditorReads()
  const [run] = useAsyncAction(getNewsletterErrorMessage)
  const changed = React.useRef(onChanged)
  React.useEffect(() => {
    changed.current = onChanged
  })

  const [incoming] = React.useState<EmailEditableFields>(() => ({ subject: "", preheader: "", fromName: "", blocks: template.blocks }))
  // The list shows how many blocks it has, so only a save that changes the count reads the list again.
  const savedCount = React.useRef(template.blocks.length)
  const save = React.useCallback(
    async (next: EmailEditableFields) => {
      await updateBroadcastTemplate({ templateId, blocks: next.blocks })
      if (next.blocks.length !== savedCount.current) {
        savedCount.current = next.blocks.length
        void changed.current()
      }
    },
    [templateId]
  )
  const { fields, change, saveNow } = useEmailDraft({ incoming, version: 0, onSave: save })

  const filling = useSettled(fillingKey(fields.blocks), 800)
  const blocks = React.useRef(fields.blocks)
  React.useLayoutEffect(() => {
    blocks.current = fields.blocks
  })
  const view = useLoad(() => loadTemplateView(blocks.current), getNewsletterErrorMessage, { keys: [filling] })
  React.useEffect(() => {
    if (view.error) showErrorToast(view.error)
  }, [view.error])

  const editor: TemplateEditor = React.useMemo(
    () => ({
      kind: "template",
      choices,
      view: view.data,
      viewError: view.error,
      readView: view.retry,
      tryPrompt: (blockId) => tryNewsletterPrompt({ blocks: blocks.current, blockId }),
    }),
    [choices, view.data, view.error, view.retry]
  )

  const rename = (next: string) => {
    if (!next) {
      showErrorToast("Give the template a name.")
      return false
    }
    void run(async () => {
      const saved = await updateBroadcastTemplate({ templateId, name: next })
      setName(saved.name)
      await onChanged()
    })
  }

  return (
    <NewsletterEditorContext.Provider value={editor}>
      <RecordFrame
        hideLabel="Hide the template"
        avatar={<LayoutTemplateIcon aria-hidden />}
        title={name}
        bare
        body={
          <EmailPage
            fields={fields}
            change={change}
            blockDefaults={blockDefaults}
            editable
            subjectReadOnly
            appBlocks={entries}
            details={
              <EmailDetails
                storageId="newsletters-template-details"
                rows={
                  <>
                    <PropertyTextRow icon={<TypeIcon />} label="Name" value={name} onCommit={rename} />
                    <PropertyFact
                      icon={<StarIcon />}
                      label="Main"
                      value={template.isMain ? "Yes" : "No"}
                      tone={template.isMain ? "plain" : "empty"}
                      tip="Write a draft and the Friday flow use the main template, unless another one is picked."
                    />
                    <PropertyFact icon={<HistoryIcon />} label="Changed" value={<PropertyDate value={template.updatedAt} />} />
                  </>
                }
              />
            }
          />
        }
        footer={
          <RecordFooter
            kind="newsletter-template"
            defaults={["use"]}
            label="More for this template"
            actions={[
              {
                tick: "use",
                label: "Write a draft from it",
                short: "Write",
                icon: PenLineIcon,
                primary: true,
                // Saved first, so the draft is written from what is on screen.
                before: saveNow,
                view: (dropdown) => <WriteDraftView {...dropdown} templateId={templateId} onStarted={onDraftStarted} />,
              },
              {
                tick: "test",
                label: "Send a test",
                short: "Test",
                icon: MailCheckIcon,
                view: (dropdown) => (
                  <SendTestView
                    {...dropdown}
                    send={async (toEmail) => {
                      await sendNewsletterTemplateTest({ name, blocks: blocks.current, toEmail })
                      return { ok: true }
                    }}
                    defaultAddress={myAddress}
                    beforeSend={saveNow}
                  />
                ),
              },
              ...(template.isMain
                ? []
                : [
                    {
                      tick: "main",
                      label: "Make main",
                      icon: StarIcon,
                      act: () =>
                        void run(async () => {
                          await setDefaultBroadcastTemplate(templateId, true)
                          onReadAgain()
                          await onChanged()
                        }),
                    },
                  ]),
              {
                tick: "copy",
                label: "Make a copy",
                short: "Copy",
                icon: CopyIcon,
                act: () => void run(async () => onCopied((await addNewsletterTemplate({ name: `${name} copy`, blocks: blocks.current, numbered: true })).id)),
              },
              {
                tick: "delete",
                label: "Delete",
                icon: Trash2Icon,
                destructive: true,
                refusal: template.isMain ? MAIN_STAYS : null,
                view: (dropdown) => (
                  <ActionQuestion {...dropdown} {...deleteTemplateQuestion([name])} destructive describeError={getBroadcastErrorMessage} work={onDelete} />
                ),
              },
            ]}
          />
        }
      />
    </NewsletterEditorContext.Provider>
  )
}
