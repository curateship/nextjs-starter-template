import * as React from "react"
import { ImagePlusIcon, SearchIcon, Trash2Icon, UploadIcon } from "lucide-react"

import { MediaPicker } from "@/components/media/media-picker"
import { CoverImage } from "@/components/travel/cover-image"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { PhotoCreditLine, UnsplashDialog } from "@/components/travel/unsplash-picker"
import { useTravelServices } from "@/components/travel/use-travel-services"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { ActivityType } from "@/lib/api/travel/types"
import type { PhotoCredit } from "@/lib/travel/rules"

/**
 * A place's one photo, under its details (Travel features 11, part 1). A click
 * on it offers Upload, Unsplash and Remove. With no photo there is one "Add a
 * photo" button, which opens the media library straight away when Unsplash
 * isn't set up, since a menu of one choice is a wasted click. One that no
 * longer loads shows the place's type instead, and can still be changed.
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
  onChange?: (photo: { url: string; credit: PhotoCredit | null } | null) => void
}) {
  const { unsplash } = useTravelServices()
  const [uploading, setUploading] = React.useState(false)
  const [searching, setSearching] = React.useState(false)
  if (!url && !onChange) return null

  const picture = url ? (
    <CoverImage
      url={url}
      className="aspect-video w-full object-cover"
      fallback={
        <span className="flex aspect-video w-full items-center justify-center">
          <ActivityTypeIcon type={type} className="size-6" />
        </span>
      }
    />
  ) : null
  const addButton = (
    <Button type="button" variant="outline" className="justify-self-start" onClick={unsplash ? undefined : () => setUploading(true)}>
      <ImagePlusIcon className="size-4" />
      Add a photo
    </Button>
  )

  return (
    <div className="grid gap-1.5">
      {!onChange ? (
        <div className="overflow-hidden rounded-lg bg-muted">{picture}</div>
      ) : !url && !unsplash ? (
        addButton
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {url ? (
              <button
                type="button"
                aria-label="Change the photo"
                className="group/photo relative block w-full cursor-pointer overflow-hidden rounded-lg bg-muted outline-none"
              >
                {picture}
                {/* The keyboard ring, drawn inside the photo and over it so the panel never cuts it off. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-[inherit] group-focus-visible/photo:ring-2 group-focus-visible/photo:ring-ring group-focus-visible/photo:ring-inset"
                />
              </button>
            ) : (
              addButton
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" collisionPadding={16} className="w-max min-w-40">
            <DropdownMenuItem onSelect={() => setUploading(true)}>
              <UploadIcon />
              Upload
            </DropdownMenuItem>
            {unsplash ? (
              <DropdownMenuItem onSelect={() => setSearching(true)}>
                <SearchIcon />
                Unsplash
              </DropdownMenuItem>
            ) : null}
            {url ? (
              <DropdownMenuItem variant="destructive" onSelect={() => onChange(null)}>
                <Trash2Icon />
                Remove
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {url && credit ? <PhotoCreditLine credit={credit} /> : null}
      {onChange ? (
        <>
          <MediaPicker
            open={uploading}
            onOpenChange={setUploading}
            onSelectMedia={(picked) => (picked ? onChange({ url: picked, credit: null }) : undefined)}
            currentMediaUrl={url ?? ""}
            showVideos={false}
            defaultCropAspect="wide"
          />
          <UnsplashDialog open={searching} onOpenChange={setSearching} startQuery={searchWords} onPick={onChange} />
        </>
      ) : null}
    </div>
  )
}
