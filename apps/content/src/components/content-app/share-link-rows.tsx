import * as React from "react"
import { CheckIcon, Link2Icon, Link2OffIcon, Loader2Icon } from "lucide-react"

import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { copyShareLink, type ShareLink } from "@/components/content-app/use-share-link"
import { MenuAction } from "@/components/shared/folding-menu"

/**
 * The share link's rows on the editor's ⋮ (`use-share-link.tsx`): Copy share
 * link and Switch off share link while one is live, Make a share link while
 * none is, and nothing before the first finished export. `onManage` shuts the
 * menu and opens the window that makes one or switches it off.
 */
export function ShareLinkRows({ link, onManage }: { link: ShareLink; onManage: () => void }) {
  const { job, shared, onChanged } = link
  const [copying, setCopying] = React.useState(false)
  const { copied, flash } = useCopiedFlash()

  if (!job) return null
  const exportId = job.id

  async function copyLink() {
    setCopying(true)
    if (await copyShareLink(exportId, onChanged)) flash()
    setCopying(false)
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
        Switch off share link
      </MenuAction>
    </>
  )
}
