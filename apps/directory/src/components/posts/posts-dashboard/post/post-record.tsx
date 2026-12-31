import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { FileTextIcon, ListTreeIcon, Maximize2Icon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import { useOpenInMenu } from "@/components/directory/listings-dashboard/section-parts"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import {
  PostEditorWords,
  PostOutline,
  usePostEditor,
} from "@/components/posts/post-document-editor"
import { PostFoot, type PostFootActions } from "@/components/posts/posts-dashboard/post/post-foot"
import { PostMenu, type PostActions } from "@/components/posts/posts-dashboard/post/post-menu"
import { postLine, PostGapLines, PostStateLine, SeePost } from "@/components/posts/posts-dashboard/post/post-parts"
import { PostWindow } from "@/components/posts/posts-dashboard/post/post-window"
import { usePostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import {
  ADDRESS_KEPT,
  publishQuestion,
  takeDownQuestion,
  type StageQuestion,
} from "@/components/posts/posts-dashboard/stage-questions"
import { WordsTitle } from "@/components/posts/posts-dashboard/words-title"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Category } from "@/lib/api/directory/categories"
import {
  changePostsStatus,
  getPostErrorMessage,
  markPostStillRight,
  movePostToStage,
  putPostUpdateUp,
  throwAwayPostChanges,
  type PostForEdit,
} from "@/lib/api/posts/posts"
import { saveTemplateFromPost } from "@/lib/api/posts/setup"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { MAX_TEMPLATE_NAME, MAX_POST_TITLE } from "@/lib/posts/post-limits"
import type { DraftStage, PostStage } from "@/lib/posts/post-stages"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Saves what is typed in the open post, or null while none is open. False when something could not be saved. */
export type SaveOpenPost = React.RefObject<(() => Promise<boolean>) | null>

type RecordProps = {
  categories: Category[]
  saveOpenRef: SaveOpenPost
  /** Duplicate and Delete belong to the row that lists the posts. */
  actions: { busy: boolean; duplicate: () => void; remove: () => void }
  /** Its stage, or everything on it, changed on the server: read it again. */
  onReadAgain: () => void
  onSaved: () => void
}

/**
 * One post on the right of the Posts dashboard (task posts/01, Part 2).
 *
 * - **Header:** the cover, the title, the stage, the link to its page and the ⋮.
 * - **Body:** whether it is saved and how long it is, what it needs in amber,
 *   then its title and words, edge to edge.
 * - **Foot:** the Outline and the Big window, then the button that puts it up.
 *
 * It reads itself again after its stage changes, and keeps showing the old
 * reading until the new one is here.
 */
export function PostRecord({
  postId,
  version,
  title,
  read: readPost,
  ...props
}: RecordProps & {
  postId: string
  /** Bumped when something outside the record changed the post. */
  version: number
  /** The row's name, for the header while the post is read. */
  title: string
  read: (id: string) => Promise<PostForEdit | null>
}) {
  // Wrapped, so a post that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readPost(postId).then((record) => ({ record, version })), getPostErrorMessage, {
    keys: [postId, version],
  })
  // Held here, so the big window stays up when the post is read again under it.
  const [big, setBig] = React.useState(false)
  const [windowHasWords, setWindowHasWords] = React.useState(false)
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<FileTextIcon aria-hidden />}
        title={title}
        hideLabel="Hide the post"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That post no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the post…" />
          )
        }
      />
    )
  }
  return (
    <PostSheet
      key={read.data!.version}
      data={record}
      // An old reading takes no typing: it is about to be replaced.
      stale={read.data!.version !== version}
      bigWindow={{ big, setBig, windowHasWords, setWindowHasWords }}
      {...props}
    />
  )
}

type BigWindow = {
  big: boolean
  setBig: (big: boolean) => void
  /** It holds the words until its closing fade ends, because the editor is drawn in one place at a time. */
  windowHasWords: boolean
  setWindowHasWords: (has: boolean) => void
}

type Ask = { question: StageQuestion; go: () => Promise<void>; destructive?: boolean }

function PostSheet({
  data,
  stale,
  bigWindow,
  categories,
  saveOpenRef,
  actions,
  onReadAgain,
  onSaved,
}: RecordProps & { data: PostForEdit; stale: boolean; bigWindow: BigWindow }) {
  const router = useRouter()
  const navigate = useNavigate()
  const form = usePostForm(data, onSaved)
  const { post, draft, set, flush, listings, rememberListing, people, rememberPerson } = form
  const [run, running] = useAsyncAction(getPostErrorMessage)
  const [ask, setAsk] = React.useState<Ask | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastAsk = useLastValue(ask)
  const busy = running || actions.busy || stale
  const locked = running || stale
  const handle = usePostEditor({ value: data.working.body, onChange: (body) => set({ body }), disabled: locked })

  const { big, setBig, windowHasWords, setWindowHasWords } = bigWindow
  const [outline, setOutline] = React.useState(false)
  const panelMenu = useOpenInMenu()
  const windowMenu = useOpenInMenu()
  const addressBox = { row: `${form.address.id}-row`, box: form.address.id }

  React.useEffect(() => {
    saveOpenRef.current = flush
    return () => {
      if (saveOpenRef.current === flush) saveOpenRef.current = null
    }
  }, [saveOpenRef, flush])

  /** Everything typed is saved first. When it can't be, the question shuts, because the line on top says why. */
  const after = (step: () => Promise<void>) =>
    void run(async () => {
      if (!(await flush())) {
        setAsk(null)
        return
      }
      await step()
      setAsk(null)
    })
  const readAgain = () => {
    onReadAgain()
    onSaved()
  }

  const publish = () =>
    setAsk({
      question: publishQuestion(draft.title.trim()),
      go: async () => {
        await changePostsStatus([post.id], "published")
        readAgain()
      },
    })
  const takeDown = (to: DraftStage) =>
    setAsk({
      question: takeDownQuestion(draft.title.trim(), to, form.waiting),
      go: async () => {
        const { keptAddress } = await changePostsStatus([post.id], "draft")
        if (to !== "ready") await movePostToStage(post.id, to)
        if (keptAddress.length) showErrorToast(ADDRESS_KEPT)
        readAgain()
      },
    })

  const foot: PostFootActions = {
    busy,
    publish,
    unpublish: () => takeDown("ready"),
    update: (smallFix) =>
      after(async () => {
        const { pins } = await putPostUpdateUp(post.id, { smallFix })
        form.setPins(pins)
        form.setLiveSlug(form.address.address)
        form.setWaiting(false)
        form.setTimeToCheck(false)
        onSaved()
      }),
    throwAway: () =>
      setAsk({
        question: {
          title: "Throw away your changes?",
          description: "The post goes back to what readers see now.",
          label: "Throw away",
        },
        destructive: true,
        go: async () => {
          await throwAwayPostChanges(post.id)
          readAgain()
        },
      }),
    stillRight: () =>
      after(async () => {
        await markPostStillRight(post.id)
        form.setTimeToCheck(false)
        onSaved()
      }),
  }

  const menuActions: PostActions = {
    busy,
    duplicate: actions.duplicate,
    remove: actions.remove,
    saveAsTemplate: () =>
      after(async () => {
        const made = await saveTemplateFromPost(post.id, draft.title.trim().slice(0, MAX_TEMPLATE_NAME))
        await router.invalidate({ sync: true })
        await navigate({ to: "/admin/posts", search: { section: "templates", open: made.id } })
      }),
    moveTo: (to: PostStage) => {
      if (to === "published") publish()
      else if (form.published) takeDown(to)
      else
        after(async () => {
          await movePostToStage(post.id, to)
          readAgain()
        })
    },
  }

  return (
    <>
      <RecordFrame
        avatar={
          draft.coverImage ? <img src={draft.coverImage} alt="" className="size-6 rounded-md object-cover" /> : <FileTextIcon aria-hidden />
        }
        title={draft.title.trim() || "Untitled post"}
        line={postLine(form)}
        hideLabel="Hide the post"
        actions={
          <>
            <SeePost form={form} />
            <PostMenu form={form} categories={categories} actions={menuActions} menu={panelMenu.menu} />
          </>
        }
        bare
        body={
          <>
            <PostStateLine form={form} onFixAddress={() => panelMenu.openBox(addressBox)} />
            <PostGapLines form={form} />
            <div className="px-4 pt-2 empty:hidden">
              <NewsletterPickLine kind="posts" id={form.post.id} alone />
            </div>
            <ScrollArea className="min-h-0 flex-1">
              {windowHasWords ? (
                <p className="p-4 text-sm text-muted-foreground">Open in the big window.</p>
              ) : (
                <>
                  <WordsTitle
                    id="post-title"
                    label="Title"
                    value={draft.title}
                    max={MAX_POST_TITLE}
                    disabled={locked}
                    onChange={(title) => set({ title })}
                  />
                  <PostEditorWords
                    handle={handle}
                    listings={listings}
                    onListingPicked={rememberListing}
                    people={people}
                    onPersonPicked={rememberPerson}
                  />
                </>
              )}
            </ScrollArea>
          </>
        }
        footer={
          <PostFoot form={form} actions={foot}>
            <Popover open={outline} onOpenChange={setOutline}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" size="icon" aria-label="Outline">
                      <ListTreeIcon className="size-4" />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>Outline</TooltipContent>
              </Tooltip>
              <PopoverContent
                align="start"
                side="top"
                className="grid w-80 gap-2 p-3"
                // A heading clicked keeps the cursor on it.
                onCloseAutoFocus={(event) => event.preventDefault()}
              >
                <p className="text-xs text-muted-foreground">Click to jump. Drag to move a whole section.</p>
                <ScrollArea viewportClassName="max-h-80">
                  <PostOutline editor={handle.editor} onGo={() => setOutline(false)} />
                </ScrollArea>
              </PopoverContent>
            </Popover>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setWindowHasWords(true)
                setBig(true)
              }}
            >
              <Maximize2Icon className="size-4" />
              Big window
            </Button>
          </PostFoot>
        }
      />
      <PostWindow
        open={big}
        onOpenChange={setBig}
        onGone={() => {
          if (!big) setWindowHasWords(false)
        }}
        form={form}
        handle={handle}
        locked={locked}
        menu={<PostMenu form={form} categories={categories} actions={menuActions} menu={windowMenu.menu} />}
        onFixAddress={() => windowMenu.openBox(addressBox)}
        foot={
          <PostFoot form={form} actions={foot}>
            <span className="hidden text-xs text-muted-foreground sm:inline">Type / on an empty line to add something</span>
          </PostFoot>
        }
      />
      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(next) => {
          if (!next) setAsk(null)
        }}
        title={lastAsk?.question.title ?? ""}
        description={lastAsk?.question.description ?? null}
        confirmLabel={lastAsk?.question.label ?? ""}
        destructive={Boolean(lastAsk?.destructive)}
        loading={running}
        onConfirm={() => {
          if (ask) after(ask.go)
        }}
      />
    </>
  )
}
