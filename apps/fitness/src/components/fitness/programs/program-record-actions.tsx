import { useNavigate } from "@tanstack/react-router"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowUpRightIcon,
  CircleCheckIcon,
  ImageIcon,
  PauseIcon,
  PlayIcon,
  ShareIcon,
  Trash2Icon,
  Undo2Icon,
  UserPlusIcon,
} from "lucide-react"

import { runBin, sayKept } from "@/components/fitness/move-to-bin"
import { CopyToClientView } from "@/components/fitness/program/copy-to-client"
import { PauseView, PictureView, ShareView } from "@/components/fitness/program/program-views"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { ActionQuestion } from "@/components/shared/action-question"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import type { BinRow } from "@/lib/api/fitness/bin"
import { changeProgram, type ProgramSummary } from "@/lib/api/fitness/programs"
import type { Day } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"

/**
 * Everything that can be done to a program from the Programs list: its footer
 * on the right, its right-click and the ticked rows take the same ones. They
 * are the program's own ⋮ (Tyler, 1 Jan 2027, pick 1), drawn with the same
 * views, and took the place of the cog's window.
 */
export function useProgramRecordActions({ today, mine, isCoach }: { today: Day; mine: boolean; isCoach: boolean }) {
  const navigate = useNavigate()
  const [act, busy] = useProgramAction()
  const open = (programId: string) => void navigate({ to: "/programs/$programId", params: { programId } })

  const archive = (ids: string[], archived: boolean) =>
    act(async () => {
      const done: string[] = []
      const kept: string[] = []
      for (const programId of ids) {
        await changeProgram({ action: "archive", programId, archived }).then(
          () => done.push(programId),
          (error: unknown) => {
            // One on its own says why it was refused.
            if (ids.length === 1) throw error
            kept.push(programId)
          }
        )
      }
      sayKept({ done, kept }, "program", "programs", archived ? "archived" : "brought back")
    })
  const bin = (ids: string[]) => act(() => runBin("bin", "program", ids))
  const putBack = (ids: string[]) => act(() => runBin("putBack", "program", ids))

  /** What the ticked programs can do. */
  const bulk = (programs: readonly ProgramSummary[]): RecordAction[] => {
    const ids = programs.map((program) => program.id)
    const archived = programs.length > 0 && programs.every((program) => program.archived)
    return [
      {
        tick: "archive",
        label: archived ? "Bring back" : "Archive",
        icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
        busy,
        act: () => void archive(ids, !archived),
      },
      { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, busy, act: () => void bin(ids) },
    ]
  }

  const actionsOf = (program: ProgramSummary): RecordAction[] => {
    const { id: programId, archived } = program
    const actions: RecordAction[] = [
      { tick: "open", label: "Open program", short: "Open", icon: ArrowUpRightIcon, primary: true, act: () => open(programId) },
    ]
    if (!archived && !program.isActive && !program.sample) {
      actions.push({
        tick: "activate",
        label: "Make it active",
        short: "Activate",
        icon: CircleCheckIcon,
        busy,
        act: () => void act(() => changeProgram({ action: "activate", programId })),
      })
    }
    if (!archived) {
      actions.push(
        program.paused
          ? { tick: "pause", label: "Resume program", short: "Resume", icon: PlayIcon, busy, act: () => void act(() => changeProgram({ action: "resume", programId })) }
          : { tick: "pause", label: "Pause program", short: "Pause", icon: PauseIcon, view: (dropdown) => <PauseView {...dropdown} programId={programId} today={today} /> },
        { tick: "picture", label: "Picture", icon: ImageIcon, view: (dropdown) => <PictureView {...dropdown} program={program} /> }
      )
    }
    if (mine && !archived) {
      actions.push({
        tick: "share",
        label: "Share",
        icon: ShareIcon,
        view: (dropdown) => <ShareView {...dropdown} programId={programId} shareCode={program.shareCode} />,
      })
    }
    if (mine && isCoach) {
      actions.push({
        tick: "copy-to-client",
        label: "Copy to clients",
        short: "Copy",
        icon: UserPlusIcon,
        view: (dropdown) => <CopyToClientView {...dropdown} programId={programId} programName={program.name} />,
      })
    }
    return [...actions, ...bulk([program])]
  }

  /** The same for programs in the Bin. */
  const binned = (rows: readonly BinRow[]): RecordAction[] => {
    const ids = rows.map((row) => row.id)
    const many = ids.length > 1
    return [
      { tick: "restore", label: "Put back", icon: Undo2Icon, primary: true, busy, act: () => void putBack(ids) },
      // Only the person it belongs to: their notes on it go too, and a coach never sees those.
      ...(mine
        ? [
            {
              tick: "purge",
              label: "Delete for good",
              short: "Delete",
              icon: Trash2Icon,
              destructive: true,
              view: (dropdown: ActionView) => (
                <ActionQuestion
                  {...dropdown}
                  title={many ? `Delete ${ids.length} programs for good?` : `Delete ${rows[0]?.name ?? "it"} for good?`}
                  description={`${many ? "Their weeks and calendars go" : "Its week and calendar go"} at once and can't be put back. Workouts already logged stay in History and keep counting toward records.`}
                  confirmLabel="Delete for good"
                  destructive
                  describeError={getFitnessErrorMessage}
                  work={async () => {
                    await runBin("forGood", "program", ids)
                    // Read again whatever happened, so the list is what the server now holds.
                    await act(async () => undefined)
                  }}
                />
              ),
            },
          ]
        : []),
    ]
  }

  return { open, act, busy, bulk, actionsOf, binned }
}
