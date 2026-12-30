import type * as React from "react"
import { Loader2Icon, SearchIcon } from "lucide-react"

import { HeroPlaceBox } from "@/components/directory/public/hero-place-box"
import { useNearPlace } from "@/components/directory/public/use-near-place"
import { PublicHeroBand, PublicHeroBar, PublicHeroBarDivider } from "@/components/shared/public-hero-band"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { PeoplePageSearch } from "@/lib/directory-people/people-page"
import { DEFAULT_DIRECTORY_NEAR_RADIUS_KM } from "@/lib/directory/public-search"
import { useSearchBoxText } from "@/lib/nav/list-search"

/**
 * The band at the top of the People page and a role's page (task people/01,
 * Parts 8, 26 and 28): the trail, the name, the line under it, and one bar to
 * search by name and by place. A place only orders the list, nearest first. It
 * leaves nobody out, because plenty of people have no place at all.
 */
export function PeopleHero({
  crumbs,
  title,
  intro,
  searchLabel,
  actions,
  current,
  onSearchChange,
  onNearChange,
  onNearClear,
}: {
  crumbs: React.ReactNode
  title: string
  intro: string
  /** "Search people", or "Search dentists" on a role's page. */
  searchLabel: string
  actions?: React.ReactNode
  current: PeoplePageSearch
  onSearchChange: (value: string) => void
  onNearChange: (near: string, place: string) => void
  onNearClear: () => void
}) {
  const [text, setText] = useSearchBoxText(current.q ?? "", onSearchChange)
  const picker = useNearPlace({ radius: DEFAULT_DIRECTORY_NEAR_RADIUS_KM, onNearChange })

  return (
    <PublicHeroBand>
      {crumbs}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-4xl font-bold tracking-tight wrap-anywhere md:text-5xl">{title}</h1>
          {intro ? <p className="text-base text-muted-foreground">{intro}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      {/* The typed words are handed over straight away, because somebody who pressed Enter has finished typing. */}
      <PublicHeroBar onSubmit={() => onSearchChange(text)}>
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={searchLabel}
            aria-label={searchLabel}
            className="border-0 pl-9 text-base shadow-none focus-visible:ring-0"
          />
        </div>
        <PublicHeroBarDivider />
        <HeroPlaceBox id="people-place" picker={picker} />
        <Button
          type="submit"
          disabled={picker.searching}
          onClick={() => {
            // Submitting hands over the words, so only a typed place is left to look up.
            if (picker.place.trim()) void picker.searchPlace()
          }}
        >
          {picker.searching ? <Loader2Icon className="animate-spin" /> : null}
          Search
        </Button>
      </PublicHeroBar>

      {picker.message ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {picker.message}
        </p>
      ) : null}
      {current.near ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>Measured from {current.place ?? "your location"}. People with no place on the map come last.</span>
          <Button type="button" variant="ghost" size="sm" onClick={onNearClear}>
            Clear location
          </Button>
        </p>
      ) : null}
    </PublicHeroBand>
  )
}
