import * as React from "react"
import { isString, keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import {
  ChevronRightIcon,
  GripVerticalIcon,
  ImagesIcon,
  Loader2Icon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  TypeIcon,
  UploadIcon,
} from "lucide-react"
import { toast } from "sonner"

import { MediaPicker } from "@/components/media/media-picker"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { FoldingMenu, MenuAction, useOpenSections } from "@/components/shared/folding-menu"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Hint } from "@/components/video-assets/hint"
import { OUTLINED_CARD_X, OutlinedCard, ToolBody, ToolPanelFrame } from "@/components/video-editor/tool-panel-frame"
import { AdReadDialog } from "@/components/video-editor/ad-read-dialog"
import { AdsInVideoCard } from "@/components/video-editor/ads-in-video-card"
import { useCaptionSettings } from "@/components/video-editor/caption-settings-context"
import {
  useEditorRuntime,
  useEditorSelector,
} from "@/components/video-editor/editor-store"
import { useDragToTimeline } from "@/components/video-editor/use-drag-to-timeline"
import { YouTubeAdBreaksCard } from "@/components/video-editor/youtube-ad-breaks-card"
import { LengthCounter } from "@/components/video-assets/length-counter"
import { getMediaErrorMessage, uploadMedia } from "@/lib/api/media/media"
import {
  addClipToShelf,
  addLibraryFileToShelf,
  addTextToShelf,
  getAdsErrorMessage,
  loadAdsShelf,
  loadLoudness,
  loadViewerCurves,
  removeFromShelf,
  removeTextAdLook,
  saveAdPaid,
  writeAdText,
  type AdsShelf,
  type ShelfAd,
} from "@/lib/api/video/ads"
import { loadAiToolsAvailability } from "@/lib/api/video/ai-tools"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { WriterId } from "@/lib/video/ai-choices"
import { withEstimate, writerCostCents } from "@/lib/video/ai-estimates"
import {
  AD_ABOUT_MAX,
  AD_TOO_FEW_CURVES_MESSAGE,
  DEFAULT_AD_RULES,
  DEFAULT_TEXT_AD_LOOK,
  MAX_ADS_PLACED,
  TEXT_AD_MAX,
  TEXT_AD_MS,
  adCountForLength,
  adsOf,
  clipAdTemplate,
  formatAdClock,
  layAd,
  lengthForPlacing,
  markAdsPaid,
  matchedVolume,
  PAID_AD_HINT,
  placeAdAtEdge,
  placeAds,
  swapAds,
  textAdSafeBox,
  textAdTemplate,
  viewerSpots,
  voiceMediaId,
  type AdTemplate,
  type TextAdLook,
} from "@/lib/video/ads"
import { editorId, loadMediaDurationMs } from "@/lib/video/timeline-utils"
import { cn } from "@/lib/utils"

/**
 * The Ads panel (`workspace/docs/ads.md`): your ads shelf, placing an ad in
 * equal parts or where viewers stay, a text ad over the video, and what the
 * video's ads add up to. Everything it does to the timeline is one undo step.
 * Laid out as in Tyler's picture of 26 Dec 2026.
 */

type Busy = "place" | "swap" | "add" | "write" | "upload" | null

const STANDARD_LOOK = "standard"
/** How many files are opened at once to read how long they are. */
const LENGTHS_AT_ONCE = 3

type Where = "equal" | "viewers"
type Edge = "start" | "end"

/** How long each file plays, by its id. A file never changes, so it is measured once and not again until the page is. */
const lengths = new Map<string, number>()

async function lengthOf(media: NonNullable<ShelfAd["media"]>) {
  const known = lengths.get(media.id)
  if (known !== undefined) return known
  const measured = await loadMediaDurationMs(media.url, media.file_type)
  lengths.set(media.id, measured)
  return measured
}

export function AdsPanel({ back }: { back: { label: string; onClick: () => void } }) {
  const { store, dispatch, clock, videoId } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const aspect = useEditorSelector((state) => state.aspect)
  const { look: captionLook, safeBoxes } = useCaptionSettings()
  const [shelf, setShelf] = React.useState<AdsShelf | null>(null)
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [refresh, setRefresh] = React.useState(0)
  const [countDraft, setCountDraft] = React.useState<string | null>(null)
  // The look picked is kept per person (coming-back.md).
  const owner = useKeptOwner()
  const [busy, setBusy] = React.useState<Busy>(null)
  // The ad Place ads is laying, so the wait shows on its own button.
  const [placingId, setPlacingId] = React.useState<string | null>(null)
  const [removingId, setRemovingId] = React.useState<string | null>(null)
  const [words, setWords] = React.useState("")
  const [keptLookId, setLookId] = useKept(keptKey("ads-look", owner), STANDARD_LOOK, isString)
  // A look deleted since, here or in another tab, is the standard one again.
  const lookId =
    keptLookId === STANDARD_LOOK || !shelf || shelf.looks.some((saved) => saved.id === keptLookId)
      ? keptLookId
      : STANDARD_LOOK
  const [readOpen, setReadOpen] = React.useState(false)
  const [picking, setPicking] = React.useState(false)
  const [writer, setWriter] = React.useState<WriterId | null>(null)
  const [addOpen, setAddOpen] = React.useState(false)
  const [shown, toggle] = useOpenSections<"text">()
  const fileRef = React.useRef<HTMLInputElement>(null)
  // What has been measured once is not measured again while the panel is open.
  const loudness = React.useRef(new Map<string, number | null>())

  React.useEffect(() => {
    let active = true
    loadAdsShelf()
      .then((loaded) => {
        if (!active) return
        setShelf(loaded)
        setLoadFailed(false)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [refresh])

  React.useEffect(() => {
    let active = true
    loadAiToolsAvailability()
      .then((available) => {
        if (active) setWriter(available.writer as WriterId | null)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const ads = shelf?.ads ?? []
  useLengthsOf(shelf?.ads)
  const rules = shelf?.rules
  const placingMs = lengthForPlacing(tracks)
  const suggested = rules ? adCountForLength(placingMs, rules) : 1
  const count = countDraft ?? String(suggested)
  const safeBox = textAdSafeBox(aspect, captionLook.platform, safeBoxes)
  const look: TextAdLook =
    shelf?.looks.find((saved) => saved.id === lookId)?.look ?? DEFAULT_TEXT_AD_LOOK

  /** How loud the ad plays so it matches the voice in this video (ads.ts, matchedVolume). */
  async function volumeFor(mediaId: string) {
    const voice = voiceMediaId(store.getSnapshot().state.tracks)
    if (!voice) return undefined
    const wanted = [mediaId, voice].filter((id) => !loudness.current.has(id))
    if (wanted.length) {
      try {
        const measured = await loadLoudness(wanted)
        for (const id of wanted) loudness.current.set(id, measured[id] ?? null)
      } catch {
        // Not measured: the ad plays as recorded.
        return undefined
      }
    }
    return matchedVolume(loudness.current.get(mediaId) ?? null, loudness.current.get(voice) ?? null)
  }

  async function templateFor(ad: ShelfAd): Promise<AdTemplate> {
    if (ad.kind === "text" || !ad.media) {
      return textAdTemplate({
        text: ad.text ?? ad.name,
        look: ad.look ?? DEFAULT_TEXT_AD_LOOK,
        shelfId: ad.id,
        paid: ad.paid,
        safeBox,
      })
    }
    const { media } = ad
    const [durationMs, volume] = await Promise.all([
      lengthOf(media),
      volumeFor(media.id),
    ])
    return clipAdTemplate({
      shelfId: ad.id,
      name: ad.name,
      mediaId: media.id,
      url: media.url,
      fileType: media.file_type,
      durationMs,
      paid: ad.paid,
      volume,
    })
  }

  function apply(
    result: ReturnType<typeof placeAds> | ReturnType<typeof layAd>
  ) {
    if ("refusal" in result) {
      showErrorToast(result.refusal)
      return false
    }
    const laid = Array.isArray(result) ? { tracks: result } : result
    dispatch({
      type: "EDIT_ADS",
      tracks: laid.tracks,
      selectClipId: "clipId" in laid ? laid.clipId : undefined,
    })
    return true
  }

  async function run(which: Busy, work: () => Promise<void>) {
    setBusy(which)
    try {
      await work()
    } catch (error) {
      showErrorToast(getAdsErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  function addAt(ad: ShelfAd, atMs: number) {
    void run("add", async () => {
      const template = await templateFor(ad)
      apply(layAd(store.getSnapshot().state.tracks, template, atMs, editorId))
    })
  }

  function place(ad: ShelfAd, where: Where) {
    const wanted = Number.parseInt(count, 10)
    if (!Number.isFinite(wanted) || wanted < 0 || wanted > MAX_ADS_PLACED) {
      showErrorToast(`Pick between 0 and ${MAX_ADS_PLACED} ads.`)
      return
    }
    // Settings suggests none for a short video, and the box can show that 0 (Polish/15 Part 11).
    if (wanted === 0) {
      toast("No ads to place.")
      return
    }
    setPlacingId(ad.id)
    void run("place", async () => {
      const template = await templateFor(ad)
      const current = store.getSnapshot().state.tracks
      let spots: number[] | undefined
      if (where === "viewers") {
        const curves = await loadViewerCurves(videoId)
        spots =
          viewerSpots({ curves, lengthMs: lengthForPlacing(current), count: wanted }) ?? undefined
        if (!spots) toast(AD_TOO_FEW_CURVES_MESSAGE)
      }
      // Where viewers stay can find fewer good spots than asked for.
      const laid = spots?.length ?? wanted
      apply(
        placeAds(current, template, laid, editorId, spots)
      )
    })
  }

  function placeAtEdge(ad: ShelfAd, edge: Edge) {
    setPlacingId(ad.id)
    void run("place", async () => {
      const template = await templateFor(ad)
      apply(placeAdAtEdge(store.getSnapshot().state.tracks, template, edge, editorId))
    })
  }

  function swap(fromShelfId: string, to: ShelfAd) {
    void run("swap", async () => {
      const template = await templateFor(to)
      apply(swapAds(store.getSnapshot().state.tracks, fromShelfId, template, editorId))
    })
  }

  function stepCount(by: number) {
    const now = Number.parseInt(count, 10)
    setCountDraft(String(Math.min(MAX_ADS_PLACED, Math.max(0, (Number.isFinite(now) ? now : suggested) + by))))
  }

  async function reloadShelf() {
    const loaded = await loadAdsShelf()
    setShelf(loaded)
    return loaded
  }

  async function handleUpload(list: FileList | null) {
    const file = list?.[0]
    if (!file) return
    await run("upload", async () => {
      let mediaId: string
      try {
        mediaId = (await uploadMedia(file)).id
      } catch (error) {
        showErrorToast(`${file.name}: ${getMediaErrorMessage(error)}`)
        return
      }
      await addClipToShelf(mediaId)
      await reloadShelf()
    })
  }

  function addFromLibrary(url: string) {
    setPicking(false)
    void run("upload", async () => {
      await addLibraryFileToShelf(url)
      await reloadShelf()
    })
  }

  async function takeOff(ad: ShelfAd) {
    setRemovingId(ad.id)
    try {
      await removeFromShelf(ad.id)
      await reloadShelf()
    } catch (error) {
      showErrorToast(getAdsErrorMessage(error))
    } finally {
      setRemovingId(null)
    }
  }

  /** The Paid tick: kept on the shelf first, then on this ad's copies already in the open video. */
  async function setPaid(ad: ShelfAd, paid: boolean) {
    const show = (value: boolean) =>
      setShelf((held) => held && { ...held, ads: held.ads.map((one) => (one.id === ad.id ? { ...one, paid: value } : one)) })
    show(paid)
    try {
      await saveAdPaid(ad.id, paid)
    } catch (error) {
      show(!paid)
      showErrorToast(getAdsErrorMessage(error))
      return
    }
    const { tracks } = store.getSnapshot().state
    const stale = adsOf(tracks).some(({ clip }) => clip.ad.shelfId === ad.id && (clip.ad.paid === true) !== paid)
    if (stale) dispatch({ type: "EDIT_ADS", tracks: markAdsPaid(tracks, (clip) => clip.ad.shelfId === ad.id, paid) })
  }

  async function readMade(shelfId: string) {
    try {
      const loaded = await reloadShelf()
      const made = loaded.ads.find((ad) => ad.id === shelfId)
      if (made) addAt(made, clock.getTime())
    } catch (error) {
      showErrorToast(getAdsErrorMessage(error))
    }
  }

  function textAdAtPlayhead() {
    if (!words.trim()) {
      showErrorToast("Type the ad's words first.")
      return
    }
    apply(
      layAd(
        store.getSnapshot().state.tracks,
        textAdTemplate({ text: words, look, safeBox }),
        clock.getTime(),
        editorId
      )
    )
  }

  function saveTextToShelf() {
    if (!words.trim()) {
      showErrorToast("Type the ad's words first.")
      return
    }
    void run("add", async () => {
      await addTextToShelf(words.trim(), look)
      await reloadShelf()
    })
  }

  function writeWithAi() {
    if (!words.trim()) {
      showErrorToast("Type a few words about the product first, then click Write with AI.")
      return
    }
    void run("write", async () => {
      setWords(await writeAdText(words.trim().slice(0, AD_ABOUT_MAX), videoId))
    })
  }

  async function forgetLook(id: string) {
    try {
      await removeTextAdLook(id)
      setLookId(STANDARD_LOOK)
      await reloadShelf()
    } catch (error) {
      showErrorToast(getAdsErrorMessage(error))
    }
  }

  const { dragHandlers, ghost } = useDragToTimeline<ShelfAd>({
    label: (ad) => ad.name,
    // An ad always lands on the Ads lane, whichever lane it was dropped on.
    onDrop: (ad, atMs) => addAt(ad, atMs),
  })

  const writeCents = writer ? writerCostCents(writer, 600 + words.length, 60) : null

  // Every action that changes the video closes the menu, so the timeline shows
  // what it did.
  function closeAnd(action: () => void) {
    setAddOpen(false)
    action()
  }

  // After the + has closed, so a window it opens keeps the focus.
  function closeThen(open: () => void) {
    setAddOpen(false)
    window.setTimeout(open, 0)
  }

  // Adds a text ad, a sponsor clip, one from the media library or an AI read (Tyler, 4 Nov 2026: "Put the add
  // text add to the + dropdown"). It is the heading's button since 20 Dec 2026, from his picture.
  const addAnAd = (
    <FoldingMenu
      label="Add an ad"
      open={addOpen}
      onOpenChange={setAddOpen}
      // Over the video, not the left menu (the UI standard, for a menu in a left panel).
      align="start"
      trigger={
        <Button type="button" className="w-full" disabled={busy === "upload"}>
          {busy === "upload" ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
          Add an ad
        </Button>
      }
    >
      {/* Drawn like the actions under it, an icon and a name, and folds
          open to the text ad's fields (Tyler, 4 Nov 2026: "fix ui"). */}
      <Collapsible open={shown.has("text")} onOpenChange={() => toggle("text")}>
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" className="w-full justify-start text-[13px] font-normal">
            <TypeIcon />
            Text ad
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "ml-auto text-muted-foreground transition-transform",
                shown.has("text") && "rotate-90"
              )}
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="p-2 text-sm">
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="ads-text">Words</Label>
            <Textarea
              id="ads-text"
              rows={1}
              maxLength={Math.max(TEXT_AD_MAX, AD_ABOUT_MAX)}
              value={words}
              placeholder="Try Brightly free for 30 days, code TYLER"
              onChange={(event) => setWords(event.target.value)}
            />
            <LengthCounter length={words.length} max={Math.max(TEXT_AD_MAX, AD_ABOUT_MAX)} />
            <p className="text-xs text-muted-foreground">
              Along the bottom for 8 seconds. Or type a few words about the product and
              click Write with AI.
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ads-look">Look</Label>
            <div className="flex items-center gap-2">
              <Select value={lookId} onValueChange={setLookId}>
                <SelectTrigger id="ads-look" className="min-w-0 flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={STANDARD_LOOK}>Standard</SelectItem>
                  {(shelf?.looks ?? []).map((saved) => (
                    <SelectItem key={saved.id} value={saved.id}>
                      {saved.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {lookId !== STANDARD_LOOK ? (
                <Hint label="Forget this look">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Forget this look"
                    onClick={() => void forgetLook(lookId)}
                  >
                    <Trash2Icon />
                  </Button>
                </Hint>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => closeAnd(textAdAtPlayhead)}>
              Add at playhead
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={saveTextToShelf}
            >
              Save to shelf
            </Button>
            <Button type="button" variant="outline" disabled={busy !== null} onClick={writeWithAi}>
              {busy === "write" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              {withEstimate("Write with AI", writeCents)}
            </Button>
          </div>
        </div>
        </CollapsibleContent>
      </Collapsible>

      <MenuAction icon={<UploadIcon />} onClick={() => closeThen(() => fileRef.current?.click())}>
        Upload a sponsor clip
      </MenuAction>
      <MenuAction icon={<ImagesIcon />} onClick={() => closeThen(() => setPicking(true))}>
        From your media
      </MenuAction>
      <MenuAction icon={<SparklesIcon />} onClick={() => closeThen(() => setReadOpen(true))}>
        AI sponsor read
      </MenuAction>
    </FoldingMenu>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <input
        ref={fileRef}
        type="file"
        accept="video/*,audio/*"
        hidden
        onChange={(event) => {
          void handleUpload(event.target.files)
          event.target.value = ""
        }}
      />

      <ToolPanelFrame back={back} title="Ads" mainAction={addAnAd}>
        <ToolBody>
          <OutlinedCard title="Your ads" count={ads.length || undefined}>
            {loadFailed ? (
              <ErrorRow
                message="Your ads could not be loaded."
                onRetry={() => setRefresh((n) => n + 1)}
                className={cn("py-4", OUTLINED_CARD_X)}
              />
            ) : shelf === null ? null : ads.length ? (
              <ul className="divide-y">
                {ads.map((ad) => (
                  <AdRow
                    key={ad.id}
                    ad={ad}
                    owner={owner}
                    busy={busy !== null}
                    placing={busy === "place" && placingId === ad.id}
                    removing={removingId === ad.id}
                    dragProps={dragHandlers(ad)}
                    onAdd={() => addAt(ad, clock.getTime())}
                    onRemove={() => void takeOff(ad)}
                    onPaid={(paid) => void setPaid(ad, paid)}
                    onPlace={(where) => (where === "start" || where === "end" ? placeAtEdge(ad, where) : place(ad, where))}
                  />
                ))}
              </ul>
            ) : (
              <p className={cn("py-4 text-sm text-muted-foreground", OUTLINED_CARD_X)}>
                No ads yet. Each one stays here for every video.
              </p>
            )}
          </OutlinedCard>

          <AdsInVideoCard
            shelf={ads}
            limitPercent={rules?.limitPercent ?? DEFAULT_AD_RULES.limitPercent}
            suggested={suggested}
            count={count}
            onCount={setCountDraft}
            onStep={stepCount}
            swapping={busy === "swap"}
            onSwap={swap}
          />

          <YouTubeAdBreaksCard />
        </ToolBody>
      </ToolPanelFrame>
      {ghost}

      <AdReadDialog
        open={readOpen}
        onClose={() => setReadOpen(false)}
        videoId={videoId}
        writer={writer}
        onMade={(shelfId) => void readMade(shelfId)}
      />
      <MediaPicker open={picking} onOpenChange={setPicking} onSelectMedia={addFromLibrary} />
    </div>
  )
}

/** Reads how long each clip on the shelf plays, a few at a time, and draws the panel again as each one is known. */
function useLengthsOf(ads: ShelfAd[] | undefined) {
  const [, drawAgain] = React.useReducer((drawn: number) => drawn + 1, 0)
  React.useEffect(() => {
    let active = true
    const waiting = (ads ?? []).flatMap(({ media }) => (media && !lengths.has(media.id) ? [media] : []))
    async function next() {
      for (let media = waiting.shift(); media && active; media = waiting.shift()) {
        // A file that will not open says so when it is placed. Its row just has no length.
        await lengthOf(media).catch(() => undefined)
        if (active) drawAgain()
      }
    }
    for (let i = 0; i < LENGTHS_AT_ONCE; i += 1) void next()
    return () => {
      active = false
    }
  }, [ads])
}

/** "Video, 8s". The length is left out until the file has been read. */
function adKind(ad: ShelfAd) {
  const kind =
    ad.kind === "text" ? "Text ad" : ad.read ? `Sponsor read by ${ad.read.voice_name}` : ad.media?.file_type === "audio" ? "Sound" : "Video"
  const ms = ad.kind === "text" ? TEXT_AD_MS : ad.media ? lengths.get(ad.media.id) : undefined
  return ms === undefined ? kind : `${kind}, ${formatAdClock(ms)}`
}

/**
 * One ad on the shelf. Its top line drags onto the timeline, + puts it at the
 * playhead and the bin takes it off the shelf. Under it, always showing since
 * Tyler's picture of 26 Dec 2026, are Paid, where it goes and Place ads.
 */
function AdRow({
  ad,
  owner,
  busy,
  placing,
  removing,
  dragProps,
  onAdd,
  onRemove,
  onPaid,
  onPlace,
}: {
  ad: ShelfAd
  owner: string
  /** Something is being laid or made, so nothing else can be placed yet. */
  busy: boolean
  placing: boolean
  removing: boolean
  dragProps: React.HTMLAttributes<HTMLElement>
  onAdd: () => void
  onRemove: () => void
  onPaid: (paid: boolean) => void
  onPlace: (where: Where | Edge) => void
}) {
  // Each ad has its own, kept per person (coming-back.md).
  const [where, setWhere] = useKept<Where>(keptKey("ads-where", owner, ad.id), "equal", oneOf(["equal", "viewers"]))
  // The very start or end is picked for this visit only: kept, each Place ad later on would add one more there.
  const [edge, setEdge] = React.useState<Edge | null>(null)
  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)] gap-3 py-4", OUTLINED_CARD_X)}>
      <div
        {...dragProps}
        className="flex cursor-grab touch-none items-center gap-1.5 select-none active:cursor-grabbing"
      >
        {/* Left out at the panel's narrowest, where the name needs its room. The whole line drags. */}
        <GripVerticalIcon aria-hidden className="mr-0.5 hidden size-4 shrink-0 text-muted-foreground @[16rem]/tool-body:block" />
        <div className="grid min-w-0 flex-1">
          <span className="line-clamp-4 text-[13px] font-medium [overflow-wrap:anywhere] @[16rem]/tool-body:line-clamp-2">{ad.name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{adKind(ad)}</span>
        </div>
        <Hint label="Add at playhead">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Add ${ad.name} at the playhead`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onAdd}
          >
            <PlusIcon />
          </Button>
        </Hint>
        <Hint label="Take off the shelf" disabled={removing}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="-mr-1.5 text-muted-foreground"
            disabled={removing}
            aria-label={`Take ${ad.name} off your shelf`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onRemove}
          >
            {removing ? <Loader2Icon className="animate-spin" /> : <Trash2Icon />}
          </Button>
        </Hint>
      </div>
      {/* It wraps where the panel, or "Where viewers stay", leaves no room for all three. The picker takes the room
          left on its line, and Place ads has a line to itself when it wraps. */}
      <div className="flex flex-wrap items-center gap-2">
        <Hint label={PAID_AD_HINT}>
          <div className="mr-1 flex items-center gap-2">
            <Checkbox id={`ad-paid-${ad.id}`} checked={ad.paid} onCheckedChange={(checked) => onPaid(checked === true)} />
            <Label htmlFor={`ad-paid-${ad.id}`} className="font-normal">
              Paid<span className="sr-only">: {ad.name}. {PAID_AD_HINT}</span>
            </Label>
          </div>
        </Hint>
        {/* A picker rather than tabs: "Where viewers stay" alone is wider than the panel when it opens at its narrowest. */}
        <Select
          value={edge ?? where}
          onValueChange={(value) => {
            if (value === "start" || value === "end") return setEdge(value)
            setEdge(null)
            setWhere(value as Where)
          }}
        >
          <SelectTrigger aria-label={`Where ${ad.name} goes`} className="min-w-0 flex-[999_1_auto]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="equal">Equal parts</SelectItem>
            <SelectItem value="viewers">Where viewers stay</SelectItem>
            <SelectItem value="start">At the start</SelectItem>
            <SelectItem value="end">At the end</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="secondary"
          className="grow"
          disabled={busy}
          aria-label={edge ? `Place ad: ${ad.name}` : `Place ads: ${ad.name}`}
          onClick={() => onPlace(edge ?? where)}
        >
          {placing ? <Loader2Icon className="animate-spin" /> : null}
          {edge ? "Place ad" : "Place ads"}
        </Button>
      </div>
    </li>
  )
}
