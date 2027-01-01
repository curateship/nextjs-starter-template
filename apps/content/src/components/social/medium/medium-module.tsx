import * as React from "react"
import { BookOpenIcon, BookmarkPlusIcon, ExternalLinkIcon, EyeIcon, FileTextIcon, HandIcon, LightbulbIcon, ListIcon, MessageCircleReplyIcon, ScrollTextIcon, Trash2Icon } from "lucide-react"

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
import { PostIdeasDropdown, PublicListsDropdown } from "@/components/social/own-posts/own-posts-windows"
import { type Place, PlacesList } from "@/components/social/own-posts/places-list"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import {
  addToMediumList,
  askMediumArticleIdeas,
  changeMediumPublication,
  changeOnMedium,
  checkMediumNow,
  deleteMediumArticleDraft,
  getMediumErrorMessage,
  loadMediumArticles,
  loadMediumModule,
  loadMediumPublications,
  startMediumArticle,
  type ListItemView,
  type MediumArticleView,
  type MediumFindDetail,
  type MediumModuleView,
  type MediumPublicationView,
} from "@/lib/api/social/medium"
import { askedName } from "@/lib/content-app/asked-name"
import { MEDIUM_POST_VIEWS, MEDIUM_VIEW_WORDS, mediumPublicationUrl } from "@/lib/social/medium/options"
import { lastPostByAccount, promoteAccountLines } from "@/lib/social/promote-accounts"

import { MediumArticleRecord } from "./medium-articles"
import { MediumNewPost, type NewArticleInput } from "./medium-new-post"

type MediumPostsView = (typeof MEDIUM_POST_VIEWS)[number]
type Lists = { articles: MediumArticleView[]; list: ListItemView[]; publications: MediumPublicationView[] }
const EMPTY: Lists = { articles: [], list: [], publications: [] }

const FIGURES: Figure[] = [
  { label: "Views", icon: EyeIcon },
  { label: "Reads", icon: ScrollTextIcon },
  { label: "Claps", icon: HandIcon },
  { label: "Responses", icon: MessageCircleReplyIcon },
]

const articleOf = (article: MediumArticleView): OwnPost => ({
  id: article.id,
  title: article.title || "Untitled article",
  kind: { label: "Article", icon: FileTextIcon },
  account: article.account ? `@${article.account.handle}` : null,
  status: ownPostStatus(article),
  figures: [article.views, article.reads, article.claps, article.responses],
  at: article.publishedAt ?? article.createdAt,
  toAnswer: article.toAnswer,
  live: article.status === "published" && !article.deletedAt,
  words: `${article.subtitle}\n${article.tags.join(" ")}`,
})

function placeOf(publication: MediumPublicationView): Place {
  const writers = publication.writers.map((writer) => `@${writer.handle}`).join(", ")
  return {
    id: publication.id,
    name: publication.name || publication.slug,
    description: publication.description,
    url: mediumPublicationUrl(publication.slug),
    rules: publication.rules,
    readAt: publication.writersReadAt ?? publication.rulesReadAt,
    reading: publication.checking,
    fact: { value: writers || (publication.writersReadAt ? "None of your accounts" : "Not read yet"), known: Boolean(writers), sort: writers || "~" },
  }
}

/** "@jane: 2 of 5 are its own", with a warning once more than half of a list is the account's own. */
function ownCounts(list: ListItemView[]): string | undefined {
  const byAccount = new Map<string, { handle: string; own: number; all: number }>()
  for (const item of list) {
    if (item.status !== "added") continue
    const entry = byAccount.get(item.account.id) ?? { handle: item.account.handle, own: 0, all: 0 }
    entry.all += 1
    if (item.own) entry.own += 1
    byAccount.set(item.account.id, entry)
  }
  const counts = [...byAccount.values()]
  if (!counts.length) return undefined
  const advert = counts.some((entry) => entry.all >= 3 && entry.own * 2 > entry.all)
  return `${counts.map((entry) => `@${entry.handle}: ${entry.own} of ${entry.all} are its own`).join(" · ")}${advert ? " · More than half its own reads as an advert." : ""}`
}

/**
 * Medium on a project's page (`workspace/tasks/Medium/`): Posts, the accounts'
 * own articles with their numbers (parts 26, 31, 34 and 40), and Publications,
 * where they may write (parts 32 and 33). Finding other people's stories to
 * answer is Commenting's (`medium-commenting.tsx`).
 */
export function MediumPostsModule({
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
  tab: MediumPostsView | undefined
  search: OwnPostsSearch
  onSearch: (patch: OwnPostsPatch) => void
  /** Reads the project again, so the left panel's Medium count follows. */
  onProjectChanged: () => Promise<void>
}) {
  const guest = Boolean(usePromoGuest())
  const tab = asked ?? "articles"
  const [composing, setComposing] = React.useState(false)
  const [windowOpen, setWindowOpen] = React.useState<"ideas" | "lists" | null>(null)
  const scope = React.useMemo(() => [{ id: projectId, name: projectName }], [projectId, projectName])
  const readList = React.useCallback(
    async (): Promise<Lists> => (tab === "articles" ? { ...EMPTY, ...(await loadMediumArticles(projectId)) } : { ...EMPTY, publications: await loadMediumPublications(projectId) }),
    [projectId, tab]
  )
  const reads = useModuleReads<MediumModuleView, Lists, MediumFindDetail>({
    network: "medium-own",
    scope,
    listKey: tab,
    empty: EMPTY,
    off: guest,
    readView: loadMediumModule,
    readList,
    openPost: null,
    readPost: null,
    describeError: getMediumErrorMessage,
    onChanged: onProjectChanged,
  })
  const { anyView: view, refresh } = reads
  const work = useRecordWork({ describeError: getMediumErrorMessage, refresh })
  const lists = reads.loading ? EMPTY : reads.list
  const { articles } = lists

  /** Starts an article and opens it. Throws what Medium's side refused, for the form that asked to say. */
  const start = async (input: NewArticleInput) => {
    const { id } = await startMediumArticle({ projectId, ...input })
    await refresh()
    onSearch({ tab: "articles", open: id })
  }

  const actionsOf = (id: string): RecordAction[] => {
    const article = articles.find((each) => each.id === id)
    if (!article) return []
    const { account } = article
    if (article.status === "published") {
      return [
        ...(article.url ? [{ tick: "open", label: "Open on Medium", short: "Open", icon: ExternalLinkIcon, act: () => void window.open(article.url, "_blank", "noopener,noreferrer") }] : []),
        ...(article.deletedAt
          ? []
          : [
              editPostAction({
                noun: "article",
                words: article.body,
                tip: "The account's browser types the new words over the old ones on Medium.",
                limit: null,
                save: (text) => work.work(article.id, () => changeOnMedium({ articleId: article.id, action: "edit", text, title: article.title })),
                describeError: getMediumErrorMessage,
              }),
              ...(account
                ? [
                    {
                      tick: "list",
                      label: `Put it on @${account.handle}'s Medium list`,
                      short: "List",
                      icon: BookmarkPlusIcon,
                      act: () => work.act(article.id, () => addToMediumList({ accountId: account.id, articleId: article.id })),
                    },
                  ]
                : []),
              askAction({
                tick: "delete",
                label: "Delete from Medium",
                short: "Delete",
                icon: Trash2Icon,
                destructive: true,
                title: `Delete ${askedName(article.title, "this article")} from Medium?`,
                description: "The account's browser deletes it on Medium, which can't be undone. Content keeps its record and its numbers.",
                confirmLabel: "Delete article",
                describeError: getMediumErrorMessage,
                work: () => work.work(article.id, () => changeOnMedium({ articleId: article.id, action: "delete" })),
              }),
            ]),
      ]
    }
    if (article.status === "waiting") return []
    return [
      askAction({
        tick: "delete-draft",
        label: "Delete",
        icon: Trash2Icon,
        destructive: true,
        title: `Delete ${askedName(article.title, "this draft")}?`,
        description: "It never went to Medium, so it is only deleted here. This can't be undone.",
        confirmLabel: "Delete draft",
        describeError: getMediumErrorMessage,
        work: async () => {
          if (search.open === article.id) onSearch({ open: undefined })
          await work.work(article.id, () => deleteMediumArticleDraft(article.id))
        },
      }),
    ]
  }

  const windows = (
    <>
      {windowOpen === "ideas" ? (
        <PostIdeasDropdown
          title="Article ideas"
          ask={async () => (await askMediumArticleIdeas(projectId)).map((idea) => ({ key: idea.title, question: idea.title, about: `Answers: ${idea.answers}` }))}
          describeError={getMediumErrorMessage}
          onPick={(idea) => start({ about: idea.question, accountId: null })}
          onClose={() => setWindowOpen(null)}
        />
      ) : null}
      {windowOpen === "lists" ? (
        <PublicListsDropdown
          title="On the accounts' Medium lists"
          tip="Good stories your accounts put on their public Medium lists. Put one there from its panel in Commenting, or an article of yours from its own."
          note={ownCounts(lists.list)}
          rows={lists.list.map((item) => ({ id: item.id, name: item.title, url: item.storyUrl, account: `@${item.account.handle}`, status: item.status, why: item.lastError }))}
          onClose={() => setWindowOpen(null)}
        />
      ) : null}
    </>
  )

  return (
    <OwnPostsFrame
      name="Medium"
      tab={tab}
      choices={MEDIUM_POST_VIEWS.map((value) => ({ value, label: MEDIUM_VIEW_WORDS[value] }))}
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
        const shared = { loading: reads.loading, error: reads.listError, onRetry: () => void reads.refreshList(), search, frame, work, describeError: getMediumErrorMessage }
        if (tab === "publications") {
          return (
            <PlacesList
              {...shared}
              name="content-medium-publications"
              networkName="Medium"
              noun={{ one: "publication", many: "publications" }}
              icon={BookOpenIcon}
              factLabel="Writers"
              rows={lists.publications.map(placeOf)}
              windows={null}
              tabs={tabs}
              projectMenu={{ jobs }}
              notice={notice}
              adding={{
                label: "Its address on Medium",
                placeholder: "medium.com/better-programming",
                refusal: (address) => (address.trim() ? null : "Type the publication's address on Medium first."),
                add: async (slug) => (await changeMediumPublication({ change: "add", projectId, slug })).checkRefused ?? "",
              }}
              read={{ label: "Read again", job: (id) => changeMediumPublication({ change: "check", publicationId: id }) }}
              saveRules={(id, rules) => changeMediumPublication({ change: "rules", publicationId: id, rules })}
              remove={(id) => changeMediumPublication({ change: "remove", publicationId: id })}
              rulesTip="Read from the story the publication's menu links as its submission guidelines, or pasted here. The AI is given them before it writes an article for this publication."
              removeWords="It leaves this list and the Publication menu where an article is written. Rules pasted by hand go with it. Nothing changes on Medium."
            />
          )
        }
        return (
          <OwnPostsList
            {...shared}
            name="content-medium-posts"
            networkName="Medium"
            noun={{ one: "post", many: "posts" }}
            figures={FIGURES}
            rows={articles.map(articleOf)}
            windows={windows}
            tabs={tabs}
            notice={notice}
            newPost={<MediumNewPost open={composing} onOpenChange={setComposing} projectId={projectId} accounts={view?.accounts ?? []} onCreate={start} />}
            onNewPost={() => setComposing(true)}
            projectMenu={{
              jobs,
              actions: {
                title: "Posts",
                items: [
                  { label: "Article ideas", icon: <LightbulbIcon className="size-4" />, onClick: () => setWindowOpen("ideas") },
                  { label: "On the accounts' Medium lists", icon: <ListIcon className="size-4" />, onClick: () => setWindowOpen("lists") },
                ],
              },
            }}
            accounts={
              <PromoteAccountsPanel
                network="medium"
                accounts={view ? promoteAccountLines("medium", view.accounts, lastPostByAccount(articles.map((article) => ({ account: article.account, postedAt: article.publishedAt })))) : null}
              />
            }
            actionsOf={actionsOf}
            check={(ids) => checkMediumNow({ articleIds: ids })}
            record={(id, actions) => {
              const article = articles.find((each) => each.id === id)
              return article ? (
                <MediumArticleRecord key={id} projectId={projectId} row={articleOf(article)} article={article} accounts={view?.accounts ?? []} publications={view?.publications ?? []} figures={FIGURES} actions={actions} onChanged={refresh} />
              ) : null
            }}
          />
        )
      }}
    </OwnPostsFrame>
  )
}
