import * as React from "react"
import { SearchIcon, Trash2Icon, UploadIcon } from "lucide-react"

import { MediaPicker } from "@/components/media/media-picker"
import { UnsplashDialog } from "@/components/travel/unsplash-picker"
import { useTravelServices } from "@/components/travel/use-travel-services"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { PhotoCredit } from "@/lib/travel/rules"

export type PickedPhoto = { url: string; credit: PhotoCredit | null }

/**
 * Where a photo comes from, behind one button: Upload or Unsplash, and Delete
 * where there is a photo to take away. A place, an activity and a trip's cover
 * all use it. With no Unsplash key and nothing to delete the button opens the
 * media library straight away, since a menu of one choice is a wasted click.
 */
export function PhotoSource({
  searchWords,
  currentUrl = "",
  mayOpen = () => true,
  onPick,
  onDelete,
  tip,
  children,
}: {
  /** What the Unsplash search starts with. */
  searchWords: string
  currentUrl?: string
  /** Asked as a choice is made; false keeps it shut, having said why itself. */
  mayOpen?: () => boolean
  onPick: (photo: PickedPhoto) => void
  onDelete?: () => void
  /** Said while the button is pointed at, for one with no words. */
  tip?: string
  /** The button. `onClick` is there only when it opens the library itself. */
  children: (onClick?: () => void) => React.ReactElement
}) {
  const { unsplash } = useTravelServices()
  const [uploading, setUploading] = React.useState(false)
  const [searching, setSearching] = React.useState(false)
  const withTip = (button: React.ReactElement) =>
    tip ? (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent>{tip}</TooltipContent>
      </Tooltip>
    ) : (
      button
    )
  const upload = () => (mayOpen() ? setUploading(true) : undefined)
  return (
    <>
      {!unsplash && !onDelete ? (
        withTip(children(upload))
      ) : (
        <DropdownMenu>
          {withTip(<DropdownMenuTrigger asChild>{children()}</DropdownMenuTrigger>)}
          <DropdownMenuContent align="start" collisionPadding={16} className="w-max min-w-40">
            <DropdownMenuItem onSelect={upload}>
              <UploadIcon />
              Upload
            </DropdownMenuItem>
            {unsplash ? (
              <DropdownMenuItem onSelect={() => (mayOpen() ? setSearching(true) : undefined)}>
                <SearchIcon />
                Unsplash
              </DropdownMenuItem>
            ) : null}
            {onDelete ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                  <Trash2Icon />
                  Delete
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <MediaPicker
        open={uploading}
        onOpenChange={setUploading}
        onSelectMedia={(url) => {
          setUploading(false)
          if (url) onPick({ url, credit: null })
        }}
        currentMediaUrl={currentUrl}
        showVideos={false}
        defaultCropAspect="wide"
      />
      <UnsplashDialog open={searching} onOpenChange={setSearching} startQuery={searchWords} onPick={onPick} />
    </>
  )
}
