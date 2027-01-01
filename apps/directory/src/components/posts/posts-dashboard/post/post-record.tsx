import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { EyeIcon, FileTextIcon, LayoutTemplateIcon, ListTreeIcon, Maximize2Icon, PencilLineIcon, SendIcon, TextIcon, Undo2Icon } from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ViewsCard } from "@/components/directory/views-card"
import { PostEditorWords, PostOutline, usePostEditor, wordsText } from "@/components/posts/post-document-editor"
import { PostCoverCard } from "@/components/posts/posts-dashboard/post/post-cover-card"
import { PostDetails, type PostRow, type PostRowState } from "@/components/posts/posts-dashboard/post/post-details"
import { PostGoogleCard } from "@/components/posts/posts-dashboard/post/post-google-card"
import { postLine, postStatus, PostNotices } from "@/components/posts/posts-dashboard/post/post-parts"
import { PostPlaceCard } from "@/components/posts/posts-dashboard/post/post-place-card"
import { PostWindow } from "@/components/posts/posts-dashboard/post/post-window"
import { usePostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { movePost, stageQuestion } from "@/components/posts/posts-dashboard/stage-questions"
import { ActionQuestion } from "@/components/shared/action-question"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { PanelCard } from "@/components/shared/panel-card"
import type { PickQuestion } from "@/components/shared/picked-value"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { NOT_SAVED_YET, type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import type { Category } from "@/lib/api/directory/categories"
import {
  getPostErrorMessage,
  markPostStillRight,
  type PostForEdit,
  type PostListRow,
  putPostUpdateUp,
  throwAwayPostChanges,
} from "@/lib/api/posts/posts"
import { saveTemplateFromPost } from "@/lib/api/posts/setup"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { MAX_POST_TITLE, MAX_TEMPLATE_NAME } from "@/lib/posts/post-limits"
import { markedPostUrl, postPreviewPath } from "@/lib/posts/post-paths"
import type { PostStage } from "@/lib/posts/post-stages"

/** What the actions need to know of a post. */
export type ActionPost = Pick<PostListRow, "id" | "title" | "slug" | "stage" | "waiting">

type PostRecordProps = {
  categories: Category[]
  work: RecordWork
  /** What can be done to any post, the same from its row. */
  actionsOf: (post: ActionPost) => RecordAction[]
  onSaved: () => void
  /** The line a click on the list's Missing column asked for, and that it is open now. */
  startAt?: PostRow | null
  onStarted?: () => void
}

/**
 * One post on the right of the Posts dashboard (task posts/01, Part 2): its
 * Details, its words, then its cover, where it shows, how Google shows it, the
 * site's own fields and its views. The big window draws the same cards beside
 * the words, in one place at a time.
 *
 * It reads itself again after its stage changes, and keeps showing the old
 * reading until the new one is here.
 */
export function PostRecord({
  postId,
  title,
  read: readPost,
  onGone,
  ...rest
}: PostRecordProps & {
  postId: string
  /** The row's name, for the header while the post is read. */
  title: string
  read: (id: string) => Promise<PostForEdit | null>
  onGone: () => void
}) {
  const { version } = rest.work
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
      <OpeningRecord
        icon={<FileTextIcon aria-hidden />}
        title={title}
        noun="post"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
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
      {...rest}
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

function PostSheet({
  data,
  stale,
  bigWindow,
  categories,
  work,
  actionsOf,
  onSaved,
  startAt,
  onStarted,
}: PostRecordProps & { data: PostForEdit; stale: boolean; bigWindow: BigWindow }) {
  const router = useRouter()
  const navigate = useNavigate()
  const form = usePostForm(data, onSaved)
  const { post, draft, set, flush, published, waiting, listings, rememberListing, people, rememberPerson } = form
  const [run, running] = useAsyncAction(getPostErrorMessage)
  /** The Status line was moved into Published or out of it, which asks first. */
  const [ask, setAsk] = React.useState<{ question: PickQuestion; go: () => Promise<unknown> } | null>(null)
  const [openRow, setOpenRow] = React.useState<PostRow | null>(null)
  const rowState: PostRowState = (row) => ({ open: openRow === row, onOpenChange: (open) => setOpenRow(open ? row : null) })
  const locked = running || stale
  // A gap clicked in the list opens its line here, once.
  const [started, setStarted] = React.useState<PostRow | null>(null)
  if (started !== (startAt ?? null)) {
    setStarted(startAt ?? null)
    if (startAt) setOpenRow(startAt)
  }
  React.useEffect(() => {
    if (!startAt) return
    if (startAt === "cover") document.getElementById("post-cover-photo")?.scrollIntoView({ block: "center" })
    onStarted?.()
  }, [startAt, onStarted])
  const handle = usePostEditor({ value: data.working.body, onChange: (body) => set({ body }), disabled: locked })
  const { big, setBig, windowHasWords, setWindowHasWords } = bigWindow
  useOpenForm(work.openForm, post.id, flush)

  /** Everything typed is saved first. When it can't be, nothing goes up, and Details says what to fix. */
  const saved = async (step: () => Promise<unknown>) => {
    if (!(await flush())) throw new Error(NOT_SAVED_YET)
    await step()
  }
  const update = (smallFix: boolean) =>
    void run(() =>
      saved(async () => {
        const { pins } = await putPostUpdateUp(post.id, { smallFix })
        form.setPins(pins)
        form.setLiveSlug(form.address.address)
        form.setWaiting(false)
        form.setTimeToCheck(false)
        onSaved()
      })
    )
  const stillRight = () =>
    void run(() =>
      saved(async () => {
        await markPostStillRight(post.id)
        form.setTimeToCheck(false)
        onSaved()
      })
    )
  const name = draft.title.trim() || "Untitled post"

  const moveTo = (to: PostStage) => {
    const question = stageQuestion({ title: name, stage: post.stage, waiting }, to)
    const go = () => movePost(post, to)
    if (question) setAsk({ question, go })
    else work.act(post.id, go)
  }

  const preview = () => {
    // The words typed a moment ago are saved before the new tab asks for them.
    void flush()
    window.open(postPreviewPath(post.id), "_blank", "noopener")
  }
  const shared = actionsOf({ id: post.id, title: name, slug: form.liveSlug, stage: post.stage, waiting })
  const actions: RecordAction[] = [
    ...(published && waiting
      ? [
          {
            tick: "update",
            label: "Update",
            icon: SendIcon,
            primary: true,
            pinned: true,
            busy: locked,
            act: () => update(false),
          },
          { tick: "small-fix", label: "Update as a small fix", short: "Small fix", icon: PencilLineIcon, act: () => update(true) },
        ]
      : []),
    ...shared.flatMap((action): RecordAction[] => {
      if (action.tick === "publish") return [{ ...action, primary: !waiting, busy: locked }]
      if (action.tick !== "page") return [action]
      // With a change waiting there are two pages: what readers have, and what they will see.
      return published
        ? [
            {
              ...action,
              act: () => {
                void flush()
                // On the readers' own address, and marked, so the page there shows its Edit button in this browser.
                window.open(markedPostUrl(data.siteUrl, form.liveSlug), "_blank", "noopener")
              },
            },
            ...(waiting ? [{ tick: "preview", label: "See it with your change", short: "Preview", icon: EyeIcon, act: preview }] : []),
          ]
        : [{ ...action, act: preview }]
    }),
    {
      tick: "outline",
      label: "Outline",
      icon: ListTreeIcon,
      view: (dropdown) => (
        <DropdownView {...dropdown} title="Outline" tip="Click to jump. Drag to move a whole section.">
          <PostOutline
            editor={handle.editor}
            onGo={() => {
              dropdown.onClose()
              // The dropdown hands the keyboard back to its button as it goes. It belongs on the heading.
              window.setTimeout(() => handle.editor?.view.focus(), 50)
            }}
          />
        </DropdownView>
      ),
    },
    {
      tick: "template",
      label: "Save as a template",
      short: "Template",
      icon: LayoutTemplateIcon,
      act: () =>
        void run(() =>
          saved(async () => {
            const made = await saveTemplateFromPost(post.id, name.slice(0, MAX_TEMPLATE_NAME))
            await router.invalidate({ sync: true })
            await navigate({ to: "/admin/posts", search: { section: "templates", open: made.id } })
          })
        ),
    },
    ...(waiting
      ? [
          {
            tick: "throw-away",
            label: "Throw away changes",
            short: "Throw away",
            icon: Undo2Icon,
            destructive: true,
            view: (dropdown) => (
              <ActionQuestion
                {...dropdown}
                title={`Throw away your changes to ${name}?`}
                description="The post goes back to what readers see now."
                confirmLabel="Throw away"
                destructive
                describeError={getPostErrorMessage}
                work={() => work.work(post.id, () => throwAwayPostChanges(post.id))}
              />
            ),
          } satisfies RecordAction,
        ]
      : []),
  ]
  // Delete stays last.
  const ordered = [...actions.filter((action) => action.tick !== "delete"), ...actions.filter((action) => action.tick === "delete")]
  const openBig: RecordAction = {
    tick: "window",
    label: "Big window",
    short: "Big",
    icon: Maximize2Icon,
    act: () => {
      setWindowHasWords(true)
      setBig(true)
    },
  }

  const notices = <PostNotices form={form} busy={locked} onStillRight={stillRight} />
  const words = (
    <PostEditorWords
      handle={handle}
      listings={listings}
      onListingPicked={rememberListing}
      people={people}
      onPersonPicked={rememberPerson}
    />
  )
  const details = <PostDetails form={form} categories={categories} rowState={rowState} onStage={moveTo} />
  const cards = (
    <>
      <PostCoverCard form={form} rowState={rowState} />
      <PostPlaceCard form={form} />
      <PostGoogleCard form={form} />
      <ListingCustomCards noun="post" sections={data.sections} values={draft.customValues} onChange={(customValues) => set({ customValues })} />
      <ViewsCard kind="post" id={post.id} />
    </>
  )
  const question = (
    <QuestionDropdown
      open={ask !== null}
      onOpenChange={(next) => {
        if (!next) setAsk(null)
      }}
      title={ask?.question.title ?? ""}
      description={ask?.question.description ?? null}
      confirmLabel={ask?.question.confirmLabel ?? ""}
      destructive={false}
      loading={running}
      onConfirm={() => {
        if (!ask) return
        void run(async () => {
          await work.work(post.id, ask.go)
          setAsk(null)
        })
      }}
    />
  )
  const footer = (list: RecordAction[]) => (
    <RecordFooter kind="post" defaults={["publish", "window"]} label="More for this post" actions={list} />
  )

  return (
    <>
      <RecordFrame
        avatar={
          draft.coverImage ? <img src={draft.coverImage} alt="" className="size-6 rounded-md object-cover" /> : <FileTextIcon aria-hidden />
        }
        title={name}
        line={postLine(form)}
        onRename={async (next) => set({ title: next.slice(0, MAX_POST_TITLE) })}
        hideLabel="Hide the post"
        status={postStatus(form)}
        body={
          windowHasWords ? (
            <p className="pt-4 text-sm text-muted-foreground">Open in the big window.</p>
          ) : (
            <>
              {notices}
              {details}
              <PanelCard storageId="post-words" icon={<TextIcon />} title="Words" meta={wordsText(draft.body)}>
                {/* The editor brings its own space at the sides. */}
                <div className="-mx-4">{words}</div>
              </PanelCard>
              {cards}
            </>
          )
        }
        footer={footer([openBig, ...ordered])}
      />
      {big ? null : question}
      <PostWindow
        open={big}
        onOpenChange={setBig}
        onGone={() => {
          if (!big) setWindowHasWords(false)
        }}
        form={form}
        handle={handle}
        locked={locked}
        words={words}
        notices={notices}
        side={
          <>
            {details}
            {cards}
          </>
        }
        // Its outline is always open on the left.
        footer={footer(ordered.filter((action) => action.tick !== "outline"))}
      >
        {question}
      </PostWindow>
    </>
  )
}
