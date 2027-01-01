import * as React from "react"
import { ClockIcon, ImageIcon, Loader2Icon, ShieldCheckIcon, SparklesIcon, Undo2Icon } from "lucide-react"

import { useAskBeforeLeaving } from "@/components/content-app/use-ask-before-leaving"
import { ImageUpload } from "@/components/shared/image-upload"
import type { RecordAction } from "@/components/shared/record-footer"
import { DraftRecord, type Saving } from "@/components/social/own-posts/own-post-records"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  cancelMediumArticle,
  checkMediumWords,
  getMediumErrorMessage,
  makeMediumArticleCover,
  outlineMediumArticle,
  publishMediumArticle,
  saveMediumArticleFields,
  writeMediumArticleNow,
  type MediumArticleView,
  type MediumModuleView,
  type RulesVerdict,
} from "@/lib/api/social/medium"
import { ARTICLE_WORDS, MAX_ARTICLE_TAGS, wordCount } from "@/lib/social/medium/options"
import { mediumPostingRefusal } from "@/lib/social/medium/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type Account = MediumModuleView["accounts"][number]

type DraftFields = {
  accountId: string | null
  title: string
  subtitle: string
  body: string
  tags: string
  coverUrl: string
  publicationSlug: string
}

/**
 * An article that is not on Medium yet: the outline first, then the article,
 * the cover, the tags and the publication, saved as it is typed; then Publish.
 */
export function MediumArticleDraft({
  projectId,
  article,
  accounts,
  publications,
  title,
  status,
  actions,
  onChanged,
}: {
  projectId: string
  article: MediumArticleView
  accounts: Account[]
  publications: MediumModuleView["publications"]
  title: string
  status: OwnPost["status"]
  /** What can be done to it besides publishing it. */
  actions: RecordAction[]
  onChanged: () => Promise<void>
}) {
  const [fields, setFields] = React.useState<DraftFields>(() => ({
    accountId: article.account?.id ?? null,
    title: article.title,
    subtitle: article.subtitle,
    body: article.body,
    tags: article.tags.join(", "),
    coverUrl: article.coverUrl,
    publicationSlug: article.publicationSlug,
  }))
  const [about, setAbout] = React.useState(article.title)
  const [outline, setOutline] = React.useState(article.outline)
  const [pickedTitle, setPickedTitle] = React.useState(article.outline?.titles[0] ?? "")
  const [headings, setHeadings] = React.useState((article.outline?.headings ?? []).join("\n"))
  const [busy, setBusy] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState<Saving>("saved")
  const [verdict, setVerdict] = React.useState<{ body: string; result: RulesVerdict } | null>(null)
  const pending = React.useRef<Partial<DraftFields>>({})
  const savesOut = React.useRef(0)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const waiting = article.status === "waiting"

  /**
   * Saves what changed since the last save. A refused save keeps the change
   * waiting for the next try and throws, so Publish and Make a cover stop
   * rather than going ahead with what was saved before.
   */
  const flush = React.useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const change = pending.current
    pending.current = {}
    if (!Object.keys(change).length) return
    setSaving("saving")
    savesOut.current += 1
    try {
      await saveMediumArticleFields({
        articleId: article.id,
        ...(change.accountId !== undefined ? { accountId: change.accountId } : {}),
        ...(change.title !== undefined ? { title: change.title } : {}),
        ...(change.subtitle !== undefined ? { subtitle: change.subtitle } : {}),
        ...(change.body !== undefined ? { body: change.body } : {}),
        ...(change.tags !== undefined ? { tags: change.tags.split(",").map((tag) => tag.trim()).filter(Boolean) } : {}),
        ...(change.coverUrl !== undefined ? { coverUrl: change.coverUrl } : {}),
        ...(change.publicationSlug !== undefined ? { publicationSlug: change.publicationSlug } : {}),
      })
      if (!Object.keys(pending.current).length) setSaving("saved")
    } catch (failure) {
      // Anything typed since stays on top of the change that failed.
      pending.current = { ...change, ...pending.current }
      setSaving("not saved")
      throw failure
    } finally {
      savesOut.current -= 1
    }
  }, [article.id])

  // Asks before the tab closes while words wait to be saved, or a save of them failed.
  useAskBeforeLeaving(() => Object.keys(pending.current).length > 0 || savesOut.current > 0)

  /** A save nobody waits on: after a pause in typing, on leaving a field, on leaving the draft. */
  const saveSoon = React.useCallback(() => {
    flush().catch((failure: unknown) => showErrorToast(getMediumErrorMessage(failure)))
  }, [flush])

  // A draft saves itself 700ms after the last change, the shell's settings
  // rule, and at once when it is left.
  React.useEffect(() => () => {
    if (timer.current) saveSoon()
  }, [saveSoon])

  function change(patch: Partial<DraftFields>, now = false) {
    setFields((current) => ({ ...current, ...patch }))
    pending.current = { ...pending.current, ...patch }
    setSaving("saving")
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(saveSoon, now ? 0 : 700)
  }

  async function run(which: string, action: () => Promise<void>) {
    setBusy(which)
    try {
      await action()
    } catch (failure) {
      showErrorToast(getMediumErrorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const account = accounts.find((item) => item.id === fields.accountId) ?? null
  const refusal = account ? mediumPostingRefusal(account.posting, new Date(), account.posting.timeZone) : null
  const words = wordCount(fields.body)
  const tagList = fields.tags.split(",").map((tag) => tag.trim()).filter(Boolean)
  const publication = publications.find((item) => item.slug === fields.publicationSlug) ?? null
  // Whatever stops it is said on the click, as on X and LinkedIn: Publish is never greyed out for a reason.
  const missing = !account
    ? "Pick the account it goes out as."
    : !fields.title.trim()
      ? "Give the article a title first."
      : !fields.body.trim()
        ? "Write the article first."
        : tagList.length > MAX_ARTICLE_TAGS
          ? `Medium takes ${MAX_ARTICLE_TAGS} tags at most.`
          : null
  const publishReason = !account
    ? null
    : !account.handle
        ? "That account is not signed in to Medium yet."
        : publication && !publication.writers.includes(account.id)
          ? `Medium has not said @${account.handle} writes for ${publication.name || publication.slug}. Check it on the Publications tab.`
          : refusal

  function publish() {
    const stops = missing ?? publishReason
    if (stops) {
      showErrorToast(stops)
      return
    }
    void run("publish", async () => {
      await flush()
      await publishMediumArticle(article.id)
      await onChanged()
    })
  }

  return (
    <DraftRecord
      network="medium"
      title={title}
      status={status}
      saving={waiting ? null : saving}
      failure={article.status === "failed" ? `${article.lastError}${article.mayHaveLanded ? " Look on Medium before publishing again." : ""}` : null}
      actions={actions}
      fields={
        <>
          <section className="grid gap-4" aria-label="Outline">
            <div className="grid gap-2">
              <FieldLabel htmlFor="medium-article-about" hint="The AI offers three titles and the sections first, so the angle is picked before 1,200 words get written.">
                What it is about
              </FieldLabel>
              <Textarea id="medium-article-about" value={about} disabled={waiting} onChange={(event) => setAbout(event.target.value)} />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy !== null || waiting}
                  onClick={() =>
                    void run("outline", async () => {
                      const next = await outlineMediumArticle(article.id, about)
                      setOutline(next)
                      setPickedTitle(next.titles[0] ?? "")
                      setHeadings(next.headings.join("\n"))
                    })
                  }
                >
                  {busy === "outline" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                  {outline ? "New outline" : "Outline"}
                </Button>
              </div>
            </div>
            {outline ? (
              <div className="grid gap-4 rounded-lg border p-3">
                <div className="grid gap-2">
                  <p className="text-xs font-medium text-muted-foreground">Pick a title</p>
                  {outline.titles.map((title) => (
                    <button
                      key={title}
                      type="button"
                      aria-pressed={pickedTitle === title}
                      onClick={() => setPickedTitle(title)}
                      className={cn(
                        "rounded-lg border bg-background p-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        pickedTitle === title ? "border-foreground bg-muted" : "hover:bg-muted/50"
                      )}
                    >
                      {title}
                    </button>
                  ))}
                </div>
                <div className="grid gap-2">
                  <FieldLabel htmlFor="medium-outline-headings">Sections, one per line</FieldLabel>
                  <Textarea id="medium-outline-headings" value={headings} onChange={(event) => setHeadings(event.target.value)} />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    disabled={busy !== null || waiting}
                    onClick={() =>
                      void run("write", async () => {
                        if (!pickedTitle) throw new Error("Pick a title first.")
                        const written = await writeMediumArticleNow(article.id, {
                          title: pickedTitle,
                          headings: headings.split("\n").map((line) => line.trim()).filter(Boolean),
                          about,
                        })
                        setFields((current) => ({ ...current, title: written.title, subtitle: written.subtitle, body: written.body, tags: written.tags.join(", ") }))
                        await onChanged()
                      })
                    }
                  >
                    {busy === "write" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                    Write the article
                  </Button>
                </div>
              </div>
            ) : null}
          </section>

          <section className="grid gap-4" aria-label="The article">
            <div className="grid gap-2">
              <FieldLabel htmlFor="medium-article-account">Post as</FieldLabel>
              <Select value={fields.accountId ?? "none"} disabled={waiting} onValueChange={(value) => change({ accountId: value === "none" ? null : value }, true)}>
                <SelectTrigger id="medium-article-account">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Pick an account</SelectItem>
                  {accounts.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.handle ? `@${item.handle}` : "Not signed in yet"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <FieldLabel htmlFor="medium-article-title">Title</FieldLabel>
              <Input id="medium-article-title" value={fields.title} disabled={waiting} onChange={(event) => change({ title: event.target.value })} onBlur={saveSoon} />
            </div>
            <div className="grid gap-2">
              <FieldLabel htmlFor="medium-article-subtitle">Subtitle</FieldLabel>
              <Input id="medium-article-subtitle" value={fields.subtitle} disabled={waiting} onChange={(event) => change({ subtitle: event.target.value })} onBlur={saveSoon} />
            </div>
            <div className="grid gap-2">
              <ImageUpload
                label="Cover"
                value={fields.coverUrl}
                aspect="video"
                hint="Medium shows a story's first image on its card. Pick one from the media library, or make one with AI."
                onChange={(value) => change({ coverUrl: value }, true)}
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy !== null || waiting}
                  onClick={() =>
                    void run("cover", async () => {
                      if (!fields.title.trim()) throw new Error("Give the article a title first, so the image has something to show.")
                      await flush()
                      const { coverUrl } = await makeMediumArticleCover(article.id)
                      setFields((current) => ({ ...current, coverUrl }))
                    })
                  }
                >
                  {busy === "cover" ? <Loader2Icon className="animate-spin" /> : <ImageIcon />}
                  {fields.coverUrl ? "Make another with AI" : "Make a cover with AI"}
                </Button>
              </div>
            </div>
            <div className="grid gap-2">
              <FieldLabel htmlFor="medium-article-body" hint="Plain text: a blank line between paragraphs, and ## in front of a section heading.">
                The article
              </FieldLabel>
              <Textarea id="medium-article-body" className="min-h-48" value={fields.body} disabled={waiting} onChange={(event) => change({ body: event.target.value })} onBlur={saveSoon} />
              <p className={cn("text-xs tabular-nums", words && (words < ARTICLE_WORDS.min || words > ARTICLE_WORDS.max) ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
                {words} words. Articles here are {ARTICLE_WORDS.min.toLocaleString("en-US")} to {ARTICLE_WORDS.max.toLocaleString("en-US")}.
              </p>
            </div>
            <div className="grid gap-2">
              <FieldLabel htmlFor="medium-article-tags" hint={`Up to ${MAX_ARTICLE_TAGS}, separated by commas.`}>
                Tags
              </FieldLabel>
              <Input
                id="medium-article-tags"
                value={fields.tags}
                disabled={waiting}
                aria-invalid={tagList.length > MAX_ARTICLE_TAGS || undefined}
                placeholder="productivity, project management"
                onChange={(event) => change({ tags: event.target.value })}
                onBlur={saveSoon}
              />
            </div>
            <div className="grid gap-2">
              <FieldLabel htmlFor="medium-article-publication" hint="Only publications on the Publications tab are offered, and Medium has to say the account writes for one before it goes in.">
                Publication
              </FieldLabel>
              <Select value={fields.publicationSlug || "own"} disabled={waiting} onValueChange={(value) => change({ publicationSlug: value === "own" ? "" : value }, true)}>
                <SelectTrigger id="medium-article-publication">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="own">The account&apos;s own page</SelectItem>
                  {publications.map((item) => (
                    <SelectItem key={item.slug} value={item.slug}>
                      {item.name || item.slug}
                      {fields.accountId && item.writers.includes(fields.accountId) ? "" : " (account not a writer)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </section>

          {verdict && verdict.body === fields.body ? (
            verdict.result.ok ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <ShieldCheckIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                Breaks none of Medium&apos;s rules{publication ? " or the publication's" : ""}, as far as the AI can tell.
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
      <div className="flex flex-wrap items-center gap-2 border-t p-4">
        {waiting ? (
          <>
            <span className="flex min-w-0 flex-1 items-start gap-1.5 text-sm">
              <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Waiting to publish{account ? ` as @${account.handle}` : ""}.
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void run("cancel", async () => {
                  await cancelMediumArticle(article.id)
                  await onChanged()
                })
              }
            >
              <Undo2Icon />
              Take it back
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={busy !== null}
              onClick={() =>
                void run("check", async () => {
                  if (!fields.body.trim()) throw new Error("Write the article first, then check it.")
                  setVerdict({ body: fields.body, result: await checkMediumWords({ projectId, text: fields.body, publicationSlug: fields.publicationSlug || undefined }) })
                })
              }
            >
              {busy === "check" ? <Loader2Icon className="animate-spin" /> : <ShieldCheckIcon />}
              Check
            </Button>
            <span className="flex-1" />
            <Button type="button" disabled={busy === "publish"} onClick={publish}>
              {busy === "publish" ? <Loader2Icon className="animate-spin" /> : null}
              {article.status === "failed" ? "Try again" : "Publish"}
            </Button>
          </>
        )}
      </div>
      }
    />
  )
}
