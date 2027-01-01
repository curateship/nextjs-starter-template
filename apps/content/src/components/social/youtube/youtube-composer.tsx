import * as React from "react"
import { CharsOf } from "@/components/content-app/chars-of"
import { forgetKept, isString, keptKey, readKept, useKept, useKeptOwner, writeKept } from "@/lib/content-app/kept-in-browser"
import { Loader2Icon, SendIcon, SparklesIcon, XIcon } from "lucide-react"

import type { ArchivePick } from "@/components/archive/archive-picker"
import { Hint } from "@/components/social/hint"
import { OptionCard } from "@/components/social/option-card"
import { MediaSlot } from "@/components/social/youtube/media-slot"
import { NewPostFooter } from "@/components/social/new-post-popover"
import { UndoRewrite } from "@/components/social/undo-rewrite"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { brakeWords } from "@/lib/bans/options"
import { getArchiveErrorMessage, loadArchiveItem } from "@/lib/api/archive/items"
import { loadArchivePicks } from "@/lib/api/archive/posting"
import { fitWarnings } from "@/lib/archive/fit"
import {
  getYoutubeErrorMessage,
  loadMainThumbnailFor,
  loadPaidAdIn,
  loadRelatedVideo,
  sendYoutubeUpload,
  writeYoutubeUploadWords,
  type ShortsLongVideo,
  type YoutubeChannel,
  type YoutubePostRow,
  type YoutubeTemplateRow,
} from "@/lib/api/social/youtube"
import {
  ABOUT_MAX,
  DESCRIPTION_MAX,
  isShort,
  splitTags,
  tagsLength,
  TAGS_MAX,
  TITLE_MAX,
  uploadWordsProblem,
} from "@/lib/social/youtube/options"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { channelName } from "@/lib/social/youtube/options"

/** The boxes whose words are kept for the video they are for. */
const WORD_FIELDS = ["about", "title", "description", "tags"] as const
type WordField = (typeof WORD_FIELDS)[number]

/** The boxes Write with AI writes in. */
const WRITTEN_FIELDS = ["title", "description", "tags"] as const
type WrittenField = (typeof WRITTEN_FIELDS)[number]

const NOTHING_DRAFTED = { title: "", description: "", tags: "" }

const NOTHING_FILLED = { about: "", title: "", description: "" }

/** What a picked video puts in the boxes nobody typed in: its name, its caption, and both as what it is about. */
function filledWords({ item, caption }: ArchivePick) {
  return {
    about: [item.title, item.description].filter(Boolean).join(". ").slice(0, ABOUT_MAX),
    title: item.title.slice(0, TITLE_MAX),
    description: caption.slice(0, DESCRIPTION_MAX),
  }
}

/** "No template" in the Template dropdown, which a Select cannot hold as "". */
const NO_TEMPLATE = "none"
/** "None" in Points to, for the same reason. */
const NO_RELATED = "none"

/**
 * YouTube's New post (YouTube task, parts 3 to 7), in New post's popover as
 * Tyler condensed it on 2 Dec 2026: the title, description and tags (with
 * three titles to pick from once written), the video and thumbnail side by
 * side, the AI card (what it is about, the template, Write with AI and
 * YouTube's AI-made question), then the channel and Upload in the foot.
 *
 * Write fills the boxes in the picked channel's voice; only what is in them
 * when Post is pressed goes out. Post sends the upload to the channel's
 * browser or phone, once. A tall video of three minutes or less goes up as a
 * Short, which takes no thumbnail.
 */
export function YoutubeComposer({
  projectId,
  posts,
  channel,
  templates,
  channelPicker,
  onPosted,
  startItemId = null,
}: {
  projectId: string
  /** The project's uploads, whose posted long videos a Short may point to (Features/08 Part 4). */
  posts: YoutubePostRow[]
  /** An Archive item to open with, picked as From archive picks it (Features/08 Part 6). */
  startItemId?: string | null
  /** The channel picked in the dropdown above Post, or null when none is. */
  channel: YoutubeChannel | null
  templates: YoutubeTemplateRow[]
  channelPicker: React.ReactNode
  onPosted: () => Promise<void>
}) {
  const [mediaUrl, setMediaUrl] = React.useState("")
  const [pick, setPick] = React.useState<ArchivePick | null>(null)
  const [waitingDraft, setWaitingDraft] = React.useState<{ id: string; title: string } | null>(null)
  // Half-written words are kept for the video they are for until it is posted (coming-back.md), so another
  // video starts with its own. Words typed before any video is picked are kept for the project.
  const owner = useKeptOwner()
  const wordsVideo = pick?.item.id ?? mediaUrl
  const wordsKey = (field: WordField, video = wordsVideo) => keptKey(`youtube-${field}`, owner, projectId, video)
  // Nothing typed shows what the picked video fills in, which is never kept: a renamed video fills its new name.
  const filled = pick ? filledWords(pick) : NOTHING_FILLED
  const [typedAbout, setAbout, forgetAbout] = useKept<string | null>(wordsKey("about"), null, isString)
  const about = typedAbout ?? filled.about
  const [templateId, setTemplateId] = React.useState<string>(NO_TEMPLATE)
  const [titles, setTitles] = React.useState<string[]>([])
  const [typedTitle, setTitle, forgetTitle] = useKept<string | null>(wordsKey("title"), null, isString)
  const title = typedTitle ?? filled.title
  const [typedDescription, setDescription, forgetDescription] = useKept<string | null>(wordsKey("description"), null, isString)
  const description = typedDescription ?? filled.description
  const [typedTags, setTags, forgetTags] = useKept<string | null>(wordsKey("tags"), null, isString)
  const tags = typedTags ?? ""
  const [thumbnailUrl, setThumbnailUrl] = React.useState("")
  const [aiMade, setAiMade] = React.useState(false)
  // YouTube's paid promotion question. It follows the picked video's export until it is ticked or unticked by hand,
  // and the item whose export had a paid ad is kept, so an answer for another video never counts.
  const [paidByHand, setPaidByHand] = React.useState<boolean | null>(null)
  const [paidItemId, setPaidItemId] = React.useState<string | null>(null)
  // A long video's end screen, on to begin with (Features/08 Part 7, youtube/end-screen.md).
  const [endScreen, setEndScreen] = React.useState(true)
  // A Short's Points to (Features/08 Part 4): what the server found for this video on this channel, and a pick
  // made by hand, each kept for the video and channel it was for, so another pick starts again.
  const [found, setFound] = React.useState<{ key: string; answer: ShortsLongVideo } | null>(null)
  // The long video's read that failed, with its reason, and how many times Try again was pressed (Polish/13 Part 25).
  const [relatedFailed, setRelatedFailed] = React.useState<{ key: string; message: string } | null>(null)
  const [relatedTries, setRelatedTries] = React.useState(0)
  const [pointsTo, setPointsTo] = React.useState<{ key: string; url: string } | null>(null)
  /** The AI toggle: What the video is about, the template, Write with AI and AI-made show only while it is open. */
  const [aiTools, setAiTools] = React.useState(false)
  /** What the AI last wrote, kept beside what went out. */
  const [drafted, setDrafted] = React.useState(NOTHING_DRAFTED)
  /** What Write with AI wrote over, for the video it was written for. A box holding null shows its filled-in words. */
  const [before, setBefore] = React.useState<(Record<WrittenField, string | null> & { video: string; titles: string[]; drafted: typeof drafted }) | null>(null)
  const [writing, setWriting] = React.useState(false)
  const [posting, setPosting] = React.useState(false)

  // A template deleted meanwhile is no longer offered, so the pick falls back to none.
  const template = templates.find((row) => row.id === templateId) ?? null
  const short = pick ? isShort({ width: pick.item.width, height: pick.item.height, durationMs: pick.item.durationMs }) : false
  const tagList = splitTags(tags)
  // A limit passed shows as it is typed; a missing title is said only when Upload is pressed.
  const problem = title.trim() ? uploadWordsProblem({ title, description, tags: tagList }) : null
  const stopped = channelStop(channel)
  // Found for a phone too, so its upload's row can say the link was not set because a phone uploaded it.
  const channelId = channel?.id ?? null
  const relatedKey = short && channelId && mediaUrl ? `${channelId}|${mediaUrl}` : null
  const longVideo = found && found.key === relatedKey ? found.answer : null
  const relatedUrl = relatedKey && pointsTo?.key === relatedKey ? pointsTo.url : (longVideo?.post?.url ?? "")
  // The channel's posted long videos, newest first, with the one found for this Short even when it is not listed.
  const longPosts = channel ? posts.filter((row) => row.account.id === channel.id && row.status === "posted" && !row.isShort && row.postUrl) : []
  const relatedChoices = [
    ...(longVideo?.post && !longPosts.some((row) => row.postUrl === longVideo.post?.url) ? [{ url: longVideo.post.url, title: longVideo.post.title }] : []),
    ...longPosts.map((row) => ({ url: row.postUrl, title: row.title })),
  ]

  // The long video this Short was cut from, once a Short and a channel are both picked.
  React.useEffect(() => {
    if (!relatedKey || !channelId) return
    let live = true
    loadRelatedVideo({ accountId: channelId, mediaUrl }).then(
      (answer) => {
        if (live) setFound({ key: relatedKey, answer })
      },
      (failure: unknown) => {
        if (live) setRelatedFailed({ key: relatedKey, message: getYoutubeErrorMessage(failure) })
      }
    )
    return () => {
      live = false
    }
  }, [relatedKey, channelId, mediaUrl, relatedTries])
  const relatedError = relatedKey && relatedFailed?.key === relatedKey ? relatedFailed.message : null
  const lookingForLongVideo = Boolean(relatedKey) && found?.key !== relatedKey && !relatedError

  // Whether the picked video has a paid ad in it. One that could not be read is asked again when Upload is clicked.
  const itemId = pick?.item.id ?? null
  React.useEffect(() => {
    if (!itemId) return
    let live = true
    loadPaidAdIn(itemId).then(
      (paid) => {
        if (live && paid) setPaidItemId(itemId)
      },
      () => undefined
    )
    return () => {
      live = false
    }
  }, [itemId])
  const hasPaidAd = itemId !== null && paidItemId === itemId
  const paidPromotion = paidByHand ?? hasPaidAd

  // A draft ticked for YouTube in Video's send window waits here, as on Instagram.
  React.useEffect(() => {
    let cancelled = false
    loadArchivePicks(projectId, "youtube").then(
      (answer) => {
        const first = answer.items.find((item) => answer.draftIds.includes(item.id))
        if (!cancelled) setWaitingDraft(first ? { id: first.id, title: first.title || "Untitled" } : null)
      },
      () => undefined
    )
    return () => {
      cancelled = true
    }
  }, [projectId])

  // The video picked last, and the thumbnail filled in for a picked video, for applyPick's Thumbnail box rule.
  const pickedRef = React.useRef<string | null>(null)
  const autoThumbnailRef = React.useRef<string | null>(null)

  /**
   * Another video in the form. A box left empty for it goes back to being filled in, the AI's three titles were
   * for the last one, and `carry` moves over words typed before any video was picked.
   */
  function startWords(video: string, carry: boolean) {
    if (video === wordsVideo) return
    setTitles([])
    setDrafted(NOTHING_DRAFTED)
    for (const field of WORD_FIELDS) {
      const key = wordsKey(field, video)
      if (readKept(key, isString)?.trim() === "") forgetKept(key)
      if (!carry || pick || mediaUrl) continue
      const typed = readKept(wordsKey(field, ""), isString)
      if (!typed?.trim() || readKept(key, isString)) continue
      writeKept(key, typed)
      forgetKept(wordsKey(field, ""))
    }
    // Undo rewrite goes with the words it is for.
    if (carry && !pick && !mediaUrl) setBefore((current) => current && { ...current, video })
  }

  function applyPick(picked: ArchivePick, carry = true) {
    startWords(picked.item.id, carry)
    setPick(picked)
    setMediaUrl(picked.mediaUrl)
    // An empty Thumbnail box takes the video's starred wide thumbnail (Main thumbnail fills the YouTube upload).
    // A box filled by hand is left alone, and a Short takes none. A box still holding the last
    // video's filled-in thumbnail counts as empty, so picking another video brings its own.
    pickedRef.current = picked.item.id
    const filledByUs = !!thumbnailUrl && thumbnailUrl === autoThumbnailRef.current
    if (filledByUs) {
      setThumbnailUrl("")
      autoThumbnailRef.current = null
    }
    if ((!thumbnailUrl || filledByUs) && !isShort({ width: picked.item.width, height: picked.item.height, durationMs: picked.item.durationMs })) {
      const itemId = picked.item.id
      void loadMainThumbnailFor(itemId)
        .then((url) => {
          // An answer for a video picked before the current one is dropped.
          if (!url || pickedRef.current !== itemId) return
          setThumbnailUrl((current) => {
            if (current) return current
            autoThumbnailRef.current = url
            return url
          })
        })
        // Not finding it leaves the box empty, as before.
        .catch(() => undefined)
    }
  }

  async function applyDraft(itemId: string, carry = true) {
    try {
      const item = await loadArchiveItem(itemId)
      applyPick({ item, mediaUrl: item.fileUrl, mediaUrls: [item.fileUrl], caption: item.captions.youtube ?? item.caption, warnings: fitWarnings("youtube", item) }, carry)
      setWaitingDraft(null)
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    }
  }

  // Opened from Post to YouTube: its Archive item is picked once, when the form starts.
  const startedRef = React.useRef(false)
  React.useEffect(() => {
    if (!startItemId || startedRef.current) return
    startedRef.current = true
    // Words left from before belong to no video, so they stay out of this one.
    void applyDraft(startItemId, false)
    // applyDraft is read once, for the item the form started with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startItemId])

  async function write() {
    if (!channel) {
      showErrorToast("Pick the channel to post as first, so the words are in its voice.")
      return
    }
    if (!about.trim() && !pick) {
      showErrorToast("Say what the video is about first, in a line or two, or pick a video from the project.")
      return
    }
    setWriting(true)
    try {
      const words = await writeYoutubeUploadWords({ accountId: channel.id, about, mediaUrl, templateId: template?.id ?? null })
      // Read as the AI's words arrive, so what was typed meanwhile is kept too.
      const held = (field: WrittenField) => readKept(wordsKey(field), isString) ?? null
      const now = { title: held("title"), description: held("description"), tags: held("tags") }
      const shown = [now.title ?? filled.title, now.description ?? filled.description, now.tags ?? ""]
      const untouched = drafted.title !== "" && titles.includes(shown[0]) && shown[1] === drafted.description && shown[2] === drafted.tags
      // A second draft over an untouched first one still goes back to the words before both.
      if (!untouched) setBefore(shown.some((text) => text.trim()) ? { ...now, video: wordsVideo, titles, drafted } : null)
      setTitles(words.titles)
      setTitle(words.titles[0] ?? "")
      setDescription(words.description)
      setTags(words.tags.join(", "))
      setDrafted({ title: words.titles[0] ?? "", description: words.description, tags: words.tags.join(", ") })
    } catch (failure) {
      showErrorToast(getYoutubeErrorMessage(failure))
    } finally {
      setWriting(false)
    }
  }

  /** Undo rewrite: the three boxes as they were before Write with AI. */
  function undoWrite() {
    if (!before) return
    for (const field of WRITTEN_FIELDS) {
      const text = before[field]
      if (text === null) forgetKept(wordsKey(field))
      else writeKept(wordsKey(field), text)
    }
    setTitles(before.titles)
    setDrafted(before.drafted)
    setBefore(null)
  }

  async function post() {
    if (!channel) {
      showErrorToast("Pick the channel to upload as, beside Upload.")
      return
    }
    if (!mediaUrl) {
      showErrorToast("Pick a video from the project or your media library first.")
      return
    }
    const refused = uploadWordsProblem({ title, description, tags: tagList })
    if (refused) {
      showErrorToast(refused)
      return
    }
    if (stopped) {
      showErrorToast(`${stopped} Nothing was sent.`)
      return
    }
    setPosting(true)
    try {
      // Off and never touched may only mean the first look failed or is still on its way, so it is asked once more.
      const paid = paidPromotion || (paidByHand === null && itemId !== null && (await loadPaidAdIn(itemId)))
      await sendYoutubeUpload({
        accountId: channel.id,
        mediaUrl,
        title,
        description,
        tags,
        thumbnailUrl: short ? "" : thumbnailUrl,
        aiMade,
        paidPromotion: paid,
        templateId: template?.id ?? null,
        draftTitle: drafted.title,
        draftDescription: drafted.description,
        relatedVideoUrl: short ? relatedUrl : "",
        endScreen: !short && endScreen,
      })
      setPick(null)
      setMediaUrl("")
      setTitles([])
      forgetAbout()
      forgetTitle()
      forgetDescription()
      forgetTags()
      setThumbnailUrl("")
      setAiMade(false)
      setPaidByHand(null)
      setEndScreen(true)
      setPointsTo(null)
      setDrafted(NOTHING_DRAFTED)
      setBefore(null)
      await onPosted()
    } catch (failure) {
      showErrorToast(getYoutubeErrorMessage(failure))
    } finally {
      setPosting(false)
    }
  }

  return (
    // One column that never grows past New post's popover.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
      {waitingDraft && !pick ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
          <span className="min-w-0 flex-1">A draft is waiting: {waitingDraft.title}</span>
          <Button type="button" size="sm" onClick={() => void applyDraft(waitingDraft.id)}>
            Use it
          </Button>
        </div>
      ) : null}

      {titles.length > 1 ? (
        <div className="grid gap-2">
          <Label>Pick a title</Label>
          <div className="grid gap-1.5">
            {titles.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={choice === title}
                onClick={() => setTitle(choice)}
                className={cn(
                  "rounded-md border px-3 py-2 text-left text-sm hover:bg-accent",
                  choice === title && "border-foreground bg-accent font-medium"
                )}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="youtube-title">Title</Label>
        <Input id="youtube-title" value={title} onChange={(event) => setTitle(event.target.value)} aria-invalid={title.trim().length > TITLE_MAX ? true : undefined} />
        <p className={cn("text-xs", title.trim().length > TITLE_MAX ? "text-destructive" : "text-muted-foreground")}>
          <CharsOf used={title.trim().length} max={TITLE_MAX} />
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="youtube-description">Description</Label>
        <Textarea
          id="youtube-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          aria-invalid={description.length > DESCRIPTION_MAX ? true : undefined}
          placeholder="Write it, or tick AI below to have it written"
        />
        <p className={cn("text-xs", description.length > DESCRIPTION_MAX ? "text-destructive" : "text-muted-foreground")}>
          <CharsOf used={description.length} max={DESCRIPTION_MAX} />
        </p>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="youtube-tags" hint="Search phrases people type, with a comma between each. YouTube counts them together.">
          Tags
        </FieldLabel>
        <Input id="youtube-tags" value={tags} onChange={(event) => setTags(event.target.value)} aria-invalid={tagsLength(tagList) > TAGS_MAX ? true : undefined} />
        <p className={cn("text-xs", tagsLength(tagList) > TAGS_MAX ? "text-destructive" : "text-muted-foreground")}>
          {tagList.length} {tagList.length === 1 ? "tag" : "tags"} · <CharsOf used={tagsLength(tagList)} max={TAGS_MAX} />
        </p>
      </div>
      {problem ? <p className="text-sm text-destructive">{problem}</p> : null}

      {/* Video and Thumbnail side by side, under the words (Tyler, 2 Dec 2026: "video and thumbnail can be one
          row", then of Title, Description and Tags: "these should be above the images"); a Short takes no
          thumbnail of its own, so its video has the row. */}
      <div className={cn("grid gap-3", short ? "grid-cols-[minmax(0,1fr)]" : "grid-cols-2")}>
        {pick ? (
          <div className="grid min-w-0 content-start gap-2">
            <Label>Video</Label>
            <div className="relative">
              <span className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-muted">
                {pick.item.coverUrl ? <img src={pick.item.coverUrl} alt="" className="size-full object-cover" /> : null}
              </span>
              <Button
                type="button"
                variant="destructive"
                size="icon-sm"
                aria-label="Remove the video"
                className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 rounded-full shadow-md ring-2 ring-background"
                onClick={() => {
                  setPick(null)
                  setMediaUrl("")
                  // A thumbnail still on its way for the removed video stays out of the box.
                  pickedRef.current = null
                }}
              >
                <XIcon className="size-4" />
              </Button>
            </div>
            <span className="truncate text-xs text-muted-foreground">
              {pick.item.title || "Untitled"} · {short ? "a Short" : "a video"}
            </span>
          </div>
        ) : (
          <MediaSlot
            label="Video"
            pickLabel="Pick video"
            videos
            value={mediaUrl}
            onChange={(url) => {
              if (url) startWords(url, true)
              setMediaUrl(url)
            }}
            projectId={projectId}
            onArchivePick={(picked) => applyPick(picked)}
          />
        )}
        {short ? null : (
          <MediaSlot
            label="Thumbnail"
            hint="YouTube picks a frame when there is none. Only a channel YouTube has verified with a phone number can set its own thumbnail. On any other the video still goes up, and its row says why the thumbnail did not take."
            pickLabel="Pick image"
            value={thumbnailUrl}
            onChange={setThumbnailUrl}
            projectId={projectId}
            onArchivePick={(picked) => setThumbnailUrl(picked.mediaUrl)}
          />
        )}
      </div>
      {pick?.warnings.map((warning) => (
        <p key={warning} className="text-sm text-amber-600 dark:text-amber-400">
          {warning}
        </p>
      ))}
      {short ? (
        <p className="text-xs text-muted-foreground">This goes up as a Short: it is tall or square and three minutes or less. A Short takes no thumbnail of its own.</p>
      ) : null}

      {/* A Short's Related video (Features/08 Part 4, youtube/youtube-module.md): the long video it was cut from,
          once that is on this channel, or another of its posted videos, or none. */}
      {short && channel?.phone ? (
        <p className="text-xs text-muted-foreground">A phone upload can't point a Short to a long video, so this one goes up pointing to none.</p>
      ) : short && channel ? (
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="youtube-points-to"
            hint="YouTube Studio's Related video: a link on the Short that takes a viewer to the long video. Set by the browser after the upload. If it does not take, the Short is still up and its row says why."
          >
            Points to
          </FieldLabel>
          <Select
            value={relatedUrl || NO_RELATED}
            onValueChange={(value) => relatedKey && setPointsTo({ key: relatedKey, url: value === NO_RELATED ? "" : value })}
          >
            <SelectTrigger id="youtube-points-to" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_RELATED}>None</SelectItem>
              {relatedChoices.map((choice) => (
                <SelectItem key={choice.url} value={choice.url}>
                  {choice.title || choice.url}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {relatedError ? (
            <ErrorRow
              message={relatedError}
              onRetry={() => {
                setRelatedFailed(null)
                setRelatedTries((count) => count + 1)
              }}
            />
          ) : lookingForLongVideo ? (
            <LoadingRow label="Looking for the long video" />
          ) : null}
          {longVideo?.longVideo && !longVideo.post ? (
            <p className="text-xs text-muted-foreground">
              {longVideo.longVideo} is not on this channel yet, so the Short points to none unless another is picked.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* A long video's end screen (Features/08 Part 7, youtube/end-screen.md), on to begin with. */}
      {/* A phone channel gets the reason written out, as Points to does, not a tickbox that does nothing
          (Polish/13 Part 26). */}
      {short ? null : channel?.phone ? (
        <p className="text-xs text-muted-foreground">A phone upload can't set the end screen, so this video goes up without one.</p>
      ) : (
        <div className="flex items-center gap-2">
          <Checkbox id="youtube-end-screen" checked={endScreen} onCheckedChange={(checked) => setEndScreen(checked === true)} />
          <FieldLabel
            htmlFor="youtube-end-screen"
            hint="Subscribe and a Best for viewer video over the last 20 seconds, where the editor's end screen guide shows them. Set in YouTube Studio by the browser. If it does not take, the video is still up and its row says why."
          >
            End screen
          </FieldLabel>
        </div>
      )}

      {/* Always showing, a Short's and a media library video's too (Features/18 Part 6). */}
      <div className="grid gap-1">
        <div className="flex items-center gap-2">
          <Checkbox id="youtube-paid-promotion" checked={paidPromotion} onCheckedChange={(checked) => setPaidByHand(checked === true)} />
          <FieldLabel
            htmlFor="youtube-paid-promotion"
            hint="YouTube asks this on every upload: did somebody pay for something in the video, such as a sponsor or a product shown? Tick it and YouTube tells viewers. If YouTube's box does not show, the video is not made public."
          >
            Paid promotion
          </FieldLabel>
        </div>
        {hasPaidAd ? <p className="text-xs text-muted-foreground">This video has a paid ad in it.</p> : null}
      </div>

      {/* One AI card under the images, ticked off to begin with (Tyler, 2 Dec 2026: "add these elements into a
          checkbox called "Ai"", "Put them in a toggle", then "look like that" with Trade's Exit card): ticked, it
          holds What the video is about, the template with Write with AI, and YouTube's AI-made question. What
          was typed stays while it is off. */}
      <OptionCard
        id="youtube-ai-tools"
        title="AI"
        hint="Write the title, description and tags with AI from what the video is about, and answer YouTube's question about AI-made video."
        checked={aiTools}
        onCheckedChange={setAiTools}
      >
      <div className="grid gap-2">
        <FieldLabel htmlFor="youtube-about" hint="A line or two for the AI. It is never posted.">
          What the video is about
        </FieldLabel>
        <Textarea
          id="youtube-about"
          value={about}
          maxLength={ABOUT_MAX}
          onChange={(event) => setAbout(event.target.value)}
          placeholder="How to set up the timer for a study night, shown on a phone"
        />
      </div>

      <div className="grid gap-2">
        <FieldLabel
          htmlFor="youtube-template"
          hint="A description layout this project keeps. Write copies its fixed words as typed and has the AI write the rest. Make them on the Templates tab of the project's ⋮."
        >
          Description template
        </FieldLabel>
        {/* Write with AI on the template's row (Tyler, 2 Dec 2026: "the write with ai button can be one row as
            selecting template"): it writes from the template picked. */}
        <div className="flex min-w-0 items-center gap-2">
          <Select value={template ? template.id : NO_TEMPLATE} onValueChange={setTemplateId}>
            <SelectTrigger id="youtube-template" className="min-w-0 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_TEMPLATE}>No template</SelectItem>
              {templates.map((row) => (
                <SelectItem key={row.id} value={row.id}>
                  {row.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" className="shrink-0" disabled={writing} onClick={() => void write()}>
            {writing ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            Write with AI
          </Button>
        </div>
        {before?.video === wordsVideo ? <UndoRewrite disabled={writing} onUndo={undoWrite} /> : null}
      </div>
        <div className="flex items-center gap-2">
          <Checkbox id="youtube-ai-made" checked={aiMade} onCheckedChange={(checked) => setAiMade(checked === true)} />
          <FieldLabel
            htmlFor="youtube-ai-made"
            hint="YouTube asks this on every upload: does the video show realistic people, places or events that were made or changed by AI? Tick it and YouTube labels the video."
          >
            AI-made or altered
          </FieldLabel>
        </div>
      </OptionCard>

      {/* The channel and Upload stay at the popover's foot while the form scrolls (Tyler, 2 Dec 2026). */}
      <NewPostFooter>
        {stopped ? <p className="text-xs text-amber-600 dark:text-amber-400">{stopped}</p> : null}
        <div className="flex min-w-0 items-center gap-2">
          {channelPicker}
          <Hint
            label={
              channel
                ? `${channelName(channel.handle)} uploads it ${channel.phone ? "in the YouTube app on its phone" : "in YouTube Studio in its browser"}, Public and not made for kids, once. An upload that fails is never tried again by itself.`
                : null
            }
          >
            <Button type="button" className="shrink-0" disabled={posting} onClick={() => void post()}>
              {posting ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
              {channel?.phone ? "Upload from phone" : "Upload"}
            </Button>
          </Hint>
        </div>
      </NewPostFooter>
    </div>
  )
}

/** Why the picked channel cannot take an upload now, in words, or null. */
function channelStop(channel: YoutubeChannel | null): string | null {
  if (!channel) return null
  const name = channelName(channel.handle)
  if (channel.banScreen) return `${name} hit a ban screen and was stopped. Let it run again from its settings on the Accounts dashboard.`
  if (channel.paused) {
    return channel.paused === "account"
      ? `${name} is paused.`
      : channel.paused === "brake"
        ? brakeWords("youtube")
        : channel.paused === "network"
          ? `This network is paused on ${name}'s project.`
          : `${name}'s project is paused.`
  }
  if (!channel.handle) return `${name}: YouTube has not been read signed in yet. Sign it in, then click Check now on the Accounts dashboard.`
  if (!channel.phone && !channel.profileName) return `${name} runs nowhere. Pick its browser profile or phone on the Accounts dashboard.`
  const phone = channel.phone
  if (phone?.status === "offline") return `${phone.name} is offline: ${phone.offlineReason}.`
  if (phone?.addressStop) return `${phone.name} was stopped for showing the wrong address: ${phone.addressStop}`
  return null
}
