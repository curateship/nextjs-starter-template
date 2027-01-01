import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { ArrowRightIcon } from "lucide-react"

import { SettingsLink } from "@/components/pomodoro/settings-link"
import { PageSearch } from "@/components/pomodoro/page-search"
import { PageButtons } from "@/components/pomodoro/page-buttons"
import { NameTag } from "@/components/pomodoro/name-tag"
import { FollowButton } from "@/components/pomodoro/follow-button"
import { EmptyLine } from "@/components/pomodoro/empty-line"
import { tapArea } from "@/lib/pomodoro/tap-area"
import { ProfilePhoto } from "@/components/pomodoro/profile-photo"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { plural } from "@/lib/format/plural"
import { pillTabsList, pillTabsTrigger } from "@/lib/pomodoro/pill-tabs"
import {
  USER_SEARCH_MAX_LENGTH,
  USER_SORT_LABELS,
  USER_SORTS,
  type UserSort,
} from "@/lib/pomodoro/user-directory"
import type { readUsersPage } from "@/lib/api/pomodoro/public-profile"
import { contentColumn } from "@/lib/pomodoro/content-column"

type UsersResult = Awaited<ReturnType<typeof readUsersPage>>
type DirectoryPerson = UsersResult["rows"][number]

/**
 * `/users`: every listed member, drawn to Tyler's design of
 * 8 Oct 2026. A search box and Most focused / Newest beside the title, then a
 * card per person: photo, name, handle and Follow along the top, the bio,
 * and the hours focused with View profile along the foot.
 *
 * Being here takes a second switch on top of having a page at all. A profile
 * somebody switched on but did not list is reachable by its address and
 * appears neither here nor in the sitemap, which is what keeps a public
 * directory a choice rather than a side effect.
 */
export function UsersPage({
  result,
  page,
  sort,
  search,
}: {
  result: UsersResult
  page: number
  sort: UserSort
  search: string
}) {
  const pages = Math.ceil(result.total / result.pageSize)
  const navigate = useNavigate({ from: "/users" })
  const [typed, setTyped] = React.useState(search)

  // The address carries the search, so a typed name is a link. Written a
  // moment after the last key, so typing a name is one load, not one per
  // letter. Any new search starts again at page one.
  React.useEffect(() => {
    const next = typed.trim()
    if (next === search) return
    const timer = window.setTimeout(() => {
      void navigate({
        search: (current) => ({
          ...(current.sort ? { sort: current.sort } : {}),
          ...(next ? { q: next } : {}),
        }),
        replace: true,
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [typed, search, navigate])

  return (
    <div className={`${contentColumn} flex flex-col gap-6 py-8`}>
      {/* The search and the order sit on the title's right, as the design
          draws them; the sentence under the title wraps to make room, and
          the pair drops under it only when the page is too narrow. */}
      <header className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="title-halo flex min-w-[18rem] flex-1 basis-0 flex-col gap-2">
          <h1 className="text-4xl font-bold tracking-tight">Users</h1>
          <p className="text-muted-foreground">
            Everyone who focuses here. Leave the list any time in{" "}
            <SettingsLink tab="public" />.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <PageSearch
            label="Search people"
            className="flex-1 sm:w-72 sm:flex-none"
            value={typed}
            maxLength={USER_SEARCH_MAX_LENGTH}
            placeholder="Search people"
            onChange={(event) => setTyped(event.target.value)}
          />
          <Tabs
            value={sort}
            onValueChange={(value) =>
              void navigate({
                search: (current) => ({
                  ...(value === "newest" || value === "online"
                    ? { sort: value }
                    : {}),
                  ...(current.q ? { q: current.q } : {}),
                }),
              })
            }
          >
            <TabsList aria-label="Order" className={pillTabsList}>
              {USER_SORTS.map((key) => (
                <TabsTrigger key={key} value={key} className={pillTabsTrigger}>
                  {USER_SORT_LABELS[key]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </header>

      {!result.rows.length && result.total > 0 ? (
        // A page number past the end, usually typed or from an old link.
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <p className="text-sm text-muted-foreground">
              There is nothing on page {page + 1}. The list has {pages}{" "}
              {pages === 1 ? "page" : "pages"}.
            </p>
            <Button asChild variant="outline" size="sm">
              {/* Keeps the order and the search, as the page buttons do. */}
              <Link
                from="/users"
                to="/users"
                search={(current) => ({
                  ...(current.sort ? { sort: current.sort } : {}),
                  ...(current.q ? { q: current.q } : {}),
                })}
              >
                Back to page 1
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : !result.rows.length && sort === "online" && !search ? (
        <Card>
          <CardContent className="py-6">
            <EmptyLine>
              Nobody listed is focusing right now. This shows people in the
              middle of a focus who turned on &ldquo;Focusing right now&rdquo;
              on their public page.
            </EmptyLine>
          </CardContent>
        </Card>
      ) : !result.rows.length && search ? (
        <Card>
          <CardContent className="py-6">
            <EmptyLine>
              Nobody listed matches &ldquo;{search}&rdquo;. The search looks at
              names and handles.
            </EmptyLine>
          </CardContent>
        </Card>
      ) : !result.rows.length ? (
        <Card>
          <CardContent className="py-6">
            <EmptyLine>
              Nobody is listed yet. Turn on &ldquo;List me on the Users
              page&rdquo; in <SettingsLink tab="public" /> to be the first.
            </EmptyLine>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {result.rows.map((person) => (
            <PersonCard key={person.handle} person={person} />
          ))}
        </div>
      )}

      {pages > 1 && result.rows.length ? (
        <PageButtons
          page={page}
          pages={pages}
          label="Pages of people"
          link={(to, children) => (
            // Keeps the order and the search, and changes only the page.
            <Link
              from="/users"
              to="/users"
              search={(current) => ({
                ...(current.sort ? { sort: current.sort } : {}),
                ...(current.q ? { q: current.q } : {}),
                ...(to > 0 ? { page: to } : {}),
              })}
            >
              {children}
            </Link>
          )}
        />
      ) : null}
    </div>
  )
}

/**
 * One person: photo, name (with YOU on your own card), handle and Follow
 * along the top; the bio; then a line across and the hours focused beside
 * View profile.
 */
function PersonCard({ person }: { person: DirectoryPerson }) {
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-[24px] border bg-[var(--p-surface)] p-6">
      <header className="flex items-center gap-4">
        <ProfilePhoto
          name={person.name}
          avatarUrl={person.avatarUrl}
          className="size-11 text-base"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-semibold leading-tight">
            <span className="truncate">{person.name}</span>
            {person.mine ? (
              <NameTag>You</NameTag>
            ) : null}
          </h2>
          <span className="truncate font-mono text-sm text-muted-foreground">
            /u/{person.handle}
          </span>
        </div>
        {person.mine ? null : (
          <CardFollow person={person} />
        )}
      </header>
      {/* Takes the spare height, so every card's foot sits on one line. */}
      <p className="line-clamp-2 flex-1 text-[15px] text-foreground/80">
        {person.bio ?? ""}
      </p>
      <footer className="flex flex-wrap items-center gap-3 border-t pt-4">
        {/* Null means they keep their figures private, so the figure is left
            off rather than printing a nought beside their name. */}
        {person.focusHours !== null ? (
          <p className="flex items-baseline gap-2">
            <b className="text-lg font-semibold">
              {person.focusHours.toLocaleString()}
            </b>
            <span className="font-mono text-sm text-muted-foreground">
              {plural(person.focusHours, "hour")} focused
            </span>
          </p>
        ) : null}
        <Link
          to="/u/$handle"
          params={{ handle: person.handle }}
          aria-label={`View ${person.name}'s profile`}
          className={`${tapArea} ml-auto flex items-center gap-1 text-[15px] text-[var(--p-accent-2)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
        >
          View profile
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
      </footer>
    </article>
  )
}

/** Null for a signed-out reader, whose Follow opens the log in page. */
function CardFollow({ person }: { person: DirectoryPerson }) {
  const [following, setFollowing] = React.useState(person.following)
  return (
    <FollowButton handle={person.handle} name={person.name} following={following ?? "signed-out"} onFollowing={setFollowing} />
  )
}
