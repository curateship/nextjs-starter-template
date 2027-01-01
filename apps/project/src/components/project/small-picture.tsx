import * as React from "react"
import { FileIcon, Loader2Icon } from "lucide-react"

import { taskFileHref } from "@/lib/project/files"
import { cn } from "@/lib/utils"

/**
 * A picture drawn small. It is fetched and drawn from memory rather than
 * pointed at by an image tag, because the local dev server sends every
 * request a browser makes for an image to its own static files, which answer
 * 404 for Project's file address. The live server has no such step, but this
 * way the card shows the same picture on both.
 */
export function SmallPicture({ fileId, className = "size-10" }: { fileId: string; className?: string }) {
  const [src, setSrc] = React.useState<string | null>(null)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    let url: string | null = null
    let live = true
    fetch(taskFileHref(fileId, true))
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status))
        return response.blob()
      })
      .then(
        (blob) => {
          if (!live) return
          url = URL.createObjectURL(blob)
          setSrc(url)
        },
        () => live && setFailed(true)
      )
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [fileId])

  if (!src) {
    return (
      <span className={cn("flex items-center justify-center rounded-md border", className)}>
        {failed ? (
          <FileIcon className="size-4 text-muted-foreground" aria-hidden />
        ) : (
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-hidden />
        )}
      </span>
    )
  }
  return <img src={src} alt="" className={cn("rounded-md border object-cover", className)} />
}
