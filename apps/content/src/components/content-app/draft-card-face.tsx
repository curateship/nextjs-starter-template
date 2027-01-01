import { CardPicture, CardWords } from "@/components/content-app/content-grid"
import { DRAFT_ICONS, draftMeasure, DraftPicture, draftShape, type ContentDraft } from "@/components/content-app/content-layout"

/**
 * What a draft's card shows (`content-grid.tsx`): its picture with its length
 * in the corner, and its name underneath. Its status is the heading it stands
 * under. A video's picture is its main thumbnail, else its first clip's frame
 * (`project-thumbnails.md`); a carousel's is its first slide's first picture,
 * or the first slide itself drawn small when it has words and no picture. A
 * video with nothing on its timeline says "No footage yet", and the kind's
 * icon shows for any other with no picture.
 */
export function DraftCardFace({ draft }: { draft: ContentDraft }) {
  const Icon = DRAFT_ICONS[draft.kind]
  // Nothing on its timeline and no thumbnail made for it: the box says so in place of a picture and a length.
  const bare = draft.kind === "video" && draft.durationMs <= 0 && !draft.thumbnail && !draft.thumbnailUrl
  return (
    <>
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
    </>
  )
}
