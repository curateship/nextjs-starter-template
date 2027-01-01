import * as React from "react"
import { CalendarIcon, LayoutTemplateIcon, TextIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PostEditorWords, usePostEditor, wordsText } from "@/components/posts/post-document-editor"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { savePostTemplate } from "@/lib/api/posts/setup"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { MAX_TEMPLATE_NAME } from "@/lib/posts/post-limits"
import { type PostTemplate, templateBody } from "@/lib/posts/post-templates"

/** A template holds headings and words. What belongs to one post stays in the post. */
const NOT_IN_A_TEMPLATE = ["picture", "gallery", "video", "card", "person"]
const NO_CARDS = new Map()

/**
 * One template on the right of the Posts dashboard (task posts/01, Part 11): its
 * name and its headings, with any words under them, saved by itself. A post
 * already started from it never changes.
 */
export function TemplateRecord({
  template,
  work,
  actionsOf,
  onSaved,
}: {
  /** Key this by the template's id. */
  template: PostTemplate
  work: RecordWork
  /** What can be done to any template, the same from its row. */
  actionsOf: (template: Pick<PostTemplate, "id" | "name">) => RecordAction[]
  onSaved: () => Promise<unknown>
}) {
  const [name, setName] = React.useState(template.name)
  const [body, setBody] = React.useState(template.body)
  const [nameOpen, setNameOpen] = React.useState(false)
  const ready = name.trim().length > 0
  const auto = useFormAutoSave({
    value: { name, body },
    ready,
    describeError: getPostErrorMessage,
    save: async (next) => {
      await savePostTemplate({ id: template.id, name: next.name.trim(), body: templateBody(next.body) })
      void onSaved()
    },
  })
  useOpenForm(work.openForm, template.id, auto.flush)
  const handle = usePostEditor({ value: template.body, onChange: setBody, leaveOut: NOT_IN_A_TEMPLATE })
  const shownName = name.trim() || "Untitled template"

  return (
    <RecordFrame
      avatar={<LayoutTemplateIcon aria-hidden />}
      title={shownName}
      line="New post can start from it"
      onRename={async (next) => setName(next.slice(0, MAX_TEMPLATE_NAME))}
      hideLabel="Hide the template"
      body={
        <>
          <RecordDetails storageId="template-details">
            <PropertyRows>
              <PropertyTextRow
                icon={<LayoutTemplateIcon />}
                label="Name"
                value={name}
                tip="New post lists it under this name."
                shown={ready ? undefined : "Missing"}
                tone={ready ? "plain" : "wrong"}
                maxLength={MAX_TEMPLATE_NAME}
                counted
                open={nameOpen}
                onOpenChange={setNameOpen}
                onType={setName}
              />
              <PropertyFact icon={<CalendarIcon />} label="Updated" value={<PropertyDate value={template.updatedAt} />} />
              <PropertySaveRow state={auto.state} stopped={ready ? null : { words: "Give it a name to save", fix: () => setNameOpen(true) }} />
            </PropertyRows>
          </RecordDetails>
          <PanelCard storageId="template-words" icon={<TextIcon />} title="Words" meta={wordsText(body)}>
            {/* The editor brings its own space at the sides. */}
            <div className="-mx-4">
              <PostEditorWords handle={handle} listings={NO_CARDS} onListingPicked={() => undefined} people={NO_CARDS} onPersonPicked={() => undefined} />
            </div>
          </PanelCard>
        </>
      }
      footer={
        <RecordFooter
          kind="post-template"
          defaults={["copy"]}
          label="More for this template"
          actions={actionsOf({ id: template.id, name: shownName })}
        />
      }
    />
  )
}
