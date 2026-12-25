import { z } from "zod"

import {
  carouselGradientShadowItemSchema,
  carouselMediaItemSchema,
  carouselTextItemSchema,
  type CarouselSlideItem,
} from "@/lib/video/carousel-schema"
import { colourMatrix, type ClipColour } from "@/lib/video/clip-colour"
import {
  MAX_CLIP_BRIGHTNESS,
  MAX_CLIP_CONTRAST,
  MAX_CLIP_SATURATION,
  MIN_CLIP_BRIGHTNESS,
  MIN_CLIP_CONTRAST,
  MIN_CLIP_SATURATION,
} from "@/lib/video/clip-colour"
import type { CarouselTextMark } from "@/lib/video/carousel-schema"
import { MAX_SHAPE_LINE_WIDTH, MIN_SHAPE_LINE_WIDTH, shapePathsMarkup } from "@/lib/video/shapes"

/**
 * The Thumbnail section's board (thumbnails.md): one picture made of layers,
 * 1280 by 720 for YouTube or 1080 by 1920 for a Shorts, TikTok or Reels cover.
 *
 * The layers are the carousel's own (text, pictures and shadows, drawn by the
 * same code on screen and in the download), plus the board's own kinds:
 * arrows and circles, and an empty spot a template leaves where a picture
 * goes. A few looks only the board has ride on the carousel layers: a drop
 * shadow on words, and an outline, a glow and colour sliders on a picture.
 * Both ends draw those from `layerEffectFilter`, one SVG filter.
 */

export const THUMBNAIL_SHAPES = ["wide", "tall"] as const
export type ThumbnailShape = (typeof THUMBNAIL_SHAPES)[number]

export const THUMBNAIL_SIZES: Record<ThumbnailShape, { width: number; height: number }> = {
  wide: { width: 1280, height: 720 },
  tall: { width: 1080, height: 1920 },
}

export const THUMBNAIL_SHAPE_LABELS: Record<ThumbnailShape, string> = {
  wide: "YouTube, 1280 × 720",
  tall: "Shorts cover, 1080 × 1920",
}

/** YouTube refuses a custom thumbnail over 2MB. */
export const THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024
export const THUMBNAIL_LAYER_MAX = 50
export const THUMBNAIL_TITLE_MAX = 200
export const TEMPLATE_NAME_MAX = 120

export const THUMBNAIL_NOT_FOUND_MESSAGE = "That thumbnail is no longer here."

/** Starring needs a video: the star makes it that video's picture and export cover. */
export const THUMBNAIL_STAR_NEEDS_VIDEO_MESSAGE = "Pick the video it is for under For video first."
export const THUMBNAIL_CONFLICT_MESSAGE =
  "This thumbnail changed somewhere else. Reload to use the newer version."
export const THUMBNAIL_TEMPLATE_NOT_FOUND_MESSAGE = "That template is no longer offered."
/** Said to a guest, whose stock photos would land in the owner's library (Stock photos in Add). */
export const STOCK_GUEST_MESSAGE = "Stock photos are for the project's owner."
export const TEMPLATE_NEEDS_PROJECT_MESSAGE = "A thumbnail in No project can't keep a template to a project."
export const THUMBNAIL_DRAW_FAILED_MESSAGE = "The thumbnail could not be drawn"
export const THUMBNAIL_NO_PICTURE_MESSAGE = "Pick a picture layer first."

const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i)

const boxSchema = {
  // Letters, numbers, dashes and underscores only: the id goes into the
  // filter markup the board draws, and a template carries its layers to
  // everyone on the site, so a quote or a bracket in one could run as code
  // in somebody else's browser.
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  x: z.number().min(-1).max(2),
  y: z.number().min(-1).max(2),
  width: z.number().min(0.02).max(3),
  height: z.number().min(0.02).max(3),
  zIndex: z.number().int().min(0).max(999),
  hidden: z.literal(true).optional(),
  locked: z.literal(true).optional(),
  /** Degrees the layer is turned about its middle, clockwise (Tilt a layer); none when straight. */
  rotation: z.number().min(-180).max(180).optional(),
}

export const OUTLINE_WIDTH_MAX = 40

/**
 * A drop shadow's settings, each in full-size pixels where it is a distance.
 * A shadow saved before they could be changed has none of them, and draws
 * with these: soft black, 6 pixels straight down (Tyler, 26 Nov 2026: "the
 * drop shadow has no options to adjust the shadow parameters").
 */
export const TEXT_SHADOW_DEFAULTS = { color: "#000000", opacity: 0.75, blur: 8, x: 0, y: 6, spread: 0 } as const
export const SHADOW_BLUR_MAX = 40
export const SHADOW_OFFSET_MAX = 40
/** How far a shadow can grow out on every side (Tyler, 26 Nov 2026: "expand the shadows evenly and darker"). */
export const SHADOW_SPREAD_MAX = 30
/**
 * Strength past 1 fills in a soft shadow's faded edges, so the shadow gets
 * denser and darker; at 1 its middle is already fully the shadow's colour.
 */
export const SHADOW_STRENGTH_MAX = 3

/** A text layer: the carousel's, with a drop shadow it may have. */
const thumbnailTextSchema = carouselTextItemSchema
  .extend({
    ...boxSchema,
    /**
     * How the box is sized (thumbnail-words-box.ts): round its words, or at a
     * width set by hand. Neither on a layer made before boxes were fitted.
     */
    sizing: z.enum(["words", "own"]).optional(),
    shadow: z.literal(true).optional(),
    shadowColor: colorSchema.optional(),
    shadowOpacity: z.number().min(0).max(SHADOW_STRENGTH_MAX).optional(),
    shadowSpread: z.number().min(0).max(SHADOW_SPREAD_MAX).optional(),
    shadowBlur: z.number().min(0).max(SHADOW_BLUR_MAX).optional(),
    shadowX: z.number().min(-SHADOW_OFFSET_MAX).max(SHADOW_OFFSET_MAX).optional(),
    shadowY: z.number().min(-SHADOW_OFFSET_MAX).max(SHADOW_OFFSET_MAX).optional(),
  })
  .strict()

/**
 * A saved word style (Saved word styles): a words layer's look without its
 * words or its place. `accent` says the look had words in yellow; the words
 * marked are the layer's own, so applying it marks the last word when none are.
 */
export const textStyleSchema = thumbnailTextSchema
  .pick({
    fontId: true,
    fontSize: true,
    color: true,
    align: true,
    lineHeight: true,
    letterSpacing: true,
    boxColor: true,
    outlineColor: true,
    outlineWidth: true,
    accentColor: true,
    highlightColor: true,
    shadow: true,
    shadowColor: true,
    shadowOpacity: true,
    shadowSpread: true,
    shadowBlur: true,
    shadowX: true,
    shadowY: true,
  })
  .extend({ accent: z.literal(true).optional() })
  .strict()
export type TextStyle = z.infer<typeof textStyleSchema>
export const TEXT_STYLE_NAME_MAX = 80
export const TEXT_STYLE_NOT_FOUND_MESSAGE = "That style is no longer saved."

/** The look of a words layer, to save as a style. */
export function textStyleOf(layer: ThumbnailText): TextStyle {
  const style: Record<string, unknown> = {}
  for (const key of Object.keys(textStyleSchema.shape) as (keyof TextStyle)[]) {
    if (key === "accent") continue
    if (layer[key as keyof ThumbnailText] !== undefined) style[key] = layer[key as keyof ThumbnailText]
  }
  if ((layer.marks ?? []).some((mark) => mark.style === "accent")) style.accent = true
  return textStyleSchema.parse(style)
}

/**
 * A saved style put on a words layer: its words, place and other marks stay,
 * every look the style has not got comes off, and yellow words stay where they
 * are or go to the last word.
 */
export function withTextStyle(layer: ThumbnailText, style: TextStyle): ThumbnailText {
  const kept: Record<string, unknown> = { ...layer }
  for (const key of Object.keys(textStyleSchema.shape)) delete kept[key]
  const { accent, ...look } = style
  const next = { ...(kept as ThumbnailText), ...look }
  const hasAccent = (layer.marks ?? []).some((mark) => mark.style === "accent")
  if (accent) return hasAccent ? next : withTextLook(next, "accent")
  return hasAccent ? withoutTextLook(next, "accent") : next
}

/** A picture layer: the carousel's, with an outline, a glow and colour. */
const thumbnailPictureSchema = carouselMediaItemSchema
  .extend({
    ...boxSchema,
    type: z.literal("image"),
    outlineColor: colorSchema.optional(),
    outlineWidth: z.number().min(0).max(OUTLINE_WIDTH_MAX).optional(),
    glowColor: colorSchema.optional(),
    brightness: z.number().min(MIN_CLIP_BRIGHTNESS).max(MAX_CLIP_BRIGHTNESS).optional(),
    contrast: z.number().min(MIN_CLIP_CONTRAST).max(MAX_CLIP_CONTRAST).optional(),
    saturation: z.number().min(MIN_CLIP_SATURATION).max(MAX_CLIP_SATURATION).optional(),
    /** Mirrored left to right (Flip a picture). */
    flipped: z.literal(true).optional(),
    /** Made by "Cut me out", so a replaced picture offers to be cut out too (Swap a picture). */
    cutOut: z.literal(true).optional(),
  })
  .strict()

const thumbnailShadeSchema = carouselGradientShadowItemSchema
  .extend(boxSchema)
  .strict()

/** The board's shapes: the video editor's arrow and circle, and four of the board's own. */
export const THUMBNAIL_SHAPE_KINDS = ["arrow", "circle", "box", "underline", "cross", "tick"] as const
export type ThumbnailShapeKind = (typeof THUMBNAIL_SHAPE_KINDS)[number]

export const THUMBNAIL_SHAPE_LABELS_BY_KIND: Record<ThumbnailShapeKind, string> = {
  arrow: "Arrow",
  circle: "Circle",
  box: "Box",
  underline: "Underline",
  cross: "Red cross",
  tick: "Tick",
}

/**
 * A shape. Its two points are shares of its own box, so moving or resizing
 * the box carries the shape with it: an arrow runs from one to the other, and
 * every other shape fills the box.
 */
const thumbnailShapeSchema = z
  .object({
    ...boxSchema,
    type: z.literal("shape"),
    shape: z.enum(THUMBNAIL_SHAPE_KINDS),
    fromX: z.number().min(0).max(1),
    fromY: z.number().min(0).max(1),
    toX: z.number().min(0).max(1),
    toY: z.number().min(0).max(1),
    color: colorSchema,
    lineWidth: z.number().min(MIN_SHAPE_LINE_WIDTH).max(MAX_SHAPE_LINE_WIDTH),
  })
  .strict()

/** Where a template's picture goes. Starting from it fills it with a frame. */
const thumbnailSpotSchema = z
  .object({ ...boxSchema, type: z.literal("spot") })
  .strict()

export const thumbnailLayerSchema = z.discriminatedUnion("type", [
  thumbnailTextSchema,
  thumbnailPictureSchema,
  thumbnailShadeSchema,
  thumbnailShapeSchema,
  thumbnailSpotSchema,
])

export const thumbnailLayersSchema = z.array(thumbnailLayerSchema).max(THUMBNAIL_LAYER_MAX)

export type ThumbnailLayer = z.infer<typeof thumbnailLayerSchema>
export type ThumbnailText = z.infer<typeof thumbnailTextSchema>
export type ThumbnailPicture = z.infer<typeof thumbnailPictureSchema>
export type ThumbnailShapeLayer = z.infer<typeof thumbnailShapeSchema>

export type ThumbnailDesign = {
  shape: ThumbnailShape
  backgroundColor: string
  layers: ThumbnailLayer[]
}

/** The stored layers, or none when they no longer read. */
export function readThumbnailLayers(value: unknown): ThumbnailLayer[] {
  const parsed = thumbnailLayersSchema.safeParse(value)
  return parsed.success ? parsed.data : []
}

/**
 * The carousel layer a thumbnail layer is drawn as, without the board's own
 * settings, or null for the board's own kinds.
 */
export function asCarouselItem(layer: ThumbnailLayer): CarouselSlideItem | null {
  if (layer.type === "text") {
    const {
      sizing: _sizing,
      shadow: _shadow,
      shadowColor: _color,
      shadowOpacity: _opacity,
      shadowBlur: _blur,
      shadowX: _x,
      shadowY: _y,
      shadowSpread: _spread,
      rotation: _rotation,
      ...item
    } = layer
    return item
  }
  if (layer.type === "image") {
    const {
      outlineColor: _outline,
      outlineWidth: _width,
      glowColor: _glow,
      brightness: _brightness,
      contrast: _contrast,
      saturation: _saturation,
      flipped: _flipped,
      cutOut: _cutOut,
      rotation: _rotation,
      ...item
    } = layer
    return item
  }
  if (layer.type === "gradient-shadow") {
    const { rotation: _rotation, ...item } = layer
    return item
  }
  return null
}

/**
 * The SVG turn a layer is drawn with in the download, about its middle in
 * the board's own pixels, or "" when it is straight. The board turns the
 * layer's box with the same angle through CSS (Tilt a layer).
 */
export function layerTurn(layer: ThumbnailLayer, frame: { width: number; height: number }) {
  if (!layer.rotation) return ""
  const cx = (layer.x + layer.width / 2) * frame.width
  const cy = (layer.y + layer.height / 2) * frame.height
  return `rotate(${Number(layer.rotation.toFixed(2))} ${Number(cx.toFixed(2))} ${Number(cy.toFixed(2))})`
}

/** The SVG mirror for a flipped picture, about its middle, or "" (Flip a picture). */
export function layerMirror(layer: ThumbnailLayer, frame: { width: number; height: number }) {
  if (layer.type !== "image" || !layer.flipped) return ""
  const cx = (layer.x + layer.width / 2) * frame.width
  return `translate(${Number((cx * 2).toFixed(2))} 0) scale(-1 1)`
}

/**
 * A shape's lines as SVG paths in the board's own pixels, the same for the
 * board and the download. The arrow and the circle are the video editor's;
 * the box, underline, cross and tick are the board's own and fill the box.
 */
export function thumbnailShapeMarkup(layer: ThumbnailShapeLayer, frame: { width: number; height: number }) {
  if (layer.shape === "arrow" || layer.shape === "circle") {
    return shapePathsMarkup(
      {
        shape: layer.shape,
        x: layer.x + layer.fromX * layer.width,
        y: layer.y + layer.fromY * layer.height,
        toX: layer.x + layer.toX * layer.width,
        toY: layer.y + layer.toY * layer.height,
        color: layer.color,
        lineWidth: layer.lineWidth,
      },
      frame,
      1
    )
  }
  const left = layer.x * frame.width
  const top = layer.y * frame.height
  const width = layer.width * frame.width
  const height = layer.height * frame.height
  // The same thickness rule as the arrow and the circle: pixels of a frame whose short side is 1080.
  const line = (layer.lineWidth * Math.min(frame.width, frame.height)) / 1080
  const at = (across: number, down: number) => `${fmt(left + across * width)} ${fmt(top + down * height)}`
  // Lines are kept inside the box by half their width, so a box's edge is where the layer's box is.
  const inset = (share: number, size: number) => Math.min(0.5, line / 2 / Math.max(1, size)) * (share < 0.5 ? 1 : -1) + share
  const ix = (share: number) => inset(share, width)
  const iy = (share: number) => inset(share, height)
  const d =
    layer.shape === "box"
      ? `M${at(ix(0), iy(0))}L${at(ix(1), iy(0))}L${at(ix(1), iy(1))}L${at(ix(0), iy(1))}Z`
      : layer.shape === "underline"
        ? // A hand-drawn stroke: a gentle rise and dip across the box's middle.
          `M${at(ix(0), 0.6)}C${at(0.3, 0.25)} ${at(0.6, 0.85)} ${at(ix(1), 0.4)}`
        : layer.shape === "cross"
          ? `M${at(ix(0), iy(0))}L${at(ix(1), iy(1))}M${at(ix(1), iy(0))}L${at(ix(0), iy(1))}`
          : `M${at(ix(0), 0.55)}L${at(0.38, iy(1))}L${at(ix(1), iy(0))}`
  return `<path d="${d}" fill="none" stroke="${layer.color}" stroke-width="${fmt(line)}" stroke-linecap="round" stroke-linejoin="round"/>`
}

function fmt(value: number) {
  return String(Math.round(value * 100) / 100)
}

function pictureColour(layer: ThumbnailPicture): ClipColour {
  return {
    brightness: layer.brightness ?? 0,
    contrast: layer.contrast ?? 1,
    saturation: layer.saturation ?? 1,
    // A thumbnail has no Warmth slider.
    warmth: 0,
  }
}

function colourTouched(colour: ClipColour) {
  return colour.brightness !== 0 || colour.contrast !== 1 || colour.saturation !== 1
}

/**
 * The SVG filter for a layer's board-only looks, or null when it has none.
 * `scale` is screen pixels to a full-size pixel: 1 in the download, smaller
 * on the board. The filter covers the layer's box and a margin round it, so
 * an outline or a glow reaches past the box.
 *
 * An outline is the picture's see-through edge blurred and then made solid
 * again: a blur of 0.7 of the width, read back at 12 times its strength,
 * reaches about the width out. A real "grow the shape" step (feMorphology)
 * draws the same ring but took 17 seconds for one 20-pixel outline in
 * resvg, against well under a second this way.
 */
export function layerEffectFilter(
  layer: ThumbnailLayer,
  id: string,
  frame: { width: number; height: number },
  scale: number,
  /** On screen the filter sits on the layer's own box, so it counts from its corner. */
  fromLayerCorner = false
): string | null {
  const steps: string[] = []
  let source = "SourceGraphic"
  let margin = 0
  const px = (value: number) => (value * scale).toFixed(2)
  if (layer.type === "image") {
    const colour = pictureColour(layer)
    if (colourTouched(colour)) {
      steps.push(
        `<feColorMatrix in="SourceGraphic" type="matrix" values="${colourMatrix(colour).map((value) => Number(value.toFixed(5))).join(" ")}" result="coloured"/>`
      )
      source = "coloured"
    }
    const merged: string[] = []
    if (layer.glowColor) {
      steps.push(
        `<feGaussianBlur in="SourceAlpha" stdDeviation="${px(22)}" result="glowblur"/>`,
        `<feComponentTransfer in="glowblur" result="glowalpha"><feFuncA type="linear" slope="2.5"/></feComponentTransfer>`,
        `<feFlood flood-color="${layer.glowColor}"/>`,
        `<feComposite in2="glowalpha" operator="in" result="glow"/>`
      )
      merged.push("glow")
      margin = Math.max(margin, 80)
    }
    if (layer.outlineColor && layer.outlineWidth) {
      steps.push(
        `<feGaussianBlur in="SourceAlpha" stdDeviation="${px(layer.outlineWidth * 0.7)}" result="outlineblur"/>`,
        `<feComponentTransfer in="outlineblur" result="outlinealpha"><feFuncA type="linear" slope="12"/></feComponentTransfer>`,
        `<feFlood flood-color="${layer.outlineColor}"/>`,
        `<feComposite in2="outlinealpha" operator="in" result="outline"/>`
      )
      merged.push("outline")
      margin = Math.max(margin, layer.outlineWidth * 2)
    }
    if (!steps.length) return null
    if (merged.length) {
      steps.push(
        `<feMerge>${[...merged, source].map((name) => `<feMergeNode in="${name}"/>`).join("")}</feMerge>`
      )
    }
  } else if (layer.type === "text" && layer.shadow) {
    const shadow = textShadowOf(layer)
    // The words' shape, grown out on every side by the spread the way an
    // outline is (blurred, then made solid again), moved, softened, then
    // made as dark as its strength. A strength of 0.75 with no spread draws
    // exactly what feDropShadow's flood-opacity 0.75 drew before.
    let shape = "SourceAlpha"
    if (shadow.spread > 0) {
      steps.push(
        `<feGaussianBlur in="SourceAlpha" stdDeviation="${px(shadow.spread * 0.7)}" result="spreadblur"/>`,
        `<feComponentTransfer in="spreadblur" result="spreadalpha"><feFuncA type="linear" slope="12"/></feComponentTransfer>`
      )
      shape = "spreadalpha"
    }
    steps.push(`<feOffset in="${shape}" dx="${px(shadow.x)}" dy="${px(shadow.y)}" result="moved"/>`)
    let soft = "moved"
    if (shadow.blur > 0) {
      steps.push(`<feGaussianBlur in="moved" stdDeviation="${px(shadow.blur)}" result="soft"/>`)
      soft = "soft"
    }
    steps.push(
      `<feComponentTransfer in="${soft}" result="dark"><feFuncA type="linear" slope="${shadow.opacity}"/></feComponentTransfer>`,
      `<feFlood flood-color="${shadow.color}"/>`,
      `<feComposite in2="dark" operator="in" result="shadow"/>`,
      `<feMerge><feMergeNode in="shadow"/><feMergeNode in="SourceGraphic"/></feMerge>`
    )
    // Room round the box for the shadow: as far as it is moved and grown,
    // plus about three times its softness, where a blur fades out.
    margin = Math.max(40, Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + shadow.spread * 2 + shadow.blur * 3)
  } else {
    return null
  }
  const left = ((fromLayerCorner ? 0 : layer.x * frame.width) - margin) * scale
  const top = ((fromLayerCorner ? 0 : layer.y * frame.height) - margin) * scale
  const width = (layer.width * frame.width + margin * 2) * scale
  const height = (layer.height * frame.height + margin * 2) * scale
  return `<filter id="${id}" filterUnits="userSpaceOnUse" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" color-interpolation-filters="sRGB">${steps.join("")}</filter>`
}

/** A words layer's drop shadow, with the defaults for anything unset. */
export function textShadowOf(layer: ThumbnailText) {
  return {
    color: layer.shadowColor ?? TEXT_SHADOW_DEFAULTS.color,
    opacity: layer.shadowOpacity ?? TEXT_SHADOW_DEFAULTS.opacity,
    blur: layer.shadowBlur ?? TEXT_SHADOW_DEFAULTS.blur,
    x: layer.shadowX ?? TEXT_SHADOW_DEFAULTS.x,
    y: layer.shadowY ?? TEXT_SHADOW_DEFAULTS.y,
    spread: layer.shadowSpread ?? TEXT_SHADOW_DEFAULTS.spread,
  }
}

/** A new layer's id. */
export function layerId() {
  return Math.random().toString(36).slice(2, 12)
}

/** The next layer sits on top of everything already on the board. */
export function topZ(layers: ThumbnailLayer[]) {
  return layers.reduce((top, layer) => Math.max(top, layer.zIndex + 1), 0)
}

/** A picture filling the whole board, under everything else. */
export function fullPictureLayer(
  picture: { mediaId: string; url: string; name?: string },
  zIndex = 0
): ThumbnailPicture {
  return {
    id: layerId(),
    type: "image",
    mediaId: picture.mediaId,
    url: picture.url,
    altText: picture.name?.slice(0, 500),
    fit: "cover",
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    zIndex,
  }
}

/** Every look the Styles row offers on a text layer (part 9). */
export const TEXT_LOOKS = ["outline", "accent", "shadow", "box"] as const
type TextLook = (typeof TEXT_LOOKS)[number]

export const TEXT_LOOK_LABELS: Record<TextLook, string> = {
  outline: "Thick outline",
  accent: "One word in yellow",
  shadow: "Drop shadow",
  box: "Box behind",
}

/** Where the last word of some text starts and ends. */
function lastWordRange(text: string) {
  const match = /(\S+)\s*$/.exec(text)
  if (!match) return null
  return { start: match.index, end: match.index + match[1].length }
}

/** A text layer with one look put on it. */
export function withTextLook(layer: ThumbnailText, look: TextLook): ThumbnailText {
  if (look === "outline") {
    return { ...layer, color: "#ffffff", outlineColor: "#000000", outlineWidth: 12 }
  }
  if (look === "shadow") return { ...layer, shadow: true }
  if (look === "box") return { ...layer, boxColor: "#000000", color: "#ffffff" }
  const word = lastWordRange(layer.text)
  if (!word) return layer
  const marks = (layer.marks ?? []).filter((mark) => mark.style !== "accent")
  return {
    ...layer,
    accentColor: "#ffd60a",
    marks: [...marks, { ...word, style: "accent" }],
  }
}

/** Whether a text layer already wears a look, for the Styles row. */
export function hasTextLook(layer: ThumbnailText, look: TextLook) {
  if (look === "outline") return !!layer.outlineColor && !!layer.outlineWidth
  if (look === "shadow") return !!layer.shadow
  if (look === "box") return !!layer.boxColor
  return (layer.marks ?? []).some((mark) => mark.style === "accent")
}

/** The same layer with one look taken off. */
export function withoutTextLook(layer: ThumbnailText, look: TextLook): ThumbnailText {
  if (look === "outline") {
    const { outlineColor: _color, outlineWidth: _width, ...rest } = layer
    return rest
  }
  if (look === "shadow") {
    const {
      shadow: _shadow,
      shadowColor: _color,
      shadowOpacity: _opacity,
      shadowBlur: _blur,
      shadowX: _x,
      shadowY: _y,
      shadowSpread: _spread,
      ...rest
    } = layer
    return rest
  }
  if (look === "box") {
    const { boxColor: _box, ...rest } = layer
    return rest
  }
  const marks = (layer.marks ?? []).filter((mark) => mark.style !== "accent")
  return { ...layer, marks: marks.length ? marks : undefined }
}

/**
 * A new text layer: big white words near the bottom of the board. Its box is
 * a starting size; whoever adds it fits it to the words (thumbnail-words-box.ts).
 */
export function newTextLayer(shape: ThumbnailShape, layers: ThumbnailLayer[], text = "BIG WORDS"): ThumbnailText {
  const tall = shape === "tall"
  return {
    id: layerId(),
    type: "text",
    text,
    fontId: "anton",
    fontSize: tall ? 150 : 120,
    color: "#ffffff",
    align: "left",
    outlineColor: "#000000",
    outlineWidth: 10,
    x: 0.05,
    y: tall ? 0.6 : 0.55,
    width: 0.9,
    height: tall ? 0.25 : 0.4,
    sizing: "words",
    zIndex: topZ(layers),
  }
}

/** Where each new shape lands and how it starts: a red cross starts red, a tick green. */
const NEW_SHAPES: Record<ThumbnailShapeKind, Pick<ThumbnailShapeLayer, "color" | "width" | "height">> = {
  arrow: { color: "#ff3b30", width: 0.25, height: 0.3 },
  circle: { color: "#ff3b30", width: 0.25, height: 0.3 },
  box: { color: "#ff3b30", width: 0.3, height: 0.3 },
  underline: { color: "#ff3b30", width: 0.35, height: 0.08 },
  cross: { color: "#ff3b30", width: 0.18, height: 0.32 },
  tick: { color: "#22c55e", width: 0.2, height: 0.3 },
}

export function newShapeLayer(kind: ThumbnailShapeKind, layers: ThumbnailLayer[]): ThumbnailShapeLayer {
  return {
    id: layerId(),
    type: "shape",
    shape: kind,
    fromX: 0,
    fromY: kind === "arrow" ? 1 : 0,
    toX: 1,
    toY: kind === "arrow" ? 0 : 1,
    lineWidth: 16,
    x: 0.55,
    y: 0.2,
    ...NEW_SHAPES[kind],
    zIndex: topZ(layers),
  }
}

/** A template's layers: pictures become empty spots, everything else stays. */
export function templateLayers(layers: ThumbnailLayer[]): ThumbnailLayer[] {
  return layers.map((layer) =>
    layer.type === "image"
      ? {
          id: layer.id,
          type: "spot",
          x: layer.x,
          y: layer.y,
          width: layer.width,
          height: layer.height,
          zIndex: layer.zIndex,
          ...(layer.rotation ? { rotation: layer.rotation } : {}),
        }
      : layer
  )
}

/** A template's spots filled with one picture, cropped into each. */
export function fillSpots(
  layers: ThumbnailLayer[],
  picture: { mediaId: string; url: string; name?: string } | null
): ThumbnailLayer[] {
  return layers.flatMap((layer) => {
    if (layer.type !== "spot") return [layer]
    if (!picture) return []
    return [
      {
        ...fullPictureLayer(picture, layer.zIndex),
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        ...(layer.rotation ? { rotation: layer.rotation } : {}),
      },
    ]
  })
}

/**
 * A wide thumbnail's layers placed on a tall cover (Make the tall cover):
 * a picture that filled most of the wide board fills the tall one, and a
 * smaller one keeps its size and its place across; words keep their size and
 * stack down the middle in the order they ran; a shade keeps its share of the
 * board; a shape keeps its size and sits by the words. Nothing is tilted
 * differently. The result needs small moves, not a rebuild. `fitWords` fits a
 * words layer's box on the tall board, where long words wrap sooner.
 */
export function tallFromWide(
  wideLayers: ThumbnailLayer[],
  fitWords: (layer: ThumbnailText) => ThumbnailText = (layer) => layer
): ThumbnailLayer[] {
  const wide = THUMBNAIL_SIZES.wide
  const tall = THUMBNAIL_SIZES.tall
  const across = wide.width / tall.width
  const down = wide.height / tall.height
  // A words box is fitted at its tall size, then said in the wide board's shares like every other layer.
  const layers = wideLayers.map((layer) => {
    if (layer.type !== "text") return layer
    const fitted = fitWords({ ...layer, width: Math.min(0.96, layer.width * across), height: layer.height * down })
    return { ...layer, width: fitted.width / across, height: fitted.height / down }
  })
  // The words and shapes, top to bottom as they were, stacked round the middle with a small gap.
  const stacked = layers
    .filter((layer) => layer.type === "text" || layer.type === "shape")
    .sort((a, b) => a.y - b.y || a.x - b.x)
  const gap = 0.02
  const heights = stacked.map((layer) => Math.min(0.9, layer.height * down))
  const total = heights.reduce((sum, height) => sum + height, 0) + gap * Math.max(0, stacked.length - 1)
  let top = Math.max(0.05, 0.5 - total / 2)
  const placed = new Map<string, Pick<ThumbnailLayer, "x" | "y" | "width" | "height">>()
  stacked.forEach((layer, index) => {
    const width = Math.min(0.96, layer.width * across)
    const height = heights[index]
    placed.set(layer.id, { x: (1 - width) / 2, y: Math.min(0.98 - height, top), width, height })
    top += height + gap
  })
  return layers.map((layer) => {
    const spot = placed.get(layer.id)
    if (spot) {
      // Words keep their size but may now need to wrap, so their box keeps at least their old pixel width.
      return { ...layer, ...spot } as ThumbnailLayer
    }
    if (layer.type === "image" || layer.type === "spot") {
      if (layer.width >= 0.6 && layer.height >= 0.6) {
        return { ...layer, x: 0, y: 0, width: 1, height: 1, ...(layer.type === "image" ? { fit: "cover" as const } : {}) } as ThumbnailLayer
      }
      const width = Math.min(1, layer.width * across)
      const height = Math.min(1, layer.height * down)
      return { ...layer, x: Math.min(1 - width, layer.x * (1 - width) / Math.max(0.0001, 1 - layer.width)), y: layer.y, width, height } as ThumbnailLayer
    }
    // A shade keeps its share of the board, so a bottom fade is still at the bottom.
    return layer
  })
}

/**
 * A shade added from Add (Shade behind words): the carousel's bottom fade,
 * dark at the bottom, across the lower half, put just above the pictures and
 * under every words layer and shape, which move up one to make room.
 */
export function withShadeBehindWords(layers: ThumbnailLayer[]): { layers: ThumbnailLayer[]; shadeId: string } {
  const under = layers.filter((layer) => layer.type === "image" || layer.type === "spot" || layer.type === "gradient-shadow")
  const z = Math.min(999, under.reduce((top, layer) => Math.max(top, layer.zIndex + 1), 0))
  const shade: ThumbnailLayer = {
    id: layerId(),
    type: "gradient-shadow",
    color: "#000000",
    opacity: 80,
    direction: "up",
    x: 0,
    y: 0.45,
    width: 1,
    height: 0.55,
    zIndex: z,
  }
  const moved = layers.map((layer) => (layer.zIndex >= z ? ({ ...layer, zIndex: Math.min(999, layer.zIndex + 1) } as ThumbnailLayer) : layer))
  return { layers: [...moved, shade], shadeId: shade.id }
}

/**
 * Marks kept on the words they were on after the words change (Choose which
 * words are yellow): the part of the text before the change and after it stay
 * marked, a mark round the change grows or shrinks with it, and a mark wholly
 * inside text that went is dropped. Bold and highlight marks follow the same
 * rule. One change at a time is what typing makes.
 */
export function carryMarks(before: string, after: string, marks: CarouselTextMark[] | undefined) {
  if (!marks?.length) return undefined
  let same = 0
  const shortest = Math.min(before.length, after.length)
  while (same < shortest && before[same] === after[same]) same += 1
  let tail = 0
  while (tail < shortest - same && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1
  const changedEnd = before.length - tail
  const grow = after.length - before.length
  // Letters typed in with nothing taken out: typed at a mark's end they join it, at its start they stay outside.
  const typedIn = changedEnd === same
  const place = (at: number, isEnd: boolean) => {
    if (at < same) return at
    if (at === same) return typedIn ? at + grow : at
    if (at >= changedEnd) return at + grow
    return isEnd ? after.length - tail : same
  }
  const carried = marks.flatMap((mark) => {
    const start = place(mark.start, false)
    const end = place(mark.end, true)
    return end > start ? [{ ...mark, start, end }] : []
  })
  return carried.length ? carried : undefined
}

/**
 * The letters from `start` to `end` made yellow, or back to the words' colour
 * when every one of them already is (Choose which words are yellow). The
 * picked part reaches out to whole words. With no words picked, the look's
 * own rule marks the last word.
 */
export function toggleAccentRange(layer: ThumbnailText, start: number, end: number): ThumbnailText {
  if (end <= start) return withTextLook(layer, "accent")
  const text = layer.text
  let from = start
  let to = end
  while (from > 0 && /\S/.test(text[from - 1])) from -= 1
  while (to < text.length && /\S/.test(text[to])) to += 1
  const accents = (layer.marks ?? []).filter((mark) => mark.style === "accent")
  const others = (layer.marks ?? []).filter((mark) => mark.style !== "accent")
  const covered = (at: number) => accents.some((mark) => mark.start <= at && at < mark.end)
  const letters = [...Array(to - from).keys()].map((index) => from + index).filter((at) => /\S/.test(text[at]))
  const allOn = letters.length > 0 && letters.every(covered)
  // Every letter's state after the press, then the yellow runs read back out of it.
  const yellow = [...text].map((_, at) => (at >= from && at < to ? !allOn : covered(at)))
  const runs: CarouselTextMark[] = []
  for (let at = 0; at < yellow.length; at += 1) {
    if (!yellow[at]) continue
    const last = runs.at(-1)
    if (last && last.end === at) last.end = at + 1
    else runs.push({ start: at, end: at + 1, style: "accent" })
  }
  const marks = [...others, ...runs]
  return {
    ...layer,
    accentColor: layer.accentColor ?? "#ffd60a",
    marks: marks.length ? marks : undefined,
  }
}

/** Every word written on a thumbnail, top to bottom. */
export function thumbnailWords(layers: ThumbnailLayer[]) {
  return layers
    .filter((layer): layer is ThumbnailText => layer.type === "text" && !layer.hidden)
    .sort((a, b) => a.y - b.y)
    .map((layer) => layer.text.trim())
    .filter(Boolean)
    .join(" ")
}

type GroupedThumbnail = { id: string; video_id: string | null; source_thumbnail_id: string | null }

/**
 * The versions the Versions card lists beside the open thumbnail (Tyler,
 * 9 Dec 2026: "Every thumbnail versions should only be attached to its
 * video"): every thumbnail for the same video, or for one made for no video,
 * itself and the versions made from it (an AI press or a copy), which share
 * the first one's id. Two unrelated no-video thumbnails never list together.
 */
export function thumbnailGroupOf<Row extends GroupedThumbnail>(rows: Row[], open: GroupedThumbnail): Row[] {
  if (open.video_id) return rows.filter((row) => row.video_id === open.video_id)
  const first = open.source_thumbnail_id ?? open.id
  return rows.filter((row) => !row.video_id && (row.source_thumbnail_id ?? row.id) === first)
}
