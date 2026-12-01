import * as React from "react"

/**
 * A box's width as it is drawn, for the few things a class cannot do: the
 * Months chart picks which labels fit, and a list says more under a row's
 * name while its columns are hidden, which the shell's `MainCell` takes as
 * plain words (polish batches 7 to 9, 30 Nov 2026). Hand `ref` to the box.
 *
 * 0 until the box is measured, which happens before the first paint in the
 * browser, so a wide list never flashes what a phone shows.
 */
export function useBoxWidth(): [React.RefCallback<HTMLElement>, number] {
  const [box, setBox] = React.useState<HTMLElement | null>(null)
  const [width, setWidth] = React.useState(0)
  React.useLayoutEffect(() => {
    if (!box) return
    const measure = () => setWidth(box.getBoundingClientRect().width)
    measure()
    if (typeof ResizeObserver !== "function") return
    const sizes = new ResizeObserver(measure)
    sizes.observe(box)
    return () => sizes.disconnect()
  }, [box])
  return [setBox, width]
}

/** Whether a measured box is narrower than `px`; false until it is measured. */
export function narrowerThan(width: number, px: number): boolean {
  return width > 0 && width < px
}
