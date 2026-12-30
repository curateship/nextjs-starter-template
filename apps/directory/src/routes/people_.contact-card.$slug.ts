import { createFileRoute } from "@tanstack/react-router"

import { contactCardText } from "@/lib/directory-people/contact-card"
import { readPublicPerson } from "@/server/directory-people/public"
import { siteWithPeople } from "@/server/directory-people/visitor-site"

/**
 * A person's contact card as a file a phone opens (task people/01, Part 31).
 * Read by the function their page is drawn from, so it holds only what the
 * page shows, and it follows the People page's switch. Somebody off the lists
 * has no card.
 */
export const Route = createFileRoute("/people_/contact-card/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const open = params.slug.length <= 160 ? await siteWithPeople() : null
        const page = open ? await readPublicPerson(open.site, params.slug, open.view) : null
        if (!page || page.person.left) {
          return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } })
        }
        const { person, site } = page
        return new Response(
          contactCardText({
            name: person.name,
            firstName: person.firstName,
            lastName: person.lastName,
            role: person.roles[0]?.name ?? "",
            place: person.places.find((place) => !place.closed)?.name ?? "",
            phone: person.phone,
            website: person.website,
            pageUrl: new URL(`/people/${person.slug}`, site.url).toString(),
          }),
          {
            headers: {
              "Content-Type": "text/vcard; charset=utf-8",
              // The address part is letters, numbers and dashes, so it is safe as a file's name.
              "Content-Disposition": `attachment; filename="${person.slug}.vcf"`,
              "Cache-Control": "private, no-store",
              "X-Content-Type-Options": "nosniff",
            },
          }
        )
      },
    },
  },
})
