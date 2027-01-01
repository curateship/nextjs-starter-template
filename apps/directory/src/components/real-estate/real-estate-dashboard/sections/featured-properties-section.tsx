import { HouseIcon } from "lucide-react"

import { FeaturedSpots } from "@/components/directory/featured/featured-spots"
import type { RealEstateLoaded, RealEstateSectionProps } from "@/components/real-estate/real-estate-dashboard/load-section"
import { propertySearch } from "@/components/real-estate/real-estate-dashboard/sections/message-parts"
import { endFeaturedPropertySpot } from "@/lib/api/real-estate/featured"
import { getRealEstateErrorMessage } from "@/lib/api/real-estate/real-estate"
import { formatDate } from "@/lib/format/format-time"
import { featuredWhereText, type FeaturedPropertyRow, propertySpotEnds } from "@/lib/real-estate/real-estate-featured"
import { DEAL_LABELS } from "@/lib/real-estate/real-estate-fields"

type Data = Extract<RealEstateLoaded, { section: "featured" }>

/** Either kind of spot ends with its property, and the admin's has no other end. */
function endsWords(row: FeaturedPropertyRow) {
  const day = propertySpotEnds(row)
  if (row.kind === "paid") return undefined
  return { short: day ? formatDate(day) : "The property ends", long: `When the property ends${day ? `, ${formatDate(day)}` : ""}` }
}

/** Every property that comes first on the Real estate page or on its neighbourhood's (task real-estate/01, Parts 42 and 43). */
export function FeaturedPropertiesSection({ data: { page }, search, frame, onChanged }: RealEstateSectionProps<Data>) {
  return (
    <FeaturedSpots<FeaturedPropertyRow>
      name="featured-properties"
      tab="featured"
      heading="Property"
      many="featured properties"
      rows={page.rows}
      page={page}
      search={search}
      frame={frame}
      onChanged={onChanged}
      wordsOf={(row) => ({
        line: DEAL_LABELS[row.deal],
        about: {
          icon: HouseIcon,
          label: "Property",
          link: { to: "/admin/real-estate", search: propertySearch({ propertyId: row.propertyId, propertyEnded: !row.propertyUp }) },
        },
        ends: endsWords(row),
        shows: `${featuredWhereText(row.neighbourhood)}, with a Featured tag`,
      })}
      end={({ kind, id }) => endFeaturedPropertySpot({ kind, id })}
      describeError={getRealEstateErrorMessage}
      none="No property is featured. Open an active property and switch Featured on, or an agent can pay to feature theirs."
    />
  )
}
