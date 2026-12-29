import { ExternalLinkIcon, TriangleAlertIcon } from "lucide-react"

import { PanelStateLine } from "@/components/crm/record-frame"
import { ADDRESS_WHY } from "@/components/directory/listings-dashboard/address-part"
import { AutoSaveWords } from "@/components/directory/listings-dashboard/section-parts"
import { PostWordCount } from "@/components/posts/post-document-editor"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { markedPostUrl, postPreviewPath } from "@/lib/posts/post-paths"
import { POST_STAGE_LABELS } from "@/lib/posts/post-stages"
import { POST_GAP_LABELS } from "@/lib/posts/post-upkeep"
import { cn } from "@/lib/utils"

/** "Published, change waiting". */
export function postLine({ post, waiting }: PostForm): string {
  return `${POST_STAGE_LABELS[post.stage]}${waiting ? ", change waiting" : ""}`
}

/**
 * Opens the post in a new tab: the public page of a live one, or what readers
 * will see of a draft (Part 7). With a change waiting there are two pages, so
 * it asks which. Always the address readers have now, never the one waiting.
 */
export function SeePost({ form, words = false }: { form: PostForm; words?: boolean }) {
  const { data, post, published, waiting, flush, liveSlug } = form
  const preview = postPreviewPath(post.id)
  // On the readers' own address, and marked, so the page there shows its Edit button in this browser.
  const live = markedPostUrl(data.siteUrl, liveSlug)
  // The words typed a moment ago are saved before the new tab asks for them.
  const saveFirst = () => void flush()
  const look = (label: string) =>
    words ? (
      <>
        <ExternalLinkIcon className="size-4" />
        {label}
      </>
    ) : (
      <ExternalLinkIcon className="size-4" />
    )
  const button = { type: "button" as const, variant: words ? ("outline" as const) : ("ghost" as const), size: words ? ("sm" as const) : ("icon-sm" as const) }

  if (published && waiting) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button {...button} aria-label="See the post" onPointerDown={saveFirst}>
            {look("See the post")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem asChild>
            <a href={live} target="_blank" rel="noreferrer">
              What readers see now
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="grid gap-0.5">
            <a href={preview} target="_blank" rel="noreferrer">
              <span>With your change</span>
              <span className="text-xs text-muted-foreground">Only admins can see this one</span>
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }
  const label = published ? "See the post" : "See it as a page"
  const link = (
    <Button {...button} asChild>
      <a
        href={published ? live : preview}
        target="_blank"
        rel="noreferrer"
        aria-label={label}
        onPointerDown={saveFirst}
      >
        {look(label)}
      </a>
    </Button>
  )
  if (words) return link
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * On top of the words: whether they are saved, or waiting for Update, and how
 * long they are. It was in the foot until Tyler asked for it here (29 Dec 2026).
 */
export function PostStateLine({
  form,
  onFixAddress,
  className,
}: {
  form: PostForm
  onFixAddress: () => void
  className?: string
}) {
  const { ready, saving, address, waiting, draft } = form
  const settled = saving === "saved" && ready && !address.problem
  return (
    <PanelStateLine className={cn("px-4", className)}>
      {settled && waiting ? (
        <span className="text-amber-700 dark:text-amber-300">Readers still see the old version</span>
      ) : (
        <AutoSaveWords
          state={saving}
          ready={ready && !address.problem}
          why={ready ? ADDRESS_WHY : "Give the post a title to save it"}
          onFix={ready ? onFixAddress : undefined}
        />
      )}
      <PostWordCount body={draft.body} />
    </PanelStateLine>
  )
}

/** What the post needs, in amber (Part 29). It never stops it going out. */
export function PostGapLines({ form, className }: { form: PostForm; className?: string }) {
  const { gaps, unreachable, listings } = form
  if (!gaps.length) return null
  const lines = gaps.flatMap((gap) => {
    if (gap === "hiddenCard") {
      return unreachable.hiddenListingIds.map((id) => {
        const listing = listings.get(id)
        return listing ? `Readers can't see the ${listing.title} card` : "Readers can't see one card, because its listing was deleted"
      })
    }
    if (gap === "brokenLink") return unreachable.brokenLinks.map((href) => `The link to ${href} no longer opens`)
    return [POST_GAP_LABELS[gap]]
  })
  return (
    <div
      role="note"
      aria-label="What this post needs"
      className={cn("flex shrink-0 items-start gap-1.5 border-b bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300", className)}
    >
      <TriangleAlertIcon className="mt-px size-3.5 shrink-0" aria-hidden />
      {/* One running sentence that wraps, not a row each (Tyler, 29 Dec 2026). */}
      <span className="min-w-0 wrap-anywhere">
        {lines.map((line, index) => (index === 0 ? line : line.charAt(0).toLowerCase() + line.slice(1))).join(", ")}
      </span>
    </div>
  )
}
