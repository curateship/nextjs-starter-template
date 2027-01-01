import * as React from "react"

import { RightCoverProvider, useRightCover } from "@/components/shared/notes/page-cover"

/**
 * An open activity or repeat lies over its own photo, and over the trip's
 * cover when it has none or its photo no longer loads (Travel trips 4, part 8).
 */
export function OwnCover({ url, children }: { url: string | null; children: React.ReactNode }) {
  const trips = useRightCover()
  const [broken, setBroken] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (!url) return
    const photo = new Image()
    photo.onerror = () => setBroken(url)
    photo.src = url
    return () => {
      photo.onerror = null
    }
  }, [url])
  return <RightCoverProvider value={url && url !== broken ? url : trips}>{children}</RightCoverProvider>
}
