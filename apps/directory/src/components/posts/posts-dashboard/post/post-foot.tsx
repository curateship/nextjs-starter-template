import type * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

export type PostFootActions = {
  busy: boolean
  publish: () => void
  unpublish: () => void
  update: (smallFix: boolean) => void
  throwAway: () => void
  stillRight: () => void
}

/**
 * The foot of an open post, in the panel and the big window (task posts/01,
 * Part 4): what puts it up or takes it down. `children` stand on its left.
 * Whether it is saved or waiting is said on top, in `PostStateLine`.
 */
export function PostFoot({ form, actions, children }: { form: PostForm; actions: PostFootActions; children: React.ReactNode }) {
  const { published, waiting, timeToCheck } = form
  return (
    <>
      <div className="mr-auto flex min-w-0 items-center gap-2">{children}</div>
      {!published ? (
        <Button type="button" className="ml-auto" disabled={actions.busy} onClick={actions.publish}>
          Publish
        </Button>
      ) : (
        // One group, so a narrow foot moves them to the next line together.
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          {timeToCheck ? (
            <Button type="button" variant="outline" disabled={actions.busy} onClick={actions.stillRight}>
              Still right
            </Button>
          ) : null}
          <Button type="button" variant="outline" disabled={actions.busy} onClick={actions.unpublish}>
            Unpublish
          </Button>
          {waiting ? (
            <span className="flex">
              <Button type="button" className="rounded-r-none border-r-0" disabled={actions.busy} onClick={() => actions.update(false)}>
                Update
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    className="w-7 rounded-l-none border-l-0"
                    disabled={actions.busy}
                    aria-label="More ways to update"
                  >
                    <ChevronDownIcon className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuItem className="grid gap-0.5" onSelect={() => actions.update(true)}>
                    <span>Small fix</span>
                    <span className="text-xs text-muted-foreground">Puts it up and leaves the Updated date alone</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={actions.throwAway}>
                    Throw away changes
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </span>
          ) : null}
        </div>
      )}
    </>
  )
}
