import * as React from "react"

import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import { PhotoFocusPicker } from "@/components/directory/photo-focus-picker"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { CharacterCount } from "@/components/shared/character-count"
import { ImageUpload } from "@/components/shared/image-upload"
import { PickGroup, PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { FromPlaces } from "@/lib/api/posts/posts"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { readVideoLink, VIDEO_SITE_LABEL, videoLinkProblem } from "@/lib/notes/video-links"
import { POST_CREDIT_MAX, POST_CREDIT_URL_MAX } from "@/lib/posts/post-blocks"
import { POST_COVER_SHAPE_LABELS, POST_COVER_SHAPES, readCoverShape } from "@/lib/posts/post-content"
import { cn } from "@/lib/utils"

const MIDDLE = { coverFocusX: 50, coverFocusY: 50 }

/** The Cover group of a post's ⋮ (task posts/01, Parts 13 and 19 to 22). */
export function PostCoverRows({ form, places }: { form: PostForm; places: FromPlaces | null }) {
  const { draft, set } = form
  const video = readVideoLink(draft.coverVideo)
  const centred = draft.coverFocusX === 50 && draft.coverFocusY === 50
  // A new photo puts the focus back in the middle, and an old photo's credit never stays on it.
  const pick = (url: string, credit = "") => set({ coverImage: url, coverCredit: credit, coverCreditUrl: "", ...MIDDLE })

  return (
    <PickGroup title="Cover">
      <PickRow
        label="Photo"
        value={draft.coverImage ? <img src={draft.coverImage} alt="" className="size-6 rounded-md object-cover" /> : "None"}
        empty={!draft.coverImage}
      >
        <div className="grid gap-4">
          <div className="grid gap-2">
            <FieldLabel hint="Shown at the top of the post, on its cards and when it is shared.">Cover photo</FieldLabel>
            <ImageUpload label="Cover photo" showLabel={false} value={draft.coverImage} onChange={(url) => pick(url)} />
          </div>
          {places?.photos.length ? (
            <div className="grid gap-2">
              <p className="text-sm font-medium">From the places in this post</p>
              <ScrollArea viewportClassName="max-h-48">
                <ul className="grid grid-cols-4 gap-2 p-0.5">
                  {places.photos.map((photo) => (
                    <li key={photo.url}>
                      <button
                        type="button"
                        aria-label={`A photo of ${photo.place}`}
                        aria-pressed={photo.url === draft.coverImage}
                        className={cn(
                          "block w-full cursor-pointer overflow-hidden rounded-md",
                          focusRing,
                          photo.url === draft.coverImage && "ring-2 ring-foreground"
                        )}
                        onClick={() => pick(photo.url, photo.place)}
                      >
                        <img
                          src={photo.url}
                          srcSet={mediaImageSrcSet(photo.url)}
                          sizes="72px"
                          alt=""
                          loading="lazy"
                          className="aspect-square w-full object-cover"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
              <p className="text-xs text-muted-foreground">The credit starts as the place's name.</p>
            </div>
          ) : null}
        </div>
      </PickRow>
      {draft.coverImage ? (
        <PickRow label="Focus" value={centred ? "Middle" : "Moved"} empty={centred}>
          <PhotoFocusPicker
            url={draft.coverImage}
            x={draft.coverFocusX}
            y={draft.coverFocusY}
            previews={[
              { label: "On its page", className: "flex-3", shape: "aspect-[3/1] rounded-md" },
              { label: "On a card", className: "flex-1", shape: "aspect-[4/5] rounded-md" },
            ]}
            onChange={(x, y) => set({ coverFocusX: x, coverFocusY: y })}
          />
        </PickRow>
      ) : null}
      <PickMenuRow
        label="Shape"
        value={POST_COVER_SHAPE_LABELS[draft.coverShape]}
        options={POST_COVER_SHAPES.map((shape) => ({ value: shape, label: POST_COVER_SHAPE_LABELS[shape] }))}
        selected={draft.coverShape}
        onPick={(shape) => set({ coverShape: readCoverShape(shape) })}
      />
      <PickRow label="Video" value={video ? VIDEO_SITE_LABEL[video.site] : "None"} empty={!video}>
        <CoverVideoBox url={draft.coverVideo} onChange={(coverVideo) => set({ coverVideo })} />
      </PickRow>
      {draft.coverImage ? (
        <PickRow label="Credit" value={draft.coverCredit.trim() || "None"} empty={!draft.coverCredit.trim()}>
          <CreditBoxes
            credit={draft.coverCredit}
            url={draft.coverCreditUrl}
            onChange={(coverCredit, coverCreditUrl) => set({ coverCredit, coverCreditUrl })}
          />
        </PickRow>
      ) : null}
    </PickGroup>
  )
}

/** A pasted link, kept only once it is a video this site can play. */
function CoverVideoBox({ url, onChange }: { url: string; onChange: (url: string) => void }) {
  const [typed, setTyped] = React.useState<string | null>(null)
  const problem = typed?.trim() && !readVideoLink(typed) ? videoLinkProblem(typed) : null
  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor="post-cover-video"
        hint="It plays at the top of the post in place of the photo. Cards still use the photo, and a YouTube video's own picture when there is none."
      >
        Video link
      </FieldLabel>
      <Input
        id="post-cover-video"
        value={typed ?? url}
        placeholder="YouTube, TikTok or Instagram"
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? "post-cover-video-problem" : undefined}
        onChange={(event) => {
          const next = event.target.value
          setTyped(next)
          const video = readVideoLink(next)
          if (video) onChange(video.url)
          else if (!next.trim()) onChange("")
        }}
      />
      {problem ? (
        <p id="post-cover-video-problem" className="text-xs text-destructive">
          {problem}
        </p>
      ) : null}
      {url ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => {
            setTyped(null)
            onChange("")
          }}
        >
          Take the video off
        </Button>
      ) : null}
    </div>
  )
}

function CreditBoxes({ credit, url, onChange }: { credit: string; url: string; onChange: (credit: string, url: string) => void }) {
  const badLink = Boolean(url.trim()) && !/^https?:\/\//i.test(url.trim())
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="post-cover-credit" hint='Shown small under the cover, as "Photo: Jane Lee".'>
            Photo by
          </FieldLabel>
          <CharacterCount value={credit} max={POST_CREDIT_MAX} />
        </div>
        <Input
          id="post-cover-credit"
          value={credit}
          maxLength={POST_CREDIT_MAX}
          onChange={(event) => onChange(event.target.value, url)}
        />
      </div>
      {credit.trim() ? (
        <div className="grid gap-2">
          <FieldLabel htmlFor="post-cover-credit-link">Their link</FieldLabel>
          <Input
            id="post-cover-credit-link"
            value={url}
            maxLength={POST_CREDIT_URL_MAX}
            placeholder="https://"
            aria-invalid={badLink || undefined}
            aria-describedby={badLink ? "post-cover-credit-link-problem" : undefined}
            onChange={(event) => onChange(credit, event.target.value)}
          />
          {badLink ? (
            <p id="post-cover-credit-link-problem" className="text-xs text-destructive">
              Start it with https:// to keep it.
            </p>
          ) : null}
        </div>
      ) : (
        <DetailNote>Name who took it, and a box for their link shows here.</DetailNote>
      )}
    </div>
  )
}
