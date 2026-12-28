/**
 * The space inside the side panels of a three-column dashboard: from the
 * panel's edges to its cards, and between one card and the next. One number,
 * read by the left and the right panel alike (Tyler, 30 Oct 2026: "all
 * panels gutter needs to follow this size", after picking 15px for the left
 * panel). The right panel's footer uses it too, so its edge lines up.
 *
 * No space on top: the first card or block sits straight under the panel's
 * header, as on the shell's side panels, and a writing area keeps its own
 * 15px above plain text (UI standard, "A side panel's body"; Tyler, 13 Nov
 * 2026: "The blank strip ... is a persistent problem").
 *
 * `--panel-gutter` carries the same 15px, so a block set to edge to edge
 * (Settings → Styling → Blocks) knows how far to reach past it, as the shell's
 * `panel-gutter.ts` does.
 */
export const PANEL_GUTTER = "gap-3.75 px-3.75 pt-0 pb-3.75 [--panel-gutter:0.9375rem]"
/**
 * Over an open card's details, whose lines turn grey 7px from the panel's
 * sides: the same 7px under the header (Tyler, 28 Dec 2026: "should be the same
 * padding as the sides"). `theme.css` pulls the body up 1px under a header that
 * draws its line, which one over a picture doesn't.
 */
export const linesTop = (overPicture: boolean) => (overPicture ? "pt-1.75" : "pt-2")
export const PANEL_FOOTER_PADDING = "p-3.75"
