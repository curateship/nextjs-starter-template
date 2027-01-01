import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CircleCheckIcon,
  ImageIcon,
  PauseIcon,
  PlayIcon,
  ShareIcon,
  Trash2Icon,
  UserPlusIcon,
} from "lucide-react"

import { runBin } from "@/components/fitness/move-to-bin"
import { CopyToClientView } from "@/components/fitness/program/copy-to-client"
import { ProgramBin } from "@/components/fitness/program/program-bin"
import type { ProgramPageData } from "@/components/fitness/program/program-data"
import { ProgramLengthBand } from "@/components/fitness/program/program-length"
import { StartingData } from "@/components/fitness/program/starting-data"
import { StepUpRules } from "@/components/fitness/program/step-up-rules"
import { StrengthSettings } from "@/components/fitness/program/strength-rules"
import { PauseView, PictureView, ShareView } from "@/components/fitness/program/program-views"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { MenuRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { CoverViewRow, LockRow, type PageCover } from "@/components/shared/notes/page-rows"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { changeProgram } from "@/lib/api/fitness/programs"
import { formatDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * The program's ⋮, at the top of its left panel: the shell's flat tabbed menu
 * (Tyler, 1 Jan 2027, fix F5). It took the place of the settings window and the
 * three dots beside it. Every change saves itself.
 *
 * - **Rows:** Cover photo, Picture, Active program, Pause, Share, Copy to
 *   clients, and the program's own Bin. One with more than a click in it opens inside the same box.
 * - **Headings that fold:** Starting data, then Weight rules and Training
 *   blocks, or Step-up rules on a Calisthenics program, then Program length.
 * - **The foot:** Lock blocks, Archive, and Delete program last, which moves it
 *   to the Bin of the Programs dashboard without asking.
 *
 * An archived program can only be brought back or deleted. Share is the owner's
 * alone, and Copy to a client is a coach's on their own program.
 */
export function ProgramMenu({
  data,
  cover,
  lock,
  open,
  openRules,
  onOpenChange,
}: {
  data: ProgramPageData
  cover: PageCover
  lock: { locked: boolean; busy: boolean; set: (locked: boolean) => void }
  open: boolean
  /** Opens the program's rules, for a message that sends someone there. */
  openRules: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { program, pause } = data
  const navigate = useNavigate()
  const [act, busy] = useProgramAction()
  const own = program.mine && !program.archived
  const [binOpen, setBinOpen] = React.useState(false)
  // Not `act`: that reads this program again, which by then is in the Bin.
  const [bin, binning] = useAsyncAction(getFitnessErrorMessage)
  const binProgram = () =>
    bin(async () => {
      const { done } = await runBin("bin", "program", [program.id])
      if (!done.length) return
      onOpenChange(false)
      await navigate({ to: "/programs", search: { section: "programs", person: program.mine ? undefined : program.userId } })
    })

  return (
    <>
      <TabbedMenu
        label="Program settings"
        flat
        width="20.4rem"
        open={open}
        onOpenChange={onOpenChange}
        tabs={[
          {
            value: "settings",
            label: "Settings",
            footer: (
              <div className="grid [&_button]:gap-2 [&_button]:px-[5px]">
                <LockRow locked={lock.locked} busy={lock.busy} onLock={lock.set} />
                <MenuFooterButton
                  icon={program.archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
                  disabled={busy}
                  onClick={() => void act(() => changeProgram({ action: "archive", programId: program.id, archived: !program.archived }))}
                >
                  {program.archived ? "Bring back" : "Archive"}
                </MenuFooterButton>
                <div className="[&_button]:text-destructive">
                  <MenuFooterButton icon={<Trash2Icon />} disabled={binning} onClick={() => void binProgram()}>
                    Delete program
                  </MenuFooterButton>
                </div>
              </div>
            ),
            content: (
              // Never so tall that the foot under it leaves a short screen: 11rem is the tab and the foot.
              <ScrollArea viewportClassName="max-h-[min(75vh,44rem,calc(var(--radix-popover-content-available-height)-11rem))]">
                <div className="grid p-1.5">
                  <CoverViewRow cover={{ ...cover, busy: cover.busy || program.archived }} />
                  <PictureRow data={data} />
                  <MenuRow
                    icon={<CircleCheckIcon />}
                    label="Active program"
                    value={program.isActive ? "Yes" : "Make it active"}
                    disabled={busy || program.isActive || program.archived}
                    onClick={() => void act(() => changeProgram({ action: "activate", programId: program.id }))}
                  />
                  {pause ? (
                    <MenuRow
                      icon={<PlayIcon />}
                      label="Resume program"
                      value={pause.fromDay > data.today ? `Pauses ${formatDay(pause.fromDay)}` : "Paused"}
                      disabled={busy || program.archived}
                      onClick={() => void act(() => changeProgram({ action: "resume", programId: program.id }))}
                    />
                  ) : program.archived ? null : (
                    <MenuViewRow
                      id="program-pause"
                      icon={<PauseIcon />}
                      label="Pause program"
                      view={(leave) => <PauseView programId={program.id} today={data.today} onLeave={leave} />}
                    />
                  )}
                  {own ? (
                    <MenuViewRow
                      id="program-share"
                      icon={<ShareIcon />}
                      label="Share"
                      value={data.strength.shareSlug ? "On" : "Off"}
                      view={(leave) => <ShareView programId={program.id} shareCode={data.strength.shareSlug} onLeave={leave} />}
                    />
                  ) : null}
                  {program.mine && data.viewerIsCoach ? (
                    <MenuViewRow
                      id="program-copy-to-client"
                      icon={<UserPlusIcon />}
                      label="Copy to clients"
                      view={(leave) => <CopyToClientView back programId={program.id} programName={program.name} onLeave={leave} onClose={leave} />}
                    />
                  ) : null}
                  <MenuRow
                    icon={<Trash2Icon />}
                    label="Bin"
                    onClick={() => {
                      onOpenChange(false)
                      setBinOpen(true)
                    }}
                  />
                </div>
                <StartingData key={`start-${program.id}`} data={data} />
                {program.routineType === "calisthenics" ? (
                  <StepUpRules key={`steps-${program.id}`} data={data} openWhen={openRules} />
                ) : (
                  <StrengthSettings key={`rules-${program.id}`} data={data} openWhen={openRules} />
                )}
                <ProgramLengthBand key={`length-${program.id}`} data={data} />
              </ScrollArea>
            ),
          },
        ]}
      />
      {binOpen ? (
        <ProgramBin
          programId={program.id}
          timeZone={data.preferences.timeZone ?? undefined}
          readOnly={!program.mine}
          onClose={() => setBinOpen(false)}
        />
      ) : null}
    </>
  )
}

/** The round picture beside the program's name, from the person's own uploads. */
function PictureRow({ data }: { data: ProgramPageData }) {
  const { program } = data
  return (
    <MenuViewRow
      id="program-picture"
      icon={<ImageIcon />}
      label="Picture"
      value={program.avatarUrl ? "Picture" : "None"}
      empty={!program.avatarUrl}
      view={(leave) => (
        <PictureView program={program} onLeave={leave} />
      )}
    />
  )
}
