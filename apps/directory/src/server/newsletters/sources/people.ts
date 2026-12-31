import { and, eq, inArray, sql } from "drizzle-orm"

import { peopleListHref } from "@/lib/directory-people/people-page"
import { publicPeopleView } from "@/server/directory-people/access"
import { peopleCards } from "@/server/directory-people/cards"
import { peopleMatching, pickPeople } from "@/server/directory-people/public-filters"
import { directoryPeople, directoryPeopleRoles } from "@/server/directory-people/schema"
import { aboutText, bodyText, categorySlug, duringWindow, found, idsIn, newSince, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"

export const peopleSource: PlaceSource = {
  pages: ["/people"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database, at } = context
    const view = await publicPeopleView(site.id, database)
    if (!view) return []
    const where = and(
      peopleMatching(site.id, { q: words, roleId: narrow.role, areaId: narrow.neighbourhood }, view),
      duringWindow(directoryPeople.firstPublishedAt, window),
      only ? inArray(directoryPeople.id, [...only]) : undefined,
      notThese(directoryPeople.id, idsIn("people", leaveOut, used))
    )
    const picks = await pickPeople(site.id, where ?? sql`true`, { order: "newest", view, featuredFirst: false, limit }, database)
    if (!picks.length) return []
    const [cards, written] = await Promise.all([
      peopleCards(site.id, picks, view, database, at),
      database
        .select({ id: directoryPeople.id, tagline: directoryPeople.tagline, body: directoryPeople.body })
        .from(directoryPeople)
        .where(and(eq(directoryPeople.workspaceId, site.id), inArray(directoryPeople.id, picks.map((pick) => pick.id)))),
    ])
    const writtenFor = new Map(written.map((row) => [row.id, row]))
    return cards.map((person) => {
      const said = writtenFor.get(person.id)
      return found(
        {
          block: "people",
          id: person.id,
          name: person.name,
          path: `/people/${person.slug}`,
          photo: person.photo,
          facts: [person.role?.name ?? "", person.place],
          own: said?.tagline ?? "",
          about: aboutText(said?.tagline ?? "", bodyText(said?.body)),
          why: newSince(window),
          stamp: `${person.role?.name ?? ""}|${person.place}`,
        },
        context
      )
    })
  },

  async gone(ids, { site, database }) {
    const rows = await database
      .select({ id: directoryPeople.id, status: directoryPeople.status })
      .from(directoryPeople)
      .where(and(eq(directoryPeople.workspaceId, site.id), inArray(directoryPeople.id, ids)))
    return reasons(ids, rows, () => "was taken off the People page")
  },

  async seeAll({ role, neighbourhood }, context) {
    const { site, database } = context
    const [area, [row]] = await Promise.all([
      categorySlug(neighbourhood, context),
      database
        .select({ slug: directoryPeopleRoles.slug })
        .from(directoryPeopleRoles)
        .where(and(eq(directoryPeopleRoles.workspaceId, site.id), eq(directoryPeopleRoles.id, role ?? "")))
        .limit(1),
    ])
    return peopleListHref({ ...(row && { role: row.slug }), ...(area && { area }) })
  },
}
