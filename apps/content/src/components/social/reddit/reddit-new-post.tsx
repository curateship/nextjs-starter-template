import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { CharsOf } from "@/components/content-app/chars-of"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { NewPostFooter } from "@/components/social/new-post-popover"
import { PostIdeasButton } from "@/components/social/post-ideas-button"
import { SubredditRules } from "@/components/social/reddit/subreddit-rules"
import { Button } from "@/components/ui/button"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ImageUpload } from "@/components/shared/image-upload"
import type { ProjectAccount } from "@/lib/api/social/projects"
import {
  askRedditPostIdeas,
  getOwnPostErrorMessage,
  loadRulesFor,
  readRulesFor,
  sendOwnPost,
  writeOwnPost,
} from "@/lib/api/social/reddit/own-posts"
import { isString, keptKey, oneOf, readKept, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { MAX_POST_BODY_CHARS, MAX_POST_TITLE_CHARS, type OwnPostKind } from "@/lib/social/options"
import { postingBlockedReason } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { RulesView } from "@/server/social/reddit/rules"

/** How often to read the rules again while a read of them is on its way. */
const RULES_POLL_MS = 2_000

export type NewPostStart = {
  accountId: string | null
  subreddit: string
  title: string
  body: string
  /** Words, a picture or a link, with its picture or link; words when not said. */
  kind?: OwnPostKind
  imageUrl?: string
  linkUrl?: string
  /** A post the Viral app wrote, so the post is reported back to Viral once it lands. */
  viralDraftId?: string | null
}

type PostFields = {
  /** Null until one is picked, when the project's best account to post from stands. */
  accountId: string | null
  subreddit: string
  idea: string
  title: string
  body: string
  kind: OwnPostKind
  imageUrl: string
  linkUrl: string
}

const EMPTY_POST: PostFields = {
  accountId: null,
  subreddit: "",
  idea: "",
  title: "",
  body: "",
  kind: "text",
  imageUrl: "",
  linkUrl: "",
}

const isPostKind = oneOf<OwnPostKind>(["text", "picture", "link"])

function isPostFields(value: unknown): value is PostFields {
  if (typeof value !== "object" || value === null) return false
  const fields = value as Record<keyof PostFields, unknown>
  return (
    (fields.accountId === null || isString(fields.accountId)) &&
    isPostKind(fields.kind) &&
    [fields.subreddit, fields.idea, fields.title, fields.body, fields.imageUrl, fields.linkUrl].every(isString)
  )
}

/** The subreddit's name alone, from however it was typed or pasted. */
function subredditName(typed: string) {
  return typed.trim().replace(/^(https?:\/\/(www\.)?reddit\.com)?\/?r\//i, "").replace(/\/.*$/, "")
}

/** The subreddit box's id, which New post in the middle column puts the cursor in. */
export const NEW_POST_FIRST_FIELD = "new-post-subreddit"

/**
 * Writing a post of your own on Reddit, in New post's popover on the
 * project's dashboard: a new post in a subreddit, from one of the project's
 * accounts. It was a window until 5 Nov 2026, then the right column, always,
 * until Tyler asked on 2 Dec 2026 for New post to open in a popover.
 *
 * The subreddit's rules show first, before anything is written, because
 * moderators remove self-promotion posts faster than comments. Write with AI
 * fills in a title and words for a person to read and change; Post sends them
 * through every rule a comment goes through: warm-up, pace and waking hours.
 * It is tried once and never again. The parent keys this by what it starts
 * with, so a sent post or Try again starts the boxes afresh.
 *
 * A half-written post is kept per project until it goes out (coming-back.md).
 * Try again's words are not kept, so the half-written one is there after them.
 */
export function RedditNewPostForm({
  projectId,
  accounts,
  start,
  onSent,
}: {
  projectId: string
  /** The project's accounts, best to post from first. */
  accounts: ProjectAccount[]
  /** What to open with: empty, or a failed post's words from Try again. */
  start: NewPostStart | null
  /** The post went to the queue, so the list is read again and the boxes start afresh. */
  onSent: () => void
}) {
  // Write with AI spends the owner's credits, so a guest sent from Project writes their own.
  const guest = usePromoGuest()
  const keptAs = keptKey("reddit-new-post", useKeptOwner(), projectId)
  const [kept, setKept, forgetKept] = useKept(keptAs, EMPTY_POST, isPostFields)
  const [again, setAgain] = React.useState<PostFields | null>(() =>
    start
      ? {
          ...EMPTY_POST,
          ...start,
          kind: start.kind ?? "text",
          imageUrl: start.imageUrl ?? "",
          linkUrl: start.linkUrl ?? "",
          accountId: accounts.some((account) => account.id === start.accountId) ? start.accountId : null,
        }
      : null
  )
  const { subreddit, idea, title, body, imageUrl, linkUrl, ...picked } = again ?? kept
  const accountId = picked.accountId ?? accounts[0]?.id ?? ""
  // A guest can't open the media library, so a guest's post is words or a link.
  const kind = picked.kind === "picture" && guest ? "text" : picked.kind
  function change(patch: Partial<PostFields>) {
    if (again) setAgain((current) => (current ? { ...current, ...patch } : current))
    else setKept((current) => ({ ...current, ...patch }))
  }
  const [rules, setRules] = React.useState<{ subreddit: string; view: RulesView } | null>(null)
  const [drafting, setDrafting] = React.useState(false)
  const [posting, setPosting] = React.useState(false)
  // Set once Post is pressed, so an empty box is marked only after a try.
  const [tried, setTried] = React.useState(false)
  const account = accounts.find((one) => one.id === accountId) ?? null
  const cleaned = subredditName(subreddit)

  const lookUpRules = React.useCallback(
    (name: string): Promise<void> =>
      loadRulesFor(name, projectId).then(
        (answer) => setRules(answer ? { subreddit: answer.subreddit, view: answer.rules } : null),
        () => setRules(null)
      ),
    [projectId]
  )

  // A read of the rules takes the reader browser a minute, so the window asks
  // again until it lands, from the timer's own callback.
  const reading = rules?.view.reading ?? false
  React.useEffect(() => {
    if (!reading || !rules) return
    const timer = setInterval(() => void lookUpRules(rules.subreddit), RULES_POLL_MS)
    return () => clearInterval(timer)
  }, [lookUpRules, reading, rules])

  // The rules of a subreddit the window opened with, read once.
  const startsWith = start?.subreddit
  React.useEffect(() => {
    const name = startsWith ?? subredditName(readKept(keptAs, isPostFields)?.subreddit ?? "")
    if (name) void lookUpRules(name)
  }, [keptAs, lookUpRules, startsWith])

  // Post is greyed out only for a reason no typing can fix. An empty box is
  // said on the press instead, and the box is marked.
  const blocked = account ? postingBlockedReason(account, null) : null
  const postReason = !accounts.length ? "This project has no Reddit accounts. Put one in it from the Accounts dashboard, or from Comment as on Commenting, first." : (blocked?.text ?? null)
  const missing = !account
    ? "Pick the account it posts as."
    : !cleaned
      ? "Name the subreddit it goes to."
      : !title.trim()
        ? "Give the post a title."
        : kind === "picture" && !imageUrl
          ? "Pick the image the post shows."
          : kind === "link" && !linkUrl.trim()
            ? "Paste the link the post points to."
            : null

  /** Write with AI: a title and words for a person to read and change, never sent by itself. */
  async function writeWithAi(where: string, about: string) {
    setDrafting(true)
    try {
      const draft = await writeOwnPost({ projectId, accountId: account?.id ?? null, subreddit: where, idea: about })
      change({ title: draft.title, body: draft.body })
    } finally {
      setDrafting(false)
    }
  }

  async function post(event: React.FormEvent) {
    event.preventDefault()
    if (postReason) return
    if (missing || !account) {
      setTried(true)
      showErrorToast(missing ?? "Pick the account it posts as.")
      return
    }
    setPosting(true)
    try {
      await sendOwnPost({
        projectId,
        accountId: account.id,
        subreddit: cleaned,
        title: title.trim(),
        body: kind === "text" ? body.trim() : "",
        kind,
        imageUrl: kind === "picture" ? imageUrl : "",
        linkUrl: kind === "link" ? linkUrl.trim() : "",
        viralDraftId: start?.viralDraftId ?? null,
      })
      if (!again) forgetKept()
      onSent()
    } catch (error) {
      showErrorToast(getOwnPostErrorMessage(error))
    } finally {
      setPosting(false)
    }
  }

  const fields = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 [&>div]:min-w-0">
      <p className="text-sm text-muted-foreground">
        A post of your own in a subreddit, from one of this project&apos;s accounts. Read the
        subreddit&apos;s rules first: many remove anything that reads as promotion.
      </p>
      <div className="grid gap-2">
        <Label htmlFor="new-post-account">Post as</Label>
        <Select value={accountId} onValueChange={(value) => change({ accountId: value })}>
          <SelectTrigger id="new-post-account" className="w-full">
            <SelectValue placeholder="Pick an account" />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((one) => (
              <SelectItem key={one.id} value={one.id}>
                {one.handle ? `u/${one.handle}` : "An account not signed in"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={NEW_POST_FIRST_FIELD}>Subreddit</Label>
        <Input
          id={NEW_POST_FIRST_FIELD}
          value={subreddit}
          placeholder="SaaS"
          aria-invalid={(tried && !cleaned) || undefined}
          onChange={(event) => change({ subreddit: event.target.value })}
          onBlur={() => {
            if (cleaned) void lookUpRules(cleaned)
          }}
        />
      </div>
      {rules && rules.subreddit.toLowerCase() === cleaned.toLowerCase() ? (
        <SubredditRules
          subreddit={rules.subreddit}
          rules={rules.view}
          working={rules.view.reading}
          onRead={async () => {
            try {
              await readRulesFor(rules.subreddit, projectId)
              await lookUpRules(rules.subreddit)
            } catch (error) {
              showErrorToast(getOwnPostErrorMessage(error))
            }
          }}
        />
      ) : cleaned ? (
        <p className="text-xs text-muted-foreground">Leave the subreddit box to see r/{cleaned}&apos;s rules.</p>
      ) : null}
      {guest ? null : (
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="new-post-idea"
            hint="Only for Write with AI. A line or two is plenty. Leave it empty and it writes from the project's description."
          >
            What it is about
          </FieldLabel>
          <Textarea
            id="new-post-idea"
            rows={1}
            value={idea}
            placeholder="What I learned getting my first 100 users from Reddit"
            onChange={(event) => change({ idea: event.target.value })}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={drafting}
              onClick={() => void writeWithAi(cleaned, idea).catch((error) => showErrorToast(getOwnPostErrorMessage(error)))}
            >
              {drafting ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              Write with AI
            </Button>
            {/* Questions people asked in the project's Reddit posts. Picking one fills the box above,
                and the subreddit it was asked in when none is named yet, and writes the post. */}
            <PostIdeasButton
              label="Ideas"
              ask={() => askRedditPostIdeas(projectId)}
              errorText={getOwnPostErrorMessage}
              onPick={async (picked) => {
                const about = `${picked.question} ${picked.about}`
                const where = cleaned || picked.subreddit
                change({ idea: about })
                if (!cleaned && picked.subreddit) {
                  change({ subreddit: picked.subreddit })
                  void lookUpRules(picked.subreddit)
                }
                await writeWithAi(where, about)
              }}
            />
          </div>
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="new-post-title">Title</Label>
        <Input
          id="new-post-title"
          value={title}
          maxLength={MAX_POST_TITLE_CHARS}
          aria-invalid={(tried && !title.trim()) || undefined}
          onChange={(event) => change({ title: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          <CharsOf used={title.length} max={MAX_POST_TITLE_CHARS} />
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="new-post-kind">What it is</Label>
        <Select value={kind} onValueChange={(value) => change({ kind: value as OwnPostKind })}>
          <SelectTrigger id="new-post-kind">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="text">Words</SelectItem>
            {guest ? null : <SelectItem value="picture">An image</SelectItem>}
            <SelectItem value="link">A link</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {kind === "text" ? (
        <div className="grid gap-2">
          <Label htmlFor="new-post-body">The words</Label>
          <Textarea
            id="new-post-body"
            rows={1}
            value={body}
            maxLength={MAX_POST_BODY_CHARS}
            onChange={(event) => change({ body: event.target.value })}
          />
        </div>
      ) : kind === "picture" ? (
        <ImageUpload
          label="Image"
          value={imageUrl}
          onChange={(value) => change({ imageUrl: value })}
          invalid={(tried && !imageUrl) || undefined}
          hint="One of your own uploads. Reddit takes a JPEG, PNG, GIF or WebP up to 20 MB."
        />
      ) : (
        <div className="grid gap-2">
          <Label htmlFor="new-post-link">Link</Label>
          <Input
            id="new-post-link"
            type="url"
            inputMode="url"
            value={linkUrl}
            placeholder="https://"
            aria-invalid={(tried && !linkUrl.trim()) || undefined}
            onChange={(event) => change({ linkUrl: event.target.value })}
          />
        </div>
      )}
    </div>
  )
  const postButton = (
    <DisabledReason reason={postReason ?? "Posting now."} disabled={Boolean(postReason) || posting}>
      <Button type="submit" disabled={Boolean(postReason) || posting}>
        {posting ? <Loader2Icon className="animate-spin" /> : null}
        Post to Reddit
      </Button>
    </DisabledReason>
  )

  // New post's popover (Tyler, 2 Dec 2026: "The promote tab new posts button should open up a popover on
  // click to add"), where this was the right column; Post to Reddit at its foot.
  return (
    <form className="grid gap-4 p-4" onSubmit={(event) => void post(event)}>
      {fields}
      {/* Post stays at the popover's foot while the form scrolls (Tyler, 2 Dec 2026). */}
      <NewPostFooter>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Nothing is sent until you click Post</span>
          {postButton}
        </div>
      </NewPostFooter>
    </form>
  )
}
