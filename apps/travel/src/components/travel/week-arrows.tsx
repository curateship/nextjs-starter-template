import { ChevronsLeftIcon, ChevronsRightIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const WAYS = { back: { by: -1, label: "A week back", Icon: ChevronsLeftIcon }, on: { by: 1, label: "A week on", Icon: ChevronsRightIcon } } as const

/** One of the two arrows that move the Board seven days, in the header, and beside the day on a phone (Travel features 9, part 94). */
export function WeekArrow({ way, disabled, onStep }: { way: keyof typeof WAYS; disabled?: boolean; onStep: (by: -1 | 1) => void }) {
  const { by, label, Icon } = WAYS[way]
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <DashboardToolbarButton type="button" variant="ghost" aria-label={label} disabled={disabled} onClick={() => onStep(by)}>
          <Icon className="size-4" />
        </DashboardToolbarButton>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
