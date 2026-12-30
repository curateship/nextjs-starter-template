import { Link } from "@tanstack/react-router"

import { ConfirmedBadge } from "@/components/directory-people/public/confirmed-badge"
import { SavePerson } from "@/components/directory-people/public/save-person"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { CategoryPill } from "@/components/shared/card-chips"
import type { PersonCardStyle } from "@/lib/directory-people/person-fields"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { publicGridColumnsClassName } from "@/lib/layout/grid-columns"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { cn } from "@/lib/utils"

/**
 * People as visitors meet them everywhere on the site (task people/01, Parts
 * 19 to 22): tall portraits, squares or a compact list, whichever the role or
 * the site picked. The whole card is the link.
 *
 * `showRole` names the main role, for a list that mixes roles. Under a role's
 * own heading it would be the same word on every card.
 */
export function PersonCards({
  people,
  style,
  showRole = false,
  columns,
  className,
}: {
  people: PublicPersonCard[]
  style: PersonCardStyle
  showRole?: boolean
  /** A home page row's own choice. Left out, four across on a computer. */
  columns?: number
  className?: string
}) {
  if (style === "list") {
    return (
      <ul className={cn("grid w-full gap-2.5 md:grid-cols-2", className)} style={{ columnGap: pageGutter }}>
        {people.map((person) => (
          <li key={person.id} className="min-w-0">
            <PersonRow person={person} showRole={showRole} boxed save />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul
      // Two across on a phone, which is what keeps a tall portrait from filling the whole screen.
      className={cn("grid w-full grid-cols-2", publicGridColumnsClassName(columns, "sm:grid-cols-3 lg:grid-cols-4"), className)}
      style={{ gap: pageGutter }}
    >
      {people.map((person) => (
        <li key={person.id} className="min-w-0">
          <PersonCard person={person} tall={style === "portrait"} showRole={showRole} />
        </li>
      ))}
    </ul>
  )
}

/** "Chef", "Harbour Table and 2 more", and the one short answer their role shows. */
function CardLines({ person, showRole, showPlace = true }: { person: PublicPersonCard; showRole: boolean; showPlace?: boolean }) {
  const place = !showPlace ? "" : person.morePlaces ? `${person.place} and ${person.morePlaces} more` : person.place
  return (
    <>
      {showRole && person.role ? <span className="text-sm text-muted-foreground">{person.role.name}</span> : null}
      {place ? <span className="text-sm text-muted-foreground wrap-break-word">{place}</span> : null}
      {person.fact ? (
        <span className="text-sm font-medium text-green-800 wrap-break-word dark:text-green-400">{person.fact}</span>
      ) : null}
      {person.distance ? <span className="text-sm text-muted-foreground">{person.distance}</span> : null}
    </>
  )
}

function PersonName({ person, className }: { person: PublicPersonCard; className?: string }) {
  return (
    <h3 className={cn("font-semibold text-balance wrap-break-word", className)}>
      <Link
        to="/people/$slug"
        params={{ slug: person.slug }}
        className={cn("rounded-sm after:absolute after:inset-0 group-hover:underline", focusRing)}
      >
        {person.name}
      </Link>
      {person.confirmed ? (
        <>
          {" "}
          <ConfirmedBadge />
        </>
      ) : null}
    </h3>
  )
}

function PersonCard({ person, tall, showRole }: { person: PublicPersonCard; tall: boolean; showRole: boolean }) {
  return (
    <article className={cn("group relative grid gap-2.5", publicCardHover)}>
      <div className="relative">
        <PersonPhoto
          person={person}
          color={person.role?.color}
          sizes="(min-width: 1024px) 270px, (min-width: 640px) 33vw, 50vw"
          className={cn("w-full rounded-xl text-4xl sm:text-5xl", tall ? "aspect-[3/4]" : "aspect-square")}
        />
        {person.featured || person.isNew ? (
          <div className="absolute top-2.5 left-2.5 flex max-w-[calc(100%-3.5rem)] flex-wrap gap-1.5">
            {person.featured ? <CategoryPill name="Featured" /> : null}
            {person.isNew ? <CategoryPill name="New" /> : null}
          </div>
        ) : null}
        <SavePerson
          personId={person.id}
          name={person.name}
          overlay={Boolean(person.photo)}
          className="absolute top-1.5 right-1.5"
        />
      </div>
      <div className="grid gap-0.5">
        <PersonName person={person} />
        <CardLines person={person} showRole={showRole} />
      </div>
    </article>
  )
}

/** One person in a line: the compact list, the people at a place, and the cards behind a map pin. */
export function PersonRow({
  person,
  showRole = false,
  showPlace = true,
  boxed = false,
  save = false,
}: {
  person: PublicPersonCard
  showRole?: boolean
  /** False under a heading that names the place already. */
  showPlace?: boolean
  boxed?: boolean
  save?: boolean
}) {
  return (
    <article
      className={cn(
        "group relative flex min-w-0 items-center gap-3.5",
        boxed ? `rounded-xl border bg-card p-3 text-card-foreground ${publicCardHover}` : null
      )}
    >
      <PersonPhoto person={person} color={person.role?.color} sizes="56px" className="size-14 rounded-full text-lg" />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <PersonName person={person} />
        <CardLines person={person} showRole={showRole} showPlace={showPlace} />
      </div>
      {person.featured || person.isNew ? (
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row">
          {person.featured ? <CategoryPill name="Featured" tone="plain" /> : null}
          {person.isNew ? <CategoryPill name="New" tone="plain" /> : null}
        </div>
      ) : null}
      {save ? <SavePerson personId={person.id} name={person.name} className="shrink-0" /> : null}
    </article>
  )
}
