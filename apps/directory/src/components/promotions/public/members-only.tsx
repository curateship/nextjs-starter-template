import { Link } from "@tanstack/react-router"
import { LockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Members-only deals (directory task 50, Part 3). "Members" here always
 * means the site's paying members, never the Pages screen's "kept for
 * members", which means signed in; the words on screen say "paying" where
 * the two could be mixed up.
 */

/** The tag on a members-only deal's card and page, in the card tags' shape. */
export function MembersOnlyTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-background px-2.5 py-1 text-xs font-medium text-foreground",
        className
      )}
    >
      <LockIcon aria-hidden="true" className="size-3 shrink-0" />
      Members only
    </span>
  )
}

/**
 * Where Show code, or a claim's form, would be for anyone who is not a paying
 * member of the site, signed out included. It opens the plans.
 */
export function JoinToUnlock() {
  return (
    <div className="grid justify-items-start gap-2">
      <p className="text-sm text-muted-foreground">
        This deal is for paying members of the site.
      </p>
      <Button asChild>
        <Link to="/pricing">
          <LockIcon aria-hidden="true" />
          Join to unlock
        </Link>
      </Button>
    </div>
  )
}
