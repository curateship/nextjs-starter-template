import {
  AwardIcon,
  BriefcaseIcon,
  CalendarDaysIcon,
  CircleOffIcon,
  ConstructionIcon,
  DoorOpenIcon,
  HandIcon,
  HashIcon,
  HouseIcon,
  LandmarkIcon,
  MapPinIcon,
  NewspaperIcon,
  PartyPopperIcon,
  SendIcon,
  TagIcon,
  TimerIcon,
  UserRoundIcon,
  VoteIcon,
  type LucideIcon,
} from "lucide-react"

import type { AppEmailBlockEntry } from "@/lib/broadcasts/blocks"
import { TRACKER_STATUS_LABELS, type TrackerStatus } from "@/lib/city-tracker/tracker-fields"
import {
  emptiedContent,
  isPlaceBlock,
  PLACE_BLOCK_SETUP,
  PLACE_KINDS,
  readPlacesContent,
  type NewsletterBlock,
  type PlaceBlock,
} from "@/lib/newsletters/block-types"

/**
 * Newsletters' blocks as the editor's add list offers them (task newsletters/01,
 * Part 12), with their icons and names. A new content type's block needs its line
 * here, or the type check fails.
 */

const BLOCK_ICONS: Record<NewsletterBlock, LucideIcon> = {
  listings: MapPinIcon,
  events: CalendarDaysIcon,
  deals: TagIcon,
  posts: NewspaperIcon,
  "real-estate": HouseIcon,
  jobs: BriefcaseIcon,
  people: UserRoundIcon,
  tracker: LandmarkIcon,
  voting: VoteIcon,
  winners: AwardIcon,
  festival: PartyPopperIcon,
  intro: HandIcon,
  numbers: HashIcon,
  "send-us": SendIcon,
}

const OTHER_LABELS = { intro: "Intro", numbers: "Numbers", "send-us": "Send us something" } as const

export const newsletterBlockLabel = (kind: NewsletterBlock) => (isPlaceBlock(kind) ? PLACE_BLOCK_SETUP[kind].label : OTHER_LABELS[kind])

/** City tracker's four statuses, each a block of its own in the list. */
const STATUS_ENTRIES: readonly { status: TrackerStatus; label: string; icon: LucideIcon }[] = [
  { status: "open", label: "Just opened", icon: DoorOpenIcon },
  { status: "soon", label: "Opening soon", icon: TimerIcon },
  { status: "building", label: "Under construction", icon: ConstructionIcon },
  { status: "closed", label: "Closed", icon: CircleOffIcon },
]

/** "Just opened" for a City tracker block limited to that status, or null for the kind's own name. */
export function newsletterBlockName(kind: NewsletterBlock, content: unknown): string | null {
  if (kind !== "tracker") return null
  const { status } = readPlacesContent(kind, content).narrow
  return STATUS_ENTRIES.find((entry) => entry.status === status)?.label ?? null
}

const entry = (kind: NewsletterBlock, group: string): AppEmailBlockEntry => ({
  key: `newsletters-${kind}`,
  label: newsletterBlockLabel(kind),
  icon: BLOCK_ICONS[kind],
  group,
  appKind: kind,
  content: emptiedContent(kind, {}),
})

const SITE = "From the site"
const MORE = "More"

const ENTRIES: readonly AppEmailBlockEntry[] = [
  entry("intro", SITE),
  ...PLACE_KINDS.map((kind) => entry(kind, SITE)),
  ...STATUS_ENTRIES.map(({ status, label, icon }) => ({
    ...entry("tracker", "City tracker, one status"),
    key: `newsletters-tracker-${status}`,
    label,
    icon,
    content: emptiedContent("tracker", { heading: label, narrow: { status }, narrowNames: { status: TRACKER_STATUS_LABELS[status] } }),
  })),
  entry("voting", MORE),
  entry("winners", MORE),
  entry("festival", MORE),
  entry("numbers", MORE),
  entry("send-us", MORE),
]

/** What a newsletter's add list offers on this site. A content type that is switched off keeps its blocks out (Part 12). */
export const newsletterBlockEntries = (open: readonly PlaceBlock[]): readonly AppEmailBlockEntry[] =>
  ENTRIES.filter(({ appKind }) => !isPlaceBlock(appKind) || open.includes(appKind))
