import { z } from "zod"

import { SKY_COVER } from "@/lib/notes/page-cover"

/**
 * A project's or a flow's own picture, like a channel's logo (Tyler, 3 Dec
 * 2026: "i want to add a picture for project and flow";
 * `workspace/docs/project-and-flow-pictures.md`). It is drawn as a rounded
 * square everywhere, from one square part of the picture: the crop.
 */

/**
 * The square part of the picture that shows, as shares of the picture's own
 * width and height from its top left corner, each from 0 to 1. A square on a
 * wide picture is a smaller share of its width than of its height. Null
 * shows the middle square, the "Centre crop" a picture set before crops
 * existed starts on.
 */
export type PictureCrop = { x: number; y: number; width: number; height: number }

/** A picture's address, "" for none, and the part of it that shows. */
export type RecordPicture = { url: string; crop: PictureCrop | null }

export const NO_PICTURE: RecordPicture = { url: "", crop: null }

/** Why a picture was refused: it is not one of the person's own uploads. */
export const PICTURE_NOT_OWNED_MESSAGE = "That picture is not one of your uploaded images."

const share = z.number().min(0).max(1)

/** A crop that stays inside the picture and is not a sliver. */
export const pictureCropSchema = z
  .object({ x: share, y: share, width: share.min(0.01), height: share.min(0.01) })
  .refine((crop) => crop.x + crop.width <= 1.0001 && crop.y + crop.height <= 1.0001, "The crop runs past the picture.")

/** A picture's address as the browser sends it: "" to take it off, else https or a path on this site, never `//…`. */
export const recordPictureUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => value === "" || /^\/(?!\/)/.test(value) || /^https:\/\//.test(value), "That is not a picture's address.")

/** The stored crop read back: anything that is not a crop reads as the centre. */
export function readPictureCrop(value: unknown): PictureCrop | null {
  const parsed = pictureCropSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/**
 * The picture as the lists draw it. A project's drawn sky is not a picture,
 * so it shows the letter tile (Tyler's answer, 3 Dec 2026: "Letter tile").
 */
export function readRecordPicture(url: string, crop: unknown): RecordPicture {
  if (!url || url === SKY_COVER) return NO_PICTURE
  return { url, crop: readPictureCrop(crop) }
}

/**
 * Where the picture sits inside its square box to show the crop: as wide as
 * the box divided by the crop's share, moved left and up by the part before
 * it. Percentages, so one style fits every size the square is drawn at.
 */
export function pictureCropStyle(crop: PictureCrop) {
  return {
    width: `${100 / crop.width}%`,
    height: `${100 / crop.height}%`,
    left: `${(-crop.x / crop.width) * 100}%`,
    top: `${(-crop.y / crop.height) * 100}%`,
  } as const
}

/** The letter on a tile with no picture: the name's first letter or digit, or "?" for a name with none. */
export function pictureLetter(name: string) {
  const letter = name.trim().match(/[\p{L}\p{N}]/u)?.[0]
  return letter ? letter.toUpperCase() : "?"
}
