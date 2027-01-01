import { StoreIcon } from "lucide-react"

import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { oneByOne } from "@/components/directory/record-bulk"
import type { SiteTypes } from "@/components/directory/types/site-types"
import { SiteTypesSection } from "@/components/directory/types/site-types-section"
import {
  type ListingType,
  loadListingTypes,
  removeListingType,
  saveListingType,
  saveListingTypeOrder,
  saveNewListingType,
} from "@/lib/api/directory/listing-types"
import { getTypeErrorMessage } from "@/lib/api/directory/type-doors"
import { ALL_TAB } from "@/lib/directory/all-tab"
import { LISTING_TYPE_NAME_MAX } from "@/lib/directory/listing-types"

const TYPES: SiteTypes<ListingType> = {
  key: "listing-types",
  title: "Listing types",
  noun: { one: "type", many: "types" },
  nameMax: LISTING_TYPE_NAME_MAX,
  example: "Restaurant",
  counted: {
    one: "listing",
    many: "listings",
    label: "Listings",
    icon: StoreIcon,
    of: (type) => type.listingCount,
    link: (type) => ({ to: "/admin/listings", search: { status: ALL_TAB, type: type.id } }),
  },
  api: {
    load: loadListingTypes,
    create: saveNewListingType,
    save: saveListingType,
    order: saveListingTypeOrder,
    remove: (ids) => oneByOne(ids, removeListingType),
    message: getTypeErrorMessage,
  },
}

/**
 * Listing types: the kinds of place a site lists, such as Restaurant and
 * Dentist (Tyler, 21 Dec 2026: "Add a new field called "Type" because right
 * now theres no clean way to sepearte things like resturants and later if we
 * want to add lets say "Dentist""). A listing gets its type on its own Type
 * line, or from Set a type in Select.
 */
export function TypesSection(props: SectionProps<ListingType[]>) {
  return <SiteTypesSection types={TYPES} {...props} />
}
