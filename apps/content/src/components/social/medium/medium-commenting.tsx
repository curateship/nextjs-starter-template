import { AlertTriangleIcon, HandIcon, MessageCircleReplyIcon } from "lucide-react"

import { MEDIUM_KEYWORDS } from "@/components/content-app/commenting-keyword-networks"
import { type CommentingDef, type FoundPost, type PostChip, rowKey, type SentRow, type WaitingAnswer } from "@/components/social/commenting/commenting-types"
import { BehaviourLink } from "@/components/social/commenting/posts-list"
import {
  changeMediumHidden,
  changeOnMedium,
  checkMediumNow,
  dealWithFailedResponse,
  getMediumErrorMessage,
  loadMediumFindDetail,
  loadMediumFinds,
  loadMediumModule,
  loadMediumResponses,
  loadMediumToday,
  searchAllMedium,
  setMediumStatus,
  type MediumFindDetail,
  type MediumFindView,
  type MediumModuleView,
  type MediumResponseView,
} from "@/lib/api/social/medium"
import type { ScopeProject } from "@/lib/content-app/every-project"
import { MAX_RESPONSE_CHARS, MEDIUM_MARK_WORDS } from "@/lib/social/medium/options"

import { MediumIdeas } from "./medium-ideas"
import { IncomingAnswer } from "./medium-responses"
import { MediumStoryPanel } from "./medium-story-panel"

export type MediumAnswerBox = Omit<React.ComponentProps<typeof IncomingAnswer>, "onChanged">

const writerOf = (find: MediumFindView) => find.writer.name || (find.writer.handle ? `@${find.writer.handle}` : "Unknown")

function chipsOf(find: MediumFindView): PostChip[] {
  return [
    ...(find.named ? [{ words: MEDIUM_MARK_WORDS[find.named], kind: "mark" as const }] : []),
    ...(find.membersOnly ? [{ words: "Members only", kind: "locked" as const }] : []),
    ...(find.read ? [{ words: "Read in full", kind: "read" as const }] : []),
  ]
}

const postOf = (find: MediumFindView, project: ScopeProject): FoundPost => ({
  id: find.id,
  title: find.title,
  by: writerOf(find),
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
  figures: [find.claps, find.responseCount],
  hides: [{ kind: "writer", label: `Hide ${writerOf(find)}` }, ...(find.publication ? [{ kind: "publication", label: `Hide ${find.publication.name}` }] : [])],
})

function sentOf(row: MediumResponseView, project: ScopeProject): SentRow<MediumAnswerBox> {
  const { account } = row
  const up = row.status === "posted" && !row.deletedAt
  return {
    id: row.id,
    projectId: project.id,
    projectName: project.name,
    kind: row.isAnswer ? "Answer" : "Response",
    title: row.storyTitle || "A story with no title",
    text: row.text,
    account: account ? `@${account.handle}` : null,
    target: row.replyTo
      ? { label: "Answers", value: row.replyTo.writer ? `@${row.replyTo.writer}` : "A reader", words: row.replyTo.text, url: row.storyUrl }
      : { label: "Story", value: row.storyTitle || "A story with no title", words: "", url: row.storyUrl },
    status: row.status,
    stillVisible: row.stillVisible,
    lastError: row.lastError,
    mayHaveLanded: row.mayHaveLanded,
    canRetry: true,
    sentAt: row.postedAt ?? row.createdAt,
    checkedAt: row.checkedAt,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    figures: [row.claps, row.incoming?.length ?? null],
    toAnswer: row.toAnswer,
    url: row.responseUrl,
    similarTo: "",
    facts: [...(row.line ? [{ label: "The line", value: row.line }] : []), ...(row.helpOnly ? [{ label: "Help only", value: "Never names the product" }] : [])],
    editLimit: up ? MAX_RESPONSE_CHARS : null,
    canDelete: up,
    answers:
      row.incoming?.map((item) => ({
        id: item.id,
        projectId: project.id,
        projectName: project.name,
        who: item.writer ? `@${item.writer}` : "A reader",
        text: item.text,
        about: row.text,
        account: account ? `@${account.handle}` : "",
        postedAt: item.postedAt,
        answered: false,
        url: null,
        opens: null,
        box: account ? { projectId: project.id, accountId: account.id, under: { responseId: row.id }, title: row.storyTitle, mine: row.text, item } : null,
      })) ?? null,
  }
}

/** Medium in Commenting: its reads, its words and its changes (`commenting-module.tsx`). */
export const MEDIUM_COMMENTING: CommentingDef<MediumModuleView, MediumFindDetail, MediumAnswerBox> = {
  network: "medium",
  name: "Medium",
  tabs: { new: "new", replied: "replied", skipped: "skipped", today: "today", sent: "responses" },
  post: { one: "story", many: "stories" },
  reply: { one: "response", many: "responses" },
  figures: [
    { label: "Claps", icon: HandIcon },
    { label: "Responses", icon: MessageCircleReplyIcon },
  ],
  sentFigures: [
    { label: "Claps", icon: HandIcon },
    { label: "Replies", icon: MessageCircleReplyIcon },
  ],
  describeError: getMediumErrorMessage,
  keywords: MEDIUM_KEYWORDS,
  readView: loadMediumModule,
  readPosts: async (project, { keywordId, tab, words }) => (await loadMediumFinds({ projectId: project.id, keywordId, tab, search: words || undefined })).map((find) => postOf(find, project)),
  readPost: loadMediumFindDetail,
  readToday: async (project) => {
    const today = await loadMediumToday(project.id)
    return {
      posts: today.strong.map((find) => postOf(find, project)),
      answers: today.toAnswer.map((row): WaitingAnswer<MediumAnswerBox> => {
        const { under, incoming } = row
        const [kind, id] = "responseId" in under ? ["response", under.responseId] : ["article", under.articleId]
        return {
          id: rowKey(kind, id, incoming.id),
          projectId: project.id,
          projectName: project.name,
          who: incoming.writer ? `@${incoming.writer}` : "A reader",
          text: incoming.text,
          about: row.title,
          account: row.account ? `@${row.account}` : "",
          postedAt: incoming.postedAt,
          answered: false,
          url: null,
          opens: kind === "response" ? { sent: id } : { own: id, tab: "articles" },
          box: { projectId: project.id, accountId: row.accountId, under, title: row.title, mine: row.mine, item: incoming },
        }
      }),
    }
  },
  readSent: async (project, list) => (await loadMediumResponses(project.id, list)).map((row) => sentOf(row, project)),
  replied: (view) => view.counts.replied,
  canSearch: (view) => view.readerPicked,
  emptyLine: "No stories to look at. They show here as the keywords are searched.",
  searchLine: "",
  warnings: ([view]) =>
    !view || view.readerPicked
      ? []
      : [
          <span key="none" className="flex items-start gap-2 text-destructive">
            <AlertTriangleIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>
              There is no reader browser, so nothing is searched or read. Pick one in <BehaviourLink />.
            </span>
          </span>,
        ],
  notice: () => null,
  skip: (ids) => setMediumStatus(ids, "skipped"),
  keptNames: ["medium-response", "medium-response-line"],
  hide: (findId, kind) => changeMediumHidden({ change: "hide", findId, kind: kind === "publication" ? "publication" : "writer" }),
  hidden: (view) => view.hidden.map((row) => ({ id: row.id, name: row.kind === "writer" ? `@${row.value}` : row.name || row.value })),
  hiddenWords: { title: "Hidden writers", none: "None hidden. Hide a writer or a publication from one of its stories." },
  show: (hiddenId) => changeMediumHidden({ change: "show", hiddenId }),
  spendParts: (view) => [
    { label: "Responses", cents: view.spend.parts.responses },
    { label: "Articles", cents: view.spend.parts.articles },
    { label: "Covers", cents: view.spend.parts.covers },
  ],
  searchAll: searchAllMedium,
  ideas: { title: "Tag and publication ideas", tip: "From the project's description. Add the ones worth searching.", Draw: MediumIdeas },
  check: (ids) => checkMediumNow({ responseIds: ids }),
  edit: (responseId, text) => changeOnMedium({ responseId, action: "edit", text }),
  remove: (responseId) => changeOnMedium({ responseId, action: "delete" }),
  deal: dealWithFailedResponse,
  PostPanel: MediumStoryPanel,
  AnswerBox: IncomingAnswer,
}
