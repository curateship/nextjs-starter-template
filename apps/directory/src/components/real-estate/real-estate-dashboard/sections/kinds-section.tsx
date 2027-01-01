import { HouseIcon } from "lucide-react"

import { oneByOne } from "@/components/directory/record-bulk"
import type { SiteTypes } from "@/components/directory/types/site-types"
import { SiteTypesSection } from "@/components/directory/types/site-types-section"
import type { RealEstateSectionProps } from "@/components/real-estate/real-estate-dashboard/load-section"
import { getTypeErrorMessage } from "@/lib/api/directory/type-doors"
import {
  loadRealEstateKinds,
  type RealEstateKind,
  removeRealEstateKind,
  saveNewRealEstateKind,
  saveRealEstateKind,
  saveRealEstateKindOrder,
} from "@/lib/api/real-estate/kinds"
import { ALL_TAB } from "@/lib/directory/all-tab"
import { REAL_ESTATE_KIND_NAME_MAX } from "@/lib/real-estate/real-estate-kinds"

const TYPES: SiteTypes<RealEstateKind> = {
  key: "property-types",
  title: "Property types",
  noun: { one: "type", many: "types" },
  nameMax: REAL_ESTATE_KIND_NAME_MAX,
  example: "Condo",
  counted: {
    one: "property",
    many: "properties",
    label: "Properties",
    icon: HouseIcon,
    of: (type) => type.propertyCount,
    link: (type) => ({ to: "/admin/real-estate", search: { tab: ALL_TAB, kind: type.id } }),
  },
  api: {
    load: loadRealEstateKinds,
    create: saveNewRealEstateKind,
    save: saveRealEstateKind,
    order: saveRealEstateKindOrder,
    remove: (ids) => oneByOne(ids, removeRealEstateKind),
    message: getTypeErrorMessage,
  },
}

/** Property types, such as House and Condo (task real-estate/01, Part 1). The code and the database call them kinds. */
export function KindsSection(props: RealEstateSectionProps<RealEstateKind[]>) {
  return <SiteTypesSection types={TYPES} {...props} />
}
