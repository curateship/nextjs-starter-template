import { Link } from "@tanstack/react-router"
import { ArrowLeftIcon } from "lucide-react"

import { quickPillHoverClass, quickPillSurfaceClass } from "@/components/pomodoro/quick-controls-header"
import { cn } from "@/lib/utils"

/** The glass circle before a title that goes back to Sounds or Backgrounds, as the header's menu button looks. */
export function BackToMediaLink({ kind }: { kind: "sound" | "background" }) {
  return (
    <Link
      to={kind === "sound" ? "/sounds" : "/backgrounds"}
      aria-label={kind === "sound" ? "Back to Sounds" : "Back to Backgrounds"}
      className={cn(
        "grid size-9 shrink-0 place-items-center text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        quickPillSurfaceClass,
        quickPillHoverClass
      )}
    >
      <ArrowLeftIcon className="size-[18px]" aria-hidden="true" />
    </Link>
  )
}
