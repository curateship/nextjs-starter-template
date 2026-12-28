import * as React from "react"

/**
 * A pretend element for a popover to hang off: a zero-size box at one point of
 * a chart layer, measured each time the popover asks.
 */
export function usePointAnchor(
  svg: React.RefObject<SVGSVGElement | null>,
  { x, y }: { x: number; y: number }
) {
  return React.useMemo(
    () => ({
      current: {
        getBoundingClientRect: () => {
          const box = svg.current?.getBoundingClientRect()
          const left = (box?.left ?? 0) + x
          const top = (box?.top ?? 0) + y
          return {
            x: left,
            y: top,
            left,
            top,
            right: left,
            bottom: top,
            width: 0,
            height: 0,
            toJSON: () => undefined,
          } as DOMRect
        },
      },
    }),
    [svg, x, y]
  )
}
