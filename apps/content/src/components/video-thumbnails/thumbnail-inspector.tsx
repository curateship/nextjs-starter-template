import * as React from "react"
import { keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { ThisThumbnailCard } from "@/components/content-app/draft-details/thumbnail-card"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BlendIcon,
  EraserIcon,
  EyeIcon,
  EyeOffIcon,
  FlipHorizontal2Icon,
  RectangleVerticalIcon,
  RefreshCwIcon,
  LockIcon,
  LockOpenIcon,
  FrameIcon,
  ImageIcon,
  Layers2Icon,
  LayersIcon,
  PaletteIcon,
  ScanEyeIcon,
  ShapesIcon,
  SlidersHorizontal,
  SparklesIcon,
  Trash2Icon,
  TypeIcon,
  WandSparklesIcon,
} from "lucide-react"

import { PanelBox } from "@/components/shared/panel-card"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"
import { ThumbnailCard } from "@/components/video-thumbnails/thumbnail-card"
import {
  ColorField,
  SliderField,
  SwitchField,
} from "@/components/broadcasts/inspector-fields"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  useDeletePicked,
  useSelectedLayer,
  useThumbnails,
} from "@/components/video-thumbnails/thumbnail-store"
import { SwatchField, TextLookTiles } from "@/components/video-thumbnails/text-look-tiles"
import { LengthCounter } from "@/components/video-assets/length-counter"
import { aiUnitCostCents } from "@/lib/ai/ai-models"
import { changePicture } from "@/lib/api/video/thumbnail-ai"
import {
  loadTextStyles,
  newThumbnail,
  pictureFromLibrary,
  removeWordStyle,
  saveWordStyle,
  type TextStyleRow,
} from "@/lib/api/video/thumbnails"
import { MediaPicker } from "@/components/media/media-picker"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Hint } from "@/components/video-assets/hint"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import {
  PICTURE_EDIT_LABELS,
  PICTURE_EDIT_WORDS_MAX,
  WORDED_EDITS,
  type PictureEditKind,
} from "@/lib/video/picture-edits"
import { formatCents } from "@/lib/video/project-spend"
import { MAX_SHAPE_LINE_WIDTH, MIN_SHAPE_LINE_WIDTH } from "@/lib/video/shapes"
import { CAROUSEL_SHADOW_DIRECTIONS, type CarouselShadowDirection } from "@/lib/video/carousel-schema"
import { TEXT_FONTS, type TextFontId } from "@/lib/video/text-fonts"
import {
  carryMarks,
  hasTextLook,
  tallFromWide,
  TEXT_STYLE_NAME_MAX,
  textStyleOf,
  withTextStyle,
  THUMBNAIL_SHAPE_KINDS,
  THUMBNAIL_SHAPE_LABELS_BY_KIND,
  THUMBNAIL_SIZES,
  type ThumbnailShapeKind,
  OUTLINE_WIDTH_MAX,
  SHADOW_BLUR_MAX,
  SHADOW_OFFSET_MAX,
  SHADOW_SPREAD_MAX,
  SHADOW_STRENGTH_MAX,
  TEXT_SHADOW_DEFAULTS,
  textShadowOf,
  TEXT_LOOKS,
  withoutTextLook,
  withTextLook,
  type ThumbnailLayer,
  type ThumbnailPicture,
  type ThumbnailShapeLayer,
  type ThumbnailText,
} from "@/lib/video/thumbnails"
import { fitWordsBox } from "@/lib/video/thumbnail-words-box"
import { measureWordsOnPage } from "@/components/video-thumbnails/words-ruler"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Thumbnail board's right-hand panel (thumbnails.md): the picked layer's
 * settings, which save themselves, or the board's own colour when nothing is
 * picked. It takes the clip inspector's place while the section is open.
 */
export function ThumbnailInspector() {
  const { open, design, change, selectedLayerIds, video } = useThumbnails()
  const layer = useSelectedLayer()
  // In the order they were picked, so the first one picked shows its values.
  const several = design
    ? selectedLayerIds.flatMap((id) => design.layers.find((one) => one.id === id) ?? [])
    : []
  const severalWords = several.length > 1 && several.every((one) => one.type === "text") ? (several as ThumbnailText[]) : null

  function patch(next: Partial<ThumbnailLayer>) {
    if (!layer) return
    change((current) => ({
      ...current,
      layers: current.layers.map((one) =>
        one.id === layer.id ? ({ ...one, ...next } as ThumbnailLayer) : one
      ),
    }))
  }

  /** The same change on every picked layer (Tyler, 26 Nov 2026). */
  function patchAll(next: Partial<ThumbnailLayer>) {
    change((current) => ({
      ...current,
      layers: current.layers.map((one) =>
        selectedLayerIds.includes(one.id) ? ({ ...one, ...next } as ThumbnailLayer) : one
      ),
    }))
  }

  const title = several.length > 1
    ? severalWords
      ? `${several.length} words layers`
      : `${several.length} layers`
    : !layer
    ? "Board"
    : layer.type === "text"
      ? "Words"
      : layer.type === "image"
        ? "Picture"
        : layer.type === "shape"
          ? THUMBNAIL_SHAPE_LABELS_BY_KIND[layer.shape]
          : layer.type === "spot"
            ? "Picture spot"
            : "Shade"

  return (
    <div data-screen-label="Inspector" className="flex h-full min-h-0 flex-col">
      <DashboardCardTitleHeader icon={<SlidersHorizontal className="size-4" />} title={title} />
      <ScrollArea className="min-h-0 flex-1">
        {/* The shell's side panel body: its gutter, and the mark Settings → Styling → Panel cards reaches the cards through. */}
        <div data-side-panel-body="" className={cn(PANEL_GUTTER, "grid auto-rows-min grid-cols-[minmax(0,1fr)]")}>
          {!open || !design ? (
            <PanelBox>
              <p className="text-sm text-muted-foreground">Make a thumbnail on the left to start.</p>
            </PanelBox>
          ) : severalWords ? (
            <>
              <TextCards layers={severalWords} patch={patchAll} />
              <SeveralLayersCard count={several.length} words />
              <LayersCard />
            </>
          ) : several.length > 1 ? (
            <>
              <SeveralLayersCard count={several.length} />
              <LayersCard />
            </>
          ) : !layer ? (
            <>
              <ThumbnailCard icon={<FrameIcon />} title="Board" description="Pick a layer on the board to change it. Drag a layer to move it, its corner dot to resize it and its top dot to turn it. Hold Cmd while dragging to stop it snapping. Shift-click to pick more than one.">
                <ColorField
                  label="Background"
                  value={design.backgroundColor}
                  onChange={(backgroundColor) => change((current) => ({ ...current, backgroundColor }))}
                />
                {open.shape === "wide" ? <TallCoverButton /> : null}
              </ThumbnailCard>
              <LayersCard />
              {/* The thumbnail's own card, as on its project's Content tab (draft-panel.md, Part 24). */}
              <DraftPlaceProvider value={{ where: "editor", card: "panel", guest: false, showVideo: () => undefined }}>
                <ThisThumbnailCard
                  thumbnail={{
                    id: open.id,
                    shape: open.shape,
                    // The video's name once the list of videos has arrived.
                    forVideo: open.video_id ? (video?.id === open.video_id ? video.name : "") : null,
                    updatedAt: open.updated_at,
                  }}
                />
              </DraftPlaceProvider>
            </>
          ) : (
            <>
              {layer.type === "text" ? <TextCards layers={[layer]} patch={patch} /> : null}
              {layer.type === "image" ? <PictureCards layer={layer} patch={patch} /> : null}
              {layer.type === "shape" ? <ShapeCard layer={layer} patch={patch} /> : null}
              {layer.type === "gradient-shadow" ? <ShadeCard layer={layer} patch={patch} /> : null}
              {layer.type === "spot" ? (
                <PanelBox>
                  <p className="text-sm text-muted-foreground">
                    A template left this spot for a picture. Add a picture from Add above the board and put it here.
                  </p>
                </PanelBox>
              ) : null}
              <LayerCard layer={layer} />
              {/* The list stays under a picked layer, so another is one press away, as in the carousel (Part 5). */}
              <LayersCard />
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

/**
 * A words layer's settings. Given several, it shows the first one's values
 * and every change goes to all of them; the words themselves stay each
 * layer's own, so their box is left out.
 */
function TextCards({
  layers,
  patch,
}: {
  layers: ThumbnailText[]
  patch: (next: Partial<ThumbnailLayer>) => void
}) {
  const { change } = useThumbnails()
  const layer = layers[0]
  const one = layers.length === 1
  const ids = new Set(layers.map((each) => each.id))
  /** A look put on, or taken off, every one of them. */
  function toggleLook(look: (typeof TEXT_LOOKS)[number], on: boolean) {
    change((current) => ({
      ...current,
      layers: current.layers.map((each) =>
        ids.has(each.id) && each.type === "text" ? (on ? withoutTextLook(each, look) : withTextLook(each, look)) : each
      ),
    }))
  }
  return (
    <>
      <ThumbnailCard icon={<TypeIcon />} title={one ? "Words" : "Words, for all of them"}>
        {one ? (
          <>
            <Label htmlFor="thumbnail-words" className="sr-only">
              Words
            </Label>
            <Textarea
              id="thumbnail-words"
              rows={1}
              maxLength={2_000}
              value={layer.text}
              // Yellow, bold and highlighted words keep their marks as the words around them change.
              onChange={(event) => patch({ text: event.target.value, marks: carryMarks(layer.text, event.target.value, layer.marks) })}
            />
            <LengthCounter length={layer.text.length} max={2_000} />
          </>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor="thumbnail-font">Font</Label>
          <Select value={layer.fontId} onValueChange={(fontId) => patch({ fontId: fontId as TextFontId })}>
            <SelectTrigger id="thumbnail-font" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TEXT_FONTS.map((font) => (
                <SelectItem key={font.id} value={font.id}>
                  {font.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <SliderField id="thumbnail-size" label="Size" value={layer.fontSize} min={8} max={220} onChange={(fontSize) => patch({ fontSize })} />
        <ColorField label="Colour" value={layer.color} onChange={(color) => patch({ color })} />
        <Tabs value={layer.align} onValueChange={(align) => patch({ align: align as ThumbnailText["align"] })}>
          <TabsList aria-label="Line up">
            <TabsTrigger value="left">Left</TabsTrigger>
            <TabsTrigger value="center">Middle</TabsTrigger>
            <TabsTrigger value="right">Right</TabsTrigger>
          </TabsList>
        </Tabs>
      </ThumbnailCard>
      <ThumbnailCard icon={<PaletteIcon />} title="Styles" description="Ready-made thumbnail looks. Combine as many as you like.">
        <TextLookTiles
          // On only when every one of them wears it.
          isOn={(look) => layers.every((each) => hasTextLook(each, look))}
          onToggle={toggleLook}
        />
        {layers.every((each) => hasTextLook(each, "accent")) ? (
          <SwatchField label="The one word's colour" value={layer.accentColor ?? "#ffd60a"} onChange={(accentColor) => patch({ accentColor })} />
        ) : null}
        {layers.every((each) => hasTextLook(each, "outline")) ? (
          <>
            <SwatchField label="Outline colour" value={layer.outlineColor ?? "#000000"} onChange={(outlineColor) => patch({ outlineColor })} />
            <SliderField id="thumbnail-text-outline" label="Outline width" value={layer.outlineWidth ?? 0} min={0} max={24} onChange={(outlineWidth) => patch({ outlineWidth })} />
          </>
        ) : null}
        {layers.every((each) => hasTextLook(each, "shadow")) ? <ShadowFields layer={layer} patch={patch} /> : null}
        {layers.every((each) => hasTextLook(each, "box")) ? (
          <SwatchField label="Box colour" value={layer.boxColor ?? "#000000"} onChange={(boxColor) => patch({ boxColor })} />
        ) : null}
      </ThumbnailCard>
      <SavedStylesCard layers={layers} />
    </>
  )
}

/** Each project's saved styles, read once while the page is open (Part 14). */
const keptStyles = new Map<string, TextStyleRow[]>()

/**
 * Saved word styles (thumbnails.md): a words layer's look kept under a name,
 * for everyone on the site (Tyler, 9 Dec 2026). A press puts one on every
 * picked words layer, keeping their words. Its maker or a site admin deletes
 * one, after a confirm.
 */
function SavedStylesCard({ layers }: { layers: ThumbnailText[] }) {
  const { projectId, change, run, busy } = useThumbnails()
  const [styles, setShownStyles] = React.useState<TextStyleRow[] | null>(() => keptStyles.get(projectId) ?? null)
  const [name, setName] = React.useState("")
  const [stylesError, setStylesError] = React.useState<string | null>(null)
  const [stylesTry, setStylesTry] = React.useState(0)
  const [deleting, setDeleting] = React.useState<TextStyleRow | null>(null)
  const ids = new Set(layers.map((each) => each.id))

  /** A saved or deleted style changes the kept list too, so the next pick shows it. */
  function setStyles(update: (current: TextStyleRow[]) => TextStyleRow[]) {
    const next = update(keptStyles.get(projectId) ?? styles ?? [])
    keptStyles.set(projectId, next)
    setShownStyles(next)
  }

  // Read once per project while the page is open: this card comes back on every words pick, and reading
  // each time flashed "Reading the saved styles…" (Polish/13 Part 14). A failed read is not kept, so the
  // next pick tries again.
  React.useEffect(() => {
    if (keptStyles.has(projectId)) return
    let live = true
    loadTextStyles(projectId)
      .then((rows) => {
        keptStyles.set(projectId, rows)
        if (live) setShownStyles(rows)
      })
      .catch((error) => {
        if (!live) return
        setStylesError(error instanceof Error ? error.message : "The saved styles could not be read.")
      })
    return () => {
      live = false
    }
  }, [projectId, stylesTry])

  function apply(style: TextStyleRow) {
    change((current) => ({
      ...current,
      layers: current.layers.map((each) => (ids.has(each.id) && each.type === "text" ? withTextStyle(each, style.style) : each)),
    }))
  }

  return (
    <ThumbnailCard icon={<PaletteIcon />} title="Saved styles" description="Looks saved by anyone on the site. Click one to put it on these words.">
      {styles === null && stylesError ? (
        <ErrorRow
          message={stylesError}
          onRetry={() => {
            setStylesError(null)
            setStylesTry((count) => count + 1)
          }}
        />
      ) : styles === null ? (
        <LoadingRow label="Reading the saved styles" />
      ) : styles.length ? (
        <div className="flex flex-wrap gap-1">
          {styles.map((style) => (
            <div key={style.id} className="flex items-center">
              <Button type="button" variant="outline" size="sm" data-text-style={style.id} onClick={() => apply(style)}>
                {style.name}
              </Button>
              {style.can_change ? (
                <Hint label="Delete the style">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete the style ${style.name}`} onClick={() => setDeleting(style)}>
                    <Trash2Icon />
                  </Button>
                </Hint>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No saved styles yet.</p>
      )}
      {layers.length === 1 ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim()) {
              showErrorToast("Name the style first.")
              return
            }
            void run("Saving the style…", async () => {
              const saved = await saveWordStyle(projectId, name.trim(), textStyleOf(layers[0]))
              setStyles((current) => [saved, ...(current ?? [])])
              setName("")
            })
          }}
        >
          <Label htmlFor="thumbnail-style-name" className="sr-only">
            Style name
          </Label>
          <Input id="thumbnail-style-name" value={name} maxLength={TEXT_STYLE_NAME_MAX} placeholder="Name this style" onChange={(event) => setName(event.target.value)} />
          <Button type="submit" variant="outline" disabled={busy !== null}>
            Save this style
          </Button>
        </form>
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null)
        }}
        title={`Delete ${deleting?.name ?? "the style"}?`}
        description="Everyone on the site loses it. Words already in this style keep their look. This can't be undone."
        confirmLabel="Delete"
        loading={busy !== null}
        onConfirm={() => {
          const target = deleting
          if (!target) return
          void run("Deleting the style…", async () => {
            await removeWordStyle(projectId, target.id)
            setStyles((current) => (current ?? []).filter((one) => one.id !== target.id))
          }).finally(() => setDeleting(null))
        }}
      />
    </ThumbnailCard>
  )
}

/**
 * Make the tall cover (thumbnails.md): a 1080 × 1920 version of the open wide
 * thumbnail for the same video, its layers placed to fit (tallFromWide). It
 * opens on the board, not starred, as a version of the wide one.
 */
function TallCoverButton() {
  const { open, design, run, busy, addVersion } = useThumbnails()
  if (!open || !design) return null
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy !== null}
      onClick={() =>
        void run("Making the tall cover…", async () => {
          addVersion(
            await newThumbnail({
              projectId: open.project_id,
              videoId: open.video_id,
              shape: "tall",
              layers: tallFromWide(design.layers, (layer) => fitWordsBox(layer, THUMBNAIL_SIZES.tall, measureWordsOnPage)),
              backgroundColor: design.backgroundColor,
              title: open.title,
              sourceThumbnailId: open.id,
            })
          )
        })
      }
    >
      <RectangleVerticalIcon />
      Make the tall cover
    </Button>
  )
}

/** A drop shadow's colour, how dark, how soft and where it falls. */
function ShadowFields({
  layer,
  patch,
}: {
  layer: ThumbnailText
  patch: (next: Partial<ThumbnailLayer>) => void
}) {
  const shadow = textShadowOf(layer)
  const changed =
    shadow.color !== TEXT_SHADOW_DEFAULTS.color ||
    shadow.opacity !== TEXT_SHADOW_DEFAULTS.opacity ||
    shadow.blur !== TEXT_SHADOW_DEFAULTS.blur ||
    shadow.x !== TEXT_SHADOW_DEFAULTS.x ||
    shadow.y !== TEXT_SHADOW_DEFAULTS.y ||
    shadow.spread !== TEXT_SHADOW_DEFAULTS.spread
  return (
    <>
      <SwatchField label="Shadow colour" value={shadow.color} onChange={(shadowColor) => patch({ shadowColor })} />
      <SliderField id="thumbnail-shadow-strength" label="Strength" unit="%" value={Math.round(shadow.opacity * 100)} min={0} max={SHADOW_STRENGTH_MAX * 100} onChange={(value) => patch({ shadowOpacity: Math.round(value) / 100 })} />
      <SliderField id="thumbnail-shadow-spread" label="Spread" value={shadow.spread} min={0} max={SHADOW_SPREAD_MAX} onChange={(shadowSpread) => patch({ shadowSpread })} />
      <SliderField id="thumbnail-shadow-softness" label="Softness" value={shadow.blur} min={0} max={SHADOW_BLUR_MAX} onChange={(shadowBlur) => patch({ shadowBlur })} />
      <SliderField id="thumbnail-shadow-across" label="Across" value={shadow.x} min={-SHADOW_OFFSET_MAX} max={SHADOW_OFFSET_MAX} onChange={(shadowX) => patch({ shadowX })} />
      <SliderField id="thumbnail-shadow-down" label="Down" value={shadow.y} min={-SHADOW_OFFSET_MAX} max={SHADOW_OFFSET_MAX} onChange={(shadowY) => patch({ shadowY })} />
      {changed ? (
        <Button
          type="button"
          variant="ghost"
          onClick={() => patch({ shadowColor: undefined, shadowOpacity: undefined, shadowBlur: undefined, shadowX: undefined, shadowY: undefined, shadowSpread: undefined })}
        >
          Reset shadow
        </Button>
      ) : null}
    </>
  )
}

const IMPROVE_KINDS: PictureEditKind[] = ["brighter", "cleaner", "cutout", "background", "own"]

function PictureCards({
  layer,
  patch,
}: {
  layer: ThumbnailPicture
  patch: (next: Partial<ThumbnailLayer>) => void
}) {
  const { open, projectId, run, busy, tries, model, addVersion, setBeforeAfter, selectLayer } = useThumbnails()
  // Replace (Swap a picture, keep its look): the Media window, then for a cut-out whether to cut the new one out too.
  // Another picture is an upload or the owner's library, which a guest has neither of.
  const guest = useProjectGuest() !== null
  const [replacing, setReplacing] = React.useState(false)
  const [askCut, setAskCut] = React.useState(false)
  // The edit picked last comes back (coming-back.md).
  const owner = useKeptOwner()
  const [improve, setImprove] = useKept<PictureEditKind>(keptKey("thumbnail-improve", owner), "brighter", oneOf(IMPROVE_KINDS))
  const [words, setWords] = React.useState("")
  const [objectWords, setObjectWords] = React.useState("")
  const price = formatCents(aiUnitCostCents(model, tries))

  function press(kind: PictureEditKind, typed?: string) {
    if (!open) return
    if (WORDED_EDITS.has(kind) && !typed?.trim()) {
      showErrorToast("Say what should change first.")
      return
    }
    void run(`${PICTURE_EDIT_LABELS[kind]}, ${tries} ${tries === 1 ? "version" : "versions"}…`, async () => {
      const rows = await changePicture({ thumbnailId: open.id, layerId: layer.id, kind, words: typed?.trim(), model, tries })
      for (const row of [...rows].reverse()) addVersion(row)
      // The first new version opens with the slider over the changed picture.
      selectLayer(layer.id)
      setBeforeAfter({ layerId: layer.id, beforeUrl: layer.url })
    })
  }

  return (
    <>
      <ThumbnailCard icon={<ImageIcon />} title="Picture">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={layer.fit} onValueChange={(fit) => patch({ fit: fit as ThumbnailPicture["fit"] })}>
            <TabsList aria-label="Fit">
              <TabsTrigger value="cover">Fill</TabsTrigger>
              <TabsTrigger value="contain">Fit</TabsTrigger>
            </TabsList>
          </Tabs>
          {/* Another picture in its place, keeping where it is, its size, fit, outline, glow and colour. */}
          {guest ? null : (
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => setReplacing(true)}>
            <RefreshCwIcon />
            Replace
          </Button>
          )}
          {/* Mirrors it left to right; the outline and glow follow it (Flip a picture). */}
          <Button type="button" variant={layer.flipped ? "secondary" : "outline"} aria-pressed={!!layer.flipped} onClick={() => patch({ flipped: layer.flipped ? undefined : true })}>
            <FlipHorizontal2Icon />
            Flip
          </Button>
        </div>
        <SliderField id="thumbnail-brightness" label="Brightness" unit="" value={Math.round((layer.brightness ?? 0) * 100)} min={-50} max={50} onChange={(value) => patch({ brightness: value / 100 })} />
        <SliderField id="thumbnail-contrast" label="Contrast" unit="%" value={Math.round((layer.contrast ?? 1) * 100)} min={50} max={200} onChange={(value) => patch({ contrast: Math.round(value) / 100 })} />
        <SliderField id="thumbnail-saturation" label="Saturation" unit="%" value={Math.round((layer.saturation ?? 1) * 100)} min={0} max={200} onChange={(value) => patch({ saturation: Math.round(value) / 100 })} />
        {layer.brightness || (layer.contrast ?? 1) !== 1 || (layer.saturation ?? 1) !== 1 ? (
          <Button type="button" variant="ghost" onClick={() => patch({ brightness: undefined, contrast: undefined, saturation: undefined })}>
            Reset colour
          </Button>
        ) : null}
      </ThumbnailCard>

      <MediaPicker
        open={replacing}
        onOpenChange={setReplacing}
        showVideos={false}
        onSelectMedia={(url) => {
          setReplacing(false)
          const wasCutOut = !!layer.cutOut
          void run("Swapping the picture…", async () => {
            const picture = await pictureFromLibrary(projectId, url)
            patch({ mediaId: picture.mediaId, url: picture.url, altText: picture.name.slice(0, 500), cutOut: undefined })
            if (wasCutOut) setAskCut(true)
          })
        }}
      />
      <ConfirmDialog
        open={askCut}
        onOpenChange={setAskCut}
        title="Cut the new picture out too?"
        description={`The old picture was cut out of its background. Cutting this one out makes ${tries} new ${tries === 1 ? "version" : "versions"} to pick from, for ${price}.`}
        confirmLabel={`Cut it out · ${price}`}
        cancelLabel="Keep it as it is"
        destructive={false}
        loading={busy !== null}
        onConfirm={() => {
          setAskCut(false)
          press("cutout")
        }}
      />

      <ThumbnailCard icon={<SparklesIcon />} title="Outline and glow" description="For a cut-out: a line round its edge, the classic sticker look.">
        <SwitchField
          id="thumbnail-outline"
          label="Outline"
          checked={!!layer.outlineColor}
          onChange={(on) => patch(on ? { outlineColor: "#ffffff", outlineWidth: 10 } : { outlineColor: undefined, outlineWidth: undefined })}
        />
        {layer.outlineColor ? (
          <>
            <ColorField label="Outline colour" value={layer.outlineColor} onChange={(outlineColor) => patch({ outlineColor })} />
            <SliderField id="thumbnail-outline-width" label="Thickness" value={layer.outlineWidth ?? 0} min={0} max={OUTLINE_WIDTH_MAX} onChange={(outlineWidth) => patch({ outlineWidth })} />
          </>
        ) : null}
        <SwitchField
          id="thumbnail-glow"
          label="Glow"
          checked={!!layer.glowColor}
          onChange={(on) => patch({ glowColor: on ? "#ffd60a" : undefined })}
        />
        {layer.glowColor ? (
          <ColorField label="Glow colour" value={layer.glowColor} onChange={(glowColor) => patch({ glowColor })} />
        ) : null}
      </ThumbnailCard>

      <ThumbnailCard icon={<WandSparklesIcon />} title="Improve with AI" description={`Makes ${tries} new ${tries === 1 ? "thumbnail" : "thumbnails"} to pick from. Change how many in the Thumbnail panel's ⋮, under How many to make.`}>
        <Select value={improve} onValueChange={(next) => setImprove(next as PictureEditKind)}>
          <SelectTrigger aria-label="How to improve it" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {IMPROVE_KINDS.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {PICTURE_EDIT_LABELS[kind]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {WORDED_EDITS.has(improve) ? (
          <Input
            aria-label={improve === "background" ? "What goes behind" : "What to change"}
            value={words}
            maxLength={PICTURE_EDIT_WORDS_MAX}
            placeholder={improve === "background" ? "a bright red wall" : "make the sky orange"}
            onChange={(event) => setWords(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing || busy !== null) return
              event.preventDefault()
              press(improve, words)
            }}
          />
        ) : null}
        <Button type="button" disabled={busy !== null} onClick={() => press(improve, words)}>
          <WandSparklesIcon />
          {PICTURE_EDIT_LABELS[improve]} · {price}
        </Button>
      </ThumbnailCard>

      <ThumbnailCard icon={<EraserIcon />} title="Clean up">
        <Button type="button" variant="outline" disabled={busy !== null} onClick={() => press("sharpen")}>
          <ScanEyeIcon />
          Sharpen and enlarge · {price}
        </Button>
        <Button type="button" variant="outline" disabled={busy !== null} onClick={() => press("reflection")}>
          <SparklesIcon />
          Remove reflection · {price}
        </Button>
        <div className="grid gap-2">
          <Input
            aria-label="What should go?"
            value={objectWords}
            maxLength={PICTURE_EDIT_WORDS_MAX}
            placeholder="What should go? the cup"
            onChange={(event) => setObjectWords(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing || busy !== null) return
              event.preventDefault()
              press("object", objectWords)
            }}
          />
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => press("object", objectWords)}>
            <EraserIcon />
            Remove it · {price}
          </Button>
        </div>
      </ThumbnailCard>
    </>
  )
}

function ShapeCard({
  layer,
  patch,
}: {
  layer: ThumbnailShapeLayer
  patch: (next: Partial<ThumbnailLayer>) => void
}) {
  return (
    <ThumbnailCard
      icon={<ShapesIcon />}
      title={THUMBNAIL_SHAPE_LABELS_BY_KIND[layer.shape]}
      description={
        layer.shape === "arrow"
          ? "Drag either end's dot on the board to point it anywhere."
          : "Its box on the board is where it is drawn."
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="thumbnail-shape-kind">Shape</Label>
        <Select value={layer.shape} onValueChange={(shape) => patch(shapeChange(layer, shape as ThumbnailShapeKind))}>
          <SelectTrigger id="thumbnail-shape-kind" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {THUMBNAIL_SHAPE_KINDS.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {THUMBNAIL_SHAPE_LABELS_BY_KIND[kind]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ColorField label="Colour" value={layer.color} onChange={(color) => patch({ color })} />
      <SliderField id="thumbnail-line" label="Thickness" value={layer.lineWidth} min={MIN_SHAPE_LINE_WIDTH} max={MAX_SHAPE_LINE_WIDTH} onChange={(lineWidth) => patch({ lineWidth })} />
    </ThumbnailCard>
  )
}

/**
 * A shape changed into another kind. An arrow keeps its two ends; any other
 * shape fills its box, so its points go to the box's corners, and an arrow
 * made from one runs from the bottom-left to the top-right.
 */
function shapeChange(layer: ThumbnailShapeLayer, shape: ThumbnailShapeKind): Partial<ThumbnailShapeLayer> {
  if (shape === "arrow") return layer.shape === "arrow" ? {} : { shape, fromX: 0, fromY: 1, toX: 1, toY: 0, rotation: undefined }
  return { shape, fromX: 0, fromY: 0, toX: 1, toY: 1 }
}

/** Where a shade's dark side is, in words: the carousel's directions name where the fade goes. */
const SHADE_DIRECTION_LABELS: Record<CarouselShadowDirection, string> = {
  up: "Dark at the bottom",
  down: "Dark at the top",
  right: "Dark on the left",
  left: "Dark on the right",
  radial: "Dark round the edges",
  solid: "Even all over",
}

/** A shade's settings: which side is dark, its colour and how strong (Shade behind words). */
function ShadeCard({
  layer,
  patch,
}: {
  layer: Extract<ThumbnailLayer, { type: "gradient-shadow" }>
  patch: (next: Partial<ThumbnailLayer>) => void
}) {
  return (
    <ThumbnailCard icon={<BlendIcon />} title="Shade" description="A dark fade that makes words readable on a busy picture. Its box on the board is where it falls.">
      <div className="grid gap-2">
        <Label htmlFor="thumbnail-shade-direction">Which side is dark</Label>
        <Select value={layer.direction ?? "up"} onValueChange={(direction) => patch({ direction: direction as CarouselShadowDirection })}>
          <SelectTrigger id="thumbnail-shade-direction" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CAROUSEL_SHADOW_DIRECTIONS.map((direction) => (
              <SelectItem key={direction} value={direction}>
                {SHADE_DIRECTION_LABELS[direction]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ColorField label="Colour" value={layer.color} onChange={(color) => patch({ color })} />
      <SliderField id="thumbnail-shade-strength" label="Strength" unit="%" value={layer.opacity} min={0} max={100} onChange={(opacity) => patch({ opacity: Math.round(opacity) })} />
    </ThumbnailCard>
  )
}

/** A layer's name in the Layers list: its words, else its kind. */
function thumbnailLayerName(layer: ThumbnailLayer) {
  if (layer.type === "text") {
    const words = layer.text.trim().replace(/\s+/g, " ")
    if (!words) return "Empty words"
    return words.length > 40 ? `${words.slice(0, 40)}...` : words
  }
  if (layer.type === "image") return layer.altText?.trim() || "Picture"
  if (layer.type === "shape") return THUMBNAIL_SHAPE_LABELS_BY_KIND[layer.shape]
  if (layer.type === "spot") return "Picture spot"
  return "Shade"
}

const LAYER_ICONS = { text: TypeIcon, image: ImageIcon, shape: ShapesIcon, spot: FrameIcon, "gradient-shadow": BlendIcon } as const

/**
 * Every layer on the board, the top one first, where a layer is picked,
 * hidden or locked, as the carousel's Layers list (layers-panel.tsx). A hidden
 * layer is not drawn or downloaded; a locked one cannot be dragged or nudged.
 * Click picks it, shift-click adds it to the pick.
 */
function LayersCard() {
  const { design, change, selectedLayerIds, selectLayer, toggleLayer } = useThumbnails()
  if (!design) return null
  const layers = design.layers
    .map((layer, index) => ({ layer, index }))
    .sort((a, b) => b.layer.zIndex - a.layer.zIndex || b.index - a.index)
    .map(({ layer }) => layer)
  function set(id: string, next: Partial<ThumbnailLayer>) {
    change((current) => ({
      ...current,
      layers: current.layers.map((one) => (one.id === id ? ({ ...one, ...next } as ThumbnailLayer) : one)),
    }))
  }
  return (
    <ThumbnailCard icon={<LayersIcon />} title="Layers">
      {!layers.length ? (
        <p className="text-sm text-muted-foreground">No layers yet. Add words or a picture from Add above the board.</p>
      ) : (
        <ul aria-label="Layers on the board" className="grid grid-cols-[minmax(0,1fr)] gap-1">
          {layers.map((layer) => {
            const Icon = LAYER_ICONS[layer.type]
            const picked = selectedLayerIds.includes(layer.id)
            const name = thumbnailLayerName(layer)
            return (
              <li key={layer.id} className={cn("flex items-center gap-1 rounded-md border pr-1", picked ? "border-[var(--acc)] bg-muted" : "border-transparent")}>
                <button
                  type="button"
                  aria-pressed={picked}
                  onClick={(event) => (event.shiftKey ? toggleLayer(layer.id) : selectLayer(layer.id))}
                  className={cn(
                    "flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    layer.hidden && "text-muted-foreground"
                  )}
                >
                  <Icon className="size-4 flex-none text-muted-foreground" />
                  <span className="line-clamp-2 min-w-0 flex-1 leading-snug break-words">{name}</span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={layer.hidden ? `Show ${name}` : `Hide ${name}`}
                  aria-pressed={!!layer.hidden}
                  onClick={() => set(layer.id, { hidden: layer.hidden ? undefined : true })}
                >
                  {layer.hidden ? <EyeOffIcon /> : <EyeIcon />}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={layer.locked ? `Unlock ${name}` : `Lock ${name}`}
                  aria-pressed={!!layer.locked}
                  onClick={() => set(layer.id, { locked: layer.locked ? undefined : true })}
                >
                  {layer.locked ? <LockIcon /> : <LockOpenIcon />}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </ThumbnailCard>
  )
}

/**
 * Several layers picked by shift-click: they move together on the board, and
 * go together here or with Delete.
 */
function SeveralLayersCard({ count, words = false }: { count: number; words?: boolean }) {
  const { selectedLayerIds } = useThumbnails()
  const deleteLayers = useDeletePicked()
  return (
    <ThumbnailCard
      icon={<LayersIcon />}
      title={`${count} layers picked`}
      storageId="layers-picked"
      description={`${words ? "Changes above go to all of them. " : ""}Drag any of them to move them together. Shift-click a layer to add it or take it off.`}
    >
      <Button
        type="button"
        variant="ghost"
        className="text-destructive"
        onClick={() => deleteLayers(selectedLayerIds)}
      >
        <Trash2Icon />
        Delete {count} layers
      </Button>
    </ThumbnailCard>
  )
}

/** Order and delete, the same for every layer. */
function LayerCard({ layer }: { layer: ThumbnailLayer }) {
  const { change } = useThumbnails()
  const deleteLayers = useDeletePicked()
  function reorder(step: 1 | -1) {
    change((current) => {
      const sorted = [...current.layers].sort((a, b) => a.zIndex - b.zIndex)
      const index = sorted.findIndex((one) => one.id === layer.id)
      const swap = sorted[index + step]
      if (!swap) return current
      return {
        ...current,
        layers: current.layers.map((one) =>
          one.id === layer.id
            ? ({ ...one, zIndex: swap.zIndex } as ThumbnailLayer)
            : one.id === swap.id
              ? ({ ...one, zIndex: layer.zIndex } as ThumbnailLayer)
              : one
        ),
      }
    })
  }
  const turns = !(layer.type === "shape" && layer.shape === "arrow")
  return (
    <ThumbnailCard icon={<Layers2Icon />} title="Layer">
      {/* An arrow is pointed by its ends instead (Point an arrow anywhere). */}
      {turns ? (
        <SliderField
          id="thumbnail-angle"
          label="Angle"
          unit="°"
          value={layer.rotation ?? 0}
          min={-180}
          max={180}
          onChange={(value) => {
            const rotation = Math.round(value)
            change((current) => ({
              ...current,
              layers: current.layers.map((one) => (one.id === layer.id ? ({ ...one, rotation: rotation || undefined } as ThumbnailLayer) : one)),
            }))
          }}
        />
      ) : null}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={() => reorder(1)}>
          <ArrowUpIcon />
          Forward
        </Button>
        <Button type="button" variant="outline" className="flex-1" onClick={() => reorder(-1)}>
          <ArrowDownIcon />
          Back
        </Button>
      </div>
      <Button
        type="button"
        variant="ghost"
        className="text-destructive"
        onClick={() => deleteLayers([layer.id])}
      >
        <Trash2Icon />
        Delete the layer
      </Button>
    </ThumbnailCard>
  )
}
