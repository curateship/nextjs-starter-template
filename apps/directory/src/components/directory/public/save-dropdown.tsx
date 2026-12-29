import * as React from "react"
import { BookmarkIcon, Loader2Icon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  createSavedList,
  getSaveErrorMessage,
  loadSaveState,
  setSaved,
  type SaveCollectionState,
} from "@/lib/api/directory/saves"
import { signInToFinish, takeUnfinished } from "@/lib/directory/after-sign-in"
import { setSavedMark, useSavedMark } from "@/lib/directory/saved-marks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { BoxProblem } from "@/components/shared/box-problem"

function isAuthenticationError(error: unknown) {
  return error instanceof Error && error.message.includes("AUTH_REQUIRED")
}


/** A visitor's saved lists for one thing, and a line to say under them. */
export type SaveMenuState = {
  lists: SaveCollectionState[]
  /** Said under the lists, such as what saving a property will email. */
  note?: string
}

/** A listing's save button. Its lists load only when opened, so personal saves never hold up a public page. */
export function SaveDropdown({
  listingId,
  listingTitle,
  overlay = false,
  className,
}: {
  listingId: string
  /** Named in the button, so a screen reader can tell one card's from the next. */
  listingTitle: string
  overlay?: boolean
  className?: string
}) {
  return (
    <SaveMenu
      id={listingId}
      title={listingTitle}
      overlay={overlay}
      className={className}
      load={() => loadSaveState(listingId).then((lists) => ({ lists }))}
      set={(collectionId, saved) =>
        setSaved({ listingId, collectionId, saved }).then((lists) => ({
          lists,
        }))
      }
      create={(name) =>
        createSavedList(listingId, name).then((lists) => ({ lists }))
      }
    />
  )
}

/**
 * The save button and its menu of the visitor's lists, for a listing or a
 * property (task real-estate/01, Part 39). What is saved decides the three
 * calls; the lists themselves are the same ones. The lists are read when the
 * menu is opened, and somebody signed out is sent to sign in. Back on the
 * page, the same menu opens by itself.
 *
 * The bookmark is an outline until the thing is in one of the lists, and
 * filled from then on (task polish/21, Part 16). `useSavedMark` asks which it
 * is once the page has drawn.
 */
export function SaveMenu({
  id,
  title,
  load: loadState,
  set,
  create: createList,
  overlay = false,
  className,
  words = false,
}: {
  /** The listing or property being saved. */
  id: string
  /** Named in the button, so a screen reader can tell one card's from the next. */
  title: string
  load: () => Promise<SaveMenuState>
  set: (collectionId: string, saved: boolean) => Promise<SaveMenuState>
  create: (name: string) => Promise<SaveMenuState>
  overlay?: boolean
  className?: string
  /** A button that says Save, then Saved, for a page with room. A card shows the icon alone. */
  words?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const [state, setLoaded] = React.useState<SaveMenuState | null>(null)
  const isSaved = useSavedMark(id)
  const collections = state?.lists ?? null
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState(false)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [name, setName] = React.useState("")
  const [creating, setCreating] = React.useState(false)
  const [createAttempted, setCreateAttempted] = React.useState(false)
  const button = React.useRef<HTMLButtonElement>(null)
  const nameId = React.useId()
  const nameProblem = createAttempted && !name.trim() ? "Give it a name." : undefined

  function setState(next: SaveMenuState) {
    setLoaded(next)
    setSavedMark(id, next.lists.some((list) => list.saved))
  }

  function load() {
    setLoading(true)
    setLoadError(false)
    void loadState()
      .then(setState)
      .catch((error) => {
        if (isAuthenticationError(error)) {
          signInToFinish("save", id)
          return
        }
        setLoadError(true)
        showErrorToast(getSaveErrorMessage(error))
      })
      .finally(() => setLoading(false))
  }

  // Back from signing in, the menu that sent the visitor there opens by
  // itself. It is read first, so nobody still signed out sees it open.
  const finish = React.useEffectEvent(() => {
    loadState()
      .then((next) => {
        setState(next)
        setOpen(true)
      })
      // Still signed out, or the read failed: the button is there to click again.
      .catch(() => undefined)
  })
  React.useEffect(() => {
    // A page can draw this button twice and hide one of them.
    if (button.current?.getClientRects().length && takeUnfinished("save", id)) finish()
  }, [id])

  function changeOpen(next: boolean) {
    setOpen(next)
    // Each opening starts with nothing marked.
    setCreateAttempted(false)
    if (next && !collections && !loading && !loadError) load()
  }

  async function toggle(collection: SaveCollectionState, next: boolean) {
    setBusyId(collection.id)
    try {
      setState(await set(collection.id, next))
    } catch (error) {
      if (isAuthenticationError(error)) {
        signInToFinish("save", id)
        return
      }
      showErrorToast(getSaveErrorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  async function create() {
    setCreateAttempted(true)
    if (!name.trim()) {
      // The reason is under the box, and the menu stays open.
      document.getElementById(nameId)?.focus()
      return
    }
    setCreating(true)
    try {
      setState(await createList(name))
      setName("")
      setCreateAttempted(false)
    } catch (error) {
      if (isAuthenticationError(error)) {
        signInToFinish("save", id)
        return
      }
      showErrorToast(getSaveErrorMessage(error))
    } finally {
      setCreating(false)
    }
  }

  const sortedCollections = [...(collections ?? [])].sort(
    (left, right) => Number(right.saved) - Number(left.saved)
  )
  const changingCollection = busyId !== null
  const buttonName = `${isSaved ? "Saved" : "Save"} ${title}`

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={changeOpen}>
      <DropdownMenuTrigger asChild>
        {words ? (
          <Button
            ref={button}
            type="button"
            variant="outline"
            aria-label={buttonName}
            className={className}
          >
            <BookmarkIcon className={cn(isSaved && "fill-current")} />
            {isSaved ? "Saved" : "Save"}
          </Button>
        ) : (
          <Button
            ref={button}
            type="button"
            size="icon"
            variant="ghost"
            aria-label={buttonName}
            // Read by a card that shows its bookmark on hover alone: a saved one stays.
            data-saved={isSaved || undefined}
            className={cn(
              "z-10 bg-transparent shadow-none hover:bg-transparent",
              // The line around the icon is what keeps an empty bookmark in
              // sight on a photo of its own colour.
              overlay
                ? "text-white [filter:drop-shadow(0_0_1px_rgb(0_0_0/0.9))_drop-shadow(0_1px_2px_rgb(0_0_0/0.5))] hover:text-white"
                : "[filter:drop-shadow(0_0_1px_var(--card))_drop-shadow(0_0_2px_var(--card))]",
              className
            )}
          >
            <BookmarkIcon className={cn("size-7", isSaved && "fill-current")} />
          </Button>
        )}
      </DropdownMenuTrigger>
      {open ? (
        <DropdownMenuContent
          align="end"
          className="w-52"
          onClick={(event) => event.stopPropagation()}
        >
          <DropdownMenuLabel>Save to</DropdownMenuLabel>
          {loading ? (
            <div className="flex min-h-12 items-center justify-center">
              <Loader2Icon
                className="size-4 animate-spin text-muted-foreground"
                aria-label="Loading saved lists"
              />
            </div>
          ) : loadError ? (
            <div className="grid min-h-16 content-center justify-items-center gap-2 px-2 text-center">
              <p className="text-xs text-destructive">
                Saved lists could not be loaded.
              </p>
              <Button type="button" size="sm" variant="outline" onClick={load}>
                Try again
              </Button>
            </div>
          ) : (
            sortedCollections.map((collection) => (
              <DropdownMenuCheckboxItem
                key={collection.id}
                checked={collection.saved}
                disabled={changingCollection || creating}
                className="pl-1.5 [&>span:first-child]:hidden"
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(checked) =>
                  void toggle(collection, checked === true)
                }
              >
                <BookmarkIcon
                  className={cn("size-4", collection.saved && "fill-current")}
                />
                <span className="min-w-0 flex-1 truncate">{collection.name}</span>
                {busyId === collection.id ? (
                  <Loader2Icon className="ml-auto size-3 animate-spin" />
                ) : null}
              </DropdownMenuCheckboxItem>
            ))
          )}

          {state?.note ? (
            <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
              {state.note}
            </p>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>New saved list</DropdownMenuLabel>
          <div
            className="flex gap-2 px-1.5 pb-1.5"
            onKeyDown={(event) => event.stopPropagation()}
          >
            <Input
              aria-label="New saved list name"
              id={nameId}
              aria-invalid={Boolean(nameProblem)}
              aria-describedby={nameProblem ? `${nameId}-problem` : undefined}
              placeholder="List name"
              maxLength={80}
              value={name}
              disabled={creating || changingCollection}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  void create()
                }
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={creating || changingCollection}
              aria-disabled={creating || changingCollection}
              aria-label="Create saved list"
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                void create()
              }}
            >
              {creating ? (
                <Loader2Icon className="animate-spin" />
              ) : (
                <PlusIcon />
              )}
            </Button>
          </div>
          {nameProblem ? (
            <div className="px-1.5 pb-1.5">
              <BoxProblem id={nameId} words={nameProblem} />
            </div>
          ) : null}
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  )
}
