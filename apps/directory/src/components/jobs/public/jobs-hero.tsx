import type * as React from "react"
import { SearchIcon } from "lucide-react"

import { PublicHeroBand, PublicHeroBar } from "@/components/shared/public-hero-band"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { PageWords } from "@/lib/directory/page-words"
import { useSearchBoxText } from "@/lib/nav/list-search"

/**
 * The band at the top of the Jobs page: where the page sits, its name, the
 * line under it, and the search box. The band is the one the directory, Events
 * and Deals pages use. The filters come with task jobs/01, Part 23.
 *
 * What is typed writes to the address, so a narrowed page survives a reload
 * and can be sent to somebody.
 */
export function JobsHero({
  crumbs,
  words,
  search,
  onSearchChange,
}: {
  /** The breadcrumbs, drawn inside the band above the title. */
  crumbs: React.ReactNode
  words: PageWords
  search: string
  onSearchChange: (value: string) => void
}) {
  const [text, setText] = useSearchBoxText(search, onSearchChange)
  return (
    <PublicHeroBand>
      {crumbs}
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{words.title}</h1>
        <p className="text-base text-muted-foreground">{words.intro}</p>
      </div>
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
            placeholder="Search jobs or places"
            aria-label="Search jobs or places"
            className="border-0 pl-9 text-base shadow-none focus-visible:ring-0"
          />
        </div>
        <Button type="submit">Search</Button>
      </PublicHeroBar>
    </PublicHeroBand>
  )
}
