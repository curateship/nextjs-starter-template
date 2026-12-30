import { sql, type SQL } from "drizzle-orm"

import { personFullName, type PhotoFocus } from "@/lib/directory-people/person-fields"
import { db, type CustomShellDb } from "@/server/db"
import { peopleAtListingOrder } from "@/server/directory-people/cards"
import { personNamePattern } from "@/server/directory-people/people"

/**
 * People on the directory's own lists (task people/01, Parts 39 and 40): a
 * place found by the name of somebody there, "Dr. Anna Lee works here" on its
 * card, and up to three faces. Only for a visitor who may see people, which
 * whoever calls these has asked already.
 */

/** A face on a listing's card. Drawn, never clicked, because the whole card is one link. */
export type PersonFace = { firstName: string; lastName: string; photo: string; photoFocus: PhotoFocus }

const FACES = 3

const listOf = (ids: readonly string[]) => sql.join(ids.map((id) => sql`${id}`), sql`, `)

/** Somebody published with these words in their name is at the listing. For a query over `directory_listings`. */
export function somebodyWorksHere(query: string): SQL {
  return sql`exists (
    select 1 from directory_person_places spot
    join directory_people person on person.id = spot.person_id and person.status = 'published'
    where spot.listing_id = "directory_listings"."id" and person.search_text like ${personNamePattern(query)}
  )`
}

/** "Dr. Anna Lee works here", for each of these listings where the words found somebody. */
export async function whoWorksHere(
  siteId: string,
  listingIds: readonly string[],
  query: string,
  database: CustomShellDb = db
): Promise<Map<string, string>> {
  if (!listingIds.length || !query.trim()) return new Map()
  const result = await database.execute(sql`
    select spot.listing_id as "listingId",
      person.name_before as "nameBefore", person.first_name as "firstName", person.last_name as "lastName", person.name_after as "nameAfter"
    from directory_person_places spot
    join directory_people person on person.id = spot.person_id and person.status = 'published'
    where spot.workspace_id = ${siteId}
      and spot.listing_id in (${listOf(listingIds)})
      and person.search_text like ${personNamePattern(query)}
    order by spot.listing_id, ${peopleAtListingOrder}
  `)
  const names = new Map<string, string[]>()
  for (const row of result.rows as ({ listingId: string } & Parameters<typeof personFullName>[0])[]) {
    names.set(row.listingId, [...(names.get(row.listingId) ?? []), personFullName(row)])
  }
  return new Map(
    [...names].map(([id, found]) => {
      if (found.length === 1) return [id, `${found[0]} works here`]
      return [id, found.length === 2 ? `${found[0]} and ${found[1]} work here` : `${found[0]} and ${found.length - 1} more work here`]
    })
  )
}

/** Up to three people with a photo at each listing, and how many others are there, in one read for the whole page. */
async function facesAt(siteId: string, listingIds: readonly string[], database: CustomShellDb) {
  const result = await database.execute(sql`
    select * from (
      select spot.listing_id as "listingId",
        person.first_name as "firstName", person.last_name as "lastName", person.photo as "photo",
        person.photo_focus_x as "x", person.photo_focus_y as "y",
        count(*) over (partition by spot.listing_id)::int as "everybody",
        row_number() over (partition by spot.listing_id order by (person.photo <> '') desc, ${peopleAtListingOrder})::int as "place"
      from directory_person_places spot
      join directory_people person on person.id = spot.person_id and person.status = 'published'
      where spot.workspace_id = ${siteId} and spot.listing_id in (${listOf(listingIds)})
    ) ranked
    where "place" <= ${FACES} and "photo" <> ''
    order by "listingId", "place"
  `)
  const found = new Map<string, { faces: PersonFace[]; everybody: number }>()
  type Row = { listingId: string; firstName: string; lastName: string; photo: string; x: number | null; y: number | null; everybody: number }
  for (const { listingId, everybody, x, y, ...face } of result.rows as Row[]) {
    const at = found.get(listingId) ?? { faces: [], everybody }
    at.faces.push({
      firstName: face.firstName,
      lastName: face.lastName,
      photo: face.photo,
      photoFocus: x === null || y === null ? null : { x, y },
    })
    found.set(listingId, at)
  }
  return found
}

/**
 * Cards with who is there, read after the page's cache like the Deal tags.
 * Unchanged when `open` is false. The map's pins ask for no faces.
 */
export async function withPeopleOnCards<Card extends { id: string }>(
  siteId: string,
  cards: Card[],
  options: { open: boolean; faces: boolean; search?: string },
  database: CustomShellDb = db
): Promise<(Card & { faces?: PersonFace[]; morePeople?: number; worksHere?: string })[]> {
  if (!options.open || !cards.length) return cards
  const ids = cards.map((card) => card.id)
  const [faces, names] = await Promise.all([
    options.faces ? facesAt(siteId, ids, database) : null,
    whoWorksHere(siteId, ids, options.search ?? "", database),
  ])
  return cards.map((card) => {
    const there = faces?.get(card.id)
    const worksHere = names.get(card.id)
    if (!there && !worksHere) return card
    return {
      ...card,
      ...(there ? { faces: there.faces, morePeople: there.everybody - there.faces.length } : {}),
      ...(worksHere ? { worksHere } : {}),
    }
  })
}
