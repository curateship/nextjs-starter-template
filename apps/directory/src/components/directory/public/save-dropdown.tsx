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
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

function isAuthenticationError(error: unknown) {
  return error instanceof Error && error.message.includes("AUTH_REQUIRED")
}

function signInForCurrentPage() {
  const redirect = `${window.location.pathname}${window.location.search}`
  window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}`)
}

/** A visitor's saved lists for one thing, and a line to say under them. */
export type SaveMenuState = {
  lists: SaveCollectionState[]
  /** Said under the lists, such as what saving a property will email. */
  note?: string
}

/** A listing's save button. Loads only when opened, so personal saves never hold up a public page. */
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
 * calls; the lists themselves are the same ones. Nothing is read until the
 * menu is opened, and somebody signed out is sent to sign in.
 */
export function SaveMenu({
  title,
  load: loadState,
  set,
  create: createList,
  overlay = false,
  className,
  words = false,
}: {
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
  const [state, setState] = React.useState<SaveMenuState | null>(null)
  const collections = state?.lists ?? null
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState(false)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [name, setName] = React.useState("")
  const [creating, setCreating] = React.useState(false)
  const [createAttempted, setCreateAttempted] = React.useState(false)

  function load() {
    setLoading(true)
    setLoadError(false)
    void loadState()
      .then(setState)
      .catch((error) => {
        if (isAuthenticationError(error)) {
          signInForCurrentPage()
          return
        }
        setLoadError(true)
        showErrorToast(getSaveErrorMessage(error))
      })
      .finally(() => setLoading(false))
  }

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next && !collections && !loading && !loadError) load()
  }

  async function toggle(collection: SaveCollectionState, next: boolean) {
    setBusyId(collection.id)
    try {
      setState(await set(collection.id, next))
    } catch (error) {
      if (isAuthenticationError(error)) {
        signInForCurrentPage()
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
      showErrorToast("Give the saved list a name.")
      return
    }
    setCreating(true)
    try {
      setState(await createList(name))
      setName("")
      setCreateAttempted(false)
    } catch (error) {
      if (isAuthenticationError(error)) {
        signInForCurrentPage()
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
  const isSaved = sortedCollections.some((collection) => collection.saved)

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={changeOpen}>
      <DropdownMenuTrigger asChild>
        {words ? (
          <Button
            type="button"
            variant="outline"
            aria-label={`${isSaved ? "Saved" : "Save"} ${title}`}
            className={className}
          >
            <BookmarkIcon className={cn(isSaved && "fill-current")} />
            {isSaved ? "Saved" : "Save"}
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Save ${title}`}
            className={cn(
              "z-10 bg-transparent shadow-none hover:bg-transparent",
              overlay && "text-white drop-shadow-sm hover:text-white",
              className
            )}
          >
            <BookmarkIcon className="size-7 fill-current" />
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
              aria-invalid={createAttempted && !name.trim()}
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
              aria-disabled={creating || changingCollection || !name.trim()}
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
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  )
}
