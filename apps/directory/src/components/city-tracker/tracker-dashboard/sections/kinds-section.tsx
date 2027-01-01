import { Building2Icon } from "lucide-react"

import type { TrackerSectionProps } from "@/components/city-tracker/tracker-dashboard/load-section"
import { TrackerKindIcon } from "@/components/city-tracker/tracker-icon"
import type { SiteTypes } from "@/components/directory/types/site-types"
import { SiteTypesSection } from "@/components/directory/types/site-types-section"
import { loadTrackerKinds, removeTrackerKinds, saveNewTrackerKind, saveTrackerKind, saveTrackerKindOrder } from "@/lib/api/city-tracker/kinds"
import { getTrackerErrorMessage } from "@/lib/api/city-tracker/places"
import {
  readTrackerIcon,
  TRACKER_CARD_STYLE_LABELS,
  TRACKER_CARD_STYLES,
  TRACKER_ICON_LABELS,
  TRACKER_ICONS,
  TRACKER_KIND_INTRO_MAX,
  TRACKER_KIND_NAME_MAX,
  type TrackerKind,
} from "@/lib/city-tracker/tracker-fields"
import { ALL_TAB } from "@/lib/directory/all-tab"

const TYPES: SiteTypes<TrackerKind> = {
  key: "place-types",
  title: "Place types",
  noun: { one: "type", many: "types" },
  nameMax: TRACKER_KIND_NAME_MAX,
  example: "Condo",
  many: { example: "Condos", tip: "Names the type's own page." },
  icons: { options: TRACKER_ICONS.map((value) => ({ value, label: TRACKER_ICON_LABELS[value] })), draw: (icon) => <TrackerKindIcon icon={readTrackerIcon(icon)} /> },
  cards: TRACKER_CARD_STYLES.map((value) => ({ value, label: TRACKER_CARD_STYLE_LABELS[value] })),
  intro: { max: TRACKER_KIND_INTRO_MAX },
  counted: {
    one: "place",
    many: "places",
    label: "Places",
    icon: Building2Icon,
    of: (type) => type.placeCount,
    link: (type) => ({ to: "/admin/city-tracker", search: { tab: ALL_TAB, kind: type.id } }),
  },
  page: {
    under: "/city-tracker/kind/",
    isUp: (type) => type.placeCount > 0,
    why: "It has a page once a published place is of this type.",
  },
  api: {
    load: loadTrackerKinds,
    create: ({ icon = "building", ...input }) => saveNewTrackerKind({ icon, ...input }),
    save: saveTrackerKind,
    order: saveTrackerKindOrder,
    remove: async (ids) => {
      await removeTrackerKinds(ids)
      return { done: ids, kept: [] }
    },
    message: getTrackerErrorMessage,
  },
}

/** Place types, such as Condo and Park (task city-tracker/01, Part 5). The code and the database call them kinds. */
export function KindsSection(props: TrackerSectionProps<TrackerKind[]>) {
  return <SiteTypesSection types={TYPES} {...props} />
}
