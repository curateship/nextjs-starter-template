import { SearchIcon } from "lucide-react"

import { DirectoryBreadcrumbs, type Crumb } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { DirectoryPagination } from "@/components/directory/public/directory-pagination"
import { PostGrid } from "@/components/posts/public/post-grid"
import { PublicHeroBand } from "@/components/shared/public-hero-band"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { PublicPostsPage } from "@/lib/api/posts/public"
import { useSearchBoxText } from "@/lib/nav/list-search"
import { PUBLIC_POST_SORT_LABELS, PUBLIC_POST_SORTS } from "@/lib/posts/post-sort"
import { publicPostsHref, type PublicPostsSearch } from "@/lib/posts/public-posts-search"

/** Radix refuses an empty value, so "any" stands for nothing picked. */
const ANY = "any"

/**
 * The Posts page and a kind's own page: the band with its name, a search box
 * and what narrows the list, then the posts (task posts/01, Parts 49 to 53
 * and 55). Everything picked is in the address.
 */
export function PostsListPage({
  data,
  search,
  path,
  onSearch,
}: {
  data: PublicPostsPage
  /** The address as it stands. A kind's own page has no `kind` in it. */
  search: PublicPostsSearch
  path: string
  onSearch: (search: PublicPostsSearch) => void
}) {
  const { site, pageName, pageLine, kind, posts, total, page, pageSize } = data
  // Page 3 of the old list is nowhere in the new one, so a change starts it again.
  const change = (patch: Partial<PublicPostsSearch>) => onSearch({ ...search, page: undefined, ...patch })
  const [text, setText] = useSearchBoxText(search.q ?? "", (q) => change({ q: q || undefined }))
  const narrowed = Boolean(search.q || search.category || search.kind)
  const crumbs: Crumb[] = [
    { label: site.name, home: true },
    ...(kind ? [{ label: pageName, posts: true }, { label: kind.name }] : [{ label: pageName }]),
  ]
  return (
    <DirectoryFrame
      hero={
        <PublicHeroBand>
          <DirectoryBreadcrumbs crumbs={crumbs} inBand />
          <div className="flex flex-col gap-2">
            <h1 className="text-4xl font-bold tracking-tight wrap-anywhere md:text-5xl">{kind ? kind.name : pageName}</h1>
            {pageLine && !kind ? <p className="text-base text-muted-foreground">{pageLine}</p> : null}
          </div>
          <form
            role="search"
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              change({ q: text.trim() || undefined })
            }}
          >
            <div className="relative w-full sm:w-72">
              <SearchIcon
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={text}
                maxLength={120}
                onChange={(event) => setText(event.target.value)}
                placeholder="Search posts"
                aria-label="Search posts"
                className="bg-background pl-9"
              />
            </div>
            <Pick
              label="Category"
              any="All categories"
              value={search.category}
              choices={data.categories}
              onPick={(category) => change({ category })}
            />
            {kind ? null : (
              <Pick label="Type" any="All types" value={search.kind} choices={data.kinds} onPick={(next) => change({ kind: next })} />
            )}
            <Select
              value={search.sort ?? "newest"}
              onValueChange={(sort) => change({ sort: sort === "most-read" ? "most-read" : undefined })}
            >
              <SelectTrigger aria-label="Order" className="bg-background">
                <SelectValue>{PUBLIC_POST_SORT_LABELS[search.sort ?? "newest"]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PUBLIC_POST_SORTS.map((sort) => (
                  <SelectItem key={sort} value={sort}>
                    {PUBLIC_POST_SORT_LABELS[sort]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </form>
        </PublicHeroBand>
      }
    >
      {posts.length ? (
        <PostGrid posts={posts} siteName={site.name} emptyMessage="" look={data.look} lead={data.lead} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-6">
            <p className="text-center text-sm text-muted-foreground">
              {/* Past the last page is not the same as no posts at all. */}
              {total ? "There are no posts on this page." : narrowed ? "No posts match that." : "Nothing has been posted yet."}
            </p>
            {!total && narrowed ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => change({ q: undefined, category: undefined, kind: undefined })}
              >
                Clear filters
              </Button>
            ) : null}
          </CardContent>
        </Card>
      )}
      <DirectoryPagination
        page={page}
        pageSize={pageSize}
        total={total}
        hrefForPage={(next) => publicPostsHref(path, { ...search, page: next })}
        label="Post pages"
      />
    </DirectoryFrame>
  )
}

/** One thing to narrow by. With nothing to offer there is no button. */
function Pick({
  label,
  any,
  value,
  choices,
  onPick,
}: {
  label: string
  any: string
  value: string | undefined
  choices: { name: string; slug: string }[]
  onPick: (slug: string | undefined) => void
}) {
  if (!choices.length && !value) return null
  // An address naming something with no post left still says what it is set to.
  const missing = value && !choices.some((choice) => choice.slug === value)
  return (
    <Select value={value ?? ANY} onValueChange={(next) => onPick(next === ANY ? undefined : next)}>
      <SelectTrigger aria-label={label} className="max-w-52 bg-background">
        {/* Said outright, because a list that has not been opened yet has no words to give. */}
        <SelectValue>{value ? (choices.find((choice) => choice.slug === value)?.name ?? value) : any}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{any}</SelectItem>
        {missing ? <SelectItem value={value}>{value}</SelectItem> : null}
        {choices.map((choice) => (
          <SelectItem key={choice.slug} value={choice.slug}>
            {choice.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
