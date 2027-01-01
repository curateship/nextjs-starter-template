import * as React from "react"
import { ExternalLinkIcon, FileTextIcon, LightbulbIcon, MessageCircleReplyIcon, NewspaperIcon, Repeat2Icon, ThumbsUpIcon, Trash2Icon } from "lucide-react"

import { askAction } from "@/components/content-app/ask-action"
import type { RecordAction } from "@/components/shared/record-footer"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import type { Figure } from "@/components/social/commenting/commenting-types"
import { useModuleReads } from "@/components/social/commenting/use-module-reads"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { editPostAction } from "@/components/social/own-posts/edit-post-action"
import { OwnPostsFrame, type OwnPostsPatch, type OwnPostsSearch } from "@/components/social/own-posts/own-posts-frame"
import { OwnPostsList } from "@/components/social/own-posts/own-posts-list"
import { type OwnPost, ownPostStatus } from "@/components/social/own-posts/own-posts-types"
import { PostIdeasDropdown } from "@/components/social/own-posts/own-posts-windows"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import {
  actOnLinkedinPost,
  askLinkedinPostIdeas,
  changeOnLinkedin,
  checkLinkedinNow,
  getLinkedinErrorMessage,
  loadLinkedinModule,
  loadLinkedinPosts,
  type LinkedinFindDetail,
  type LinkedinModuleView,
  type LinkedinPostsTab,
  type LinkedinPostView,
} from "@/lib/api/social/linkedin"
import { askedName } from "@/lib/content-app/asked-name"
import { LINKEDIN_POST_CHARS, LINKEDIN_POST_KIND_WORDS, LINKEDIN_VIEW_WORDS, type LinkedinPostKind } from "@/lib/social/linkedin/options"
import { lastPostByAccount, promoteAccountLines } from "@/lib/social/promote-accounts"

import { postsAtText } from "../x/x-words"
import { draftFromLinkedinIdea, LinkedinNewPost } from "./linkedin-new-post"
import { LinkedinPostRecord } from "./linkedin-posts"
import { linkedinAccountName } from "./linkedin-words"

const FIGURES: Figure[] = [
  { label: "Reactions", icon: ThumbsUpIcon },
  { label: "Comments", icon: MessageCircleReplyIcon },
  { label: "Reposts", icon: Repeat2Icon },
]

const KIND_ICONS: Record<LinkedinPostKind, OwnPost["kind"]["icon"]> = { post: FileTextIcon, repost: Repeat2Icon, newsletter: NewspaperIcon }

const postOf = (post: LinkedinPostView): OwnPost => ({
  id: post.id,
  title: post.title || post.text.replace(/\s+/g, " ").trim().slice(0, 140) || "Nothing written yet",
  kind: { label: `${LINKEDIN_POST_KIND_WORDS[post.kind]}${post.poll ? " with a poll" : ""}`, icon: KIND_ICONS[post.kind] },
  account: post.account ? linkedinAccountName(post.account.handle) : null,
  status: ownPostStatus({ ...post, waits: post.scheduledFor ? postsAtText(post.scheduledFor) : undefined }),
  figures: [post.reactions, post.commentCount, post.reposts],
  at: post.postedAt ?? (post.status === "draft" ? post.createdAt : (post.scheduledFor ?? post.createdAt)),
  toAnswer: post.toAnswer,
  live: post.status === "posted" && !post.deletedAt,
  words: post.text,
})

/**
 * LinkedIn on a project's page: Posts, the accounts' own posts, reposts and
 * newsletter issues (`workspace/tasks/LinkedIn/01-linkedin-features.md`, parts
 * 28 to 38). Finding other people's posts to comment on is Commenting's
 * (`linkedin-commenting.tsx`), and a repost starts from one of those.
 */
export function LinkedinPostsModule({
  projectId,
  projectName,
  left,
  dialogs,
  search,
  onSearch,
  onProjectChanged,
}: {
  projectId: string
  projectName: string
  left: React.ReactNode
  dialogs: React.ReactNode
  search: OwnPostsSearch
  onSearch: (patch: OwnPostsPatch) => void
  /** Reads the project again, so the left panel's LinkedIn count follows. */
  onProjectChanged: () => Promise<void>
}) {
  const guest = Boolean(usePromoGuest())
  const [composing, setComposing] = React.useState(false)
  const [ideasOpen, setIdeasOpen] = React.useState(false)
  const scope = React.useMemo(() => [{ id: projectId, name: projectName }], [projectId, projectName])
  const readList = React.useCallback(() => loadLinkedinPosts(projectId), [projectId])
  const reads = useModuleReads<LinkedinModuleView, LinkedinPostsTab | null, LinkedinFindDetail>({
    network: "linkedin-own",
    scope,
    listKey: "posts",
    empty: null,
    off: guest,
    readView: loadLinkedinModule,
    readList,
    openPost: null,
    readPost: null,
    describeError: getLinkedinErrorMessage,
    onChanged: onProjectChanged,
  })
  const { anyView: view, refresh } = reads
  const work = useRecordWork({ describeError: getLinkedinErrorMessage, refresh })
  const posts = reads.list?.posts ?? []
  const sources = reads.list?.sources ?? []

  const created = async (id: string) => {
    await refresh()
    onSearch({ tab: "posts", open: id })
  }

  const actionsOf = (id: string): RecordAction[] => {
    const post = posts.find((each) => each.id === id)
    if (!post) return []
    if (post.status === "posted") {
      // The LinkedIn app on a phone neither edits nor deletes; those need a browser account.
      const changeable = !post.deletedAt && !post.account?.onPhone
      return [
        ...(post.url ? [{ tick: "open", label: "Open on LinkedIn", short: "Open", icon: ExternalLinkIcon, act: () => void window.open(post.url, "_blank", "noopener,noreferrer") }] : []),
        ...(changeable && post.kind !== "newsletter"
          ? [
              editPostAction({
                noun: "post",
                words: post.text,
                tip: "The account types the new words over the old ones on LinkedIn.",
                limit: LINKEDIN_POST_CHARS,
                save: (text) => work.work(post.id, () => changeOnLinkedin({ postRowId: post.id, action: "edit", text })),
                describeError: getLinkedinErrorMessage,
              }),
            ]
          : []),
        ...(changeable
          ? [
              askAction({
                tick: "delete",
                label: "Delete from LinkedIn",
                short: "Delete",
                icon: Trash2Icon,
                destructive: true,
                title: `Delete ${askedName(post.title || post.text, "this post")} from LinkedIn?`,
                description: "The account's browser deletes it on LinkedIn, looking before and after, which can't be undone. Content keeps its record and its numbers.",
                confirmLabel: "Delete post",
                describeError: getLinkedinErrorMessage,
                work: () => work.work(post.id, () => changeOnLinkedin({ postRowId: post.id, action: "delete" })),
              }),
            ]
          : []),
      ]
    }
    if (post.status === "waiting") return []
    return [
      askAction({
        tick: "delete-draft",
        label: "Delete",
        icon: Trash2Icon,
        destructive: true,
        title: `Delete ${askedName(post.title || post.text, "this draft")}?`,
        description: "It never went to LinkedIn, so it is only deleted here. This can't be undone.",
        confirmLabel: "Delete draft",
        describeError: getLinkedinErrorMessage,
        work: async () => {
          if (search.open === post.id) onSearch({ open: undefined })
          await work.work(post.id, () => actOnLinkedinPost(post.id, "delete_draft"))
        },
      }),
    ]
  }

  return (
    <OwnPostsFrame
      name="LinkedIn"
      tab="posts"
      choices={[{ value: "posts", label: LINKEDIN_VIEW_WORDS.posts }]}
      guest={guest}
      left={left}
      dialogs={dialogs}
      search={search}
      onSearch={onSearch}
      jobs={view?.jobs ?? null}
      paused={view?.paused ?? false}
      viewError={reads.viewError}
      refresh={refresh}
    >
      {(frame, { tabs, jobs, notice }) => (
        <OwnPostsList
          name="content-linkedin-posts"
          networkName="LinkedIn"
          noun={{ one: "post", many: "posts" }}
          figures={FIGURES}
          rows={posts.map(postOf)}
          loading={reads.loading}
          error={reads.listError}
          onRetry={() => void reads.refreshList()}
          search={search}
          frame={frame}
          windows={
            ideasOpen ? (
              <PostIdeasDropdown
                ask={async () => (await askLinkedinPostIdeas(projectId)).map((idea) => ({ ...idea, key: `${idea.findId}:${idea.question}` }))}
                describeError={getLinkedinErrorMessage}
                onPick={async (idea) => created(await draftFromLinkedinIdea(projectId, idea))}
                onClose={() => setIdeasOpen(false)}
              />
            ) : null
          }
          tabs={tabs}
          notice={notice}
          newPost={<LinkedinNewPost open={composing} onOpenChange={setComposing} projectId={projectId} accounts={view?.accounts ?? []} sources={sources} onCreated={created} />}
          onNewPost={() => setComposing(true)}
          projectMenu={{ jobs, actions: { title: "Posts", items: [{ label: "Post ideas", icon: <LightbulbIcon className="size-4" />, onClick: () => setIdeasOpen(true) }] } }}
          accounts={<PromoteAccountsPanel network="linkedin" accounts={view ? promoteAccountLines("linkedin", view.accounts, lastPostByAccount(posts)) : null} />}
          actionsOf={actionsOf}
          check={(ids) => checkLinkedinNow({ postRowIds: ids })}
          work={work}
          describeError={getLinkedinErrorMessage}
          record={(id, actions) => {
            const post = posts.find((each) => each.id === id)
            return post ? (
              <LinkedinPostRecord key={id} projectId={projectId} row={postOf(post)} post={post} accounts={view?.accounts ?? []} groups={view?.groups ?? []} sources={sources} figures={FIGURES} actions={actions} onChanged={refresh} />
            ) : null
          }}
        />
      )}
    </OwnPostsFrame>
  )
}
