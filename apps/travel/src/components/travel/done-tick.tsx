import { CircleCheckIcon, CircleIcon } from "lucide-react"

import { DoneMark } from "@/components/travel/activity-card"
import { Button } from "@/components/ui/button"

/**
 * The round tick that marks an activity done, green once it is (Tyler, 6 Nov
 * 2026: "make the checkbox green color", then "it was eaasier to see, just
 * chanbge the color"): on the List's rows and in Overview's Today's repeats.
 */
export function DoneTick({
  title,
  done,
  saving,
  readOnly,
  onPress,
}: {
  title: string
  done: boolean
  saving: boolean
  readOnly: boolean
  onPress: () => void
}) {
  if (readOnly) return done ? <DoneMark /> : <CircleIcon role="img" aria-label="Not done" className="size-4 shrink-0 text-muted-foreground" />
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={done ? `Mark ${title} not done` : `Mark ${title} done`}
      aria-pressed={done}
      aria-busy={saving}
      className="shrink-0"
      onClick={onPress}
    >
      {done ? <CircleCheckIcon className="size-4 text-green-600" /> : <CircleIcon className="size-4 text-muted-foreground" />}
    </Button>
  )
}
