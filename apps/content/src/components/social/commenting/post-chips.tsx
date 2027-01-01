import { BookOpenTextIcon, BriefcaseIcon, type LucideIcon, LockIcon, RadarIcon, RssIcon, TagIcon } from "lucide-react"

import type { PostChip } from "@/components/social/commenting/commenting-types"
import { cn } from "@/lib/utils"

const LOOKS: Record<PostChip["kind"], { icon: LucideIcon; className: string }> = {
  mark: { icon: TagIcon, className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  buyer: { icon: BriefcaseIcon, className: "bg-sky-500/10 text-sky-700 dark:text-sky-400" },
  watched: { icon: RadarIcon, className: "bg-muted text-muted-foreground" },
  feed: { icon: RssIcon, className: "bg-muted text-muted-foreground" },
  locked: { icon: LockIcon, className: "bg-muted text-muted-foreground" },
  read: { icon: BookOpenTextIcon, className: "bg-muted text-muted-foreground" },
}

/** The small marks after a post's words: Names you, Names a rival, Watched, Sells to, Members only. */
export function PostChips({ chips }: { chips: PostChip[] }) {
  return chips.map((chip) => {
    const look = LOOKS[chip.kind]
    return (
      <span key={chip.words} className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs", look.className)}>
        <look.icon className="size-3" aria-hidden="true" />
        {chip.words}
      </span>
    )
  })
}
