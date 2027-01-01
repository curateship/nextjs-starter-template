import { AlertTriangleIcon, EyeIcon, HeartIcon, MessageCircleReplyIcon, MoonIcon } from "lucide-react"

import { X_KEYWORDS } from "@/components/content-app/commenting-keyword-networks"
import { type CommentingDef, type FoundPost, type PostChip, rowKey, type SentRow, type WaitingAnswer } from "@/components/social/commenting/commenting-types"
import { BehaviourLink } from "@/components/social/commenting/posts-list"
import {
  changeOnX,
  changeXHidden,
  checkXNow,
  dealWithFailedXReply,
  getXErrorMessage,
  loadXFindDetail,
  loadXFinds,
  loadXModule,
  loadXReplies,
  loadXToday,
  searchAllX,
  setXStatus,
  type XFindDetail,
  type XFindView,
  type XModuleView,
  type XReplyView,
} from "@/lib/api/social/x"
import type { ScopeProject } from "@/lib/content-app/every-project"
import { X_MARK_WORDS, X_TIDY_AFTER_HOURS, xLength, xPostLimit } from "@/lib/social/x/options"

import { XFindPanel } from "./x-find-panel"
import { XIdeas } from "./x-ideas"
import { XIncomingAnswer } from "./x-replies"
import { authorWords, xPostTitle } from "./x-words"

export type XAnswerBox = Omit<React.ComponentProps<typeof XIncomingAnswer>, "onChanged">

function chipsOf(find: XFindView): PostChip[] {
  return [
    ...(find.named ? [{ words: X_MARK_WORDS[find.named], kind: "mark" as const }] : []),
    ...(find.watched ? [{ words: "Watched", kind: "watched" as const }] : []),
  ]
}

const postOf = (find: XFindView, project: ScopeProject): FoundPost => ({
  id: find.id,
  title: xPostTitle(find),
  by: authorWords(find),
  projectId: project.id,
  projectName: project.name,
  postedAt: find.postedAt,
  band: find.band,
  rank: find.rank,
  reason: find.reason,
  status: find.status,
  url: find.url,
  chips: chipsOf(find),
  keywords: find.keywords,
  figures: [find.views, find.likes, find.replies],
  hides: [{ kind: "writer", label: `Hide @${find.author.handle}` }],
})

const KINDS: Record<XReplyView["kind"], string> = { reply: "Reply", quote: "Quote", answer: "Answer" }

/** One reply or quote as the shared list and record show it. */
function sentOf(row: XReplyView, project: ScopeProject): SentRow<XAnswerBox> {
  const { account } = row
  const up = row.status === "posted" && !row.deletedAt
  return {
    id: row.id,
    projectId: project.id,
    projectName: project.name,
    kind: KINDS[row.kind],
    title: row.replyTo ? `@${row.replyTo.handle}: ${row.replyTo.text}`.slice(0, 160) : row.targetText.replace(/\s+/g, " ").trim().slice(0, 160) || `A post by @${row.targetHandle}`,
    text: row.text,
    account: account ? `@${account.handle}` : null,
    target: { label: "Post by", value: `@${row.targetHandle}`, words: row.replyTo?.text ?? row.targetText, url: row.targetUrl },
    status: row.status,
    stillVisible: row.stillVisible,
    lastError: row.lastError,
    mayHaveLanded: row.mayHaveLanded,
    canRetry: !(row.mayHaveLanded && account?.onPhone),
    sentAt: row.postedAt ?? row.createdAt,
    checkedAt: row.checkedAt,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    figures: [row.views, row.likes, row.replyCount],
    toAnswer: row.toAnswer,
    url: row.postUrl,
    similarTo: row.similarTo,
    facts: row.helpOnly ? [{ label: "Help only", value: "Never names the product" }] : [],
    editLimit: up && row.canEdit ? xPostLimit(account?.paid ?? false) : null,
    canDelete: up && account !== null,
    answers:
      row.incoming?.map((item) => ({
        id: item.id,
        projectId: project.id,
        projectName: project.name,
        who: item.name ? `${item.name} @${item.handle}` : `@${item.handle}`,
        text: item.text,
        about: row.text,
        account: account ? `@${account.handle}` : "",
        postedAt: item.postedAt,
        answered: item.answered,
        url: null,
        opens: null,
        box: account ? { projectId: project.id, accountId: account.id, handle: account.handle, paid: account.paid, under: { replyId: row.id }, mine: row.text, item, answered: item.answered } : null,
      })) ?? null,
  }
}

/** X in Commenting: its reads, its words and its changes (`commenting-module.tsx`). */
export const X_COMMENTING: CommentingDef<XModuleView, XFindDetail, XAnswerBox> = {
  network: "x",
  name: "X",
  tabs: { new: "new", replied: "replied", skipped: "skipped", today: "today", sent: "replies" },
  post: { one: "post", many: "posts" },
  reply: { one: "reply", many: "replies" },
  figures: [
    { label: "Views", icon: EyeIcon },
    { label: "Likes", icon: HeartIcon },
    { label: "Replies", icon: MessageCircleReplyIcon },
  ],
  sentFigures: [
    { label: "Views", icon: EyeIcon },
    { label: "Likes", icon: HeartIcon },
    { label: "Replies", icon: MessageCircleReplyIcon },
  ],
  describeError: getXErrorMessage,
  keywords: X_KEYWORDS,
  readView: loadXModule,
  readPosts: async (project, { keywordId, tab, words }) => (await loadXFinds({ projectId: project.id, keywordId, tab, search: words || undefined })).map((find) => postOf(find, project)),
  readPost: loadXFindDetail,
  readToday: async (project) => {
    const today = await loadXToday(project.id)
    return {
      posts: today.strong.map((find) => postOf(find, project)),
      answers: today.toAnswer.map((row): WaitingAnswer<XAnswerBox> => {
        const { under, incoming, from } = row
        const [kind, id] = "replyId" in under ? ["reply", under.replyId] : "postRowId" in under ? ["post", under.postRowId] : ["mention", under.mentionId]
        return {
          id: rowKey(kind, id, incoming.id),
          projectId: project.id,
          projectName: project.name,
          who: `@${incoming.handle}`,
          text: incoming.text,
          about: kind === "mention" ? "" : row.about,
          account: row.account ? `@${row.account}` : "",
          postedAt: incoming.postedAt,
          answered: false,
          url: null,
          opens: kind === "reply" ? { sent: id } : { own: id, tab: kind === "post" ? "posts" : "mentions" },
          box: from ? { projectId: project.id, accountId: from.accountId, handle: row.account, paid: from.paid, under, mine: row.mine, item: { ...incoming, name: "", mention: kind === "mention" } } : null,
        }
      }),
    }
  },
  readSent: async (project, list) => (await loadXReplies(project.id, list)).replies.map((row) => sentOf(row, project)),
  replied: (view) => view.counts.replied,
  canSearch: (view) => view.searchers.length > 0,
  emptyLine: `No posts to look at. They show here as the keywords are searched, and leave ${X_TIDY_AFTER_HOURS} hours after they went up. Type words in the search box to find older ones.`,
  searchLine: `Typed words also look through posts older than ${X_TIDY_AFTER_HOURS} hours.`,
  warnings: (views) => {
    const [view] = views
    if (!view) return []
    if (!view.searchers.length) {
      return [
        <span key="none" className="flex items-start gap-2 text-destructive">
          <AlertTriangleIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>
            There is no X search account, so nothing on X is read. Add one under X in <BehaviourLink />.
          </span>
        </span>,
      ]
    }
    return view.searchers
      .filter((searcher) => searcher.stoppedReason)
      .map((searcher) => (
        <span key={searcher.id} className="flex items-start gap-2">
          <MoonIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          The search account {searcher.handle ? `@${searcher.handle}` : searcher.profileName} rests today. {searcher.stoppedReason}
        </span>
      ))
  },
  notice: (view) =>
    view.searchers.length ? view.searchers.map((searcher) => `${searcher.handle ? `@${searcher.handle}` : searcher.profileName}: ${searcher.viewsToday} of ${searcher.viewsPerDay} views today`).join(" · ") : null,
  skip: (ids) => setXStatus(ids, "skipped"),
  keptNames: ["x-reply", "x-reply-kind", "x-reply-under"],
  hide: (findId) => changeXHidden({ change: "hide", findId }),
  hidden: (view) => view.hidden.map((row) => ({ id: row.id, name: `@${row.handle}` })),
  hiddenWords: { title: "Hidden accounts", none: "None hidden. Hide an account from one of its posts." },
  show: (hiddenId) => changeXHidden({ change: "show", hiddenId }),
  spendParts: (view) => [
    { label: "Replies", cents: view.spend.parts.replies },
    { label: "Posts", cents: view.spend.parts.posts },
    { label: "Ideas", cents: view.spend.parts.ideas },
  ],
  searchAll: searchAllX,
  ideas: { title: "Search word and account ideas", tip: "From the project's description, and from what is trending on X. Add the ones worth searching.", Draw: XIdeas },
  check: (ids) => checkXNow({ replyIds: ids }),
  edit: (replyId, text) => changeOnX({ replyId, action: "edit", text }),
  lengthOf: xLength,
  remove: (replyId) => changeOnX({ replyId, action: "delete" }),
  deal: dealWithFailedXReply,
  PostPanel: XFindPanel,
  AnswerBox: XIncomingAnswer,
}
