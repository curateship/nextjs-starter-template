import { StoreIcon } from "lucide-react"

import { ColorNamesSection, type ColorNames } from "@/components/directory/listings-dashboard/color-names-section"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import {
  copyListingType,
  getListingTypeErrorMessage,
  removeListingType,
  saveListingType,
  saveNewListingType,
  type ListingType,
} from "@/lib/api/directory/listing-types"
import { LISTING_TYPE_NAME_MAX } from "@/lib/directory/listing-types"

const TYPES: ColorNames<ListingType> = {
  one: "type",
  many: "types",
  nameMax: LISTING_TYPE_NAME_MAX,
  example: "Restaurant",
  counted: { one: "listing", many: "listings", label: "Listings", icon: StoreIcon, of: (type) => type.listingCount },
  api: {
    create: saveNewListingType,
    save: saveListingType,
    copy: copyListingType,
    remove: removeListingType,
    message: getListingTypeErrorMessage,
  },
}

/**
 * The Types row: the kinds of place a site lists, such as Restaurant and
 * Dentist, each a name and a colour (Tyler, 21 Dec 2026: "Add a new field
 * called "Type" because right now theres no clean way to sepearte things like
 * resturants and later if we want to add lets say "Dentist""). A listing gets
 * its type on its own Type line, or from Set a type in Select.
 */
export function TypesSection(props: SectionProps<ListingType[]>) {
  return <ColorNamesSection names={TYPES} {...props} />
}
