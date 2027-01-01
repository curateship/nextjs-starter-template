import { ImageUpIcon, Trash2Icon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { runBin } from "@/components/fitness/move-to-bin"
import { SLOTS } from "@/components/fitness/photos/measurements"
import type { PhotoFiles } from "@/components/fitness/photos/use-photo-files"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import type { RecordAction } from "@/components/shared/record-footer"
import type { PhotoSession } from "@/lib/api/fitness/photos"

/** What can be done to a photo day, from its card's right-click and its footer on the right. A coach only looks. */
export function usePhotoDayActions({ page }: Pick<ProgramViewProps, "page">, files: PhotoFiles) {
  const [act, busy] = useProgramAction()
  return (session: PhotoSession): RecordAction[] =>
    page.program.mine
      ? [
          ...(SLOTS.some((slot) => !session.photos[slot])
            ? [{ tick: "add", label: "Add photos", icon: ImageUpIcon, primary: true, act: () => files.pick(session) }]
            : []),
          {
            tick: "delete",
            label: "Delete",
            icon: Trash2Icon,
            destructive: true,
            busy,
            act: () => void act(() => runBin("bin", "photoDay", [session.id])),
          },
        ]
      : []
}
