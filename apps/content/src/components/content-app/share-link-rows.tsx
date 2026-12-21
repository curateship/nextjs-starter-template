import * as React from "react"
import { CheckIcon, Link2Icon, Link2OffIcon, Loader2Icon } from "lucide-react"

import { copyText } from "@/components/content-app/copy-text"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import type { ShareLink } from "@/components/content-app/use-share-link"
import { MenuAction } from "@/components/shared/folding-menu"
import { getExportShareErrorMessage, loadExportShare } from "@/lib/api/video/export-shares"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { shareLinkUrl } from "@/lib/video/export-shares"

/**
 * The share link's rows on a video's ⋮ (`use-share-link.tsx`): Copy share
 * link and Turn off share link while one is live, Make a share link while
 * none is, and nothing before the first finished export. `onManage` shuts the
 * menu and opens the window that makes one or turns it off.
 */
export function ShareLinkRows({ link, onManage }: { link: ShareLink; onManage: () => void }) {
  const { job, shared, onChanged } = link
  const [copying, setCopying] = React.useState(false)
  const { copied, flash } = useCopiedFlash()

  if (!job) return null
  const exportId = job.id

  async function copyLink() {
    setCopying(true)
    dismissErrorToast()
    try {
      const share = await loadExportShare(exportId)
      if (!share || share.expired) {
        showErrorToast("This link has run out. Make a new one.")
        onChanged()
        return
      }
      if (await copyText(shareLinkUrl(window.location.origin, share.token), "The link could not be copied. Try again.")) flash()
    } catch (error) {
      showErrorToast(getExportShareErrorMessage(error))
    } finally {
      setCopying(false)
    }
  }

  if (!shared) {
    return (
      <MenuAction icon={<Link2Icon className="size-4" />} onClick={onManage}>
        Make a share link
      </MenuAction>
    )
  }
  return (
    <>
      {/* The menu stays open, so the row can say Copied. */}
      <MenuAction
        icon={
          copying ? <Loader2Icon className="size-4 motion-safe:animate-spin" /> : copied ? <CheckIcon className="size-4" /> : <Link2Icon className="size-4" />
        }
        disabled={copying}
        onClick={() => void copyLink()}
      >
        {copied ? "Copied" : "Copy share link"}
      </MenuAction>
      <MenuAction icon={<Link2OffIcon className="size-4" />} onClick={onManage}>
        Turn off share link
      </MenuAction>
    </>
  )
}
