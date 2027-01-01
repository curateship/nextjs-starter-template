import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const ICONS = { day: { "-1": ChevronLeftIcon, "1": ChevronRightIcon }, week: { "-1": ChevronsLeftIcon, "1": ChevronsRightIcon } }

/**
 * "Previous day", "Next week": the arrow every list of days steps with (Travel
 * trips 4, parts 13 and 19). A day's is one arrow in a box and a week's two
 * with none. Where there is nothing on its side it goes, and keeps its place,
 * so the one beside it never moves under the mouse.
 */
export function StepArrow({ by, unit, ended = false, onStep }: { by: -1 | 1; unit: "day" | "week"; ended?: boolean; onStep: (by: -1 | 1) => void }) {
  const Icon = ICONS[unit][by]
  const label = `${by < 0 ? "Previous" : "Next"} ${unit}`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={unit === "day" ? "outline" : "ghost"}
          size="icon"
          aria-label={label}
          className={cn("shrink-0", ended && "invisible")}
          onClick={() => onStep(by)}
        >
          <Icon className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
