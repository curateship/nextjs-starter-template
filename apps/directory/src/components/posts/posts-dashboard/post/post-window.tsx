import * as React from "react"
import { FileTextIcon } from "lucide-react"

import { PostOutline, PostWordCount, type PostEditorHandle } from "@/components/posts/post-document-editor"
import { postLine, postStatus } from "@/components/posts/posts-dashboard/post/post-parts"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { WordsTitle } from "@/components/posts/posts-dashboard/words-title"
import { BigWindow } from "@/components/shared/big-window"
import { ScrollArea } from "@/components/ui/scroll-area"
import { MAX_POST_TITLE } from "@/lib/posts/post-limits"

/**
 * The big window (task posts/01, Part 2): the open post's own editor in a wide
 * column, with the Outline on its left and the post's cards on its right. It
 * holds no copy of the post. While it is up the right panel leaves the words
 * and the cards to it.
 */
export function PostWindow({
  open,
  onOpenChange,
  onGone,
  form,
  handle,
  locked,
  words,
  notices,
  side,
  footer,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** It has finished closing, so the words can be drawn in the panel again. */
  onGone: () => void
  form: PostForm
  handle: PostEditorHandle
  locked: boolean
  words: React.ReactNode
  /** What needs a look, which the dot after the title says. */
  notices: React.ReactNode
  /** Its Details and the cards after them. */
  side: React.ReactNode
  footer: React.ReactNode
  /** What asks something, which has to be inside the window to be clicked. */
  children: React.ReactNode
}) {
  const { draft, set } = form
  return (
    <BigWindow
      open={open}
      onOpenChange={onOpenChange}
      onGone={onGone}
      // The words take the cursor, not the first button.
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        handle.editor?.view.focus()
      }}
      onEscapeKeyDown={(event) => {
        // Escape closes the "/" list first, and the window on the next one.
        if (handle.blocks.open) event.preventDefault()
      }}
      icon={
        draft.coverImage ? (
          <img src={draft.coverImage} alt="" className="size-8 shrink-0 rounded-md object-cover" />
        ) : (
          <FileTextIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        )
      }
      title={draft.title.trim() || "Untitled post"}
      status={postStatus(form)}
      notices={notices}
      line={postLine(form)}
      headerEnd={<PostWordCount body={draft.body} className="shrink-0" />}
      left={{
        label: "Outline",
        content: (
          <>
            <div className="grid gap-0.5 px-4 pt-4 pb-2">
              <h3 className="text-sm font-medium">Outline</h3>
              <p className="text-xs text-muted-foreground">Click to jump. Drag to move a whole section.</p>
            </div>
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-3 pb-4">
                <PostOutline editor={handle.editor} />
              </div>
            </ScrollArea>
          </>
        ),
      }}
      right={{ label: "About the post", content: side }}
      footer={footer}
      questions={children}
    >
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="mx-auto max-w-[43rem] pt-4 pb-16">
          <WordsTitle
            id="post-window-title"
            label="Title"
            value={draft.title}
            max={MAX_POST_TITLE}
            disabled={locked}
            className="[&_textarea]:text-3xl"
            onChange={(title) => set({ title })}
          />
          {words}
        </div>
      </ScrollArea>
    </BigWindow>
  )
}
