import { Link } from "@tanstack/react-router"

import { ConfirmedBadge } from "@/components/directory-people/public/confirmed-badge"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { SpotlightRowData } from "@/lib/directory/front-page-row-data"

/** One person, large, on the home page (task people/01, Part 47). */
export function PersonSpotlight({ person, tagline, words }: SpotlightRowData) {
  const line = [person.role?.name, person.place].filter(Boolean).join(", ")
  return (
    <Card className="grid w-full gap-0 overflow-hidden py-0 text-left md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <PersonPhoto
        person={person}
        color={person.role?.color}
        sizes="(min-width: 768px) 460px, 100vw"
        className="aspect-[4/3] w-full text-7xl md:aspect-square"
      />
      <div className="grid content-center justify-items-start gap-3 p-6 md:p-8 lg:p-10">
        <div className="grid gap-1">
          <h3 className="text-2xl font-semibold text-balance wrap-anywhere">
            {person.name}
            {person.confirmed ? (
              <>
                {" "}
                <ConfirmedBadge />
              </>
            ) : null}
          </h3>
          {line ? <p className="text-muted-foreground wrap-break-word">{line}</p> : null}
        </div>
        {tagline ? <p className="font-medium wrap-break-word">{tagline}</p> : null}
        {words ? <p className="max-w-prose wrap-break-word">{words}</p> : null}
        <Button asChild variant="outline">
          <Link to="/people/$slug" params={{ slug: person.slug }}>
            Read about {person.name}
          </Link>
        </Button>
      </div>
    </Card>
  )
}
