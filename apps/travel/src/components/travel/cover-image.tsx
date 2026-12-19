import * as React from "react"

/**
 * A trip's, activity's or place's picture, or `fallback` when it has none or
 * its address no longer loads, so a dead link never draws the browser's
 * broken-picture icon (Travel polish part 19, and everywhere an activity's
 * photo shows since Travel polish 3, part 12).
 */
export function CoverImage({
  url,
  className,
  fallback,
  lazy = false,
}: {
  url: string | null
  className: string
  fallback: React.ReactNode
  /** Loads only once it is near the screen, for a long list of pictures. */
  lazy?: boolean
}) {
  const [broken, setBroken] = React.useState<string | null>(null)
  const image = React.useRef<HTMLImageElement>(null)
  // A picture the server drew can fail before the page is ready to hear of it. Asked for again, it says so.
  React.useEffect(() => {
    if (url && image.current?.complete && image.current.naturalWidth === 0) image.current.src = url
  }, [url])
  if (!url || url === broken) return <>{fallback}</>
  return (
    <img
      ref={image}
      src={url}
      alt=""
      aria-hidden
      loading={lazy ? "lazy" : undefined}
      className={className}
      onError={() => setBroken(url)}
    />
  )
}
