/**
 * A table column as wide as its figures: 10px each side of a cell in place of
 * the table's 20px, on its heading and on every cell under it. Six number
 * columns at 20px spend 240px on blank space, which a list's name or a
 * video's title then loses (polish batch 7, 30 Nov 2026: titles cut to
 * "The CUB..." beside half-empty columns). The first and last columns keep
 * the table's own edge, so nothing sits closer to the panel than before.
 */
export const TIGHT_COLUMN = "px-2.5"
