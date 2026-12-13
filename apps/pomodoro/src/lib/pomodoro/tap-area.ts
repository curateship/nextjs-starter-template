/**
 * A bigger invisible target for a small control: an empty `::after` box that
 * reaches past the control's edges, so a finger can miss by a little and
 * still press it. Nothing about the control's look changes.
 *
 * `tapArea` reaches 10px past every edge, for a control with room around it.
 * `rowTapArea` reaches 10px left and right but 8px up and down, for a tick
 * in a list whose rows sit 34px apart. The box is measured from inside the
 * tick's 1.5px border, so the 20px tick becomes a 37 by 33px target and two
 * neighbouring ticks' areas stop 1px short of each other: a press never
 * lands on the wrong row.
 */
export const tapArea = "relative after:absolute after:-inset-2.5 after:content-['']"

export const rowTapArea =
  "relative after:absolute after:-inset-x-2.5 after:-inset-y-2 after:content-['']"
