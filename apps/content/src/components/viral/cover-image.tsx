import * as React from "react"

/**
 * A video's cover picture, or `fallback` when it has none or it will not
 * load. TikTok's cover addresses expire after a few days, so without this an
 * old TikTok shows the browser's broken-picture icon.
 *
 * A picture beside its own title needs no words. One that stands alone, such
 * as an Archive item's preview, says what it is in `alt`.
 */
export function CoverImage({
  src,
  className,
  fallback,
  alt = "",
}: {
  src: string | null | undefined
  className?: string
  fallback: React.ReactNode
  alt?: string
}) {
  // Kept as the address that failed, so a new address gets its own try.
  const [failed, setFailed] = React.useState<string | null>(null)
  if (!src || failed === src) return <>{fallback}</>
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => setFailed(src)}
    />
  )
}
