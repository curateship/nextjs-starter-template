import { CheckIcon } from "lucide-react"

import { MissingNotice } from "@/components/directory/missing-notice"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { RecordNotice, type RecordStatus } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { Button } from "@/components/ui/button"
import { postPreviewPath } from "@/lib/posts/post-paths"
import { POST_STAGE_LABELS } from "@/lib/posts/post-stages"
import { POST_GAP_LABELS } from "@/lib/posts/post-upkeep"

/** "Published, change waiting". */
export function postLine({ post, waiting }: PostForm): string {
  return `${POST_STAGE_LABELS[post.stage]}${waiting ? ", change waiting" : ""}`
}

/** The dot after its name. */
export function postStatus({ post }: PostForm): RecordStatus {
  return { label: POST_STAGE_LABELS[post.stage], dot: STATUS_DOT[post.stage === "published" ? "live" : post.stage === "ready" ? "coming" : "quiet"] }
}

/**
 * Behind an open post's orange dot: a change readers don't see yet, that it is
 * due a look, and what it still lacks (Part 29). None of it stops it going out.
 */
export function PostNotices({ form, busy, onStillRight }: { form: PostForm; busy: boolean; onStillRight: () => void }) {
  const { post, waiting, timeToCheck, flush } = form
  return (
    <>
      {waiting ? (
        <RecordNotice
          onClick={() => {
            void flush()
            window.open(postPreviewPath(post.id), "_blank", "noopener")
          }}
        >
          A change is waiting. Readers still see the old version
        </RecordNotice>
      ) : null}
      {timeToCheck ? (
        <RecordNotice>
          <span>Time to check again. Read it, and say whether it still holds.</span>
          <Button type="button" variant="secondary" size="sm" className="justify-self-start" disabled={busy} onClick={onStillRight}>
            <CheckIcon className="size-4" />
            Still right
          </Button>
        </RecordNotice>
      ) : null}
      <MissingNotice lines={gapLines(form)} />
    </>
  )
}

function gapLines({ gaps, unreachable, listings }: PostForm): string[] {
  return gaps.flatMap((gap) => {
    if (gap === "hiddenCard") {
      return unreachable.hiddenListingIds.map((id) => {
        const listing = listings.get(id)
        return listing ? `Readers can't see the ${listing.title} card` : "Readers can't see one card, because its listing was deleted"
      })
    }
    if (gap === "brokenLink") return unreachable.brokenLinks.map((href) => `The link to ${href} no longer opens`)
    return [POST_GAP_LABELS[gap]]
  })
}
