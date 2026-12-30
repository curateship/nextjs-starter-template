import { PersonPhoto } from "@/components/directory-people/person-photo"
import type { PersonFace } from "@/lib/api/directory/public"
import { personName } from "@/lib/directory-people/person-fields"

/**
 * Up to three small round photos of the people at a listing, then "+2" (task
 * people/01, Part 39). Drawn and never clicked, because the card around them is
 * one link. A screen reader hears the names instead.
 */
export function ListingFaces({ faces, more }: { faces: PersonFace[]; more: number }) {
  const names = [...faces.map(personName), ...(more ? [`${more} more`] : [])]
  const said = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]
  return (
    <div className="flex items-center gap-1.5">
      <span className="sr-only">With {said}</span>
      <span aria-hidden="true" className="flex -space-x-1.5">
        {faces.map((face, index) => (
          <PersonPhoto
            key={index}
            person={face}
            sizes="28px"
            className="size-7 rounded-full ring-2 ring-card"
          />
        ))}
      </span>
      {more ? (
        <span aria-hidden="true" className="text-xs text-muted-foreground">
          +{more}
        </span>
      ) : null}
    </div>
  )
}
