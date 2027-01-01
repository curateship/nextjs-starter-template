import { AlertTriangleIcon, BriefcaseIcon, MailIcon, MessageCircleReplyIcon, MoonIcon, SparklesIcon, ThumbsUpIcon, UserPlusIcon, UsersIcon } from "lucide-react"
import { Link } from "@tanstack/react-router"

import { textLinkClassName } from "@/components/content-app/text-link"
import { LINKEDIN_KEYWORDS } from "@/components/content-app/commenting-keyword-networks"
import { PropertyFact, PropertyMenuRow } from "@/components/shared/property-rows"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import { type CommentingDef, type FoundPost, type PostChip, rowKey, type SentRow, type WaitingAnswer } from "@/components/social/commenting/commenting-types"
import { BehaviourLink } from "@/components/social/commenting/posts-list"
import {
  changeLinkedinHidden,
  changeOnLinkedin,
  checkLinkedinNow,
  dealWithFailedLinkedinComment,
  getLinkedinErrorMessage,
  loadLinkedinComments,
  loadLinkedinFindDetail,
  loadLinkedinFinds,
  loadLinkedinModule,
  loadLinkedinToday,
  searchAllLinkedin,
  setLinkedinCommentExample,
  setLinkedinStatus,
  type LinkedinCommentView,
  type LinkedinFindDetail,
  type LinkedinFindView,
  type LinkedinModuleView,
} from "@/lib/api/social/linkedin"
import type { ScopeProject } from "@/lib/content-app/every-project"
import { LINKEDIN_COMMENT_CHARS, LINKEDIN_MARK_WORDS, LINKEDIN_TIDY_AFTER_HOURS } from "@/lib/social/linkedin/options"

import { LinkedinIncomingAnswer } from "./linkedin-comments"
import { LinkedinConnectForm } from "./linkedin-connect-form"
import { LinkedinFindPanel } from "./linkedin-find-panel"
import { LinkedinIdeas } from "./linkedin-ideas"
import { LinkedinPeopleList } from "./linkedin-people"
import { BuyerTitlesDropdown, GroupsDropdown } from "./linkedin-windows"
import { linkedinAccountName, linkedinPostTitle } from "./linkedin-words"

const TIDY_DAYS = LINKEDIN_TIDY_AFTER_HOURS / 24

export type LinkedinAnswerBox = Omit<React.ComponentProps<typeof LinkedinIncomingAnswer>, "onChanged">
type Sent = SentRow<LinkedinAnswerBox> & { row: LinkedinCommentView }

function chipsOf(find: LinkedinFindView): PostChip[] {
  return [
    ...(find.matchedTitle ? [{ words: `Sells to: ${find.matchedTitle}`, kind: "buyer" as const }] : []),
    ...(find.named ? [{ words: LINKEDIN_MARK_WORDS[find.named], kind: "mark" as const }] : []),
    ...(find.watched ? [{ words: "Watched", kind: "watched" as const }] : []),
    ...(find.feedAccount ? [{ words: `From ${find.feedAccount.handle ? `in/${find.feedAccount.handle}` : "an account"}'s feed`, kind: "feed" as const }] : []),
  ]
}

const postOf = (find: LinkedinFindView, project: ScopeProject): FoundPost => ({
  id: find.id,
  title: linkedinPostTitle(find),
  by: find.author.name || "Someone",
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
  figures: [find.reactions, find.comments],
  hides: [{ kind: "writer", label: `Hide ${find.author.name || "this writer"}` }],
})

const KINDS: Record<LinkedinCommentView["kind"], string> = { comment: "Comment", reply: "Reply", answer: "Answer" }

const CONNECT_WORDS: Record<NonNullable<LinkedinCommentView["connect"]>, string> = { waiting: "On its way", sent: "Sent", failed: "Failed" }

function sentOf(row: LinkedinCommentView, project: ScopeProject): Sent {
  const { account } = row
  // The LinkedIn app on a phone neither edits nor deletes; those need a browser account.
  const changeable = row.status === "posted" && !row.deletedAt && account !== null && !account.onPhone
  return {
    row,
    id: row.id,
    projectId: project.id,
    projectName: project.name,
    kind: row.asPageId ? `${KINDS[row.kind]}, as a company page` : KINDS[row.kind],
    title: (row.replyTo ? `${row.replyTo.name}: ${row.replyTo.text}` : row.targetText).replace(/\s+/g, " ").trim().slice(0, 160) || `A post by ${row.targetName || "someone"}`,
    text: row.text,
    account: account ? linkedinAccountName(account.handle) : null,
    target: { label: row.kind === "comment" ? "Post by" : "Comment by", value: row.targetName || "Someone", words: row.replyTo?.text ?? row.targetText, url: row.targetUrl },
    status: row.status,
    stillVisible: row.stillVisible,
    lastError: row.lastError,
    mayHaveLanded: row.mayHaveLanded,
    canRetry: !(row.mayHaveLanded && account?.onPhone),
    sentAt: row.postedAt ?? row.createdAt,
    checkedAt: row.checkedAt,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    figures: [row.reactions, row.replyCount],
    toAnswer: row.toAnswer,
    url: row.commentUrl,
    similarTo: row.similarTo,
    facts: row.helpOnly ? [{ label: "Help only", value: "Never names the product" }] : [],
    editLimit: changeable ? LINKEDIN_COMMENT_CHARS : null,
    canDelete: changeable,
    answers:
      row.incoming?.map((item) => ({
        id: item.id,
        projectId: project.id,
        projectName: project.name,
        who: item.name || "Someone",
        text: item.text,
        about: row.text,
        account: account ? linkedinAccountName(account.handle) : "",
        postedAt: item.postedAt,
        answered: item.answered,
        url: null,
        opens: null,
        box: account ? { projectId: project.id, accountId: account.id, handle: account.handle, under: { commentRowId: row.id }, mine: row.text, item, answered: item.answered } : null,
      })) ?? null,
  }
}
const viewOf = (row: SentRow<LinkedinAnswerBox>) => (row as Sent).row

/** A comment in the AI's examples of the account's voice, and the connection request it led to. */
function LinkedinSentLines({ row: sent, work }: { row: SentRow<LinkedinAnswerBox>; work: RecordWork }) {
  const row = viewOf(sent)
  return (
    <>
      {row.status === "posted" && row.kind !== "answer" ? (
        <PropertyMenuRow
          icon={<SparklesIcon />}
          label="Voice example"
          tip="The comments people liked most are shown to the AI as the account's voice. Off keeps this one out."
          value={row.notExample ? "Off" : "On"}
          options={[
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ]}
          selected={row.notExample ? "off" : "on"}
          busy={work.busy}
          onPick={(next) => work.act(row.id, () => setLinkedinCommentExample(row.id, next === "off"))}
        />
      ) : null}
      {row.connect ? <PropertyFact icon={<UserPlusIcon />} label="Connection" value={`Request ${CONNECT_WORDS[row.connect].toLowerCase()}`} tone={row.connect === "failed" ? "wrong" : "plain"} /> : null}
    </>
  )
}

/** LinkedIn in Commenting: its reads, its words and its changes (`commenting-module.tsx`). */
export const LINKEDIN_COMMENTING: CommentingDef<LinkedinModuleView, LinkedinFindDetail, LinkedinAnswerBox> = {
  network: "linkedin",
  name: "LinkedIn",
  tabs: { new: "new", replied: "commented", skipped: "skipped", today: "today", sent: "comments" },
  post: { one: "post", many: "posts" },
  reply: { one: "comment", many: "comments" },
  figures: [
    { label: "Reactions", icon: ThumbsUpIcon },
    { label: "Comments", icon: MessageCircleReplyIcon },
  ],
  sentFigures: [
    { label: "Reactions", icon: ThumbsUpIcon },
    { label: "Replies", icon: MessageCircleReplyIcon },
  ],
  describeError: getLinkedinErrorMessage,
  keywords: LINKEDIN_KEYWORDS,
  readView: loadLinkedinModule,
  readPosts: async (project, { keywordId, tab, words }) =>
    (await loadLinkedinFinds({ projectId: project.id, keywordId, tab: tab === "replied" ? "commented" : tab, search: words || undefined })).map((find) => postOf(find, project)),
  readPost: (id, speaker) => loadLinkedinFindDetail(id, speaker?.accountId ?? null),
  readToday: async (project) => {
    const today = await loadLinkedinToday(project.id)
    return {
      posts: today.strong.map((find) => postOf(find, project)),
      answers: today.toAnswer.map((row): WaitingAnswer<LinkedinAnswerBox> => {
        const { under, incoming } = row
        const [kind, id] = "commentRowId" in under ? ["comment", under.commentRowId] : ["post", under.postRowId]
        return {
          id: rowKey(kind, id, incoming.id),
          projectId: project.id,
          projectName: project.name,
          who: incoming.name || "Someone",
          text: incoming.text,
          about: row.about,
          account: linkedinAccountName(row.account),
          postedAt: incoming.postedAt,
          answered: false,
          url: null,
          opens: kind === "comment" ? { sent: id } : { own: id, tab: "posts" },
          box: row.accountId ? { projectId: project.id, accountId: row.accountId, handle: row.account, under, mine: row.mine, item: incoming } : null,
        }
      }),
    }
  },
  readSent: async (project, list) => (await loadLinkedinComments(project.id, list)).map((row) => sentOf(row, project)),
  replied: (view) => view.counts.commented,
  canSearch: (view) => view.searchers.length > 0,
  emptyLine: `No posts to look at. They show here as the keywords are searched, and leave ${TIDY_DAYS} days after they went up. Type words in the search box to find older ones.`,
  searchLine: `Typed words also look through posts older than ${TIDY_DAYS} days.`,
  warnings: (views) => {
    const [view] = views
    if (!view) return []
    const codes = views
      .flatMap((each) => each.accounts)
      .filter((row) => row.codeAsked)
      .map((row) => (
        <span key={row.id} className="flex items-start gap-2">
          <MailIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>
            LinkedIn emailed {row.handle ? linkedinAccountName(row.handle) : `the account in ${row.runsIn ?? "its browser"}`} a code and waits for it.{" "}
            {row.onPhone ? (
              "Type it into the LinkedIn app through the phone's screen on the Anti Detect dashboard's Phones."
            ) : (
              <>
                Paste it in the account&apos;s settings on the{" "}
                <Link to="/admin/projects" search={{ section: "accounts", platform: "linkedin" }} className={textLinkClassName}>
                  Accounts dashboard
                </Link>{" "}
                within 15 minutes.
              </>
            )}
          </span>
        </span>
      ))
    if (!view.searchers.length) {
      return [
        ...codes,
        <span key="none" className="flex items-start gap-2 text-destructive">
          <AlertTriangleIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>
            There is no LinkedIn search account, so nothing on LinkedIn is read. Add one under LinkedIn in <BehaviourLink />.
          </span>
        </span>,
      ]
    }
    return [
      ...codes,
      ...view.searchers
        .filter((searcher) => searcher.stoppedReason)
        .map((searcher) => (
          <span key={searcher.id} className="flex items-start gap-2">
            <MoonIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            The search account {searcher.slug ? `in/${searcher.slug}` : searcher.profileName} rests today. {searcher.stoppedReason}
          </span>
        )),
    ]
  },
  notice: (view) =>
    view.searchers.length ? view.searchers.map((searcher) => `${searcher.slug ? `in/${searcher.slug}` : searcher.profileName}: ${searcher.viewsToday} of ${searcher.viewsPerDay} views today`).join(" · ") : null,
  skip: (ids) => setLinkedinStatus(ids, "skipped"),
  keptNames: ["linkedin-comment", "linkedin-comment-under"],
  hide: (findId) => changeLinkedinHidden({ change: "hide", findId }),
  hidden: (view) => view.hidden.map((row) => ({ id: row.id, name: row.name || row.slug })),
  hiddenWords: { title: "Hidden writers", none: "Nobody hidden. Hide a writer from one of their posts." },
  show: (hiddenId) => changeLinkedinHidden({ change: "show", hiddenId }),
  spendParts: (view) => [
    { label: "Comments", cents: view.spend.parts.comments },
    { label: "Posts and newsletters", cents: view.spend.parts.posts },
    { label: "Ideas", cents: view.spend.parts.ideas },
    { label: "Connection notes", cents: view.spend.parts.people },
  ],
  searchAll: searchAllLinkedin,
  ideas: { title: "Search word and people ideas", tip: "From the project's description. Add the ones worth searching or watching.", Draw: LinkedinIdeas },
  windows: [
    { key: "buyers", label: "Who we sell to", icon: BriefcaseIcon, question: "Each project sells to its own job titles. Whose are they?", Draw: BuyerTitlesDropdown },
    { key: "groups", label: "Groups", icon: UsersIcon, question: "Each project posts in its own groups. Whose do you want?", Draw: GroupsDropdown },
  ],
  check: (ids) => checkLinkedinNow({ commentRowIds: ids }),
  edit: (commentRowId, text) => changeOnLinkedin({ commentRowId, action: "edit", text }),
  remove: (commentRowId) => changeOnLinkedin({ commentRowId, action: "delete" }),
  deal: dealWithFailedLinkedinComment,
  sentActions: (sent, work) => {
    const row = viewOf(sent)
    const { account } = row
    // Somebody LinkedIn named a page for; a company page's post is refused with why when Send is clicked.
    if (!account || row.status !== "posted" || row.deletedAt || row.kind === "answer" || row.connect || !row.targetSlug) return []
    return [
      {
        tick: "connect",
        label: `Connect with ${row.targetName || "the writer"}`,
        short: "Connect",
        icon: UserPlusIcon,
        view: (dropdown) => (
          <LinkedinConnectForm {...dropdown} accountId={account.id} accountName={linkedinAccountName(account.handle)} personName={row.targetName} from={{ commentRowId: row.id }} onSent={() => work.refresh().then(() => undefined)} />
        ),
      },
    ]
  },
  SentLines: LinkedinSentLines,
  more: { view: "people", label: "People", count: (view) => view.counts.invites, Draw: LinkedinPeopleList },
  PostPanel: LinkedinFindPanel,
  AnswerBox: LinkedinIncomingAnswer,
}
