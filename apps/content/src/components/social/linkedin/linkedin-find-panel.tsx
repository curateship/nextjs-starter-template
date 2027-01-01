import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  AlertTriangleIcon,
  CalendarIcon,
  ClockIcon,
  FolderIcon,
  LinkIcon,
  Loader2Icon,
  MessageCircleReplyIcon,
  RefreshCwIcon,
  Repeat2Icon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ThumbsUpIcon,
  Undo2Icon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { CharsOf } from "@/components/content-app/chars-of"
import { editedWhen } from "@/lib/content-app/edited-when"
import { PROPERTY_LINK, PropertyDate, PropertyFact } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { type PostPanelProps, sentStatus } from "@/components/social/commenting/commenting-types"
import { PostChips } from "@/components/social/commenting/post-chips"
import { Hint } from "@/components/social/hint"
import { POST_STATUS, PostRecord } from "@/components/social/post-record"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { getProjectErrorMessage, putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import { isString, keptKey, textFieldsOrNull, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import {
  checkLinkedinWords,
  draftLinkedinComments,
  getLinkedinErrorMessage,
  readLinkedinPostNow,
  rewriteLinkedinWords,
  saveLinkedinPostDraft,
  sendLinkedinComment,
  takeBackLinkedinComment,
  type LinkedinFindDetail,
  type LinkedinModuleView,
  type LinkedinRulesVerdict,
} from "@/lib/api/social/linkedin"
import { LINKEDIN_COMMENT_CHARS, LINKEDIN_DRAFTS_PER_PRESS, LINKEDIN_REWRITE_WORDS, LINKEDIN_REWRITES, LINKEDIN_TIDY_AFTER_HOURS } from "@/lib/social/linkedin/options"
import { linkedinPaceLine, linkedinPaceWarning, linkedinPostingRefusal, linkedinWaitingText } from "@/lib/social/linkedin/wording"
import { WORKDAY_WORDS } from "@/lib/social/linkedin/workday"
import { holdsLink } from "@/lib/social/x/options"
import { shortCount } from "@/lib/social/x/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { countWord } from "../x/x-words"
import { LinkedinAccountPicker } from "./linkedin-account-picker"
import { linkedinAccountName, linkedinFollowersText, linkedinPostTitle, writerWords } from "./linkedin-words"

type Under = { id: string; name: string; text: string }
const isUnder = textFieldsOrNull(["id", "name", "text"])

/**
 * One LinkedIn post in the right column, and the comment on it (parts 22 to
 * 27 and 33): the post, its top comments with Answer this instead, what the
 * picked account said before on posts like it, two drafts in its voice, Help
 * only, the three rewrites, the rules check, the characters against
 * LinkedIn's limit, and Post with ten seconds to take it back. Too similar
 * only warns (Tyler's answer), so Post still goes and the warning shows
 * afterwards. Nothing goes out until Post is pressed, and the comment waits
 * for the account's workday (part 7).
 */
export function LinkedinFindPanel({
  projectId,
  view,
  openId,
  row,
  post: find,
  loading,
  projectName,
  speaker,
  onSpeaker,
  actions,
  onChanged,
  onAccounts,
  onRetry,
}: PostPanelProps<LinkedinModuleView, LinkedinFindDetail>) {
  const navigate = useNavigate()
  const account = view?.accounts.find((each) => each.id === speaker?.accountId) ?? null
  // A page the account no longer runs, or a throwaway's, is never kept picked.
  const page = account?.important ? (account.pages.find((item) => item.pageId === speaker?.pageId) ?? null) : null
  const asPageId = page?.pageId ?? ""
  // A half-typed comment is kept per post, with the comment it answers, until it is sent or the post is skipped
  // (coming-back.md).
  const owner = useKeptOwner()
  const [text, setText, forgetText] = useKept(find ? keptKey("linkedin-comment", owner, find.id) : null, "", isString)
  const [under, setUnder, forgetUnder] = useKept<Under | null>(
    find ? keptKey("linkedin-comment-under", owner, find.id) : null,
    null,
    isUnder
  )
  const [fromDraft, setFromDraft] = React.useState<string | null>(null)
  const [helpOnly, setHelpOnly] = React.useState(false)
  const [busy, setBusy] = React.useState<null | "draft" | "check" | "post" | "read" | "rewrite" | "repost">(null)
  const [verdict, setVerdict] = React.useState<{ text: string; result: LinkedinRulesVerdict } | null>(null)
  const [undo, setUndo] = React.useState<{ commentRowId: string; text: string; until: number } | null>(null)
  const [similar, setSimilar] = React.useState("")
  const [clock, setClock] = React.useState(() => Date.now())

  // The countdown on Take it back, ticking only while one shows.
  React.useEffect(() => {
    if (!undo) return
    const timer = setInterval(() => {
      const now = Date.now()
      setClock(now)
      if (now >= undo.until) setUndo(null)
    }, 250)
    return () => clearInterval(timer)
  }, [undo])

  const title = row?.title ?? (find ? linkedinPostTitle(find) : "Post")
  if (!find) {
    return (
      <PostRecord network="linkedin" openId={openId} title={title} status={row ? POST_STATUS[row.status === "shortlisted" ? "new" : row.status] : null} details={null} loading={loading ? "Reading the post" : null} box={null} actions={actions}>
        <ErrorRow message="The post could not be read." onRetry={onRetry} />
      </PostRecord>
    )
  }

  const post = find
  const refusal = account ? linkedinPostingRefusal(account.posting, new Date(), account.posting.timeZone) : null
  const paceWarning = account ? linkedinPaceWarning(account.posting) : null
  const held = account?.held.find((item) => post.sentHere.some((row) => row.id === item.commentRowId)) ?? null
  const undoSeconds = undo ? Math.max(0, Math.ceil((undo.until - clock) / 1000)) : 0
  const length = text.trim().length
  const linked = holdsLink(text)
  const drafts = post.drafts.filter((draft) => !draft.rewrite).slice(0, LINKEDIN_DRAFTS_PER_PRESS)
  const otherFeed = post.feedAccount && account && post.feedAccount.id !== account.id

  async function run<T>(which: NonNullable<typeof busy>, action: () => Promise<T>): Promise<T | null> {
    setBusy(which)
    try {
      return await action()
    } catch (error) {
      showErrorToast(getLinkedinErrorMessage(error))
      return null
    } finally {
      setBusy(null)
    }
  }

  function send() {
    const words = text.trim()
    if (!words) {
      showErrorToast("Write the comment first, or click Write with AI.")
      return
    }
    if (!account) {
      showErrorToast("Pick an account under Comment as.")
      return
    }
    if (length > LINKEDIN_COMMENT_CHARS) {
      showErrorToast(`The comment is ${length} characters. LinkedIn takes ${LINKEDIN_COMMENT_CHARS}.`)
      return
    }
    if (linked) {
      showErrorToast("A comment never carries a link. Take the link out first.")
      return
    }
    void run("post", async () => {
      const sent = await sendLinkedinComment({
        findId: post.id,
        accountId: account.id,
        text: words,
        ...(under ? { underCommentId: under.id } : {}),
        helpOnly,
        ...(asPageId ? { asPageId } : {}),
        draftId: fromDraft,
      })
      if (sent.undoUntil) {
        setUndo({ commentRowId: sent.commentRowId, text: words, until: new Date(sent.undoUntil).getTime() })
        setClock(Date.now())
      }
      setSimilar(sent.similarTo)
      if (sent.similarTo) toast.warning(`It still goes. ${sent.similarTo}`)
      forgetText()
      forgetUnder()
      setFromDraft(null)
      setVerdict(null)
      await onChanged()
    })
  }

  function repost() {
    void run("repost", async () => {
      const saved = await saveLinkedinPostDraft({
        projectId,
        postRowId: null,
        accountId: account?.id ?? null,
        kind: "repost",
        text: "",
        title: "",
        pictureUrl: "",
        videoUrl: "",
        poll: null,
        tags: [],
        repostFindId: post.id,
        groupId: "",
        asPageId: "",
        source: "",
        scheduledFor: null,
      })
      await navigate({ to: "/admin/projects/$projectId", params: { projectId }, search: { network: "linkedin", tab: "posts", open: saved.postRowId } })
    })
  }

  const followers = linkedinFollowersText(post.author.followers)
  const offered: RecordAction[] = [
    ...actions.filter((action) => !action.destructive),
    { tick: "repost", label: "Repost with your thoughts on top", short: "Repost", icon: Repeat2Icon, busy: busy === "repost", act: repost },
    ...actions.filter((action) => action.destructive),
  ]

  return (
    <PostRecord
      network="linkedin"
      openId={openId}
      title={title}
      status={POST_STATUS[post.status === "shortlisted" ? "new" : post.status]}
      notice={post.canComment ? undefined : <RecordNotice>The writer turned comments off or limited them to connections, so it can&apos;t be answered.</RecordNotice>}
      loading={null}
      actions={offered}
      details={
        <>
          {projectName ? <PropertyFact icon={<FolderIcon />} label="Project" value={projectName} /> : null}
          <PropertyFact icon={<UserIcon />} label="By" value={writerWords(post)} tip={[writerWords(post), followers].filter(Boolean).join(" · ")} />
          <PropertyFact icon={<UsersIcon />} label="Followers" value={post.author.followers === null ? "Not read yet" : shortCount(post.author.followers)} tone={post.author.followers === null ? "empty" : "plain"} />
          <PropertyFact icon={<CalendarIcon />} label="Posted" value={post.postedAt ? <PropertyDate value={post.postedAt} time /> : "Unknown"} tone={post.postedAt ? "plain" : "empty"} tip={post.old ? `Older than ${LINKEDIN_TIDY_AFTER_HOURS / 24} days` : undefined} />
          <PropertyFact icon={<ThumbsUpIcon />} label="Reactions" value={shortCount(post.reactions)} />
          <PropertyFact icon={<MessageCircleReplyIcon />} label="Comments" value={shortCount(post.comments)} />
          <PropertyFact icon={<Repeat2Icon />} label="Reposts" value={shortCount(post.reposts)} />
          {post.link ? (
            <PropertyFact
              icon={<LinkIcon />}
              label="Link"
              value={
                <a href={post.link} target="_blank" rel="noreferrer" className={PROPERTY_LINK}>
                  {post.link}
                </a>
              }
            />
          ) : null}
          {post.keywords.length ? <PropertyFact icon={<SearchIcon />} label="Found by" value={post.keywords.join(", ")} tip={post.keywords.join(", ")} /> : null}
        </>
      }
      box={
      <div className="grid grid-cols-1 gap-3 border-t p-4">
        {drafts.length ? (
          <div className="grid grid-cols-2 gap-2">
            {drafts.map((draft) => (
              <Hint key={draft.id} label={draft.text}>
                <button
                  type="button"
                  onClick={() => {
                    setText(draft.text)
                    setFromDraft(draft.id)
                    setHelpOnly(draft.helpOnly)
                    setVerdict(null)
                    const top = post.topComments?.find((comment) => comment.id === draft.replyToId)
                    setUnder(top ? { id: top.id, name: top.name, text: top.text } : null)
                  }}
                  className={cn("h-16 overflow-hidden rounded-lg border bg-background p-2 text-left text-xs leading-relaxed", fromDraft === draft.id ? "border-foreground bg-muted" : null)}
                >
                  {draft.text}
                </button>
              </Hint>
            ))}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="linkedin-help-only" className="text-sm font-normal">
            Help only, never name the product
          </Label>
          <Switch id="linkedin-help-only" checked={helpOnly} onCheckedChange={setHelpOnly} />
        </div>

        {under ? (
          <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-2 text-xs">
            <span className="min-w-0 flex-1">
              <span className="text-muted-foreground">Replies to {under.name || "a comment"}&apos;s comment </span>&quot;{under.text.slice(0, 140)}&quot;
            </span>
            <Hint label="Comment on the post itself instead">
              <button type="button" aria-label="Comment on the post itself instead" className="shrink-0 text-muted-foreground hover:text-foreground" onClick={() => setUnder(null)}>
                <XIcon className="size-3.5" />
              </button>
            </Hint>
          </div>
        ) : null}

        {text.trim() ? (
          <div className="flex flex-wrap items-center gap-1">
            {LINKEDIN_REWRITES.map((how) => (
              <Button
                key={how}
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy !== null}
                onClick={() =>
                  void run("rewrite", async () => {
                    const rewritten = await rewriteLinkedinWords({ findId: post.id, text: text.trim(), how })
                    setText(rewritten.text)
                    setFromDraft(rewritten.id)
                    setVerdict(null)
                  })
                }
              >
                {LINKEDIN_REWRITE_WORDS[how]}
              </Button>
            ))}
          </div>
        ) : null}

        {verdict && verdict.text === text.trim() ? (
          verdict.result.ok ? (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <ShieldCheckIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              Breaks none of LinkedIn&apos;s rules, as far as the AI can tell.
            </p>
          ) : (
            <div className="grid gap-1 text-xs text-amber-700 dark:text-amber-400">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangleIcon className="size-3.5" aria-hidden="true" />
                LinkedIn&apos;s rules
              </p>
              <ul className="grid list-disc gap-0.5 pl-5">
                {verdict.result.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          )
        ) : null}

        {undo ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-start gap-1.5">
              <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Sending in {undoSeconds} {undoSeconds === 1 ? "second" : "seconds"}.
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void run("post", async () => {
                  await takeBackLinkedinComment(undo.commentRowId)
                  setText(undo.text)
                  setUndo(null)
                  setSimilar("")
                  await onChanged()
                })
              }
            >
              <Undo2Icon />
              Take it back
            </Button>
          </div>
        ) : null}

        {similar ? (
          <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangleIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>It still goes. {similar}</span>
          </p>
        ) : null}

        {held ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-start gap-1.5">
              <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {linkedinWaitingText(new Date(held.runAfter), account ? linkedinAccountName(account.handle) : null)}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void run("post", async () => {
                  await takeBackLinkedinComment(held.commentRowId)
                  await onChanged()
                })
              }
            >
              Cancel it
            </Button>
          </div>
        ) : null}

        {paceWarning ? (
          <p className="flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangleIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>{paceWarning}</span>
          </p>
        ) : null}

        {/* The label above the dropdown, as on Reddit, so the dropdown has the panel's whole width. */}
        <div className="grid min-w-0 gap-1.5">
          <Hint label={account ? linkedinPaceLine(account.posting) : null}>
            <span className="justify-self-start text-xs text-muted-foreground">Comment as</span>
          </Hint>
          <LinkedinAccountPicker
            accounts={view?.accounts ?? []}
            freeAccounts={view?.freeAccounts ?? []}
            selected={account ? { accountId: account.id, asPageId } : null}
            label="Comment as"
            onSelect={(next) => onSpeaker({ accountId: next.accountId, pageId: next.asPageId })}
            onAdd={async (added) => {
              try {
                await putAccountInProject(projectId, added)
                await onAccounts()
              } catch (failure) {
                showErrorToast(getProjectErrorMessage(failure))
              }
            }}
            onRemove={async (removed) => {
              try {
                await takeAccountOutOfProject(removed)
                if (removed === speaker?.accountId) onSpeaker(null)
                await onAccounts()
              } catch (failure) {
                showErrorToast(getProjectErrorMessage(failure))
              }
            }}
          />
        </div>

        <div className="@container/box grid grid-cols-1 rounded-lg border bg-background focus-within:ring-2 focus-within:ring-ring/50">
          <Textarea
            id="linkedin-comment-text"
            aria-label={under ? "What to reply to the comment" : "What to comment"}
            className="min-h-[calc(3lh+1rem)] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
            value={text}
            aria-invalid={length > LINKEDIN_COMMENT_CHARS || linked || undefined}
            onChange={(event) => {
              setText(event.target.value)
              setVerdict(null)
              const source = post.drafts.find((draft) => draft.id === fromDraft)
              if (source && source.text !== event.target.value) setFromDraft(null)
            }}
            placeholder={drafts.length ? "Pick a draft above, or write your comment" : "Write your comment"}
          />
          <div className="flex items-center gap-1 p-1.5">
            <Hint label={account?.voice ? `Write with AI, in the voice ${account.voice.name}` : "Write with AI. No voice picked for this account, so drafts are plain"}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Write with AI"
                disabled={busy !== null}
                onClick={() =>
                  void run("draft", async () => {
                    await draftLinkedinComments({
                      findId: post.id,
                      accountId: account?.id ?? null,
                      helpOnly,
                      ...(under ? { underCommentId: under.id } : {}),
                      ...(page ? { asPage: page.name } : {}),
                    })
                    await onChanged()
                  })
                }
              >
                {busy === "draft" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                <span className="hidden @[20rem]/box:inline">Write with AI</span>
              </Button>
            </Hint>
            {text.trim() ? (
              <Hint label="Check the words against LinkedIn's rules">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Check"
                  disabled={busy !== null}
                  onClick={() =>
                    void run("check", async () => {
                      const words = text.trim()
                      setVerdict({ text: words, result: await checkLinkedinWords({ projectId, text: words, isComment: true }) })
                    })
                  }
                >
                  {busy === "check" ? <Loader2Icon className="animate-spin" /> : <ShieldCheckIcon />}
                  <span className="hidden @[24rem]/box:inline">Check</span>
                </Button>
              </Hint>
            ) : null}
            <span className={cn("flex-1 text-right text-xs tabular-nums", length > LINKEDIN_COMMENT_CHARS ? "text-destructive" : "text-muted-foreground")}>
              <CharsOf used={length} max={LINKEDIN_COMMENT_CHARS} />
            </span>
            <Button type="button" size="sm" disabled={busy === "post"} onClick={send}>
              {busy === "post" ? <Loader2Icon className="animate-spin" /> : null}
              Post
            </Button>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          {under
            ? `A reply goes under that comment. ${WORKDAY_WORDS}.`
            : `The account likes the post a few seconds before it comments, as a person would. ${WORKDAY_WORDS}.`}
        </p>
        {linked ? (
          <p className="flex items-start gap-1.5 text-xs text-destructive">
            <AlertTriangleIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>A comment never carries a link. Take it out first.</span>
          </p>
        ) : null}
        {otherFeed ? (
          <p className="text-xs text-muted-foreground">
            This post came from {post.feedAccount?.handle ? `in/${post.feedAccount.handle}` : "another account"}&apos;s own feed, so only that account comments on it.
          </p>
        ) : null}
        {account && !account.handle ? (
          <p className="text-xs text-muted-foreground">This account is not signed in to LinkedIn yet. Sign it in, then click Check now on the Accounts dashboard.</p>
        ) : refusal ? (
          <p className="text-xs text-muted-foreground">{refusal}</p>
        ) : account && !account.posting.working && account.posting.nextWorkAt ? (
          <p className="text-xs text-muted-foreground">{linkedinWaitingText(new Date(account.posting.nextWorkAt), linkedinAccountName(account.handle))}</p>
        ) : null}
      </div>
      }
    >
      {row?.chips.length ? (
        <p className="flex flex-wrap gap-1.5">
          <PostChips chips={row.chips} />
        </p>
      ) : null}
      {post.text ? <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.text}</p> : <p className="text-sm text-muted-foreground">LinkedIn gave none of this post&apos;s words.</p>}

          <TopComments
            find={post}
            reading={post.reading || busy === "read"}
            under={under?.id ?? null}
            onRead={() =>
              void run("read", async () => {
                await readLinkedinPostNow(post.id)
                await onChanged()
              })
            }
            onAnswer={(comment) => setUnder(comment)}
          />

          {post.past.length ? (
            <div className="grid gap-2 border-t pt-4">
              <p className="text-xs font-medium text-muted-foreground">
                What {account ? linkedinAccountName(account.handle) : "your accounts"} said before on posts like this
              </p>
              {post.past.map((past) => (
                <div key={past.id} className="grid gap-1 rounded-lg bg-muted/50 p-3">
                  <p className="truncate text-xs text-muted-foreground">
                    On &quot;{past.targetText}&quot;{past.reactions !== null ? ` · ${past.reactions} ${countWord(past.reactions, "reaction", "reactions")}` : ""}
                  </p>
                  <p className="text-sm whitespace-pre-wrap break-words">{past.text}</p>
                </div>
              ))}
            </div>
          ) : null}

          {post.sentHere.length ? (
            <div className="grid gap-2 border-t pt-4">
              <p className="text-xs font-medium text-muted-foreground">Sent on this post</p>
              {post.sentHere.map((sent) => (
                <div key={sent.id} className="grid gap-1 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">
                    {sent.account ? linkedinAccountName(sent.account.handle) : "An account"} · {sent.kind === "reply" ? `Reply to ${sent.targetName || "a comment"}` : "Comment"} ·{" "}
                    {sentStatus(sent, "LinkedIn").label}
                  </p>
                  <p className="text-sm whitespace-pre-wrap break-words">{sent.text}</p>
                  {sent.status === "failed" ? <p className="text-xs text-destructive">{sent.lastError}</p> : null}
                  {sent.similarTo ? <p className="text-xs text-amber-700 dark:text-amber-400">{sent.similarTo}</p> : null}
                </div>
              ))}
            </div>
          ) : null}
    </PostRecord>
  )
}

/** The post's top comments, or a press to read them (part 22), each with Answer this instead (part 25). */
function TopComments({
  find,
  reading,
  under,
  onRead,
  onAnswer,
}: {
  find: LinkedinFindDetail
  reading: boolean
  under: string | null
  onRead: () => void
  onAnswer: (comment: Under) => void
}) {
  if (!find.topComments && reading) {
    return <LoadingRow label="Reading the comments" />
  }
  if (!find.topComments) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <p className="text-sm text-muted-foreground">
          {find.comments ? `${shortCount(find.comments)} ${find.comments === 1 ? "comment" : "comments"}, not read yet` : "No comments yet, as of the last search"}
        </p>
        <Button type="button" variant="outline" onClick={onRead}>
          Read the comments
        </Button>
      </div>
    )
  }
  const readAgain = (
    <Hint label="Read the post and its comments again now, through a search account">
      <Button type="button" size="sm" variant="ghost" disabled={reading} onClick={onRead}>
        {reading ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
        Read again
      </Button>
    </Hint>
  )
  if (!find.topComments.length) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <p className="text-sm text-muted-foreground">
          {find.comments ? "LinkedIn counts comments here, and none of them could be read." : "Nobody has commented. Yours would be the first."}
        </p>
        {readAgain}
      </div>
    )
  }
  return (
    <div className="grid gap-2 border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Top comments{find.readAt ? `, read ${editedWhen(find.readAt)}` : ""}. The AI adds something they do not say.
        </p>
        {readAgain}
      </div>
      {find.topComments.map((comment) => (
        <div key={comment.id} className={cn("grid gap-1 rounded-lg bg-muted/50 p-3", under === comment.id && "ring-2 ring-ring")}>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 truncate">{comment.headline ? `${comment.name}, ${comment.headline}` : comment.name || "Someone"}</span>
            <span className="inline-flex items-center gap-0.5">
              <ThumbsUpIcon className="size-3" aria-hidden="true" />
              {shortCount(comment.reactions)}
            </span>
          </p>
          <p className="text-sm whitespace-pre-wrap break-words">{comment.text}</p>
          <div>
            <Button type="button" size="sm" variant="ghost" onClick={() => onAnswer({ id: comment.id, name: comment.name, text: comment.text })}>
              <MessageCircleReplyIcon />
              Answer this instead
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
