import * as React from "react"
import { ArrowLeftIcon, PlayIcon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { runBin } from "@/components/fitness/move-to-bin"
import { NameInPlace } from "@/components/fitness/name-in-place"
import { COACH_PROGRAM_BLOCKS, PROGRAM_BLOCKS, ProgramBlocksProvider } from "@/components/fitness/program/program-blocks"
import { ProgramEnded } from "@/components/fitness/program/program-length"
import { ProgramMenu } from "@/components/fitness/program/program-menu"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { StateWords, programState } from "@/components/fitness/state-words"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { LockedPageContext } from "@/components/shared/notes/block-card"
import { PageCover } from "@/components/shared/notes/page-cover"
import { SavingDocument } from "@/components/shared/notes/saving-document"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { changeProgramNote, changeProgramPage, type ProgramNote } from "@/lib/api/fitness/pages"
import { changeProgram } from "@/lib/api/fitness/programs"
import { formatDay } from "@/lib/fitness/dates"
import { reportFitnessError } from "@/lib/fitness/report-error"
import { routineTypeLabel } from "@/lib/fitness/routine-types"
import { PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { pageWithBlockMoved, pageWithoutBlock } from "@/lib/notes/page-body"
import { cn } from "@/lib/utils"

const NAME_MAX = 80

/**
 * The program's left panel (Tyler, 1 Jan 2027, fix F6): a page of "/" blocks
 * under the program's name, as a trip's is in Travel.
 *
 * - **Header:** the collapse icon, the name, written in place, and the ⋮.
 * - **Under it:** the round picture, the routine type and how the program
 *   stands, then a line with its button when it is archived, paused or done.
 * - **The page:** This week and Notes to start with, then whatever is written.
 *   Each person has their own, so a coach never sees what a client wrote.
 *
 * A note opened from the Notes block takes the page's place until Back.
 */
export function ProgramLeft({
  menu,
  ...props
}: ProgramViewProps & {
  menu: { open: boolean; rules: boolean; onOpenChange: (open: boolean) => void }
}) {
  const { page } = props
  const { program, left } = page
  const [act, busy] = useProgramAction()
  // What was typed here last, so a page read while a save was on its way never brings older words back.
  const [typed, setTyped] = React.useState<string | null>(null)
  const body = typed ?? left.page.body
  const { locked, coverUrl, coverImages } = left.page
  const [shown, setShown] = React.useState<{ id: string; fresh: boolean } | null>(null)
  const note = shown ? left.notes.find((each) => each.id === shown.id) : undefined
  const change = (values: Parameters<typeof changeProgramPage>[0]) => changeProgramPage(values)
  const programId = program.id

  const lockedPage = {
    locked,
    // Unlocked, then saved without the block, as on every left page.
    removeBlock: async (nodeName: string) => {
      const next = pageWithoutBlock(body, nodeName)
      await act(async () => {
        await change({ action: "lock", programId, locked: false })
        await change({ action: "save", programId, body: next })
        setTyped(next)
      })
    },
    // Unlocked just long enough to save the new order, then locked again.
    moveBlock: async (nodeName: string, direction: -1 | 1) => {
      const next = pageWithBlockMoved(body, nodeName, direction)
      if (next === body) return
      await act(async () => {
        await change({ action: "lock", programId, locked: false })
        try {
          await change({ action: "save", programId, body: next })
          setTyped(next)
        } finally {
          await change({ action: "lock", programId, locked: true })
        }
      })
    },
  }

  return (
    <div className="@container/left-panel relative flex min-h-0 flex-1 flex-col">
      <PageCover url={coverUrl} />
      <DashboardCardHeader className={cn("relative gap-1 @max-[11rem]/left-panel:gap-0", coverUrl && "border-b-transparent")}>
        <SidePanelCollapseButton side="left" label="Hide the program" />
        <h2 className={cn("flex min-w-0 flex-1 @max-[11rem]/left-panel:text-[0.8125rem]", dashboardCardHeadingClassName)}>
          <NameInPlace
            key={programId}
            value={program.name}
            maxLength={NAME_MAX}
            readOnly={program.archived}
            className="@max-[11rem]/left-panel:px-0.5"
            onSave={(name) => act(() => changeProgram({ action: "rename", programId, name }))}
          />
        </h2>
        <ProgramMenu
          data={page}
          open={menu.open}
          openRules={menu.rules}
          onOpenChange={menu.onOpenChange}
          cover={{
            url: coverUrl,
            images: coverImages,
            busy,
            set: ({ url, images }) => void act(() => change({ action: "cover", programId, coverUrl: url, coverImages: images })),
          }}
          lock={{ locked, busy, set: (next) => void act(() => change({ action: "lock", programId, locked: next })) }}
        />
      </DashboardCardHeader>
      {note ? (
        <OpenNote key={note.id} note={note} fresh={shown!.fresh} onBack={() => setShown(null)} />
      ) : (
        <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
          <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)] gap-3", PANEL_GUTTER, "pt-3 pb-0")}>
            <ProgramLine {...props} />
            <ProgramState {...props} />
            <ProgramEnded data={page} />
          </div>
          <div className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, "pt-3")}>
            <ProgramBlocksProvider value={{ ...props, openNote: (id, options) => setShown({ id, fresh: options?.fresh ?? false }) }}>
              <LockedPageContext.Provider value={lockedPage}>
                <SavingDocument
                  // A lock reads again from the start, so the editor and the lock always agree on what the page holds.
                  key={locked ? "locked" : "open"}
                  value={body}
                  locked={locked}
                  appBlocks={program.mine ? PROGRAM_BLOCKS : COACH_PROGRAM_BLOCKS}
                  placeholder="Write something, or type / for blocks"
                  onSave={async (next) => {
                    setTyped(next)
                    await change({ action: "save", programId, body: next }).catch(reportFitnessError)
                  }}
                />
              </LockedPageContext.Provider>
            </ProgramBlocksProvider>
          </div>
        </ScrollArea>
      )}
    </div>
  )
}

/** The round picture, the routine type and how the program stands, on one line. */
function ProgramLine({ page }: ProgramViewProps) {
  const { program } = page
  // A picture whose address no longer loads is left out rather than drawn broken.
  const [broken, setBroken] = React.useState<string | null>(null)
  const avatar = program.avatarUrl && program.avatarUrl !== broken ? program.avatarUrl : null
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {avatar ? (
        <span className="flex size-10 shrink-0 overflow-hidden rounded-full border-2 border-card bg-muted shadow-sm">
          <img src={avatar} alt="" className="size-full object-cover" onError={() => setBroken(avatar)} />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted-foreground">
        <span className="min-w-0 truncate">{routineTypeLabel(program.routineType)}</span>
        <StateWords state={programState({ ...program, paused: Boolean(page.pause) })} className="shrink-0" />
      </div>
    </div>
  )
}

/**
 * Archived or paused, in a sentence with the button that ends it (Tyler,
 * 1 Jan 2027, pick 88: a message says what to do and lets you do it).
 */
function ProgramState({ page }: ProgramViewProps) {
  const { program, pause } = page
  const [act, busy] = useProgramAction()
  const message = program.archived
    ? "Archived, so nothing in it can change."
    : !pause
      ? null
      : pause.fromDay > page.today
        ? `Pauses from ${formatDay(pause.fromDay)}.`
        : pause.untilDay
          ? `Paused until ${formatDay(pause.untilDay)}.`
          : "Paused until you resume."
  if (!message) return null
  return (
    <div className="grid gap-2 rounded-lg border bg-card p-3 text-sm">
      <p>{message}</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-fit max-w-full"
        disabled={busy}
        onClick={() =>
          void act(() =>
            changeProgram(
              program.archived
                ? { action: "archive", programId: program.id, archived: false }
                : { action: "resume", programId: program.id }
            )
          )
        }
      >
        {program.archived ? null : <PlayIcon />}
        {program.archived ? "Bring back" : "Resume"}
      </Button>
    </div>
  )
}

/** One note, filling the left panel in place of the page. It saves itself; Pin and Delete are at its foot. */
function OpenNote({ note, fresh, onBack }: { note: ProgramNote; fresh: boolean; onBack: () => void }) {
  const [act, busy] = useProgramAction()
  const frame = React.useRef<HTMLDivElement>(null)
  // A note just made starts with the cursor in it.
  React.useEffect(() => {
    if (!fresh) return
    const at = requestAnimationFrame(() => frame.current?.querySelector<HTMLElement>(".tiptap")?.focus())
    return () => cancelAnimationFrame(at)
  }, [fresh])
  return (
    <div ref={frame} className="flex min-h-0 flex-1 flex-col">
      <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
        <div data-side-panel-body="" className={cn(PANEL_GUTTER, "grid grid-cols-[minmax(0,1fr)] gap-1")}>
          <SavingDocument
            value={note.body}
            placeholder="Write something"
            onSave={(text) => act(() => changeProgramNote({ action: "save", noteId: note.id, body: text }))}
          />
          <div>
            <Button type="button" variant="link" size="sm" className="px-0" onClick={onBack}>
              <ArrowLeftIcon />
              Back to the program
            </Button>
          </div>
        </div>
      </ScrollArea>
      <div className={cn("flex shrink-0 gap-2 border-t bg-muted/50", PANEL_FOOTER_PADDING)}>
        <Button
          type="button"
          variant="outline"
          className="min-w-0 flex-auto px-2"
          disabled={busy}
          onClick={() => void act(() => changeProgramNote({ action: "pin", noteId: note.id, pinned: !note.pinned }))}
        >
          {note.pinned ? "Unpin" : "Pin"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-w-0 flex-auto px-2 text-destructive hover:text-destructive"
          disabled={busy}
          onClick={() => void act(() => runBin("bin", "note", [note.id])).then((done) => (done ? onBack() : undefined))}
        >
          Delete
        </Button>
      </div>
    </div>
  )
}
