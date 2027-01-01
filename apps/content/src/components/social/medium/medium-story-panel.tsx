import * as React from "react"
import {
  AlertTriangleIcon,
  BookmarkPlusIcon,
  BookOpenIcon,
  CalendarIcon,
  ClockIcon,
  FolderIcon,
  HandIcon,
  Loader2Icon,
  MessageCircleReplyIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Undo2Icon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"

import { CharsOf } from "@/components/content-app/chars-of"
import { PropertyDate, PropertyFact } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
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
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import {
  addToMediumList,
  checkMediumWords,
  draftMediumResponses,
  getMediumErrorMessage,
  readMediumStoryNow,
  rewriteMediumWords,
  sendMediumResponse,
  takeBackMediumResponse,
  type MediumFindDetail,
  type MediumModuleView,
  type RulesVerdict,
} from "@/lib/api/social/medium"
import { MAX_RESPONSE_CHARS, RESPONSE_REWRITE_WORDS, RESPONSE_REWRITES } from "@/lib/social/medium/options"
import { mediumPaceLine, mediumPaceWarning, mediumPostingRefusal, mediumWaitingText } from "@/lib/social/medium/wording"
import { shortCount } from "@/lib/social/x/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { MediumAccountPicker } from "./medium-account-picker"

/**
 * One Medium story in the right column, and the response to it (parts 15 to
 * 25 and 34): the story's words, its top responses, what you said before on
 * stories like it, two drafts in the account's voice, the line a response
 * answers, Help only, the three rewrites, the rules check, and Post with ten
 * seconds to take it back. Nothing goes out until Post is pressed.
 */
export function MediumStoryPanel({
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
}: PostPanelProps<MediumModuleView, MediumFindDetail>) {
  const account = view?.accounts.find((each) => each.id === speaker?.accountId) ?? null
  // A half-typed response is kept per story, with the line it answers, until it is sent or the story is skipped
  // (coming-back.md).
  const owner = useKeptOwner()
  const [text, setText, forgetText] = useKept(find ? keptKey("medium-response", owner, find.id) : null, "", isString)
  const [line, setLine, forgetLine] = useKept(find ? keptKey("medium-response-line", owner, find.id) : null, "", isString)
  const [fromDraft, setFromDraft] = React.useState<string | null>(null)
  const [helpOnly, setHelpOnly] = React.useState(false)
  const [busy, setBusy] = React.useState<null | "draft" | "check" | "post" | "read" | "list" | "rewrite">(null)
  const [verdict, setVerdict] = React.useState<{ text: string; result: RulesVerdict } | null>(null)
  const [undo, setUndo] = React.useState<{ responseId: string; text: string; until: number } | null>(null)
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

  const title = row?.title ?? find?.title ?? "Story"
  if (!find) {
    return (
      <PostRecord network="medium" openId={openId} title={title} status={row ? POST_STATUS[row.status === "shortlisted" ? "new" : row.status] : null} details={null} loading={loading ? "Reading the story" : null} box={null} actions={actions}>
        <ErrorRow message="The story could not be read." onRetry={onRetry} />
      </PostRecord>
    )
  }

  const refusal = account ? mediumPostingRefusal(account.posting, new Date(), account.posting.timeZone) : null
  const postReason = !account
    ? "Pick an account under Comment as."
    : !account.handle
      ? "This account is not signed in to Medium yet. Sign it in, then click Check now on the Accounts dashboard."
      : refusal
  const paceWarning = account ? mediumPaceWarning(account.posting) : null
  const held = account?.held.find((item) => find.sentHere.some((row) => row.id === item.responseId)) ?? null
  const undoSeconds = undo ? Math.max(0, Math.ceil((undo.until - clock) / 1000)) : 0
  const story = find

  async function run<T>(which: NonNullable<typeof busy>, action: () => Promise<T>): Promise<T | null> {
    setBusy(which)
    try {
      return await action()
    } catch (error) {
      showErrorToast(getMediumErrorMessage(error))
      return null
    } finally {
      setBusy(null)
    }
  }

  // The actions its row has, and putting it on the picked account's Medium list.
  const offered: RecordAction[] = account?.handle
    ? [
        ...actions.filter((action) => !action.destructive),
        {
          tick: "list",
          label: `Put it on @${account.handle}'s Medium list`,
          short: "List",
          icon: BookmarkPlusIcon,
          act: () =>
            void run("list", async () => {
              await addToMediumList({ accountId: account.id, findId: story.id })
            }),
        },
        ...actions.filter((action) => action.destructive),
      ]
    : actions
  const by = story.writer.name || (story.writer.handle ? `@${story.writer.handle}` : "Unknown")

  return (
    <PostRecord
      network="medium"
      openId={openId}
      title={title}
      status={POST_STATUS[story.status === "shortlisted" ? "new" : story.status]}
      loading={null}
      actions={offered}
      details={
        <>
          {projectName ? <PropertyFact icon={<FolderIcon />} label="Project" value={projectName} /> : null}
          <PropertyFact icon={<UserIcon />} label="By" value={by} tip={story.writer.handle ? `@${story.writer.handle}` : undefined} />
          <PropertyFact icon={<UsersIcon />} label="Followers" value={story.writer.followers === null ? "Not read yet" : shortCount(story.writer.followers)} tone={story.writer.followers === null ? "empty" : "plain"} />
          {story.publication ? <PropertyFact icon={<BookOpenIcon />} label="Publication" value={story.publication.name} /> : null}
          <PropertyFact icon={<CalendarIcon />} label="Posted" value={story.postedAt ? <PropertyDate value={story.postedAt} time /> : "Unknown"} tone={story.postedAt ? "plain" : "empty"} />
          <PropertyFact icon={<HandIcon />} label="Claps" value={shortCount(story.claps)} />
          <PropertyFact icon={<MessageCircleReplyIcon />} label="Responses" value={shortCount(story.responseCount)} />
          {story.keywords.length ? <PropertyFact icon={<SearchIcon />} label="Found by" value={story.keywords.join(", ")} tip={story.keywords.join(", ")} /> : null}
        </>
      }
      box={
      <div className="grid grid-cols-1 gap-3 border-t p-4">
        {story.drafts.length ? (
          <div className="grid grid-cols-2 gap-2">
            {story.drafts.filter((draft) => !draft.rewrite).slice(0, 2).map((draft) => (
              <Hint key={draft.id} label={draft.text}>
                <button
                  type="button"
                  onClick={() => {
                    setText(draft.text)
                    setLine(draft.line)
                    setFromDraft(draft.id)
                    setHelpOnly(draft.helpOnly)
                  }}
                  className={cn(
                    "h-16 overflow-hidden rounded-lg border bg-background p-2 text-left text-xs leading-relaxed",
                    fromDraft === draft.id ? "border-foreground bg-muted" : null
                  )}
                >
                  {draft.text}
                </button>
              </Hint>
            ))}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="medium-help-only" className="text-sm font-normal">
            Help only, never name the product
          </Label>
          <Switch id="medium-help-only" checked={helpOnly} onCheckedChange={setHelpOnly} />
        </div>

        {line ? (
          <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-2 text-xs">
            <span className="min-w-0 flex-1">
              <span className="text-muted-foreground">Answers the line </span>&quot;{line}&quot;
            </span>
            <Hint label="Answer the story as a whole instead">
              <button type="button" aria-label="Answer the story as a whole instead" className="shrink-0 text-muted-foreground hover:text-foreground" onClick={() => setLine("")}>
                <XIcon className="size-3.5" />
              </button>
            </Hint>
          </div>
        ) : null}

        {text.trim() ? (
          <div className="flex flex-wrap items-center gap-1">
            {RESPONSE_REWRITES.map((how) => (
              <Button
                key={how}
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy !== null}
                onClick={() =>
                  void run("rewrite", async () => {
                    const rewritten = await rewriteMediumWords({ findId: story.id, text: text.trim(), how })
                    setText(rewritten.text)
                    setFromDraft(rewritten.id)
                    setVerdict(null)
                  })
                }
              >
                {RESPONSE_REWRITE_WORDS[how]}
              </Button>
            ))}
          </div>
        ) : null}

        {verdict && verdict.text === text.trim() ? (
          verdict.result.ok ? (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <ShieldCheckIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              Breaks none of Medium&apos;s rules, as far as the AI can tell.
            </p>
          ) : (
            <div className="grid gap-1 text-xs text-amber-700 dark:text-amber-400">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangleIcon className="size-3.5" aria-hidden="true" />
                Medium&apos;s rules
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
              onClick={() =>
                void run("post", async () => {
                  await takeBackMediumResponse(undo.responseId)
                  setText(undo.text)
                  setUndo(null)
                  await onChanged()
                })
              }
            >
              <Undo2Icon />
              Take it back
            </Button>
          </div>
        ) : null}

        {held ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-start gap-1.5">
              <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {mediumWaitingText(held.runAfter, account?.handle ?? null)}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void run("post", async () => {
                  await takeBackMediumResponse(held.responseId)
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
          <Hint label={account ? mediumPaceLine(account.posting) : null}>
            <span className="justify-self-start text-xs text-muted-foreground">Comment as</span>
          </Hint>
          <MediumAccountPicker
            accounts={view?.accounts ?? []}
            freeAccounts={view?.freeAccounts ?? []}
            selectedId={account?.id ?? null}
            label="Comment as"
            onSelect={(accountId) => onSpeaker({ accountId, pageId: "" })}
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
            onSignInQueued={() => void onChanged()}
          />
        </div>

        <div className="@container/box grid grid-cols-1 rounded-lg border bg-background focus-within:ring-2 focus-within:ring-ring/50">
          <Textarea
            id="medium-response-text"
            aria-label="What to respond"
            className="min-h-[calc(3lh+1rem)] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
            value={text}
            aria-invalid={text.length > MAX_RESPONSE_CHARS || undefined}
            onChange={(event) => {
              setText(event.target.value)
              setVerdict(null)
              const source = story.drafts.find((draft) => draft.id === fromDraft)
              if (source && source.text !== event.target.value) setFromDraft(null)
            }}
            placeholder={story.drafts.length ? "Pick a draft above, or write your response" : "Write your response"}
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
                    await draftMediumResponses({ findId: story.id, accountId: account?.id ?? null, helpOnly })
                    await onChanged()
                  })
                }
              >
                {busy === "draft" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                <span className="hidden @[20rem]/box:inline">Write with AI</span>
              </Button>
            </Hint>
            {text.trim() ? (
              <Hint label="Check the words against Medium's rules">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Check"
                  disabled={busy !== null}
                  onClick={() =>
                    void run("check", async () => {
                      const words = text.trim()
                      setVerdict({ text: words, result: await checkMediumWords({ projectId, text: words }) })
                    })
                  }
                >
                  {busy === "check" ? <Loader2Icon className="animate-spin" /> : <ShieldCheckIcon />}
                  <span className="hidden @[24rem]/box:inline">Check</span>
                </Button>
              </Hint>
            ) : null}
            <span className={cn("flex-1 text-right text-xs tabular-nums", text.length > MAX_RESPONSE_CHARS ? "text-destructive" : "text-muted-foreground")}>
              <CharsOf used={text.length} max={MAX_RESPONSE_CHARS} />
            </span>
            <Button
              type="button"
              size="sm"
              disabled={busy === "post"}
              onClick={() => {
                const words = text.trim()
                if (!words) {
                  showErrorToast("Write the response first, or click Write with AI.")
                  return
                }
                if (!account || postReason) {
                  if (postReason) showErrorToast(postReason)
                  return
                }
                if (words.length > MAX_RESPONSE_CHARS) {
                  showErrorToast(`The response is ${words.length} characters. Medium takes ${MAX_RESPONSE_CHARS}.`)
                  return
                }
                void run("post", async () => {
                  const sent = await sendMediumResponse({ findId: story.id, accountId: account.id, text: words, line, helpOnly, draftId: fromDraft })
                  if (sent.undoUntil) {
                    setUndo({ responseId: sent.responseId, text: words, until: new Date(sent.undoUntil).getTime() })
                    setClock(Date.now())
                  }
                  forgetText()
                  forgetLine()
                  setFromDraft(null)
                  setVerdict(null)
                  await onChanged()
                })
              }}
            >
              {busy === "post" ? <Loader2Icon className="animate-spin" /> : null}
              Post
            </Button>
          </div>
        </div>
        {postReason && account ? <p className="text-xs text-muted-foreground">{postReason}</p> : null}
      </div>
      }
    >
      {row?.chips.length ? (
        <p className="flex flex-wrap gap-1.5">
          <PostChips chips={row.chips} />
        </p>
      ) : null}
      {/* Medium often makes the subtitle from the story's first line; then it is said once, in the story. */}
      {story.subtitle && !story.text.startsWith(story.subtitle.replace(/…$/, "")) ? <p className="text-sm text-muted-foreground">{story.subtitle}</p> : null}
      {story.text ? (
        <div className="grid gap-3 text-sm leading-relaxed">
          {story.text.split(/\n\n+/).map((paragraph, index) => (
            <p key={index} className="whitespace-pre-wrap">
              {paragraph}
            </p>
          ))}
          {story.membersOnly ? <p className="text-xs text-muted-foreground">A members-only story: a stranger reads only this much of it.</p> : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Medium gave none of this story&apos;s words.</p>
      )}

          <TopResponses
            find={story}
            reading={story.reading || busy === "read"}
            onRead={() =>
              void run("read", async () => {
                await readMediumStoryNow(story.id)
                await onChanged()
              })
            }
          />

          {story.past.length ? (
            <div className="grid gap-2 border-t pt-4">
              <p className="text-xs font-medium text-muted-foreground">What you said before on stories like this</p>
              {story.past.map((past) => (
                <div key={past.id} className="grid gap-1 rounded-lg bg-muted/50 p-3">
                  <p className="truncate text-xs text-muted-foreground">On &quot;{past.storyTitle}&quot;{past.claps !== null ? ` · ${past.claps} claps` : ""}</p>
                  <p className="text-sm whitespace-pre-wrap">{past.text}</p>
                </div>
              ))}
            </div>
          ) : null}

          {story.sentHere.length ? (
            <div className="grid gap-2 border-t pt-4">
              <p className="text-xs font-medium text-muted-foreground">Sent on this story</p>
              {story.sentHere.map((sent) => (
                <div key={sent.id} className="grid gap-1 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">
                    {sent.account ? `@${sent.account.handle}` : "An account"} ·{" "}
                    {sentStatus(sent, "Medium").label}
                  </p>
                  <p className="text-sm whitespace-pre-wrap">{sent.text}</p>
                  {sent.status === "failed" ? <p className="text-xs text-destructive">{sent.lastError}</p> : null}
                </div>
              ))}
            </div>
          ) : null}
    </PostRecord>
  )
}

/** The story's top responses, or a press to read them (part 19). */
function TopResponses({ find, reading, onRead }: { find: MediumFindDetail; reading: boolean; onRead: () => void }) {
  if (!find.responses && reading) {
    return <LoadingRow label="Reading the responses" />
  }
  if (!find.responses) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <p className="text-sm text-muted-foreground">
          {find.responseCount ? `${find.responseCount} ${find.responseCount === 1 ? "response" : "responses"}, not read yet` : "No responses yet, as of the last search"}
        </p>
        <Button type="button" variant="outline" onClick={onRead}>
          Read the responses
        </Button>
      </div>
    )
  }
  if (!find.responses.length) {
    return (
      <p className="border-t pt-4 text-sm text-muted-foreground">
        {find.responseCount ? "Medium counts responses here, and none of them could be read." : "Nobody has responded. Yours would be the first."}
      </p>
    )
  }
  return (
    <div className="grid gap-2 border-t pt-4">
      <p className="text-xs font-medium text-muted-foreground">Top responses. The AI adds something they do not say.</p>
      {find.responses.map((response) => (
        <div key={response.id} className="grid gap-1 rounded-lg bg-muted/50 p-3">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{response.writer ? `@${response.writer}` : "someone"}</span>
            <span className="inline-flex items-center gap-0.5">
              <HandIcon className="size-3" aria-hidden="true" />
              {response.claps}
            </span>
          </p>
          <p className="text-sm whitespace-pre-wrap">{response.text}</p>
        </div>
      ))}
    </div>
  )
}
