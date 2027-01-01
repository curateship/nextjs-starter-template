import * as React from "react"
import { CalendarIcon, ImageIcon, ImagesIcon, LockIcon, RulerIcon, StickyNoteIcon, WeightIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { useActionsAt } from "@/components/fitness/actions-menu"
import { OPEN_CARD_CLASS } from "@/components/fitness/board/board-card"
import { CARD_CLASS } from "@/components/fitness/board/part-cards"
import { PanelBody } from "@/components/fitness/dashboard/panel-parts"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { newestFirst, shownPhotoDays } from "@/components/fitness/dashboard/view-rows"
import { HoldRows, holdMark } from "@/components/fitness/hold-rows"
import { LengthBox, WeightBox } from "@/components/fitness/number-box"
import { rowMark, stepRows } from "@/components/fitness/open-rows"
import { CompareView } from "@/components/fitness/photos/compare-view"
import { changeMark, figuresOf, PHOTO_MEASUREMENTS, SLOTS } from "@/components/fitness/photos/measurements"
import { PhotoBoxes } from "@/components/fitness/photos/photo-boxes"
import { usePhotoDayActions } from "@/components/fitness/photos/photo-day-actions"
import { PhotoViewer } from "@/components/fitness/photos/photo-viewer"
import { usePhotoDrop, usePhotoFiles, type PhotoFiles } from "@/components/fitness/photos/use-photo-files"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { useRowPicks } from "@/components/fitness/row-picks"
import { SlideBar } from "@/components/shared/notes/side-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyBoxRow, PropertyDayRow, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { changePhotoSession, type PhotoSession, type PhotoSlot } from "@/lib/api/fitness/photos"
import { dayOfDate, formatDay, formatShortDay, localDate, todayIn } from "@/lib/fitness/dates"
import { groupHistory } from "@/lib/fitness/history-filters"
import { formatLength, girthNumber } from "@/lib/fitness/lengths"
import { formatWeight, fromKg, type WeightUnit } from "@/lib/fitness/weights"
import { NONE } from "@/lib/fitness/words"
import { SHOWS_RECORD } from "@/lib/layout/right-panel-opens"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const photosIn = (session: PhotoSession) => SLOTS.filter((slot) => session.photos[slot]).length

/** The photo looked at large, and the window it is in. */
function useViewer(sessions: readonly PhotoSession[]) {
  const [at, setAt] = React.useState<{ id: string; slot: PhotoSlot } | null>(null)
  return {
    view: (id: string, slot: PhotoSlot) => setAt({ id, slot }),
    viewer: at ? <PhotoViewer sessions={sessions} at={at} onMove={(id) => setAt({ ...at, id })} onClose={() => setAt(null)} /> : null,
  }
}

/**
 * Before and after in the middle panel: the privacy line, then every photo day
 * newest first under its month, as a card like the Board's with its three
 * photo boxes and its figures as tags (Tyler, 18 Oct 2026 and 1 Jan 2027). A
 * day with no photos is one line. Photos dropped on a day fill its empty
 * places, and two days are compared while `?compare=` is set. Clicking a day
 * opens it on the right. Only the owner sees any of it, and a coach they
 * switched photos on for.
 */
export function PhotosMiddle(props: ProgramViewProps) {
  const { page, search, go } = props
  const files = usePhotoFiles()
  const picks = useRowPicks("photo days")
  const actionsOf = usePhotoDayActions(props, files)
  const sessions = page.viewData.view === "photos" ? page.viewData.photos.sessions : []
  const { view, viewer } = useViewer(sessions)
  const { openAt, menu } = useActionsAt((id) => {
    const session = sessions.find((entry) => entry.id === id)
    return session ? actionsOf(session) : []
  })
  if (page.viewData.view !== "photos") return null
  const { unit } = page.viewData.photos.preferences
  const canEdit = page.program.mine
  const shown = shownPhotoDays(props)

  return (
    <PanelBody>
      <p className="flex items-center gap-2 px-1 text-[13px] text-muted-foreground">
        <LockIcon className="size-3.5 shrink-0" aria-hidden />
        {canEdit
          ? "Only you can see these photos. A coach sees them only if you switch that on for them."
          : "Your client switched photos on for you. Nobody else can see them."}
      </p>
      {search.compare ? (
        <CompareView sessions={sessions} ids={search.compare.split(",")} unit={unit} />
      ) : sessions.length === 0 ? (
        <p className="px-1 text-sm text-muted-foreground">
          {canEdit ? "No photo days yet. Front, side and back every few weeks show what the mirror doesn't." : "No photo days yet."}
        </p>
      ) : shown.length === 0 ? (
        <div className="p-3 text-center text-sm text-muted-foreground">
          <NoMatches words={search.find ?? ""} noun="photo days" onClear={() => go({ find: undefined }, { replace: true })} />
        </div>
      ) : (
        <HoldRows rightClick onHold={openAt}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4" onKeyDown={stepRows}>
            {groupHistory(shown, page.today, "month").map((month) => (
              <section key={month.name} className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label={month.name}>
                <h3 className="px-1 text-xs font-medium text-muted-foreground">
                  {month.name} · {month.rows.length}
                </h3>
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {month.rows.map((session) => (
                    <PhotoDayCard
                      key={session.id}
                      session={session}
                      unit={unit}
                      canEdit={canEdit}
                      files={files}
                      open={session.id === search.open}
                      ticked={picks.on ? picks.ids.has(session.id) : undefined}
                      onTick={() => picks.toggle(session.id)}
                      onOpen={() => go({ open: session.id })}
                      onView={(slot) => view(session.id, slot)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </HoldRows>
      )}
      {files.input}
      {menu}
      {viewer}
    </PanelBody>
  )
}

function PhotoDayCard({
  session,
  unit,
  canEdit,
  files,
  open,
  ticked,
  onTick,
  onOpen,
  onView,
}: {
  session: PhotoSession
  unit: WeightUnit
  canEdit: boolean
  files: PhotoFiles
  open: boolean
  /** Undefined while Select is off. */
  ticked: boolean | undefined
  onTick: () => void
  onOpen: () => void
  onView: (slot: PhotoSlot) => void
}) {
  const { over, drop } = usePhotoDrop(canEdit ? (dropped) => void files.put(session, dropped) : null)
  const figures = figuresOf(session, unit)
  const count = photosIn(session)
  const name = formatDay(session.day)
  const sending = SLOTS.some((slot) => files.isBusy(session, slot))
  const tags = figures.map((figure) => (
    <li key={figure.label} className="text-xs text-muted-foreground">
      {figure.label} <span className="font-medium text-foreground">{figure.value}</span>
    </li>
  ))
  return (
    <li
      {...holdMark(session.id)}
      {...SHOWS_RECORD}
      aria-current={open ? "true" : undefined}
      className={cn(CARD_CLASS, "cursor-pointer gap-2.5", open && OPEN_CARD_CLASS, ticked && "bg-accent", over && "border-foreground")}
      onClick={onOpen}
      {...drop}
    >
      <div className="flex min-h-7 min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex min-w-0 items-center">
          {ticked === undefined ? null : (
            <Checkbox
              checked={ticked}
              aria-label={`Select ${name}`}
              className="mr-2.5"
              onClick={(event) => event.stopPropagation()}
              onCheckedChange={onTick}
            />
          )}
          <SlideBar on={open} />
          <h4 className="truncate font-medium">
            <button
              type="button"
              {...rowMark}
              {...SHOWS_RECORD}
              className="cursor-pointer rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={(event) => {
                event.stopPropagation()
                onOpen()
              }}
            >
              {name}
            </button>
          </h4>
        </span>
        {count === 0 && figures.length ? (
          <ul className="flex min-w-0 flex-wrap gap-x-3" aria-label="Measurements">
            {tags}
          </ul>
        ) : null}
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {count ? (
            `${count} of 3 photos`
          ) : canEdit ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={sending}
              onClick={(event) => {
                event.stopPropagation()
                files.pick(session)
              }}
            >
              Add photos
            </Button>
          ) : (
            "No photos"
          )}
        </span>
      </div>
      {count ? <PhotoBoxes session={session} canEdit={canEdit} files={files} size="large" onView={onView} /> : null}
      {count && figures.length ? (
        <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Measurements">
          {tags}
        </ul>
      ) : null}
    </li>
  )
}

/**
 * The open photo day on the right, in the one shape every open record has: its
 * date, figures and note as lines to click, each figure with what changed since
 * the photo day before it, then its three photos.
 */
export function PhotosRight(props: ProgramViewProps) {
  const { page, search } = props
  const files = usePhotoFiles()
  const actionsOf = usePhotoDayActions(props, files)
  const [act, busy] = useProgramAction()
  const id = React.useId()
  const sessions = page.viewData.view === "photos" ? page.viewData.photos.sessions : []
  const { view, viewer } = useViewer(sessions)
  if (page.viewData.view !== "photos") return null
  const { unit, timeZone } = page.viewData.photos.preferences
  const canEdit = page.program.mine
  const sorted = newestFirst(sessions)
  const index = sorted.findIndex((entry) => entry.id === search.open)
  const session = sorted[index]
  if (!session) {
    return <EmptyRecord title="Photo day" icon={<ImageIcon />} line="A photo day opens here." hideLabel="Hide the photo day" />
  }
  const previous = sorted[index + 1]
  const actions = actionsOf(session)
  const save = (input: Partial<Omit<PhotoSession, "id" | "photos">>) =>
    void act(() => changePhotoSession({ action: "update", sessionId: session.id, input }))

  const figures = [
    {
      key: "bodyweightKg" as const,
      label: "Bodyweight",
      icon: <WeightIcon />,
      value: session.bodyweightKg === null ? null : formatWeight(session.bodyweightKg, unit),
      change:
        previous && previous.bodyweightKg !== null && session.bodyweightKg !== null
          ? changeMark(fromKg(session.bodyweightKg - previous.bodyweightKg, unit))
          : null,
    },
    ...PHOTO_MEASUREMENTS.map(({ key, label }) => {
      const before = previous?.[key] ?? null
      const after = session[key]
      return {
        key,
        label,
        icon: <RulerIcon />,
        value: after === null ? null : formatLength(after, unit),
        change: before !== null && after !== null ? changeMark(girthNumber(after, unit) - girthNumber(before, unit)) : null,
      }
    }),
  ]
  const day = { icon: <CalendarIcon />, label: "Date", value: formatDay(session.day) }

  return (
    <>
      <RecordFrame
        avatar={<ImageIcon className="size-5 text-muted-foreground" />}
        title={formatDay(session.day)}
        line={`${photosIn(session)} of 3 photos`}
        hideLabel="Hide the photo day"
        body={
          <>
            <RecordDetails storageId="fitness-right-photo-numbers">
              <PropertyRows>
                {canEdit ? (
                  <PropertyDayRow
                    {...day}
                    busy={busy}
                    day={localDate(session.day)}
                    onPick={(picked) => {
                      if (!picked) return
                      const next = dayOfDate(picked)
                      if (next > todayIn(timeZone)) return showErrorToast("A photo day can't be in the future.")
                      save({ day: next })
                    }}
                  />
                ) : (
                  <PropertyFact {...day} />
                )}
                {figures.map(({ key, label, icon, value, change }) => {
                  const look = {
                    icon,
                    label,
                    value: change ? (
                      <span>
                        {value} <span className="text-muted-foreground">{change}</span>
                      </span>
                    ) : (
                      (value ?? NONE)
                    ),
                    tone: value ? ("plain" as const) : ("empty" as const),
                  }
                  if (!canEdit) return <PropertyFact key={key} {...look} />
                  const box = { id: `${id}-${key}`, label, labelled: true }
                  return (
                    <PropertyBoxRow key={key} {...look}>
                      <div className="grid gap-2">
                        <Label htmlFor={box.id}>{label}</Label>
                        {key === "bodyweightKg" ? (
                          <WeightBox {...box} body valueKg={session.bodyweightKg} unit={unit} onCommit={(next) => save({ bodyweightKg: next })} />
                        ) : (
                          <LengthBox {...box} unit={unit} valueCm={session[key]} onCommit={(next) => save({ [key]: next })} />
                        )}
                      </div>
                    </PropertyBoxRow>
                  )
                })}
                {canEdit ? (
                  <PropertyTextRow
                    icon={<StickyNoteIcon />}
                    label="Note"
                    value={session.note}
                    multiline
                    maxLength={1000}
                    placeholder="Morning, before breakfast"
                    onCommit={(note) => save({ note })}
                  />
                ) : (
                  <PropertyFact icon={<StickyNoteIcon />} label="Note" value={session.note || NONE} tone={session.note ? "plain" : "empty"} />
                )}
              </PropertyRows>
              {previous && figures.some((figure) => figure.change) ? (
                <p className="pt-2 text-xs text-muted-foreground">+ and − are since {formatShortDay(previous.day)}.</p>
              ) : null}
            </RecordDetails>
            <PanelCard icon={<ImagesIcon />} storageId="fitness-right-photos" title="Photos" meta={`${photosIn(session)} of 3`}>
              <PhotoBoxes session={session} canEdit={canEdit} files={files} size="small" onView={(slot) => view(session.id, slot)} />
            </PanelCard>
          </>
        }
        footer={actions.length ? <RecordFooter kind="fitness-photo-day" defaults={["add"]} label={`More for ${formatDay(session.day)}`} actions={actions} /> : undefined}
      />
      {files.input}
      {viewer}
    </>
  )
}
