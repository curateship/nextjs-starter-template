import * as React from "react"
import { textLinkClassName } from "@/components/content-app/text-link"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { Loader2Icon, SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  getCarouselErrorMessage,
  keepStockPhoto,
  searchStockPhotos,
  type PexelsPhoto,
} from "@/lib/api/video/carousels"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Free photos from Pexels, from the Image panel's search menu, and from Add on
 * the Thumbnail board: a search, a grid of photos to suit the shape, and one press to put one on the slide. The
 * photo is saved to the library first, with its photographer's credit as its
 * description (workspace/docs/carousel-pictures.md).
 */
export function StockPhotoSearch({
  carouselId,
  search: searchPhotos = (words) => searchStockPhotos(carouselId ?? "", words),
  keep = (photo) => keepStockPhoto(carouselId ?? "", photo),
  onPlace,
}: {
  /** The carousel a pick goes onto the shelf of; the Thumbnail board passes its own `search` and `keep` instead. */
  carouselId?: string
  search?: (words: string) => Promise<PexelsPhoto[]>
  keep?: (photo: PexelsPhoto) => Promise<{ id: string; url: string; name: string }>
  onPlace: (
    picture: { id: string; url: string; name: string },
    size: { width: number; height: number }
  ) => void
}) {
  // The words searched last stay in the box (coming-back.md).
  const owner = useKeptOwner()
  const [query, setQuery] = useKept(keptKey("stock-photos-search", owner), "", isString)
  const [photos, setPhotos] = React.useState<PexelsPhoto[] | null>(null)
  const [searching, setSearching] = React.useState(false)
  const [keeping, setKeeping] = React.useState<number | null>(null)

  async function search() {
    const words = query.trim()
    if (!words) {
      showErrorToast("Type what the photo should show first.")
      return
    }
    setSearching(true)
    try {
      setPhotos(await searchPhotos(words))
    } catch (error) {
      showErrorToast(getCarouselErrorMessage(error))
    } finally {
      setSearching(false)
    }
  }

  async function place(photo: PexelsPhoto) {
    setKeeping(photo.pexelsId)
    try {
      const kept = await keep(photo)
      onPlace(kept, { width: photo.width, height: photo.height })
    } catch (error) {
      showErrorToast(getCarouselErrorMessage(error))
    } finally {
      setKeeping(null)
    }
  }

  return (
    <div className="grid gap-3">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void search()
        }}
      >
        <Input
          autoFocus
          aria-label="Search Pexels photos"
          placeholder="Search Pexels photos"
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="submit"
              variant="outline"
              size="icon"
              aria-label="Search Pexels"
              disabled={searching}
            >
              {searching ? (
                <Loader2Icon className="animate-spin" />
              ) : (
                <SearchIcon />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Search Pexels</TooltipContent>
        </Tooltip>
      </form>

      {photos && !photos.length ? (
        <p className="text-sm text-muted-foreground">
          Pexels has no photos for that. Try other words.
        </p>
      ) : null}

      {photos?.length ? (
        <>
          <ScrollArea className="h-[min(55vh,420px)]">
          <div style={{ columnCount: 2, columnGap: 10 }}>
            {photos.map((photo) => (
              <button
                key={photo.pexelsId}
                type="button"
                className="st-hovlift relative mb-2.5 block w-full overflow-hidden rounded-xl border p-0"
                style={{ breakInside: "avoid", background: "var(--elev)" }}
                disabled={keeping !== null}
                aria-label={`Add ${photo.alt || "this photo"}, by ${photo.photographer}`}
                onClick={() => void place(photo)}
              >
                <img
                  src={photo.previewUrl}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  className="block h-auto w-full"
                  style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                />
                {keeping === photo.pexelsId ? (
                  <span className="absolute inset-0 grid place-items-center bg-black/40 text-white">
                    <Loader2Icon className="size-5 animate-spin" />
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          </ScrollArea>
          <p className="text-xs text-muted-foreground">
            Photos from{" "}
            <a
              href="https://www.pexels.com"
              target="_blank"
              rel="noreferrer"
              className={textLinkClassName}
            >
              Pexels
            </a>
            , free to use. Each one keeps its photographer&apos;s name in its
            description.
          </p>
        </>
      ) : null}
    </div>
  )
}
