import * as React from "react"
import { LayoutTemplateIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { RecordFrame } from "@/components/crm/record-frame"
import { AutoSaveWords, RecordMenu, useAutoSave } from "@/components/directory/listings-dashboard/section-parts"
import { PostEditorWords, PostWordCount, usePostEditor } from "@/components/posts/post-document-editor"
import { WordsTitle } from "@/components/posts/posts-dashboard/words-title"
import { ScrollArea } from "@/components/ui/scroll-area"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { savePostTemplate } from "@/lib/api/posts/setup"
import { templateBody, type PostTemplate } from "@/lib/posts/post-templates"
import { MAX_TEMPLATE_NAME } from "@/lib/posts/post-limits"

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
  actions,
  busy,
  onSaved,
}: {
  /** Key this by the template's id. */
  template: PostTemplate
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => Promise<unknown>
}) {
  const [name, setName] = React.useState(template.name)
  const [body, setBody] = React.useState(template.body)
  const ready = name.trim().length > 0
  const auto = useAutoSave({
    value: { name, body },
    ready,
    message: getPostErrorMessage,
    save: async (next) => {
      await savePostTemplate({ id: template.id, name: next.name.trim(), body: templateBody(next.body) })
      void onSaved()
    },
  })
  const handle = usePostEditor({ value: template.body, onChange: setBody, leaveOut: NOT_IN_A_TEMPLATE })

  return (
    <RecordFrame
      avatar={<LayoutTemplateIcon aria-hidden />}
      title={name.trim() || "Untitled template"}
      line="New post can start from it"
      hideLabel="Hide the template"
      actions={<RecordMenu label="Template menu" actions={actions.map((action) => ({ ...action, disabled: busy }))} />}
      bare
      body={
        <ScrollArea className="min-h-0 flex-1">
          <WordsTitle id="template-name" label="Name" value={name} max={MAX_TEMPLATE_NAME} onChange={setName} />
          <PostEditorWords handle={handle} listings={NO_CARDS} onListingPicked={() => undefined} people={NO_CARDS} onPersonPicked={() => undefined} />
        </ScrollArea>
      }
      state={
        <>
          <AutoSaveWords state={auto.state} ready={ready} why="Give the template a name to save it" />
          <PostWordCount body={body} />
        </>
      }
    />
  )
}
