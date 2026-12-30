import { and, eq, ne } from "drizzle-orm"

import { cleanOtherNames, personFullName, personName, readPersonStatus, type PersonStatus } from "@/lib/directory-people/person-fields"
import { personMatchKinds, samePersonKeys, type SamePersonInput } from "@/lib/directory-people/same-person"
import type { DuplicateMatchKind } from "@/lib/directory/submission-duplicates"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople } from "@/server/directory-people/schema"

/** Somebody already on the site who looks like the person being typed. */
export type SamePerson = {
  id: string
  name: string
  slug: string
  status: PersonStatus
  matched: DuplicateMatchKind[]
  /** They asked for their page to come down, and it did. */
  askedDownAt: Date | null
}

const MOST = 3

/** The people of this site who look like somebody, strongest match first (task people/01, Part 13). It only warns. */
export async function peopleLike(
  workspaceId: string,
  typed: SamePersonInput,
  exceptId: string | null = null,
  database: CustomShellDb = db
): Promise<SamePerson[]> {
  const keys = samePersonKeys(typed)
  if (!keys.names.length && !keys.phone && !keys.website) return []
  // Six short columns of one site's people, compared here so the rule is written once.
  const rows = await database
    .select({
      id: directoryPeople.id,
      slug: directoryPeople.slug,
      status: directoryPeople.status,
      firstName: directoryPeople.firstName,
      lastName: directoryPeople.lastName,
      nameBefore: directoryPeople.nameBefore,
      nameAfter: directoryPeople.nameAfter,
      otherNames: directoryPeople.otherNames,
      phone: directoryPeople.phone,
      website: directoryPeople.website,
      askedDownAt: directoryPeople.takeDownGrantedAt,
    })
    .from(directoryPeople)
    .where(and(eq(directoryPeople.workspaceId, workspaceId), exceptId ? ne(directoryPeople.id, exceptId) : undefined))
  return rows
    .flatMap((row): SamePerson[] => {
      const names = [personName(row), ...cleanOtherNames(row.otherNames).map((other) => other.name)]
      const matched = personMatchKinds(keys, samePersonKeys({ names, phone: row.phone, website: row.website }))
      if (!matched.length) return []
      return [
        { id: row.id, name: personFullName(row), slug: row.slug, status: readPersonStatus(row.status), matched, askedDownAt: row.askedDownAt },
      ]
    })
    .sort((a, b) => b.matched.length - a.matched.length || Number(b.matched.includes("name")) - Number(a.matched.includes("name")) || a.name.localeCompare(b.name))
    .slice(0, MOST)
}
