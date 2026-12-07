import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  CircleIcon,
  FilmIcon,
  ImageUpIcon,
  Loader2Icon,
  PlusIcon,
  SmileIcon,
  TypeIcon,
  UserRoundIcon,
  WandSparklesIcon,
} from "lucide-react"

import { FoldingMenu, MenuAction, MenuLine, MenuSection, useOpenSections } from "@/components/shared/folding-menu"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useWriter } from "@/components/video-thumbnails/use-writer"
import { useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { Hint } from "@/components/video-assets/hint"
import { aiUnitCostCents } from "@/lib/ai/ai-models"
import { getMediaErrorMessage, uploadMedia } from "@/lib/api/media/media"
import { listActors, type ActorItem } from "@/lib/api/video/actors"
import { loadStickers, type Sticker } from "@/lib/api/video/stickers"
import { addActorToThumbnail, writeTitles } from "@/lib/api/video/thumbnail-ai"
import { frameForBoard, pickThumbnailTitle, pictureFromLibrary } from "@/lib/api/video/thumbnails"
import { withEstimate, writerCostCents } from "@/lib/video/ai-estimates"
import { MediaPicker } from "@/components/media/media-picker"
import { formatCents } from "@/lib/video/project-spend"
import { readEmoji } from "@/lib/video/stickers"
import { ACTOR_EXPRESSIONS } from "@/lib/video/thumbnail-ai"
import {
  fullPictureLayer,
  newShapeLayer,
  newTextLayer,
  THUMBNAIL_LAYER_MAX,
  topZ,
  type ThumbnailLayer,
} from "@/lib/video/thumbnails"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * An emoji as a picture: drawn by the browser's own emoji font onto a
 * square, then kept in the library like any picture. The download's drawing
 * has no colour emoji font, so a picture is the only way an emoji comes out
 * of it the way it looks on the board.
 */
async function emojiPicture(emoji: string) {
  const canvas = document.createElement("canvas")
  canvas.width = 512
  canvas.height = 512
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This browser can't draw the emoji.")
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.font = '420px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  context.fillText(emoji, 256, 280)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) throw new Error("This browser can't draw the emoji.")
  return new File([blob], `emoji-${[...emoji].map((part) => part.codePointAt(0)?.toString(16)).join("-")}.png`, {
    type: "image/png",
  })
}

/**
 * Everything that adds a layer to the open thumbnail (parts 11, 15 and 19):
 * the Add button in the board's header, left of Preview, and its dropdown
 * (Tyler, 3 Dec 2026: "The add block should be a button with dropdown";
 * thumbnails.md). It is the shell's folding menu: Title, Sticker and Actor fold
 * open in place, since each holds its own picks, and under the line the
 * layers that go straight on. This frame is there only for a thumbnail for a
 * video ("For video").
 */
export function AddLayerMenu() {
  const { projectId, video, frameMs, open, design, change, selectLayer, run, busy, tries, model, addVersion } = useThumbnails()
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [shown, toggle] = useOpenSections<"title" | "sticker" | "actor">()
  // Kept here, not in the Title row, so shutting the menu does not lose them; for one thumbnail only.
  const [titles, setTitles] = React.useState<{ thumbnailId: string; titles: string[] } | null>(null)
  const [picking, setPicking] = React.useState(false)
  const [actors, setActors] = React.useState<ActorItem[] | null>(null)
  // The actor added last is picked again (coming-back.md); one deleted since falls to the first.
  const owner = useKeptOwner()
  const [actorId, setActorId] = useKept(keptKey("thumbnail-actor", owner), "", isString)

  React.useEffect(() => {
    let live = true
    listActors()
      .then((answer) => live && setActors(answer.actors.filter((actor) => actor.status === "active")))
      // A guest has no actors of their own to pick from.
      .catch(() => live && setActors([]))
    return () => {
      live = false
    }
  }, [])

  if (!open || !design) return null
  const shape = open.shape
  // A full board turns off every add that makes a layer, before any upload or frame is asked for.
  const full = design.layers.length >= THUMBNAIL_LAYER_MAX

  function add(layer: ThumbnailLayer) {
    change((current) => ({ ...current, layers: [...current.layers, { ...layer, zIndex: topZ(current.layers) }] }))
    selectLayer(layer.id)
  }

  function addPicture(media: { mediaId: string; url: string; name?: string }, sticker = false) {
    add({
      ...fullPictureLayer(media, 0),
      ...(sticker ? { fit: "contain" as const, x: 0.6, y: 0.08, width: 0.3, height: 0.3 } : {}),
    })
  }

  async function upload(file: File, sticker = false) {
    try {
      const media = await uploadMedia(file)
      addPicture({ mediaId: media.id, url: media.url, name: media.original_name }, sticker)
    } catch (error) {
      showErrorToast(getMediaErrorMessage(error))
    }
  }

  /** Shuts the menu, then adds: the layer shows picked on the board. */
  function addAndClose(next: () => void) {
    setMenuOpen(false)
    next()
  }

  const pickedActor = actors?.find((actor) => actor.id === actorId) ?? actors?.[0] ?? null

  return (
    <>
      <FoldingMenu
        label="Add to the thumbnail"
        align="end"
        // 70 out of 100 of the folding menu's usual 294px (Tyler, 3 Dec 2026: "decrase width by 30%"):
        // `fit` sizes the menu to what it holds, and the box below holds it at 190px, 206 with the menu's padding.
        fit
        open={menuOpen}
        onOpenChange={setMenuOpen}
        trigger={
          <Button type="button" variant="outline">
            <PlusIcon />
            {/* On a phone the icon alone, as Preview beside it. */}
            <span className="max-sm:sr-only">Add</span>
          </Button>
        }
      >
        <div className="grid w-[190px] grid-cols-[minmax(0,1fr)]">
        <MenuSection label="Title" value={open.title ?? ""} open={shown.has("title")} onToggle={() => toggle("title")}>
          <TitleField
            titles={titles?.thumbnailId === open.id ? titles.titles : null}
            onWritten={(written) => setTitles({ thumbnailId: open.id, titles: written })}
          />
        </MenuSection>
        <MenuSection
          label="Sticker"
          value={full ? `Up to ${THUMBNAIL_LAYER_MAX} layers` : ""}
          open={shown.has("sticker") && !full}
          onToggle={() => {
            if (!full) toggle("sticker")
          }}
        >
          <StickerField
            onPicture={(sticker) => addAndClose(() => addPicture(sticker, true))}
            onEmoji={(emoji) =>
              addAndClose(() =>
                void emojiPicture(emoji).then(
                  (file) => upload(file, true),
                  (error) => showErrorToast(error instanceof Error ? error.message : String(error))
                )
              )
            }
          />
        </MenuSection>
        {actors?.length && pickedActor ? (
          <MenuSection label="Actor" value={pickedActor.name} open={shown.has("actor")} onToggle={() => toggle("actor")}>
            <ActorField
              actors={actors}
              picked={pickedActor.id}
              onPick={setActorId}
              disabled={busy !== null}
              price={formatCents(aiUnitCostCents(model, tries))}
              onAdd={(expression) =>
                addAndClose(() =>
                  void run(`Drawing your actor, ${tries} ${tries === 1 ? "version" : "versions"}…`, async () => {
                    const rows = await addActorToThumbnail({ thumbnailId: open.id, actorId: pickedActor.id, expression, model, tries })
                    for (const row of rows.reverse()) addVersion(row)
                  })
                )
              }
            />
          </MenuSection>
        ) : null}
        <MenuLine />
        {/* The play bar's frame, so only for a thumbnail for a video ("For video"). */}
        {video ? (
          <MenuAction
            icon={<FilmIcon />}
            disabled={busy !== null || full}
            onClick={() =>
              addAndClose(() =>
                void run("Taking the frame…", async () => {
                  addPicture(await frameForBoard(video.id, frameMs))
                })
              )
            }
          >
            This frame
          </MenuAction>
        ) : null}
        <MenuAction icon={<ImageUpIcon />} disabled={full} onClick={() => addAndClose(() => setPicking(true))}>
          Picture
        </MenuAction>
        <MenuAction icon={<TypeIcon />} disabled={full} onClick={() => addAndClose(() => add(newTextLayer(shape, design.layers)))}>
          Words
        </MenuAction>
        <MenuAction icon={<ArrowUpRightIcon />} disabled={full} onClick={() => addAndClose(() => add(newShapeLayer("arrow", design.layers)))}>
          Arrow
        </MenuAction>
        <MenuAction icon={<CircleIcon />} disabled={full} onClick={() => addAndClose(() => add(newShapeLayer("circle", design.layers)))}>
          Circle
        </MenuAction>
        </div>
      </FoldingMenu>
      <MediaPicker
        open={picking}
        onOpenChange={setPicking}
        showVideos={false}
        onSelectMedia={(url) => {
          setPicking(false)
          void run("Adding the picture…", async () => {
            addPicture(await pictureFromLibrary(projectId, url))
          })
        }}
      />
    </>
  )
}

/** Your own stickers, and any emoji typed in (part 11), under Sticker in the Add menu. */
function StickerField({
  onPicture,
  onEmoji,
}: {
  onPicture: (sticker: { mediaId: string; url: string; name: string }) => void
  onEmoji: (emoji: string) => void
}) {
  const [stickers, setStickers] = React.useState<Sticker[] | null>(null)
  const [typed, setTyped] = React.useState("")

  // Read when the row first opens.
  React.useEffect(() => {
    let live = true
    loadStickers()
      .then((answer) => live && setStickers(answer))
      .catch(() => live && setStickers([]))
    return () => {
      live = false
    }
  }, [])

  return (
    <div className="grid gap-3">
      {stickers === null ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" />
          Loading the stickers
        </p>
      ) : stickers.length ? (
        // As many 32px stickers to a row as the menu's width takes.
        <div className="grid grid-cols-[repeat(auto-fill,minmax(2rem,1fr))] gap-1">
          {stickers.map((sticker, index) =>
            sticker.kind === "emoji" ? (
              <Button
                key={`emoji-${index}`}
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Add ${sticker.emoji}`}
                onClick={() => onEmoji(sticker.emoji)}
              >
                <span className="text-xl">{sticker.emoji}</span>
              </Button>
            ) : (
              <Button
                key={sticker.mediaId}
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Add ${sticker.name}`}
                onClick={() => onPicture(sticker)}
              >
                <img src={sticker.url} alt="" className="size-7 object-contain" />
              </Button>
            )
          )}
        </div>
      ) : null}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const emoji = readEmoji(typed)
          if (!emoji) {
            showErrorToast("Type or paste one emoji.")
            return
          }
          setTyped("")
          onEmoji(emoji)
        }}
      >
        <Label htmlFor="thumbnail-emoji" className="sr-only">
          Emoji
        </Label>
        <Input id="thumbnail-emoji" value={typed} placeholder="Any emoji" onChange={(event) => setTyped(event.target.value)} />
        <Button type="submit" variant="outline" size="icon" aria-label="Add the emoji">
          <SmileIcon />
        </Button>
      </form>
    </div>
  )
}

/** One of your actors drawn into the thumbnail, cut out (part 19), under Actor in the Add menu. */
function ActorField({
  actors,
  picked,
  onPick,
  disabled,
  price,
  onAdd,
}: {
  actors: ActorItem[]
  picked: string
  onPick: (actorId: string) => void
  disabled: boolean
  price: string
  onAdd: (expression: string) => void
}) {
  const [expression, setExpression] = React.useState<string>(ACTOR_EXPRESSIONS[0])
  return (
    <div className="grid gap-2">
      <Label htmlFor="thumbnail-actor">Who</Label>
      <Select value={picked} onValueChange={onPick}>
        <SelectTrigger id="thumbnail-actor" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {actors.map((actor) => (
            <SelectItem key={actor.id} value={actor.id}>
              {actor.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Label htmlFor="thumbnail-expression">Looking</Label>
      <Input
        id="thumbnail-expression"
        list="thumbnail-expressions"
        value={expression}
        maxLength={120}
        onChange={(event) => setExpression(event.target.value)}
      />
      <datalist id="thumbnail-expressions">
        {ACTOR_EXPRESSIONS.map((one) => (
          <option key={one} value={one} />
        ))}
      </datalist>
      <Button type="button" variant="outline" disabled={disabled} onClick={() => onAdd(expression)}>
        <UserRoundIcon />
        Add the actor · {price}
      </Button>
    </div>
  )
}

/**
 * Five titles that go with the thumbnail without repeating it (part 20), under
 * Title in the Add menu (Tyler, 3 Dec 2026: "This block should be in the add
 * button dropdown"). The row's grey value is the title picked.
 */
function TitleField({ titles, onWritten }: { titles: string[] | null; onWritten: (titles: string[]) => void }) {
  const { open, run, busy, replaceRow } = useThumbnails()
  const writer = useWriter()
  if (!open) return null
  return (
    <div className="grid gap-2">
      <p className="text-muted-foreground">Titles that add to the thumbnail, never repeat it.</p>
      <Button
        type="button"
        variant="outline"
        // Two lines when its price makes it longer than the narrow menu.
        className="h-auto min-h-8 whitespace-normal"
        disabled={busy !== null}
        onClick={() =>
          void run("Writing titles…", async () => {
            onWritten(await writeTitles(open.id))
          })
        }
      >
        <WandSparklesIcon />
        {withEstimate("Write five titles", writer ? writerCostCents(writer, 3_500, 900) : null)}
      </Button>
      {titles?.length === 0 ? <p className="text-muted-foreground">Every title it wrote repeated the thumbnail. Try again.</p> : null}
      {titles?.map((title) => (
        <div key={title} className="flex items-start gap-1 rounded-md border bg-background p-2">
          <p className="min-w-0 flex-1">{title}</p>
          <Hint label="Copy">
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={`Copy "${title}"`}
              onClick={() => void navigator.clipboard.writeText(title)}
            >
              <CopyIcon />
            </Button>
          </Hint>
          <Hint label="Use this title">
            <Button
              type="button"
              size="icon-xs"
              variant={open.title === title ? "secondary" : "ghost"}
              aria-label={`Use "${title}"`}
              onClick={() =>
                void run("Saving the title…", async () => {
                  replaceRow(await pickThumbnailTitle(open.id, title))
                })
              }
            >
              <CheckIcon />
            </Button>
          </Hint>
        </div>
      ))}
    </div>
  )
}
