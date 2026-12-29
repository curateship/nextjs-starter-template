/**
 * Words in a dashboard list's second wide column, such as a sign-up's event.
 * They end in "…" only when the table has no room left, as the first column's
 * do. A fixed width cut every event's name on a screen with room to spare.
 *
 * Both columns' headings say `w-auto` with it. The first is `w-full` left
 * alone, which takes all the spare width, and with `w-auto` the table shares
 * it by how much each column has to say. The words here may break anywhere,
 * because words kept on one line push the table wider than a narrow window.
 */
export const SPARE_WIDTH_CELL = "line-clamp-1 min-w-32 break-all whitespace-normal"
