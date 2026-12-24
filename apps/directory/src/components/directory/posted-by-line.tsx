import { UserRoundIcon } from "lucide-react"

import { PropertyFact } from "@/components/directory/property-rows"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * Who sent a job, a property or a change: their name, and their email to
 * write back to (Part 1 of polish/16 for jobs, Part 3 of polish/18 for
 * properties).
 */
export function PostedByLine({ postedBy }: { postedBy: { name: string; email: string } | null }) {
  if (!postedBy) return null
  return (
    <PropertyFact
      icon={<UserRoundIcon />}
      label="Posted by"
      value={
        <span className="grid min-w-0">
          {postedBy.name ? <span>{postedBy.name}</span> : null}
          <a
            href={`mailto:${postedBy.email}`}
            className={cn(
              "w-fit rounded-sm underline underline-offset-2 hover:text-foreground",
              postedBy.name && "text-muted-foreground",
              focusRing
            )}
          >
            {postedBy.email}
          </a>
        </span>
      }
    />
  )
}
