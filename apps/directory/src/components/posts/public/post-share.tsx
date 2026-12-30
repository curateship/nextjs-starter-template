import * as React from "react"
import { ALargeSmallIcon, CheckIcon, LinkIcon, MailIcon, Share2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { PostExtras } from "@/lib/posts/post-settings"
import { readTextSize, saveTextSize, TEXT_SIZE_NEXT, type TextSize } from "@/lib/posts/text-size"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How long Copy link says "Copied" before it reads Copy link again. */
const COPIED_MS = 2_000

const SIZE_CHANGED = "directory:post-text-size"
const noStore = () => () => {}

/**
 * Copy link, Share, Facebook and Email, and the Bigger text button (task
 * posts/01, Parts 44 and 45). Under the title and again at the end.
 */
export function PostShare({
  title,
  url,
  extras,
}: {
  title: string
  /** The address readers have, whichever address this page was opened at. */
  url: string
  extras: PostExtras
}) {
  if (!extras.share && !extras.biggerText) return null
  return (
    <div role="group" aria-label="Share and text size" className="flex flex-wrap gap-2">
      {extras.share ? <ShareButtons title={title} url={url} /> : null}
      {extras.biggerText ? <TextSizeButton /> : null}
    </div>
  )
}

/** Copy link, Share, Facebook and Email. A person's page draws the same four (task people/01, Part 32). */
export function ShareButtons({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = React.useState(false)
  // Only a browser that has a share list of its own gets the button. The server can't know, so it draws none.
  const canShare = React.useSyncExternalStore(
    noStore,
    () => typeof navigator.share === "function",
    () => false
  )
  React.useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      showErrorToast("The link could not be copied. Copy it from the address bar.")
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
        {copied ? <CheckIcon /> : <LinkIcon />}
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </Button>
      {canShare ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          // Closing the phone's list without picking anything is not a failure.
          onClick={() => void navigator.share({ title, url }).catch(() => undefined)}
        >
          <Share2Icon />
          Share
        </Button>
      ) : null}
      <Button asChild variant="outline" size="sm">
        <a
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Facebook
        </a>
      </Button>
      <Button asChild variant="outline" size="sm">
        <a href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`}>
          <MailIcon />
          Email
        </a>
      </Button>
    </>
  )
}

function TextSizeButton() {
  // Two of these are on the page, so both read the one saved size.
  const size = React.useSyncExternalStore(
    (changed) => {
      window.addEventListener(SIZE_CHANGED, changed)
      return () => window.removeEventListener(SIZE_CHANGED, changed)
    },
    readTextSize,
    () => 0 as const
  )
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        saveTextSize(((size + 1) % 3) as TextSize)
        window.dispatchEvent(new Event(SIZE_CHANGED))
      }}
    >
      <ALargeSmallIcon />
      {TEXT_SIZE_NEXT[size]}
    </Button>
  )
}
