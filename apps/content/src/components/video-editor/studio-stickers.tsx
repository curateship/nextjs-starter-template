import * as React from "react"
import { EMPTY_NOTE } from "@/components/video-editor/empty-note"
import { ImageIcon, Loader2Icon, PlusIcon, SmileIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  addSticker,
  getStickerErrorMessage,
  listStickerPictures,
  STICKER_PICKER_PAGE_SIZE,
  loadStickers,
  removeSticker,
  type Sticker,
  type StickerEntry,
} from "@/lib/api/video/stickers"
import type { VideoMediaItem } from "@/lib/api/video/media"
import { showErrorToast } from "@/lib/toast/error-toast"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { STICKER_PICTURE_SCALE } from "@/lib/video/clip-size"
import { emojiPictureScale, keepEmojiPicture } from "@/lib/video/emoji-picture"
import {
  readEmoji,
  STICKER_NOT_EMOJI_MESSAGE,
} from "@/lib/video/stickers"
import {
  DEFAULT_TEXT_DURATION_MS,
  editorId,
} from "@/lib/video/timeline-utils"
import { Hint } from "@/components/video-assets/hint"
import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { GREY_TILE_BUTTON } from "@/components/video-editor/grey-tile"

/**
 * The stickers in the Elements panel (Text in the carousel editor): the person's own list, one press from the
 * frame, with a field to add an emoji and a picker for a picture.
 *
 * An emoji lands in the middle of the frame as a picture clip drawn by the
 * browser (emoji-picture.ts), so the export shows it too. A picture lands at
 * 30% of the frame. The preview lets you drag both, and the inspector resize them.
 * The list rules are in src/lib/video/stickers.ts.
 */
export function StickerShelf(adding: StickerAddingProps) {
  const { store, dispatch, clock } = useEditorRuntime()

  async function place(sticker: Sticker) {
    if (store.refuseIfLocked()) return
    // Where the playhead is at the click, not once a first use of the emoji has been kept.
    const atMs = clock.getTime()
    const [across, down] = store.getSnapshot().state.aspect.split(":").map(Number)
    try {
      const picture = sticker.kind === "emoji" ? await keepEmojiPicture(sticker.emoji) : sticker
      dispatch({
        type: "ADD_OVERLAY",
        clip: {
          id: editorId(),
          kind: "image",
          name: sticker.kind === "emoji" ? sticker.emoji : sticker.name,
          mediaId: picture.mediaId,
          url: picture.url,
          scale: sticker.kind === "emoji" ? emojiPictureScale(across / down) : STICKER_PICTURE_SCALE,
          trimStartMs: 0,
          startMs: 0,
          durationMs: DEFAULT_TEXT_DURATION_MS,
        },
        atMs,
      })
    } catch (error) {
      showErrorToast(error instanceof Error ? error.message : "The sticker could not be added.")
    }
  }

  return <StickerList grey onPlace={place} {...adding} />
}

/** Which add window the header's + has open: an emoji, a picture, or none. */
export type StickerAdding = "emoji" | "image" | null

type StickerAddingProps = {
  adding: StickerAdding
  onAddingChange: (adding: StickerAdding) => void
}

/**
 * The + in the Elements or Text panel's header, in both editors (Tyler, 2 Nov 2026: "Add
 * the + icon here that opens a dropdown to select emoji or image to add").
 * Built like the Media panel's + menu.
 */
export function StickerAddMenu({ onPick }: { onPick: (adding: "emoji" | "image") => void }) {
  return (
    <DropdownMenu>
      <Hint label="Add a sticker">
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="Add a sticker">
            <PlusIcon />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => onPick("emoji")}>
          <SmileIcon />
          Emoji
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onPick("image")}>
          <ImageIcon />
          Image
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The person's sticker list with its remove buttons and the two add windows
 * the header's + opens. What a press on a sticker does is the caller's: a
 * clip in the video editor, a layer in the carousel editor.
 */
export function StickerList({
  grey = false,
  onPlace,
  adding,
  onAddingChange,
}: StickerAddingProps & {
  /** Grey tiles straight on the panel, four a row, as the Elements panel's others; else white ones on a grey card. */
  grey?: boolean
  /** What a press does. One that takes a moment shows a spinner on its tile. */
  onPlace: (sticker: Sticker) => void | Promise<void>
}) {
  const [stickers, setStickers] = React.useState<Sticker[] | null>(null)
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [refresh, setRefresh] = React.useState(0)
  const [removing, setRemoving] = React.useState<string | null>(null)
  const [placing, setPlacing] = React.useState<string | null>(null)

  async function place(sticker: Sticker) {
    setPlacing(stickerKey(sticker))
    try {
      await onPlace(sticker)
    } finally {
      setPlacing(null)
    }
  }

  React.useEffect(() => {
    let active = true
    loadStickers()
      .then((loaded) => {
        if (!active) return
        setStickers(loaded)
        setLoadFailed(false)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [refresh])

  async function remove(sticker: Sticker) {
    const key = stickerKey(sticker)
    setRemoving(key)
    try {
      setStickers(await removeSticker(entryOf(sticker)))
    } catch (error) {
      showErrorToast(getStickerErrorMessage(error))
    } finally {
      setRemoving(null)
    }
  }

  if (loadFailed) {
    return (
      <ErrorRow
        message="Your stickers could not be loaded."
        onRetry={() => setRefresh((count) => count + 1)}
      />
    )
  }
  if (!stickers) return null

  return (
    <div className="grid gap-4">
      {stickers.length ? (
        // As many 40px tiles as fit, not always four: four in the narrowest panel at 1280 cut every emoji
        // to 15px of its 23 (polish batch 15).
        <ul
          className={cn(
            "grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))]",
            grey ? "gap-1.5 @[15rem]/elements:grid-cols-4" : "gap-[9px]"
          )}
        >
          {stickers.map((sticker) => {
            const key = stickerKey(sticker)
            const label =
              sticker.kind === "emoji" ? sticker.emoji : sticker.name
            const tile = (
              <button
                type="button"
                className={cn(
                  "grid w-full cursor-pointer place-items-center overflow-hidden text-[22px]",
                  focusRing,
                  grey && GREY_TILE_BUTTON,
                  grey
                    ? "aspect-square @[15rem]/elements:aspect-auto @[15rem]/elements:h-13.5"
                    : "st-hovcard aspect-square rounded-xl border"
                )}
                style={grey ? undefined : { background: "var(--background)" }}
                aria-label={`Add ${label}`}
                aria-busy={placing === key}
                onClick={() => {
                  if (!placing) void place(sticker)
                }}
              >
                {placing === key ? (
                  <Loader2Icon className="size-4 motion-safe:animate-spin" aria-hidden />
                ) : sticker.kind === "emoji" ? (
                  sticker.emoji
                ) : (
                  <img
                    src={sticker.url}
                    alt=""
                    loading="lazy"
                    className="size-full min-h-0 object-contain p-1.5"
                  />
                )}
              </button>
            )
            return (
              <li key={key} className="group relative">
                {/* A picture's name shows on hover; an emoji is its own name. */}
                {sticker.kind === "image" ? (
                  <Tooltip>
                    <TooltipTrigger asChild>{tile}</TooltipTrigger>
                    <TooltipContent>{sticker.name}</TooltipContent>
                  </Tooltip>
                ) : (
                  tile
                )}
                {/* Shown on hover and on keyboard focus, and always on a touch
                    screen, which has no hover. */}
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-xs"
                  className="absolute -top-1.5 -right-1.5 rounded-full border-border opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  disabled={removing === key}
                  aria-label={`Remove ${label} from your stickers`}
                  onClick={() => void remove(sticker)}
                >
                  {removing === key ? (
                    <Loader2Icon className="animate-spin" />
                  ) : (
                    <XIcon />
                  )}
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={EMPTY_NOTE}>
          No stickers. Add an emoji or a picture with the + at the top.
        </p>
      )}

      <EmojiStickerDialog
        open={adding === "emoji"}
        onOpenChange={(open) => onAddingChange(open ? "emoji" : null)}
        onAdded={(next) => {
          setStickers(next)
          onAddingChange(null)
        }}
      />
      <StickerPictureDialog
        open={adding === "image"}
        onOpenChange={(open) => onAddingChange(open ? "image" : null)}
        onAdded={(next) => {
          setStickers(next)
          onAddingChange(null)
        }}
      />
    </div>
  )
}

function stickerKey(sticker: Sticker) {
  return sticker.kind === "emoji" ? `emoji:${sticker.emoji}` : `image:${sticker.mediaId}`
}

function entryOf(sticker: Sticker): StickerEntry {
  return sticker.kind === "emoji"
    ? { kind: "emoji", emoji: sticker.emoji }
    : { kind: "image", mediaId: sticker.mediaId }
}

/**
 * One emoji at a time. The check runs when Add is pressed, and the server
 * runs the same one, so anything that is not exactly one emoji is refused
 * with the field kept as typed.
 */
function EmojiStickerDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: (next: Sticker[]) => void
}) {
  const [value, setValue] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  async function submit() {
    const emoji = readEmoji(value)
    if (!emoji) {
      setInvalid(true)
      showErrorToast(STICKER_NOT_EMOJI_MESSAGE)
      return
    }
    setBusy(true)
    try {
      onAdded(await addSticker({ kind: "emoji", emoji }))
      setValue("")
      setInvalid(false)
    } catch (error) {
      setInvalid(true)
      showErrorToast(getStickerErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Add an emoji sticker</DialogTitle>
          <DialogDescription>
            It joins your stickers. Placed, it lands in the middle of the
            frame.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <DialogBody>
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="sticker-emoji"
                hint="On a Mac, Control-Command-Space opens the emoji picker. On Windows, it is the Windows key and a full stop."
              >
                Emoji
              </FieldLabel>
              <Input
                id="sticker-emoji"
                value={value}
                placeholder="e.g. 🚀"
                autoComplete="off"
                autoFocus
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setValue(event.target.value)
                  setInvalid(false)
                }}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Add sticker
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Choosing a picture for the list. Every picture in the person's library is
 * offered, not only this project's, because a logo is uploaded once and used
 * everywhere. Choosing one adds it to the list; placing it is then one press,
 * the same as an emoji.
 */
function StickerPictureDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: (next: Sticker[]) => void
}) {
  const [items, setItems] = React.useState<VideoMediaItem[] | null>(null)
  const [total, setTotal] = React.useState(0)
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [refresh, setRefresh] = React.useState(0)
  const [search, setSearch] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [selected, setSelected] = React.useState<VideoMediaItem | null>(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  // The previous page stays on screen until the next one lands, so the grid
  // never blinks empty while a search is typed.
  React.useEffect(() => {
    if (!open) return
    let active = true
    listStickerPictures(debouncedSearch)
      .then((page) => {
        if (!active) return
        setItems(page.media)
        setTotal(page.total)
        setLoadFailed(false)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [open, debouncedSearch, refresh])

  async function confirm(item: VideoMediaItem | null) {
    if (!item) {
      showErrorToast("Choose a picture before adding it.")
      return
    }
    setBusy(true)
    try {
      onAdded(await addSticker({ kind: "image", mediaId: item.id }))
      setSelected(null)
    } catch (error) {
      showErrorToast(getStickerErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Add a picture sticker</DialogTitle>
          <DialogDescription>
            It joins your stickers. Placed, it arrives at 30% of the frame's
            size, ready to drag into place.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Input
            value={search}
            placeholder="Search pictures"
            aria-label="Search pictures"
            onChange={(event) => setSearch(event.target.value)}
          />

          {loadFailed ? (
            <ErrorRow
              message="Your pictures could not be loaded."
              onRetry={() => setRefresh((count) => count + 1)}
            />
          ) : items === null ? (
            <LoadingRow label="Loading pictures" />
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {debouncedSearch
                ? "No pictures match that search."
                : "No pictures in your library yet. Upload one from the Media panel."}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {items.map((item) => (
                <Hint key={item.id} label={item.original_name}>
                  <button
                    type="button"
                    aria-pressed={selected?.id === item.id}
                    aria-label={item.original_name}
                    onClick={() => setSelected(item)}
                    onDoubleClick={() => void confirm(item)}
                    className={cn(
                      "relative aspect-square overflow-hidden rounded-lg bg-muted outline-none",
                      selected?.id === item.id
                        ? "border-2 border-primary"
                        : "border focus-visible:border-ring"
                    )}
                  >
                    <img
                      src={item.url}
                      alt=""
                      loading="lazy"
                      className="size-full object-contain p-1"
                    />
                  </button>
                </Hint>
              ))}
            </div>
          )}
          {items && total > items.length ? (
            <p className="text-center text-sm text-muted-foreground">
              Showing your newest {STICKER_PICKER_PAGE_SIZE} of {total}{" "}
              pictures. Search to find an older one.
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => void confirm(selected)}
          >
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Add sticker
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
