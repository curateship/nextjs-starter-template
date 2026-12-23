import { HouseIcon } from "lucide-react"

import { ColorNamesSection, type ColorNames } from "@/components/directory/listings-dashboard/color-names-section"
import type { RealEstateSectionProps } from "@/components/real-estate/real-estate-dashboard/load-section"
import {
  copyRealEstateKind,
  getRealEstateKindErrorMessage,
  removeRealEstateKind,
  saveNewRealEstateKind,
  saveRealEstateKind,
  type RealEstateKind,
} from "@/lib/api/real-estate/kinds"
import { REAL_ESTATE_KIND_NAME_MAX } from "@/lib/real-estate/real-estate-kinds"

const KINDS: ColorNames<RealEstateKind> = {
  one: "kind",
  many: "kinds",
  nameMax: REAL_ESTATE_KIND_NAME_MAX,
  example: "Condo",
  counted: { one: "property", many: "properties", label: "Properties", icon: HouseIcon, of: (kind) => kind.propertyCount },
  api: {
    create: saveNewRealEstateKind,
    save: saveRealEstateKind,
    copy: copyRealEstateKind,
    remove: removeRealEstateKind,
    message: getRealEstateKindErrorMessage,
  },
}

/**
 * The Kinds row: the kinds of property a site lists, such as House, Condo
 * and Townhouse, a list of the site's own, the same list as Types on
 * Listings. Deleting a kind puts its properties back to None.
 */
export function KindsSection(props: RealEstateSectionProps<RealEstateKind[]>) {
  return <ColorNamesSection names={KINDS} {...props} />
}
