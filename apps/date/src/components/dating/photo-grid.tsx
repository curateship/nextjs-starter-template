import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { DatingPicture } from "./picture"
import type { OpenPicture } from "./picture-dialog"

/** The most photos drawn before the last one says how many more there are. */
const SHOWN = 6

/**
 * A few photos in one order, three across (part 7 of "Polish/01"). Past six the
 * last says "+3". A click opens one full size, with next and previous through
 * all of them.
 */
export function PhotoGrid({ title, ids, shape = "portrait", onOpen, onDelete }: { /** Over the full size photo, and in each one's name here: "Noor's photos". */ title: string; ids: string[]; shape?: "portrait" | "square"; onOpen: (picture: OpenPicture) => void; onDelete?: (index: number) => void }) {
  const more = ids.length - SHOWN
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {ids.slice(0, SHOWN).map((id, index) => {
        const last = more > 0 && index === SHOWN - 1
        return (
          <div key={`${id}:${index}`} className="relative">
            <button
              type="button"
              className={cn("relative block w-full cursor-pointer overflow-hidden rounded-md", focusRing)}
              aria-label={`Open ${title}, ${index + 1} of ${ids.length}, full size${last ? `, and ${more} more` : ""}`}
              onClick={() => onOpen({ id, title, set: ids })}
            >
              <DatingPicture pictureId={id} alt="" className={cn("w-full", shape === "square" ? "aspect-square" : "aspect-[3/4]")} />
              {last ? (
                <span aria-hidden className="absolute inset-0 grid place-items-center bg-black/50 text-sm font-medium text-white">
                  +{more}
                </span>
              ) : null}
            </button>
            {onDelete && !last ? (
              <Button type="button" variant="outline" size="icon-xs" className="absolute top-1 right-1 bg-background/80" aria-label={`Delete photo ${index + 1}`} onClick={() => onDelete(index)}>
                <XIcon />
              </Button>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
