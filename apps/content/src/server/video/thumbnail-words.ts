import { letterSpacingOf, wrapCarouselRuns } from "@/lib/video/carousel-text"
import { requireTextFont } from "@/lib/video/text-fonts"
import { fitWordsBox, refitWords, type WordsRuler } from "@/lib/video/thumbnail-words-box"
import { THUMBNAIL_SIZES, type ThumbnailLayer, type ThumbnailShape, type ThumbnailText } from "@/lib/video/thumbnails"
import { measureAdvance } from "@/server/video/text-measure"

/** Measures a words layer as the download draws it (carousel-export.ts). */
export const measureWordsForDownload: WordsRuler = (layer, limit) => {
  const font = requireTextFont(layer.fontId)
  const spacing = letterSpacingOf(layer) * layer.fontSize
  const measure = (words: string) => measureAdvance(words, font, layer.fontSize, spacing)
  const lines = wrapCarouselRuns(layer.text, [], limit, measure).map((runs) => measure(runs.map((run) => run.text).join("")))
  return { width: Math.min(limit, Math.max(0, ...lines)), lines: Math.max(1, lines.length) }
}

/** A new words layer with its box round its words. */
export function fittedWords(layer: ThumbnailText, shape: ThumbnailShape) {
  return fitWordsBox(layer, THUMBNAIL_SIZES[shape], measureWordsForDownload)
}

/** Layers whose words were changed on the server, such as by a translation, with those boxes fitted again. */
export function refittedWords(before: ThumbnailLayer[], after: ThumbnailLayer[], shape: ThumbnailShape) {
  return refitWords(before, after, THUMBNAIL_SIZES[shape], measureWordsForDownload)
}
