import * as React from "react"
import { DndContext, closestCenter, type Announcements } from "@dnd-kit/core"
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, GripVerticalIcon, Loader2Icon, PlusIcon, XIcon } from "lucide-react"

import { reorderByDrag, useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { focusRing, focusRingInset } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { POST_STAGE_LABELS, type PostStage } from "@/lib/posts/post-stages"
import { cn } from "@/lib/utils"

/**
 * Posts somebody puts in order: a series' own, and the ones picked for a home
 * page row (task posts/01, Parts 6 and 57). A list dragged by the grip or
 * moved one place with the arrows, and the search that finds one more.
 */

export type OrderedPost = { id: string; title: string; stage: PostStage }

export function PostOrderList<Post extends OrderedPost>({
  id,
  posts,
  busy,
  onOrder,
  onOpen,
  onRemove,
  removeLabel,
}: {
  /** Names the list for the drag helper, which wants the same id on the server and in the browser. */
  id: string
  posts: Post[]
  busy: boolean
  onOrder: (posts: Post[]) => void
  onOpen?: (post: Post) => void
  onRemove: (post: Post) => void
  removeLabel: (post: Post) => string
}) {
  const sensors = useNavSensors()
  const ids = posts.map((post) => post.id)
  const titleOf = (key: string | number) => posts.find((post) => post.id === String(key))?.title ?? "The post"
  const placeOf = (key: string | number) => ids.indexOf(String(key)) + 1
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}, number ${placeOf(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)} is over number ${placeOf(over.id)}.` : undefined),
    onDragEnd: ({ active, over }) =>
      over ? `${titleOf(active.id)} dropped at number ${placeOf(over.id)}.` : `${titleOf(active.id)} dropped where it was.`,
    onDragCancel: ({ active }) => `${titleOf(active.id)} put back where it was.`,
  }
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements }}
      onDragEnd={(event) => {
        const next = reorderByDrag(posts, ids, event)
        if (next) onOrder(next)
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="grid gap-2">
          {posts.map((post, index) => (
            <OrderedPostRow
              key={post.id}
              post={post}
              position={index + 1}
              last={index === posts.length - 1}
              busy={busy}
              onOpen={onOpen ? () => onOpen(post) : undefined}
              onMove={(by) => onOrder(arrayMove(posts, index, index + by))}
              onRemove={() => onRemove(post)}
              removeLabel={removeLabel(post)}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

function OrderedPostRow({
  post,
  position,
  last,
  busy,
  onOpen,
  onMove,
  onRemove,
  removeLabel,
}: {
  post: OrderedPost
  position: number
  last: boolean
  busy: boolean
  onOpen?: () => void
  onMove: (by: 1 | -1) => void
  onRemove: () => void
  removeLabel: string
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(post.id)
  const words = (
    <>
      <span className="line-clamp-2 text-sm font-medium">
        <span className="text-muted-foreground tabular-nums">{position}.</span> {post.title}
      </span>
      {post.stage === "published" ? null : (
        <span className="truncate text-xs text-muted-foreground">{POST_STAGE_LABELS[post.stage]}, so readers don't see it</span>
      )}
    </>
  )
  return (
    <li ref={setNodeRef} style={style} className="flex min-w-0 flex-wrap items-center gap-1 rounded-lg border bg-background p-1.5">
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move ${post.title}, number ${position}`}
        className={cn(
          "flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground active:cursor-grabbing",
          focusRing
        )}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      {onOpen ? (
        <button
          type="button"
          className={cn("grid min-w-0 flex-1 basis-26 cursor-pointer rounded-sm text-left hover:underline", focusRingInset)}
          onClick={onOpen}
        >
          {words}
        </button>
      ) : (
        <span className="grid min-w-0 flex-1 basis-26">{words}</span>
      )}
      {/* In a narrow panel the buttons go on a line of their own, so the title keeps its room. */}
      <span className="ml-auto flex shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy || position === 1}
          aria-label={`Move ${post.title} up`}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy || last}
          aria-label={`Move ${post.title} down`}
          onClick={() => onMove(1)}
        >
          <ArrowDownIcon className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <XIcon className="size-4" />
        </Button>
      </span>
    </li>
  )
}

/** "Add a post": a search over the site's posts by title. */
export function FindPost<Post extends OrderedPost>({
  id,
  open,
  onOpenChange,
  busy,
  picked,
  find,
  onPick,
  note,
  nothing,
}: {
  id: string
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: boolean
  /** The ones already in the list, ticked and not offered again. */
  picked: string[]
  find: (query: string) => Promise<Post[]>
  onPick: (post: Post) => void
  /** The small line under a title. */
  note: (post: Post, picked: boolean) => string
  /** With nothing typed and nothing to offer. */
  nothing: string
}) {
  const [query, setQuery] = React.useState("")
  const [results, setResults] = React.useState<Post[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tries, setTries] = React.useState(0)
  const latestFind = React.useRef(find)
  React.useLayoutEffect(() => {
    latestFind.current = find
  })

  React.useEffect(() => {
    if (!open) return
    let cancelled = false
    const timer = setTimeout(
      () =>
        latestFind.current(query).then(
          (found) => {
            if (cancelled) return
            setResults(found)
            setError(null)
          },
          (failure: unknown) => {
            if (!cancelled) setError(getPostErrorMessage(failure))
          }
        ),
      query ? SEARCH_SETTLE_MS : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query, tries])

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="w-fit" disabled={busy}>
          <PlusIcon className="size-4" />
          Add a post
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="start" collisionPadding={8}>
        <div className="grid gap-2">
          <Label htmlFor={id}>Find a post</Label>
          <Input id={id} value={query} placeholder="Search by title…" onChange={(event) => setQuery(event.target.value)} />
          {error ? (
            <ErrorRow
              message={error}
              className="py-3"
              onRetry={() => {
                setError(null)
                setResults(null)
                setTries((count) => count + 1)
              }}
            />
          ) : results === null ? (
            <div className="flex h-16 items-center justify-center">
              <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
            </div>
          ) : results.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              {query.trim() ? "No post on this site matches that title." : nothing}
            </p>
          ) : (
            <ScrollArea viewportClassName="max-h-64">
              <ul className="grid gap-1">
                {results.map((post) => {
                  const inIt = picked.includes(post.id)
                  return (
                    <li key={post.id}>
                      <button
                        type="button"
                        disabled={inIt || busy}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-60",
                          focusRing
                        )}
                        onClick={() => onPick(post)}
                      >
                        <CheckIcon className={cn("size-4 shrink-0", !inIt && "invisible")} aria-hidden />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate">{post.title}</span>
                          <span className="truncate text-xs text-muted-foreground">{note(post, inIt)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
