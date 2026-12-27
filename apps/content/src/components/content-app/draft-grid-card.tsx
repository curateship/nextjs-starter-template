import { CardPicture, CardWords, GRID_CARD_BUTTON, gridCardClass } from "@/components/content-app/content-grid"
import { DRAFT_ICONS, draftMeasure, DraftPicture, draftShape, type ContentDraft } from "@/components/content-app/content-layout"
import { useCardDoubleClick } from "@/components/content-app/enter-on-double-click"
import { useShutRightPanel } from "@/components/shared/three-panels"
import { Checkbox } from "@/components/ui/checkbox"

/**
 * A draft's card in a grid (`content-grid.tsx`): its picture with its length in
 * the corner, and its name underneath. Its status is the heading it sits
 * under. A video's picture is its main thumbnail, else its first clip's frame
 * (`project-thumbnails.md`); a carousel's is its first slide's first picture,
 * or the first slide itself drawn small when it has words and no picture. A
 * video with nothing on its timeline says "No footage yet", and the kind's
 * icon shows for any other with no picture. With Select on, a press ticks it.
 * A right-click opens its own menu when it has one.
 *
 * A click on the card already picked opens its editor, as a List row does
 * (Tyler, 8 Dec 2026: "clicking on a item thats alreacy selected should open
 * the link"; `enter-on-double-click.tsx`), unless the right panel is shut,
 * when it shows the card there. The second click of a double click is left to
 * the double click, which `EnterCardsOnDoubleClick` takes. A double click on
 * the picked card, whose first click has already gone in, does not go in again.
 */
export function DraftCard({
  draft,
  open = false,
  onOpen,
  onEnter,
  tick,
  onRightClick,
}: {
  draft: ContentDraft
  /** Shown on the right, picked with one click. */
  open?: boolean
  /** One click: show it on the right. */
  onOpen: () => void
  /** A double click: its editor (Tyler, 28 Nov 2026: "double click goes to the editor"). */
  onEnter?: () => void
  tick?: { ticked: boolean; onToggle: () => void } | null
  onRightClick?: (x: number, y: number) => void
}) {
  const Icon = DRAFT_ICONS[draft.kind]
  // Nothing on its timeline and no thumbnail made for it: the box says so in place of a picture and a length.
  const bare = draft.kind === "video" && draft.durationMs <= 0 && !draft.thumbnail && !draft.thumbnailUrl
  const rightShut = useShutRightPanel() !== null
  const doubleClickEnters = useCardDoubleClick()
  return (
    <div
      className={gridCardClass({ open, ticked: Boolean(tick?.ticked) })}
      onContextMenu={(event) => {
        if (!onRightClick) return
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      <button
        type="button"
        className={GRID_CARD_BUTTON}
        aria-pressed={open}
        aria-current={open && !tick ? "true" : undefined}
        onClick={(event) => {
          if (tick) return tick.onToggle()
          // The second click of a double click: the double click decides.
          if (event.detail > 1) return
          if (open && onEnter && !rightShut) return onEnter()
          if (onEnter) doubleClickEnters(onEnter)
          onOpen()
        }}
      >
        <CardPicture
          shape={bare ? null : draftShape(draft)}
          corner={
            bare ? null : (
              <>
                {/* A video's length says what it is; slides and a thumbnail say it with their icon. */}
                {draft.kind === "video" ? null : <Icon className="size-3" />}
                {draftMeasure(draft)}
              </>
            )
          }
        >
          {bare ? <span className="text-sm font-medium text-muted-foreground">No footage yet</span> : <DraftPicture draft={draft} iconClassName="size-6" />}
        </CardPicture>
        <CardWords name={draft.name} />
      </button>
      {tick ? (
        <Checkbox className="absolute top-3.5 left-3.5 bg-background" checked={tick.ticked} onCheckedChange={tick.onToggle} aria-label={`Select ${draft.name}`} />
      ) : null}
    </div>
  )
}
