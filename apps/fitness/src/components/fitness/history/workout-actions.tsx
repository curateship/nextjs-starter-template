import { CopyIcon, ExternalLinkIcon, Trash2Icon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { runBin } from "@/components/fitness/move-to-bin"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import type { RecordAction } from "@/components/shared/record-footer"
import { beginWorkout } from "@/lib/api/fitness/workouts"

/** What can be done to a logged workout: its card's right-click and its footer on the right have the same. A coach only opens it. */
export function useWorkoutActions({ page, go }: Pick<ProgramViewProps, "page" | "go">) {
  const [act, busy] = useProgramAction()
  const open = (workout: string) => go({ workout, open: undefined })
  return ({ id }: { id: string }): RecordAction[] => [
    { tick: "open", label: "Open workout", short: "Open", icon: ExternalLinkIcon, primary: true, act: () => open(id) },
    ...(page.program.mine
      ? [
          {
            tick: "again",
            label: "Do this again",
            short: "Again",
            icon: CopyIcon,
            busy,
            act: () =>
              void act(async () => {
                open((await beginWorkout({ from: "repeat", workoutId: id })).id)
              }),
          },
          {
            tick: "delete",
            label: "Delete",
            icon: Trash2Icon,
            destructive: true,
            busy,
            act: () => void act(() => runBin("bin", "workout", [id])),
          },
        ]
      : []),
  ]
}
