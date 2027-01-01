import * as React from "react"
import { ExternalLinkIcon, EyeIcon, FileTextIcon, HeartIcon, LightbulbIcon, ListIcon, MessagesSquareIcon, QuoteIcon, ReplyIcon, Repeat2Icon, SendIcon, Trash2Icon, UsersRoundIcon } from "lucide-react"

import { askAction } from "@/components/content-app/ask-action"
import type { RecordAction } from "@/components/shared/record-footer"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { AnswersList } from "@/components/social/commenting/answers-list"
import type { Figure, WaitingAnswer } from "@/components/social/commenting/commenting-types"
import { useModuleReads } from "@/components/social/commenting/use-module-reads"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { OwnPostsFrame, type OwnPostsPatch, type OwnPostsSearch } from "@/components/social/own-posts/own-posts-frame"
import { OwnPostsList } from "@/components/social/own-posts/own-posts-list"
import { type OwnPost, ownPostStatus } from "@/components/social/own-posts/own-posts-types"
import { PostIdeasDropdown, PublicListsDropdown } from "@/components/social/own-posts/own-posts-windows"
import { type Place, PlacesList } from "@/components/social/own-posts/places-list"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import {
  actOnXPost,
  askXPostIdeas,
  changeOnX,
  changeXCommunity,
  checkXNow,
  getXErrorMessage,
  loadXCommunities,
  loadXModule,
  loadXPosts,
  loadXReplies,
  saveXPostDraft,
  writeXPostWords,
  type XCommunityView,
  type XFindDetail,
  type XMentionView,
  type XModuleView,
  type XPostsTab,
  type XPostView,
} from "@/lib/api/social/x"
import { askedName } from "@/lib/content-app/asked-name"
import { lastPostByAccount, promoteAccountLines } from "@/lib/social/promote-accounts"
import { X_VIEW_WORDS, X_POST_VIEWS, xCommunityId } from "@/lib/social/x/options"
import { shortCount } from "@/lib/social/x/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

import type { XAnswerBox } from "./x-commenting"
import { XNewPost } from "./x-new-post"
import { XPostRecord, XQuoteRecord } from "./x-posts"
import { XIncomingAnswer } from "./x-replies"
import { postsAtText } from "./x-words"

type XPostsView = (typeof X_POST_VIEWS)[number]
type Quote = XPostsTab["quotes"][number]
type Lists = { posts: XPostsTab | null; mentions: XMentionView[]; communities: XCommunityView[] }
const EMPTY: Lists = { posts: null, mentions: [], communities: [] }

const FIGURES: Figure[] = [
  { label: "Views", icon: EyeIcon },
  { label: "Likes", icon: HeartIcon },
  { label: "Replies", icon: ReplyIcon },
  { label: "Reposts", icon: Repeat2Icon },
]

const firstWords = (text: string, none: string) => text.replace(/\s+/g, " ").trim().slice(0, 140) || none

function postOf(post: XPostView): OwnPost {
  const thread = post.pieces.length > 1
  const status = ownPostStatus({ ...post, waits: post.scheduledFor ? postsAtText(post.scheduledFor) : undefined })
  return {
    id: post.id,
    title: firstWords(post.pieces[0]?.text ?? "", "Nothing written yet"),
    kind: { label: [thread ? `Thread of ${post.pieces.length}` : "Post", post.poll ? "with a poll" : null].filter(Boolean).join(" "), icon: thread ? MessagesSquareIcon : FileTextIcon },
    account: post.account ? `@${post.account.handle}` : null,
    status: post.status === "failed" && post.piecesUp > 0 ? { label: `Stopped after post ${post.piecesUp} of ${post.pieces.length}`, tone: "wrong" } : status,
    figures: [post.views, post.likes, post.replyCount, post.reposts],
    at: post.postedAt ?? (post.status === "draft" ? post.createdAt : (post.scheduledFor ?? post.createdAt)),
    toAnswer: post.toAnswer,
    live: post.status === "posted" && !post.deletedAt,
    words: post.pieces.map((piece) => piece.text).join("\n"),
  }
}

const quoteOf = (quote: Quote): OwnPost => ({
  id: quote.id,
  title: firstWords(quote.text, "A quote with no words"),
  kind: { label: `Quote of @${quote.targetHandle}`, icon: QuoteIcon },
  account: `@${quote.handle}`,
  status: ownPostStatus(quote),
  figures: [quote.views, quote.likes],
  at: quote.postedAt,
  toAnswer: 0,
  // Its numbers are read again in Commenting's Sent, where it was written.
  live: false,
  words: quote.text,
})

const mentionOf = (mention: XMentionView, projectId: string): WaitingAnswer<XAnswerBox> => ({
  id: mention.id,
  projectId,
  projectName: "",
  who: mention.name ? `${mention.name} @${mention.handle}` : `@${mention.handle}`,
  text: mention.text,
  about: "",
  account: `@${mention.account.handle}`,
  postedAt: mention.postedAt,
  answered: mention.answered,
  url: mention.url,
  opens: null,
  box: {
    projectId,
    accountId: mention.account.id,
    handle: mention.account.handle,
    paid: mention.account.paid,
    under: { mentionId: mention.id },
    mine: "",
    item: { id: mention.postId, handle: mention.handle, name: mention.name, text: mention.text, likes: mention.likes, postedAt: mention.postedAt ? new Date(mention.postedAt).toISOString() : null },
    answered: mention.answered,
  },
})

const placeOf = (community: XCommunityView): Place => ({
  id: community.id,
  name: community.name || `Community ${community.communityId}`,
  description: community.description,
  url: community.url,
  rules: community.rules,
  readAt: community.rulesReadAt,
  reading: community.reading,
  fact: { value: community.members === null ? "Not read yet" : shortCount(community.members), known: community.members !== null, sort: community.members ?? -1 },
})

/**
 * X on a project's page (`workspace/tasks/X/01-x-features.md`): Posts, the
 * accounts' own posts, threads and quotes (parts 29 to 36); Replies, the posts
 * naming the accounts (part 39); and Communities (part 35). Finding other
 * people's posts to answer is Commenting's (`x-commenting.tsx`).
 *
 * Every post, edit and delete is a job a person clicked for, run once in the
 * account's own browser or on its phone.
 */
export function XPostsModule({
  projectId,
  projectName,
  left,
  dialogs,
  tab: asked,
  search,
  onSearch,
  onProjectChanged,
}: {
  projectId: string
  projectName: string
  left: React.ReactNode
  dialogs: React.ReactNode
  tab: XPostsView | undefined
  search: OwnPostsSearch
  onSearch: (patch: OwnPostsPatch) => void
  /** Reads the project again, so the left panel's X count follows. */
  onProjectChanged: () => Promise<void>
}) {
  const guest = Boolean(usePromoGuest())
  const tab = asked ?? "posts"
  const [composing, setComposing] = React.useState(false)
  const [windowOpen, setWindowOpen] = React.useState<"ideas" | "lists" | null>(null)
  const scope = React.useMemo(() => [{ id: projectId, name: projectName }], [projectId, projectName])
  const readList = React.useCallback(async (): Promise<Lists> => {
    if (tab === "posts") return { ...EMPTY, posts: await loadXPosts(projectId) }
    if (tab === "mentions") return { ...EMPTY, mentions: (await loadXReplies(projectId, "sent")).mentions }
    return { ...EMPTY, communities: await loadXCommunities(projectId) }
  }, [projectId, tab])
  const reads = useModuleReads<XModuleView, Lists, XFindDetail>({
    network: "x-own",
    scope,
    listKey: tab,
    empty: EMPTY,
    off: guest,
    readView: loadXModule,
    readList,
    openPost: null,
    readPost: null,
    describeError: getXErrorMessage,
    onChanged: onProjectChanged,
  })
  const { anyView: view, refresh } = reads
  const work = useRecordWork({ describeError: getXErrorMessage, refresh })
  const lists = reads.loading ? EMPTY : reads.list
  const posts = lists.posts?.posts ?? []
  const quotes = lists.posts?.quotes ?? []
  const rows = [...posts.map(postOf), ...quotes.map(quoteOf)]

  const created = async (id: string) => {
    await refresh()
    onSearch({ tab: "posts", open: id })
  }

  const actionsOf = (id: string): RecordAction[] => {
    const quote = quotes.find((each) => each.id === id)
    if (quote) {
      return [
        {
          tick: "sent",
          label: "Show it in Commenting",
          short: "Commenting",
          icon: SendIcon,
          primary: true,
          act: () => onSearch({ tab: "replies", open: quote.id, list: quote.status === "failed" ? "failed" : undefined }),
        },
      ]
    }
    const post = posts.find((each) => each.id === id)
    if (!post) return []
    const name = askedName(post.pieces[0]?.text, "this post")
    if (post.status === "posted") {
      return [
        ...(post.url ? [{ tick: "open", label: "Open on X", short: "Open", icon: ExternalLinkIcon, act: () => void window.open(post.url, "_blank", "noopener,noreferrer") }] : []),
        ...(post.deletedAt
          ? []
          : [
              askAction({
                tick: "delete",
                label: "Delete from X",
                short: "Delete",
                icon: Trash2Icon,
                destructive: true,
                title: `Delete ${name} from X?`,
                description:
                  post.pieces.length > 1
                    ? "The account deletes every post of the thread on X, looking before and after, which can't be undone. Content keeps its record and its numbers."
                    : "The account deletes it on X, looking before and after, which can't be undone. Content keeps its record and its numbers.",
                confirmLabel: "Delete post",
                describeError: getXErrorMessage,
                work: () => work.work(post.id, () => changeOnX({ postRowId: post.id, action: "delete" })),
              }),
            ]),
      ]
    }
    if (post.status === "waiting" || post.piecesUp > 0) return []
    return [
      askAction({
        tick: "delete-draft",
        label: "Delete",
        icon: Trash2Icon,
        destructive: true,
        title: `Delete ${askedName(post.pieces[0]?.text, "this draft")}?`,
        description: "It never went to X, so it is only deleted here. This can't be undone.",
        confirmLabel: "Delete draft",
        describeError: getXErrorMessage,
        work: async () => {
          if (search.open === post.id) onSearch({ open: undefined })
          await work.work(post.id, () => actOnXPost(post.id, "delete_draft"))
        },
      }),
    ]
  }

  const windows = (
    <>
      {windowOpen === "ideas" ? (
        <PostIdeasDropdown
          ask={async () => (await askXPostIdeas(projectId)).map((idea) => ({ ...idea, key: `${idea.findId}:${idea.question}` }))}
          describeError={getXErrorMessage}
          onClose={() => setWindowOpen(null)}
          onPick={async (idea) => {
            const draft = { accountId: null, poll: null, communityId: "", source: "", scheduledFor: null }
            const { id } = await saveXPostDraft({ projectId, postRowId: null, post: { ...draft, pieces: [{ text: "", pictureUrl: "" }] } })
            try {
              const written = await writeXPostWords({ projectId, accountId: null, about: `${idea.question} ${idea.about}`, pieces: 1, source: "", communityId: "", poll: false })
              if (written.pieces.length) await saveXPostDraft({ projectId, postRowId: id, post: { ...draft, pieces: written.pieces.map((text) => ({ text, pictureUrl: "" })) } })
            } catch (failure) {
              showErrorToast(`The draft is made, but the AI did not write it. ${getXErrorMessage(failure)}`)
            }
            await created(id)
          }}
        />
      ) : null}
      {windowOpen === "lists" ? (
        <PublicListsDropdown
          title="On the accounts' X lists"
          tip="Good posters your accounts put on their public X lists. Put one there from a post of theirs in Commenting."
          rows={(lists.posts?.list ?? []).map((item) => ({ id: item.id, name: item.name ? `${item.name} @${item.handle}` : `@${item.handle}`, url: item.url, account: `@${item.account.handle}`, status: item.status, why: item.lastError }))}
          onClose={() => setWindowOpen(null)}
        />
      ) : null}
    </>
  )

  return (
    <OwnPostsFrame
      name="X"
      tab={tab}
      choices={X_POST_VIEWS.map((value) => ({ value, label: X_VIEW_WORDS[value] }))}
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
      {(frame, { tabs, jobs, notice }) => {
        const shared = { loading: reads.loading, error: reads.listError, onRetry: () => void reads.refreshList(), search, frame, work, describeError: getXErrorMessage }
        if (tab === "mentions") {
          return (
            <AnswersList<XAnswerBox>
              {...shared}
              name="content-x-mentions"
              network="x"
              networkName="X"
              noun={{ one: "reply", many: "replies" }}
              emptyLine="Nobody has named your accounts yet. A search account looks once a day."
              rows={lists.mentions.map((mention) => mentionOf(mention, projectId))}
              windows={null}
              header={{ tabs, notice, projectMenu: { jobs } }}
              onOpen={() => undefined}
              AnswerBox={XIncomingAnswer}
              onChanged={refresh}
            />
          )
        }
        if (tab === "communities") {
          return (
            <PlacesList
              {...shared}
              name="content-x-communities"
              networkName="X"
              noun={{ one: "community", many: "communities" }}
              icon={UsersRoundIcon}
              factLabel="Members"
              rows={lists.communities.map(placeOf)}
              windows={null}
              tabs={tabs}
              projectMenu={{ jobs }}
              notice={notice}
              adding={{
                label: "Its address on X",
                placeholder: "x.com/i/communities/1493446837214187523",
                refusal: (address) => (xCommunityId(address) ? null : "Paste the community's address on X. It looks like x.com/i/communities/ and a long number."),
                add: async (address) => (await changeXCommunity({ change: "add", projectId, address }))?.readRefused ?? "",
              }}
              read={{ label: "Read again", job: (id) => changeXCommunity({ change: "read", communityRowId: id }) }}
              saveRules={(id, rules) => changeXCommunity({ change: "rules", communityRowId: id, rules })}
              remove={(id) => changeXCommunity({ change: "remove", communityRowId: id })}
              rulesTip="Read from the community's page on X, or pasted here. The AI is given them before it writes a post going into this community, and the rules check reads them too."
              removeWords="It leaves this list and the Community menu where a post is written. Rules pasted by hand go with it. Nothing changes on X."
            />
          )
        }
        return (
          <OwnPostsList
            {...shared}
            name="content-x-posts"
            networkName="X"
            noun={{ one: "post", many: "posts" }}
            figures={FIGURES}
            rows={rows}
            windows={windows}
            tabs={tabs}
            notice={notice}
            newPost={<XNewPost open={composing} onOpenChange={setComposing} projectId={projectId} accounts={view?.accounts ?? []} sources={lists.posts?.sources ?? []} onCreated={created} />}
            onNewPost={() => setComposing(true)}
            projectMenu={{
              jobs,
              actions: {
                title: "Posts",
                items: [
                  { label: "Post ideas", icon: <LightbulbIcon className="size-4" />, onClick: () => setWindowOpen("ideas") },
                  { label: "On the accounts' X lists", icon: <ListIcon className="size-4" />, onClick: () => setWindowOpen("lists") },
                ],
              },
            }}
            accounts={<PromoteAccountsPanel network="x" accounts={view ? promoteAccountLines("x", view.accounts, lastPostByAccount(posts)) : null} />}
            actionsOf={actionsOf}
            check={(ids) => checkXNow({ postIds: ids })}
            record={(id, actions) => {
              const quote = quotes.find((each) => each.id === id)
              const row = rows.find((each) => each.id === id)
              const post = posts.find((each) => each.id === id)
              if (quote && row) return <XQuoteRecord key={id} row={row} quote={quote} figures={FIGURES} actions={actions} />
              return post && row ? (
                <XPostRecord key={id} projectId={projectId} row={row} post={post} accounts={view?.accounts ?? []} communities={view?.communities ?? []} sources={lists.posts?.sources ?? []} figures={FIGURES} actions={actions} onChanged={refresh} />
              ) : null
            }}
          />
        )
      }}
    </OwnPostsFrame>
  )
}
