import type { PhotoFocus } from "@/lib/directory-people/person-fields"

/**
 * Where a photo is held until somebody moves the dot (task people/01, Part
 * 18): near the top, where the face usually is. On a wide photo the crop
 * takes the sides and never the height, so there it is simply the middle.
 */
export const PHOTO_FOCUS_START = { x: 50, y: 20 }

export function photoFocusStyle(focus: PhotoFocus): { objectPosition: string } {
  const { x, y } = focus ?? PHOTO_FOCUS_START
  return { objectPosition: `${x}% ${y}%` }
}
