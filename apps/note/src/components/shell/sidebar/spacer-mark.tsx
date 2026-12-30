import type { ShellSpacerStyle } from "@/lib/custom-shell"

/**
 * The light grey mark a spacer between child links shows. The empty one shows
 * nothing. The line stands between links side by side, and `across` lays it
 * flat, at the same length, between links in a list.
 */
export function SpacerMark({
  style,
  across = false,
}: {
  style: ShellSpacerStyle
  across?: boolean
}) {
  if (style === "empty") return null

  return (
    <span
      data-spacer-mark={style}
      className={
        style === "dot"
          ? "size-1 rounded-full bg-foreground/25"
          : across
            ? "h-px w-3.5 bg-foreground/25"
            : "h-3.5 w-px bg-foreground/25"
      }
    />
  )
}
