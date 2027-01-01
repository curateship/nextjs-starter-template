import { ImagePlusIcon } from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { PhotoSource, type PickedPhoto } from "@/components/travel/photo-source"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { PhotoCreditLine } from "@/components/travel/unsplash-picker"
import { Button } from "@/components/ui/button"
import type { ActivityType } from "@/lib/api/travel/types"
import type { PhotoCredit } from "@/lib/travel/rules"

/**
 * A place's one photo, last in its Details (Travel features 11, part 1). A
 * click on it offers Upload, Unsplash and Delete, and with no photo there is
 * one "Add a photo" button (`PhotoSource`). One that no longer loads shows the
 * place's type instead, and can still be changed.
 */
export function PlacePhoto({
  url,
  credit,
  type,
  searchWords,
  onChange,
}: {
  url: string | null
  credit: PhotoCredit | null
  type: ActivityType | null
  /** What the Unsplash search starts with. */
  searchWords: string
  /** Left out where the place only reads. */
  onChange?: (photo: PickedPhoto | null) => void
}) {
  if (!url && !onChange) return null
  const picture = (
    <CoverImage
      url={url}
      className="aspect-video w-full object-cover"
      fallback={
        <span className="flex aspect-video w-full items-center justify-center">
          <ActivityTypeIcon type={type} className="size-6" />
        </span>
      }
    />
  )
  return (
    <div className="grid gap-1.5">
      {!onChange ? (
        <div className="overflow-hidden rounded-lg bg-muted">{picture}</div>
      ) : (
        <PhotoSource searchWords={searchWords} currentUrl={url ?? ""} onPick={onChange} onDelete={url ? () => onChange(null) : undefined}>
          {(onClick) =>
            url ? (
              <button
                type="button"
                aria-label="Change the photo"
                className="group/photo relative block w-full cursor-pointer overflow-hidden rounded-lg bg-muted outline-none"
                onClick={onClick}
              >
                {picture}
                {/* The keyboard ring, drawn inside the photo and over it so the panel never cuts it off. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-[inherit] group-focus-visible/photo:ring-2 group-focus-visible/photo:ring-ring group-focus-visible/photo:ring-inset"
                />
              </button>
            ) : (
              <Button type="button" variant="outline" className="justify-self-start" onClick={onClick}>
                <ImagePlusIcon className="size-4" />
                Add a photo
              </Button>
            )
          }
        </PhotoSource>
      )}
      {url && credit ? <PhotoCreditLine credit={credit} /> : null}
    </div>
  )
}
