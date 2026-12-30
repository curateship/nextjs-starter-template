import * as React from "react"

import { FileTextIcon } from "lucide-react"

import {
  PostEditorWords,
  PostOutline,
  type PostEditorHandle,
} from "@/components/posts/post-document-editor"
import { postLine, PostGapLines, PostStateLine, SeePost } from "@/components/posts/posts-dashboard/post/post-parts"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { WordsTitle } from "@/components/posts/posts-dashboard/words-title"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { MAX_POST_TITLE } from "@/lib/posts/post-limits"

/**
 * The big window (task posts/01, Part 2): the open post's own editor in a wide
 * column, with the Outline always open on its left. It holds no copy of the
 * post. While it is up the right panel leaves the words to it.
 */
export function PostWindow({
  open,
  onOpenChange,
  onGone,
  form,
  handle,
  locked,
  menu,
  onFixAddress,
  foot,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** It has finished closing, so the words can be drawn in the panel again. */
  onGone: () => void
  form: PostForm
  handle: PostEditorHandle
  locked: boolean
  menu: React.ReactNode
  onFixAddress: () => void
  foot: React.ReactNode
}) {
  const { draft, set, listings, rememberListing, people, rememberPerson } = form
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        variant="admin"
        className="h-[calc(100vh-3rem)] data-[variant=admin]:max-h-[calc(100vh-3rem)] data-[variant=admin]:sm:max-w-[min(90rem,calc(100vw-3rem))]"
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
            <DialogTitle className="truncate text-base">{draft.title.trim() || "Untitled post"}</DialogTitle>
            <DialogDescription className="truncate text-xs">{postLine(form)}</DialogDescription>
          </div>
          <SeePost form={form} words />
          {menu}
        </header>
        <PostStateLine form={form} onFixAddress={onFixAddress} className="px-5" />
        <PostGapLines form={form} className="px-5" />
        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-64 shrink-0 flex-col border-r md:flex" aria-label="Outline">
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
              <PostEditorWords
                handle={handle}
                listings={listings}
                onListingPicked={rememberListing}
                people={people}
                onPersonPicked={rememberPerson}
              />
            </div>
          </ScrollArea>
        </div>
        <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t px-5 py-3">
          {foot}
        </footer>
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
