import * as React from "react"
import { ClockIcon, Loader2Icon, PlusIcon, ShieldCheckIcon, SparklesIcon, Undo2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { CharsOf } from "@/components/content-app/chars-of"
import { textLinkClassName } from "@/components/content-app/text-link"
import { ArchivePickButton, type ArchivePick } from "@/components/archive/archive-picker"
import { useAskBeforeLeaving } from "@/components/content-app/use-ask-before-leaving"
import { ImageUpload } from "@/components/shared/image-upload"
import type { RecordAction } from "@/components/shared/record-footer"
import { Hint } from "@/components/social/hint"
import { DraftRecord, type Saving, WarningLine } from "@/components/social/own-posts/own-post-records"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import { PostAtField, toPostAt } from "@/components/social/own-posts/post-at-field"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  actOnLinkedinPost,
  checkLinkedinWords,
  getLinkedinErrorMessage,
  saveLinkedinPostDraft,
  writeLinkedinNewsletterWords,
  writeLinkedinPostWords,
  type LinkedinGroupView,
  type LinkedinModuleView,
  type LinkedinPostSource,
  type LinkedinPostView,
  type LinkedinRulesVerdict,
} from "@/lib/api/social/linkedin"
import {
  LINKEDIN_DOCUMENT_TITLE_CHARS,
  LINKEDIN_POLL_CHOICE_CHARS,
  LINKEDIN_POLL_CHOICES,
  LINKEDIN_POLL_DAYS,
  LINKEDIN_POLL_QUESTION_CHARS,
  LINKEDIN_POST_CHARS,
  NEWSLETTER_BODY_CHARS,
  NEWSLETTER_TITLE_CHARS,
  linkedinSlug,
  linksIn,
  type LinkedinPostKind,
  type LinkedinTag,
} from "@/lib/social/linkedin/options"
import { linkedinPostingRefusal } from "@/lib/social/linkedin/wording"
import { WORKDAY_WORDS, isWorkday } from "@/lib/social/linkedin/workday"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { postsAtText } from "../x/x-words"
import { linkedinAccountName } from "./linkedin-words"

type Account = LinkedinModuleView["accounts"][number]

/** The Select values for "nothing", since an item cannot be empty. */
const NONE = "none"
const OWN_PAGE = "own"

const SAVE_DELAY_MS = 700

const POLL_DAY_WORDS: Record<number, string> = { 1: "1 day", 3: "3 days", 7: "1 week", 14: "2 weeks" }

type Fields = {
  accountId: string | null
  asPageId: string
  text: string
  title: string
  pictureUrl: string
  videoUrl: string
  /** An archive carousel's PDF for a document post (Video's task promo/01, part 16), and its title. */
  documentUrl: string
  documentTitle: string
  pollOn: boolean
  question: string
  choices: string[]
  days: number
  tags: LinkedinTag[]
  groupId: string
  source: string
  /** The hour it waits for, in the reader's own clock, or "" (`PostAtField`). */
  scheduledFor: string
}

/** The poll as it is saved: only with a question and two to four filled answers short enough for LinkedIn. */
function pollToSave(fields: Fields): { question: string; choices: string[]; days: number } | null {
  if (!fields.pollOn) return null
  const question = fields.question.trim()
  const choices = fields.choices.map((choice) => choice.trim()).filter(Boolean)
  if (!question || question.length > LINKEDIN_POLL_QUESTION_CHARS) return null
  if (choices.length < LINKEDIN_POLL_CHOICES.min || choices.length > LINKEDIN_POLL_CHOICES.max) return null
  if (choices.some((choice) => choice.length > LINKEDIN_POLL_CHOICE_CHARS)) return null
  return { question, choices, days: fields.days }
}

/** Said under the With it menu while the video carries its archive item's subtitles (part 13). */
const SUBTITLES_NOTE = "The video's subtitles go with it, so viewers can switch captions on."

/** What the LinkedIn app on a phone cannot send, in the server's words, or null. */
function phoneRefusal(account: Account | null, kind: LinkedinPostKind, fields: Fields): string | null {
  if (!account?.onPhone) return null
  const what = [
    kind === "newsletter" ? "A newsletter issue" : null,
    kind === "repost" ? "A repost" : null,
    fields.pollOn ? "A poll" : null,
    fields.videoUrl ? "A video" : null,
    fields.documentUrl ? "A document" : null,
    fields.tags.length ? "Tagging people" : null,
    fields.groupId ? "Posting into a group" : null,
    fields.asPageId ? "Posting as a company page" : null,
    kind === "post" && /https?:\/\//i.test(fields.text) ? "A post with a link" : null,
  ].filter(Boolean)
  if (!what.length) return null
  return `${linkedinAccountName(account.handle)} runs on a phone, and the LinkedIn app there posts words with an image only. ${what.join(", ")} needs a LinkedIn account on a browser profile.`
}

/**
 * A post, repost or newsletter issue of the account's own that has not gone
 * to LinkedIn yet (parts 28 to 38): who posts it, as a company page for an
 * important account, the words with one of an image, a video or a poll, the
 * people and pages it tags, a group, what it starts from and what it is about
 * for the AI, and an hour to post at inside the workday. A newsletter issue
 * is an outline first, then the issue written from it, with a cover. It
 * saves itself 700ms after the last change. Post goes through every check,
 * then ten seconds to take it back, or waits for its hour.
 */
export function LinkedinPostComposer({
  projectId,
  post,
  accounts,
  groups,
  sources,
  title,
  status,
  actions,
  onChanged,
}: {
  projectId: string
  post: LinkedinPostView
  accounts: Account[]
  groups: LinkedinGroupView[]
  sources: LinkedinPostSource[]
  title: string
  status: OwnPost["status"]
  /** What can be done to it besides posting it. */
  actions: RecordAction[]
  onChanged: () => Promise<void>
}) {
  const kind = post.kind
  const [fields, setFields] = React.useState<Fields>(() => ({
    accountId: post.account?.id ?? null,
    asPageId: post.asPageId,
    // A link the server moved to the first comment is shown back in the words, where it was typed.
    text: post.firstComment && !post.text.includes(post.firstComment) ? `${post.text}\n${post.firstComment}`.trim() : post.text,
    title: post.title,
    pictureUrl: post.pictureUrl,
    videoUrl: post.videoUrl,
    documentUrl: post.documentUrl,
    documentTitle: post.documentTitle,
    pollOn: Boolean(post.poll),
    question: post.poll?.question ?? "",
    choices: post.poll?.choices.length ? post.poll.choices : ["", ""],
    days: post.poll?.days ?? 7,
    tags: post.tags,
    groupId: post.groupId,
    source: post.source,
    scheduledFor: toPostAt(post.scheduledFor),
  }))
  const [about, setAbout] = React.useState("")
  // What goes with a post's words, picked before the file is: one of an image, a video, a poll or a document.
  const [media, setMedia] = React.useState<"none" | "picture" | "video" | "poll" | "document">(() =>
    post.poll ? "poll" : post.documentUrl ? "document" : post.videoUrl ? "video" : post.pictureUrl ? "picture" : "none"
  )
  // What the Archive said about the last item picked from it: shape, length and size warnings, or why it can't go.
  const [archiveNotes, setArchiveNotes] = React.useState<string[]>(() => (post.hasSubtitles ? [SUBTITLES_NOTE] : []))
  const [outline, setOutline] = React.useState("")
  const [tagName, setTagName] = React.useState("")
  const [tagAddress, setTagAddress] = React.useState("")
  const [busy, setBusy] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState<Saving>("saved")
  const [verdict, setVerdict] = React.useState<{ words: string; result: LinkedinRulesVerdict } | null>(null)
  const [undoUntil, setUndoUntil] = React.useState<number | null>(null)
  const [clock, setClock] = React.useState(() => Date.now())
  const latest = React.useRef(fields)
  const dirty = React.useRef(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  /** The save going out right now, so Post and the next save wait for it instead of racing it. */
  const running = React.useRef<Promise<void> | null>(null)

  const waiting = post.status === "waiting"
  const locked = waiting

  // The countdown on Take it back, ticking only while one shows.
  React.useEffect(() => {
    if (undoUntil === null) return
    const tick = setInterval(() => {
      const now = Date.now()
      setClock(now)
      if (now >= undoUntil) setUndoUntil(null)
    }, 250)
    return () => clearInterval(tick)
  }, [undoUntil])

  /**
   * Saves the draft as it stands. A save already going out is waited for
   * first, then whatever changed since goes too, so when this resolves the
   * server holds every change. A refused save stays waiting for the next try
   * and throws, so Post stops rather than going out with what was saved
   * before.
   */
  const flush = React.useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    while (running.current) {
      try {
        await running.current
      } catch {
        // Whoever started that save reports its failure. The change is still
        // marked unsaved, so it is tried once more below.
      }
    }
    if (!dirty.current) return
    dirty.current = false
    const next = latest.current
    setSaving("saving")
    const save = (async () => {
      try {
        await saveLinkedinPostDraft({
          projectId,
          postRowId: post.id,
          accountId: next.accountId,
          kind,
          text: next.text,
          title: next.title,
          pictureUrl: next.pictureUrl,
          videoUrl: next.videoUrl,
          documentUrl: next.documentUrl,
          documentTitle: next.documentTitle,
          poll: pollToSave(next),
          tags: next.tags,
          // A repost's shared post was named when its draft was made, from To look at.
          repostFindId: null,
          groupId: next.groupId,
          asPageId: next.asPageId,
          source: next.source,
          scheduledFor: next.scheduledFor ? new Date(next.scheduledFor).toISOString() : null,
        })
        if (!dirty.current) setSaving("saved")
      } catch (failure) {
        dirty.current = true
        setSaving("not saved")
        throw failure
      }
    })()
    running.current = save
    try {
      await save
    } finally {
      if (running.current === save) running.current = null
    }
  }, [kind, post.id, projectId])

  // Asks before the tab closes while words wait to be saved, or a save of them failed.
  useAskBeforeLeaving(() => dirty.current || !!running.current)

  /** A save nobody waits on: after a pause in typing, on leaving a field, on leaving the draft. */
  const saveSoon = React.useCallback(() => {
    flush().catch((failure: unknown) => showErrorToast(getLinkedinErrorMessage(failure)))
  }, [flush])

  React.useEffect(
    () => () => {
      if (timer.current) saveSoon()
    },
    [saveSoon]
  )

  function change(patch: Partial<Fields>, now = false) {
    const next = { ...latest.current, ...patch }
    latest.current = next
    setFields(next)
    setVerdict(null)
    dirty.current = true
    setSaving("saving")
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(saveSoon, now ? 0 : SAVE_DELAY_MS)
  }

  async function run(which: string, action: () => Promise<void>) {
    setBusy(which)
    try {
      await action()
    } catch (failure) {
      showErrorToast(getLinkedinErrorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const account = accounts.find((item) => item.id === fields.accountId) ?? null
  // A phone's LinkedIn app can't speak as a page, so a page is offered only on a browser account.
  const pages = account?.important && !account.onPhone ? account.pages : []
  const page = pages.find((item) => item.pageId === fields.asPageId) ?? null
  const refusal = account ? linkedinPostingRefusal(account.posting, new Date(), account.posting.timeZone) : null
  const onPhone = phoneRefusal(account, kind, fields)
  const limit = kind === "newsletter" ? NEWSLETTER_BODY_CHARS : LINKEDIN_POST_CHARS
  const length = fields.text.trim().length
  const pollInvalid = fields.pollOn && pollToSave(fields) === null
  const undoSeconds = undoUntil ? Math.max(0, Math.ceil((undoUntil - clock) / 1000)) : 0
  const allWords = [fields.title, fields.text].filter((part) => part.trim()).join("\n\n")
  const group = groups.find((item) => item.groupId === fields.groupId) ?? null
  const firstLink = kind === "post" ? (linksIn(fields.text)[0] ?? "") : ""
  const zone = account?.posting.timeZone
  const outsideWorkday = Boolean(fields.scheduledFor && zone && !isWorkday(new Date(fields.scheduledFor), zone))

  function addTag() {
    const name = tagName.trim().replace(/^@/, "")
    const company = /linkedin\.com\/company\//i.test(tagAddress)
    const slug = linkedinSlug(tagAddress, company ? "company" : "person")
    if (!name || !slug) {
      showErrorToast("Type the name as it shows on LinkedIn, and paste the address of their page.")
      return
    }
    if (fields.tags.some((tag) => tag.slug.toLowerCase() === slug.toLowerCase())) {
      showErrorToast(`${name} is tagged already.`)
      return
    }
    const words = fields.text.includes(`@${name}`) ? fields.text : `${fields.text.trimEnd()}${fields.text.trim() ? " " : ""}@${name}`
    change({ tags: [...latest.current.tags, { name, slug, kind: company ? "company" : "person" }], text: words }, true)
    setTagName("")
    setTagAddress("")
  }

  /**
   * A file from the project's Archive (parts 13, 16 and 34): a video or an
   * image fills its field, and a carousel goes as a document post with its
   * PDF. The item's caption fills the words when they are empty.
   */
  function pickFromArchive(pick: ArchivePick) {
    const { item } = pick
    if (item.kind === "carousel" && !item.pdfUrl) {
      setArchiveNotes(["This carousel came without its PDF. Export it again from the carousel editor with Also as a PDF for LinkedIn ticked."])
      return
    }
    const words = latest.current.text.trim() || !pick.caption ? {} : { text: pick.caption }
    const cleared = { pictureUrl: "", videoUrl: "", documentUrl: "", documentTitle: "", pollOn: false }
    const next = item.kind === "carousel" ? "document" : item.kind === "video" ? "video" : "picture"
    setMedia(next)
    change(
      {
        ...cleared,
        ...words,
        ...(next === "document"
          ? { documentUrl: item.pdfUrl, documentTitle: item.title.slice(0, LINKEDIN_DOCUMENT_TITLE_CHARS) }
          : next === "video"
            ? { videoUrl: pick.mediaUrl }
            : { pictureUrl: pick.mediaUrl }),
      },
      true
    )
    setArchiveNotes([...pick.warnings, ...(next === "video" && item.hasSubtitles ? [SUBTITLES_NOTE] : [])])
  }

  function publish() {
    if (!account) {
      showErrorToast("Pick the account it goes out as.")
      return
    }
    if (kind === "newsletter" && !fields.title.trim()) {
      showErrorToast("Give the issue a title first.")
      return
    }
    if (kind !== "repost" && !fields.text.trim()) {
      showErrorToast(kind === "newsletter" ? "Write the issue first." : "Write the post first.")
      return
    }
    if (length > limit) {
      showErrorToast(`That is ${length} characters. LinkedIn takes ${limit}.`)
      return
    }
    if (media === "document" && !fields.documentUrl) {
      showErrorToast("Pick a carousel from the project for the document, or post words only.")
      return
    }
    if (fields.documentUrl && !fields.documentTitle.trim()) {
      showErrorToast("Give the document a title first. LinkedIn shows it above the pages.")
      return
    }
    if (pollInvalid) {
      showErrorToast(
        `A poll has a question of at most ${LINKEDIN_POLL_QUESTION_CHARS} characters and ${LINKEDIN_POLL_CHOICES.min} to ${LINKEDIN_POLL_CHOICES.max} answers of at most ${LINKEDIN_POLL_CHOICE_CHARS}.`
      )
      return
    }
    void run("publish", async () => {
      await flush()
      const queued = await actOnLinkedinPost(post.id, "publish")
      if (queued?.undoUntil) {
        setUndoUntil(new Date(queued.undoUntil).getTime())
        setClock(Date.now())
      }
      if (queued?.similarTo) toast.warning(`It still goes. ${queued.similarTo}`)
      await onChanged()
    })
  }

  async function writeWithAi() {
    const from = sources.find((item) => item.source === fields.source)
    if (kind === "newsletter") {
      if (!outline.trim()) {
        if (!about.trim() && !from) throw new Error("Say what the issue is about, or pick something to start from.")
        const written = await writeLinkedinNewsletterWords({ projectId, accountId: fields.accountId, about: about.trim(), source: from?.text ?? "", outline: "", step: "outline" })
        setOutline(written.body)
        if (written.title && !latest.current.title.trim()) change({ title: written.title.slice(0, NEWSLETTER_TITLE_CHARS) }, true)
        return
      }
      const written = await writeLinkedinNewsletterWords({ projectId, accountId: fields.accountId, about: about.trim(), source: from?.text ?? "", outline, step: "issue" })
      change({ text: written.body, ...(written.title ? { title: written.title.slice(0, NEWSLETTER_TITLE_CHARS) } : {}) }, true)
      return
    }
    if (kind === "post" && !about.trim() && !from) throw new Error("Say what it is about, or pick something to start from.")
    if (kind === "repost" && !post?.repostFindId) throw new Error("The post this shares is no longer saved, so the AI can't read it. Write the line yourself.")
    const written = await writeLinkedinPostWords({
      projectId,
      accountId: fields.accountId,
      about: about.trim(),
      source: from?.text ?? "",
      repostFindId: kind === "repost" ? (post?.repostFindId ?? null) : null,
      groupId: fields.groupId,
      poll: fields.pollOn,
      asPage: page?.name ?? "",
    })
    change(
      {
        text: written.text,
        ...(latest.current.pollOn && written.question ? { question: written.question } : {}),
        ...(latest.current.pollOn && written.choices.length ? { choices: written.choices.slice(0, LINKEDIN_POLL_CHOICES.max) } : {}),
      },
      true
    )
  }

  return (
    <DraftRecord
      network="linkedin"
      title={title}
      status={status}
      saving={locked ? null : saving}
      failure={post.status === "failed" ? post.lastError : null}
      actions={actions}
      fields={
        <>
          <section className="grid gap-4" aria-label="Who posts it and where">
            <div className="grid gap-2">
              <FieldLabel htmlFor="linkedin-post-account">Post as</FieldLabel>
              <Select value={fields.accountId ?? NONE} disabled={locked} onValueChange={(value) => change({ accountId: value === NONE ? null : value, asPageId: "" }, true)}>
                <SelectTrigger id="linkedin-post-account">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Pick an account</SelectItem>
                  {accounts.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {linkedinAccountName(item.handle)}
                      {item.onPhone ? " (on a phone)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {pages.length ? (
              <div className="grid gap-2">
                <FieldLabel htmlFor="linkedin-post-page" hint="An important account speaks as a company page it runs. Only important accounts do.">
                  As
                </FieldLabel>
                <Select value={fields.asPageId || OWN_PAGE} disabled={locked} onValueChange={(value) => change({ asPageId: value === OWN_PAGE ? "" : value }, true)}>
                  <SelectTrigger id="linkedin-post-page">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={OWN_PAGE}>The person</SelectItem>
                    {pages.map((item) => (
                      <SelectItem key={item.pageId} value={item.pageId}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {kind !== "newsletter" ? (
              <div className="grid gap-2">
                <FieldLabel htmlFor="linkedin-post-group" hint="Only the project's groups are offered. A group that has not let the account in refuses the post, and says so.">
                  Group
                </FieldLabel>
                <Select value={fields.groupId || OWN_PAGE} disabled={locked} onValueChange={(value) => change({ groupId: value === OWN_PAGE ? "" : value }, true)}>
                  <SelectTrigger id="linkedin-post-group">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={OWN_PAGE}>The account&apos;s own feed</SelectItem>
                    {groups.map((item) => (
                      <SelectItem key={item.groupId} value={item.groupId}>
                        {item.name || `Group ${item.groupId}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <PostAtField
              id="linkedin-post-at"
              hint={`Leave it empty to post when you click Post. ${WORKDAY_WORDS}; a time outside that is refused, because it would never post then.`}
              value={fields.scheduledFor}
              disabled={locked}
              invalid={outsideWorkday}
              onChange={(scheduledFor) => change({ scheduledFor }, true)}
            >
              {outsideWorkday ? <WarningLine>That time is outside the account&apos;s workday: {WORKDAY_WORDS}.</WarningLine> : null}
            </PostAtField>
          </section>

          {!locked ? (
            <section className="grid gap-4" aria-label="Write it with AI">
              <div className="grid gap-2">
                <FieldLabel htmlFor="linkedin-post-source" hint="A published Medium article or a Reddit comment of yours that did well. The AI rewrites it for LinkedIn, so the two never read as copies.">
                  Start from
                </FieldLabel>
                <Select value={sources.some((item) => item.source === fields.source) ? fields.source : NONE} onValueChange={(value) => change({ source: value === NONE ? "" : value }, true)}>
                  <SelectTrigger id="linkedin-post-source">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{fields.source.startsWith("question:") ? "A question people asked" : "Nothing, start from scratch"}</SelectItem>
                    {sources.map((item) => (
                      <SelectItem key={item.source} value={item.source}>
                        {item.label.slice(0, 80)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <FieldLabel htmlFor="linkedin-post-about" hint="A line or two. The AI writes in the account's voice.">
                  What it is about
                </FieldLabel>
                <Textarea id="linkedin-post-about" value={about} placeholder="Three pricing mistakes in a first SaaS" onChange={(event) => setAbout(event.target.value)} />
              </div>
              {kind === "newsletter" ? (
                <div className="grid gap-2">
                  <FieldLabel htmlFor="linkedin-newsletter-outline" hint="Write with AI writes the outline first. Change it, then click Write the issue for the issue written from it.">
                    Outline
                  </FieldLabel>
                  <Textarea id="linkedin-newsletter-outline" value={outline} placeholder="The AI writes it, or type your own" onChange={(event) => setOutline(event.target.value)} />
                </div>
              ) : null}
              <div className="flex justify-end">
                <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void run("write", writeWithAi)}>
                  {busy === "write" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                  {kind === "newsletter" ? (outline.trim() ? "Write the issue" : "Write the outline") : "Write with AI"}
                </Button>
              </div>
            </section>
          ) : null}

          <section className="grid gap-4" aria-label="What it says">
            {kind === "repost" ? (
              <p className="text-xs text-muted-foreground">
                Reposting{" "}
                {post.repostOf ? (
                  <a href={`https://www.linkedin.com/feed/update/urn:li:activity:${post.repostOf}/`} target="_blank" rel="noreferrer" className={textLinkClassName}>
                    the post it shares
                  </a>
                ) : (
                  "a post"
                )}
                , with your line on top.
              </p>
            ) : null}
            {kind === "newsletter" ? (
              <div className="grid gap-2">
                <Label htmlFor="linkedin-post-title">Title</Label>
                <Input
                  id="linkedin-post-title"
                  value={fields.title}
                  disabled={locked}
                  aria-invalid={fields.title.trim().length > NEWSLETTER_TITLE_CHARS || undefined}
                  onChange={(event) => change({ title: event.target.value })}
                  onBlur={saveSoon}
                />
              </div>
            ) : null}
            <div className="grid gap-2">
              <Label htmlFor="linkedin-post-text">{kind === "newsletter" ? "The issue" : kind === "repost" ? "Your line on top" : "The post"}</Label>
              <Textarea
                id="linkedin-post-text"
                value={fields.text}
                disabled={locked}
                aria-invalid={length > limit || undefined}
                placeholder={kind === "repost" ? "Why it is worth reading, in a sentence or three" : "What the post says"}
                onChange={(event) => change({ text: event.target.value })}
                onBlur={saveSoon}
              />
              <p className={cn("text-right text-xs tabular-nums", length > limit ? "text-destructive" : "text-muted-foreground")}>
                <CharsOf used={length} max={limit} />
              </p>
              {firstLink ? (
                <p className="text-xs text-muted-foreground">
                  The link goes in the first comment under the post instead, because LinkedIn shows a post with a link to fewer people.
                </p>
              ) : null}
            </div>
            {kind === "newsletter" ? (
              <ImageUpload
                label="Cover"
                value={fields.pictureUrl}
                aspect="video"
                disabled={locked}
                emptyLabel="Add a cover"
                hint="Pick one from the media library. LinkedIn shows it above the issue."
                onChange={(value) => change({ pictureUrl: value }, true)}
              />
            ) : null}
            {kind === "post" ? (
              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="linkedin-post-media">With it</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={media}
                      disabled={locked}
                      onValueChange={(value) => {
                        const next = value === "picture" || value === "video" || value === "poll" || value === "document" ? value : "none"
                        setMedia(next)
                        setArchiveNotes([])
                        change(
                          {
                            pollOn: next === "poll",
                            ...(next !== "picture" ? { pictureUrl: "" } : {}),
                            ...(next !== "video" ? { videoUrl: "" } : {}),
                            ...(next !== "document" ? { documentUrl: "", documentTitle: "" } : {}),
                          },
                          true
                        )
                      }}
                    >
                      <SelectTrigger id="linkedin-post-media" className="w-full sm:w-fit sm:min-w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Words only</SelectItem>
                        <SelectItem value="picture">An image</SelectItem>
                        <SelectItem value="video">A video</SelectItem>
                        <SelectItem value="poll">A poll</SelectItem>
                        <SelectItem value="document">A document</SelectItem>
                      </SelectContent>
                    </Select>
                    {locked ? null : <ArchivePickButton projectId={projectId} network="linkedin" onPick={pickFromArchive} />}
                  </div>
                  {archiveNotes.map((note) => (
                    <p key={note} className="text-xs text-muted-foreground">
                      {note}
                    </p>
                  ))}
                </div>
                {media === "picture" ? (
                  <ImageUpload
                    label="Image"
                    value={fields.pictureUrl}
                    aspect="video"
                    disabled={locked}
                    emptyLabel="Add an image"
                    hint="Pick one from the media library. LinkedIn shows it under the post's words."
                    onChange={(value) => change({ pictureUrl: value }, true)}
                  />
                ) : null}
                {media === "video" ? (
                  <ImageUpload
                    label="Video"
                    value={fields.videoUrl}
                    aspect="video"
                    showVideos
                    disabled={locked}
                    emptyLabel="Add a video"
                    hint="Pick an MP4, MOV or WebM video from the media library, under 500 MB. LinkedIn plays it in the feed by itself."
                    onChange={(value) => {
                      setArchiveNotes([])
                      change({ videoUrl: value }, true)
                    }}
                  />
                ) : null}
                {media === "document" ? (
                  <div className="grid gap-2">
                    <Label htmlFor="linkedin-document-title">Document title</Label>
                    <Input
                      id="linkedin-document-title"
                      value={fields.documentTitle}
                      maxLength={LINKEDIN_DOCUMENT_TITLE_CHARS}
                      disabled={locked || !fields.documentUrl}
                      aria-invalid={(Boolean(fields.documentUrl) && !fields.documentTitle.trim()) || undefined}
                      onChange={(event) => change({ documentTitle: event.target.value })}
                      onBlur={saveSoon}
                    />
                    <p className="text-xs text-muted-foreground">
                      {fields.documentUrl ? (
                        <a href={fields.documentUrl} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                          Open the PDF
                        </a>
                      ) : (
                        "Pick a carousel from the project. Its PDF goes up as the document."
                      )}
                    </p>
                  </div>
                ) : null}
                {fields.pollOn ? (
                  <div className="grid gap-4 rounded-lg border p-3">
                    <div className="grid gap-2">
                      <Label htmlFor="linkedin-poll-question">The poll&apos;s question</Label>
                      <Input
                        id="linkedin-poll-question"
                        value={fields.question}
                        disabled={locked}
                        aria-invalid={fields.question.trim().length > LINKEDIN_POLL_QUESTION_CHARS || undefined}
                        onChange={(event) => change({ question: event.target.value })}
                        onBlur={saveSoon}
                      />
                    </div>
                    {fields.choices.map((choice, index) => (
                      <div key={index} className="grid gap-2">
                        <Label htmlFor={`linkedin-poll-choice-${index}`}>Answer {index + 1}</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            id={`linkedin-poll-choice-${index}`}
                            value={choice}
                            disabled={locked}
                            aria-invalid={choice.trim().length > LINKEDIN_POLL_CHOICE_CHARS || undefined}
                            onChange={(event) => change({ choices: latest.current.choices.map((item, at) => (at === index ? event.target.value : item)) })}
                            onBlur={saveSoon}
                          />
                          {fields.choices.length > LINKEDIN_POLL_CHOICES.min && !locked ? (
                            <Hint label="Take this answer out">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Take answer ${index + 1} out`}
                                onClick={() => change({ choices: latest.current.choices.filter((_, at) => at !== index) }, true)}
                              >
                                <XIcon />
                              </Button>
                            </Hint>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-end gap-4">
                      {fields.choices.length < LINKEDIN_POLL_CHOICES.max && !locked ? (
                        <Button type="button" variant="outline" onClick={() => change({ choices: [...latest.current.choices, ""] }, true)}>
                          <PlusIcon />
                          Add an answer
                        </Button>
                      ) : null}
                      <div className="grid gap-2">
                        <Label htmlFor="linkedin-poll-days">Open for</Label>
                        <Select value={String(fields.days)} disabled={locked} onValueChange={(value) => change({ days: Number(value) }, true)}>
                          <SelectTrigger id="linkedin-poll-days" className="w-full sm:w-fit sm:min-w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {LINKEDIN_POLL_DAYS.map((days) => (
                              <SelectItem key={days} value={String(days)}>
                                {POLL_DAY_WORDS[days]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <p className={cn("text-xs", pollInvalid ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
                      A question of at most {LINKEDIN_POLL_QUESTION_CHARS} characters and {LINKEDIN_POLL_CHOICES.min} to {LINKEDIN_POLL_CHOICES.max} answers of at most{" "}
                      {LINKEDIN_POLL_CHOICE_CHARS}. The votes are read back with the daily check.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          {kind !== "newsletter" ? (
            <section className="grid gap-3" aria-label="People and pages it tags">
              <p className="text-sm font-medium">Tags</p>
              {fields.tags.length ? (
                <ul className="grid gap-1">
                  {fields.tags.map((tag) => (
                    <li key={tag.slug} className="flex min-w-0 items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">
                        @{tag.name}
                        <span className="text-muted-foreground"> · {tag.kind === "company" ? `company/${tag.slug}` : `in/${tag.slug}`}</span>
                      </span>
                      {!locked ? (
                        <Hint label={`Take the tag on ${tag.name} out`}>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Take the tag on ${tag.name} out`}
                            onClick={() => change({ tags: latest.current.tags.filter((item) => item.slug !== tag.slug) }, true)}
                          >
                            <XIcon />
                          </Button>
                        </Hint>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">Nobody is tagged. A tagged person or page hears about the post, so tag only people who know you.</p>
              )}
              {!locked ? (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="grid min-w-32 flex-1 gap-2">
                    <Label htmlFor="linkedin-tag-name">Name as it shows</Label>
                    <Input id="linkedin-tag-name" value={tagName} placeholder="Jane Doe" onChange={(event) => setTagName(event.target.value)} />
                  </div>
                  <div className="grid min-w-32 flex-1 gap-2">
                    <Label htmlFor="linkedin-tag-address">Their page</Label>
                    <Input id="linkedin-tag-address" value={tagAddress} placeholder="linkedin.com/in/jane-doe" onChange={(event) => setTagAddress(event.target.value)} />
                  </div>
                  <Button type="button" variant="outline" onClick={addTag}>
                    <PlusIcon />
                    Tag
                  </Button>
                </div>
              ) : null}
            </section>
          ) : null}

          {verdict && verdict.words === allWords ? (
            verdict.result.ok ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <ShieldCheckIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                Breaks none of LinkedIn&apos;s rules{group ? " or the group's" : ""}, as far as the AI can tell.
              </p>
            ) : (
              <ul className="grid list-disc gap-0.5 pl-5 text-xs text-amber-700 dark:text-amber-400">
                {verdict.result.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            )
          ) : null}
        </>
      }
      box={
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t p-4">
        {onPhone ? (
          <WarningLine>{onPhone}</WarningLine>
        ) : null}
        {!locked && refusal ? <p className="text-xs text-muted-foreground">{refusal}</p> : null}
        {waiting ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex min-w-0 flex-1 items-start gap-1.5 text-sm">
              <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {undoUntil
                ? `Posting in ${undoSeconds} ${undoSeconds === 1 ? "second" : "seconds"}.`
                : post.scheduledFor
                  ? `${postsAtText(post.scheduledFor)}${account ? ` as ${linkedinAccountName(account.handle)}` : ""}.`
                  : `Waiting to post${account ? ` as ${linkedinAccountName(account.handle)}` : ""}.`}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void run("cancel", async () => {
                  await actOnLinkedinPost(post.id, "cancel")
                  setUndoUntil(null)
                  await onChanged()
                })
              }
            >
              <Undo2Icon />
              Take it back
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-auto min-h-8 max-w-full whitespace-normal"
              disabled={busy !== null}
              onClick={() =>
                void run("check", async () => {
                  if (!allWords.trim()) throw new Error("Write it first, then check it.")
                  setVerdict({ words: allWords, result: await checkLinkedinWords({ projectId, text: allWords, groupId: fields.groupId || undefined, isComment: false }) })
                })
              }
            >
              {busy === "check" ? <Loader2Icon className="animate-spin" /> : <ShieldCheckIcon />}
              Check LinkedIn&apos;s rules
            </Button>
            <span className="flex-1" />
            <Button type="button" disabled={busy === "publish"} onClick={publish}>
              {busy === "publish" ? <Loader2Icon className="animate-spin" /> : null}
              {post.status === "failed" ? "Try again" : fields.scheduledFor ? "Post at that time" : kind === "newsletter" ? "Publish" : "Post"}
            </Button>
          </div>
        )}
      </div>
      }
    />
  )
}
