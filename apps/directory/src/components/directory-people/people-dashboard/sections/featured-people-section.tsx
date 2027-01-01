import { UserRoundIcon } from "lucide-react"

import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { FeaturedSpots } from "@/components/directory/featured/featured-spots"
import { endFeaturedPersonSpot } from "@/lib/api/directory-people/featured"
import { getPersonErrorMessage } from "@/lib/api/directory-people/people"
import type { FeaturedPersonRow } from "@/lib/directory-people/featured-people"

type Data = Extract<PeopleLoaded, { section: "featured" }>["page"]

/** Everybody who comes first on the People page (task people/01, Part 55). */
export function FeaturedPeopleSection({ data, search, frame, onChanged }: PeopleSectionProps<Data>) {
  return (
    <FeaturedSpots<FeaturedPersonRow>
      name="featured-people"
      tab="featured"
      heading="Person"
      many="featured people"
      rows={data.rows}
      page={data}
      search={search}
      frame={frame}
      onChanged={onChanged}
      wordsOf={(row) => ({
        line: row.role?.name ?? "No role",
        about: { icon: UserRoundIcon, label: "Person", link: { to: "/admin/people", search: { open: row.personId } } },
        shows: "First on the People page, in each group and on role pages, with a Featured tag",
      })}
      end={({ kind, id }) => endFeaturedPersonSpot({ kind, id })}
      describeError={getPersonErrorMessage}
      none="Nobody is featured. Open a published person and switch Featured on, or they can pay for a spot on their own page."
    />
  )
}
