/**
 * An arrow shows only while its row is pointed at or has the keyboard (Tyler,
 * 30 Dec 2026: "show arrow on hover over only"), and always on a touch screen,
 * which can't point. Its room is kept, so nothing moves. The row is `group/arrow`.
 */
export const HOVER_ARROW =
  "opacity-0 group-hover/arrow:opacity-100 group-focus-visible/arrow:opacity-100 group-has-[:focus-visible]/arrow:opacity-100 [@media(hover:none)]:opacity-100"
