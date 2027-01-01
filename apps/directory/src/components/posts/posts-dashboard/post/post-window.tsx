import * as React from "react"
import { FileTextIcon } from "lucide-react"

import { PostOutline, PostWordCount, type PostEditorHandle } from "@/components/posts/post-document-editor"
import { postLine, postStatus } from "@/components/posts/posts-dashboard/post/post-parts"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { WordsTitle } from "@/components/posts/posts-dashboard/words-title"
import { RecordStatusDot, RecordStatusProvider } from "@/components/shared/record-status"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { MAX_POST_TITLE } from "@/lib/posts/post-limits"
import { cn } from "@/lib/utils"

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        variant="admin"
        className="@container h-[calc(100vh-3rem)] data-[variant=admin]:max-h-[calc(100vh-3rem)] data-[variant=admin]:sm:max-w-[min(90rem,calc(100vw-3rem))]"
        // The words take the cursor, not the first button.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          handle.editor?.view.focus()
        }}
        onEscapeKeyDown={(event) => {
          // Escape closes the "/" list first, and the window on the next one.
          if (handle.blocks.open) event.preventDefault()
        }}
      >
        <WhenGone onGone={onGone} />
        <header className="flex shrink-0 items-center gap-2 border-b py-3.5 pr-14 pl-5">
          {draft.coverImage ? (
            <img src={draft.coverImage} alt="" className="size-8 shrink-0 rounded-md object-cover" />
          ) : (
            <FileTextIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <div className="grid min-w-0 flex-1 leading-tight">
            <RecordStatusProvider>
              <span className="flex min-w-0 items-center gap-1">
                <DialogTitle className="truncate text-base">{draft.title.trim() || "Untitled post"}</DialogTitle>
                <RecordStatusDot status={postStatus(form)} />
              </span>
              {notices}
            </RecordStatusProvider>
            <DialogDescription className="truncate text-xs">{postLine(form)}</DialogDescription>
          </div>
          <PostWordCount body={draft.body} className="shrink-0" />
        </header>
        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-64 shrink-0 flex-col border-r @5xl:flex" aria-label="Outline">
            <div className="grid gap-0.5 px-4 pt-4 pb-2">
              <h3 className="text-sm font-medium">Outline</h3>
              <p className="text-xs text-muted-foreground">Click to jump. Drag to move a whole section.</p>
            </div>
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-3 pb-4">
                <PostOutline editor={handle.editor} />
              </div>
            </ScrollArea>
          </aside>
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
          <aside className="hidden w-80 shrink-0 border-l @3xl:block" aria-label="About the post">
            <ScrollArea className="h-full">
              <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)] content-start", PANEL_GUTTER)}>
                {side}
              </div>
            </ScrollArea>
          </aside>
        </div>
        <footer className="flex shrink-0 justify-end border-t bg-muted/50 px-5 py-3">
          <div className="w-full max-w-md">{footer}</div>
        </footer>
        {children}
      </DialogContent>
    </Dialog>
  )
}

/** Says when the window has left the page, its closing fade included. */
function WhenGone({ onGone }: { onGone: () => void }) {
  const latest = React.useRef(onGone)
  React.useLayoutEffect(() => {
    latest.current = onGone
  })
  React.useEffect(() => () => latest.current(), [])
  return null
}
