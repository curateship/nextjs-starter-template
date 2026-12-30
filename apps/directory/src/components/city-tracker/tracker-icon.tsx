import {
  Building2Icon,
  CoffeeIcon,
  DumbbellIcon,
  HospitalIcon,
  HotelIcon,
  HouseIcon,
  LandmarkIcon,
  BriefcaseBusinessIcon,
  MartiniIcon,
  SchoolIcon,
  ShoppingBagIcon,
  StoreIcon,
  TheaterIcon,
  TrainFrontIcon,
  TreesIcon,
  UtensilsIcon,
  type LucideIcon,
} from "lucide-react"

import type { TrackerIcon } from "@/lib/city-tracker/tracker-fields"

const ICONS: Record<TrackerIcon, LucideIcon> = {
  building: Building2Icon,
  house: HouseIcon,
  fork: UtensilsIcon,
  coffee: CoffeeIcon,
  drink: MartiniIcon,
  shop: StoreIcon,
  bag: ShoppingBagIcon,
  train: TrainFrontIcon,
  tree: TreesIcon,
  landmark: LandmarkIcon,
  school: SchoolIcon,
  hospital: HospitalIcon,
  gym: DumbbellIcon,
  stage: TheaterIcon,
  hotel: HotelIcon,
  office: BriefcaseBusinessIcon,
}

/** A kind's picture (task city-tracker/01, Part 5). The kind's name is always written beside it. */
export function TrackerKindIcon({ icon, className }: { icon: TrackerIcon; className?: string }) {
  const Icon = ICONS[icon]
  return <Icon aria-hidden className={className} />
}
