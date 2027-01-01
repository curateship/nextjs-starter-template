import * as React from "react"

import { RightCoverProvider, useRightCover } from "@/components/shared/notes/page-cover"

/**
 * An exercise of one's own lies over its own picture, and over the program's
 * cover when it has none or the picture no longer loads (Tyler, 1 Jan 2027,
 * pick 89).
 */
export function OwnCover({ url, children }: { url: string | null | undefined; children: React.ReactNode }) {
  const programs = useRightCover()
  const [broken, setBroken] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (!url) return
    const picture = new Image()
    picture.onerror = () => setBroken(url)
    picture.src = url
    return () => {
      picture.onerror = null
    }
  }, [url])
  return <RightCoverProvider value={url && url !== broken ? url : programs}>{children}</RightCoverProvider>
}
