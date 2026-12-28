import * as React from "react"
import { PlayIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog"
import { Hint } from "@/components/video-assets/hint"
import type { TallyVideo } from "@/lib/content-app/channel-tracker/tally"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { cn } from "@/lib/utils"

type PlayableVideo = Pick<TallyVideo, "id" | "kind" | "title">

/**
 * The video itself, playing in YouTube's own embed as Research's videos do (Misc 3, 29 Nov 2026:
 * "embedde youtube video here"): free, and the nocookie address, so watching asks YouTube for nothing.
 * Upright for a Short, wide for the rest. The sample's videos are made up, so it says there is nothing to play.
 */
export function VideoPlayer({ video, sample, popup = false }: { video: PlayableVideo; sample: boolean; /** In the popup it starts by itself and fills the width it is given. */ popup?: boolean }) {
  const shape = video.kind !== "short" ? "w-full aspect-video" : cn("w-full aspect-[9/16]", !popup && "max-h-[60vh]")
  if (sample) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 rounded-xl bg-neutral-900 p-6 text-center", shape)}>
        <span aria-hidden className="grid size-10 place-items-center rounded-full bg-white/10 text-white">
          <PlayIcon className="size-4 fill-current" />
        </span>
        <p className="text-xs text-white/70">A sample has nothing to play.</p>
      </div>
    )
  }
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}${popup ? "?autoplay=1" : ""}`}
      title={video.title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
      allowFullScreen
      className={cn("rounded-xl border-0 bg-black", shape)}
    />
  )
}

type Watching = { video: PlayableVideo; sample: boolean }

const WatchVideo = React.createContext<((watching: Watching) => void) | null>(null)

/** Plays a video in the popup. `sample` videos are made up, so the popup says there is nothing to play. */
export function useWatchVideo(sample: boolean) {
  const watch = React.useContext(WatchVideo)
  if (!watch) throw new Error("useWatchVideo needs a VideoPopupProvider above it.")
  return (video: PlayableVideo) => watch({ video, sample })
}

/**
 * The popup a video plays in, opened by a click on its card's picture or by the play icon at the end of its
 * row (Tyler, 24 Dec 2026: "opens the video in a popup modal"). It is the player alone over the darkened page,
 * with no window around it ("it should just only show the youtube player"), so a click beside it or Escape
 * closes it.
 *
 * It stands around the page's three panels, never inside one. Full screen makes the page as wide as the
 * screen, and past 1280px `ThreePanels` draws its panels again from the start. A popup inside the middle one
 * was thrown away with it, which ended full screen as soon as it began (Tyler, 28 Dec 2026: "this wont open
 * fullscreen").
 */
export function VideoPopupProvider({ place, children }: { /** The list on screen: going to another one closes the popup. */ place: string; children: React.ReactNode }) {
  const [watching, watch] = React.useState<Watching | null>(null)
  const [openedAt, setOpenedAt] = React.useState(place)
  if (place !== openedAt) {
    setOpenedAt(place)
    watch(null)
  }
  const last = useLastValue(watching)
  // What was clicked to open it, which has the focus again once it closes.
  const opener = React.useRef<Element | null>(null)
  return (
    <WatchVideo.Provider value={watch}>
      {children}
      <Dialog open={watching !== null} onOpenChange={(open) => (open ? undefined : watch(null))}>
        {last ? (
          <DialogPortal>
            <DialogOverlay className="bg-black/80" />
            <DialogPrimitive.Content
              aria-describedby={undefined}
              // The keyboard starts on the popup, not in YouTube's player, which would keep Escape to itself.
              onOpenAutoFocus={(event) => {
                event.preventDefault()
                opener.current = document.activeElement
                if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault()
                if (opener.current instanceof HTMLElement) opener.current.focus()
              }}
              className={cn(
                "fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 outline-none",
                // As wide as fits both ways, so the whole video shows on any screen.
                last.video.kind === "short" ? "w-[min(92vw,calc(88dvh*9/16))]" : "w-[min(92vw,calc(88dvh*16/9),80rem)]"
              )}
            >
              <DialogPrimitive.Title className="sr-only">{last.video.title}</DialogPrimitive.Title>
              <VideoPlayer key={last.video.id} video={last.video} sample={last.sample} popup />
            </DialogPrimitive.Content>
          </DialogPortal>
        ) : null}
      </Dialog>
    </WatchVideo.Provider>
  )
}

/** The play icon in a table's last column (`CrmTableRow`'s `buttons`). */
export function watchRowButton(title: string, onWatch: () => void) {
  return {
    label: `Watch ${title} in a popup`,
    icon: (
      <Hint label="Watch in a popup">
        <span className="grid size-7 place-items-center">
          <PlayIcon className="size-4 text-muted-foreground" />
        </span>
      </Hint>
    ),
    onPress: onWatch,
  }
}
