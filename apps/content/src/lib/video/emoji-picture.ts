import { getMediaErrorMessage, uploadMedia } from "@/lib/api/media/media"
import { listStickerPictures } from "@/lib/api/video/stickers"
import { EMOJI_STICKER_FONT_SIZE } from "@/lib/video/stickers"
import { DESIGN_HEIGHT } from "@/lib/video/timeline-utils"

/**
 * An emoji as a picture (`workspace/docs/stickers.md`). The export has no
 * colour emoji font, so an emoji sticker is drawn once by the browser and
 * kept in the library like any picture: the exported file then shows exactly
 * what the editor shows. The video editor and the Thumbnail editor share it.
 */

const PICTURE_SIDE = 512
/** The emoji's own size on that square, with room round it for the faces that reach past their line. */
const PICTURE_FONT_SIZE = 420

/** The picture's file name: the emoji's code points, so the same emoji always has the same one. */
export function emojiFileName(emoji: string) {
  return `emoji-${[...emoji].map((part) => part.codePointAt(0)!.toString(16)).join("-")}.png`
}

/** How big the picture lands, as a share of a frame of this shape: the emoji as tall as it was as a text clip. */
export function emojiPictureScale(ratio: number) {
  const side = (EMOJI_STICKER_FONT_SIZE * PICTURE_SIDE) / PICTURE_FONT_SIZE
  return side / (DESIGN_HEIGHT * Math.min(1, ratio))
}

async function drawEmoji(emoji: string) {
  const canvas = document.createElement("canvas")
  canvas.width = PICTURE_SIDE
  canvas.height = PICTURE_SIDE
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This browser can't draw the emoji.")
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.font = `${PICTURE_FONT_SIZE}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`
  context.fillText(emoji, PICTURE_SIDE / 2, 280)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) throw new Error("This browser can't draw the emoji.")
  return new File([blob], emojiFileName(emoji), { type: "image/png" })
}

/** The emoji's picture in the person's library: the one kept before, or a new one. */
export async function keepEmojiPicture(emoji: string): Promise<{ mediaId: string; url: string; name: string }> {
  const name = emojiFileName(emoji)
  // Only a saving: when the look fails, a second copy is kept instead.
  const kept = await listStickerPictures(name).catch(() => null)
  const same = kept?.media.find((item) => item.original_name === name)
  if (same) return { mediaId: same.id, url: same.url, name: same.original_name }
  const media = await uploadMedia(await drawEmoji(emoji)).catch((error: unknown) => {
    throw new Error(getMediaErrorMessage(error))
  })
  return { mediaId: media.id, url: media.url, name: media.original_name }
}
