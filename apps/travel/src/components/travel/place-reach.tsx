import { BookOpenIcon, CopyIcon, ExternalLinkIcon, PhoneIcon } from "lucide-react"

import type { RecordAction } from "@/components/shared/record-footer"
import { mapsLink } from "@/components/travel/activity-place-fields"
import { phoneLink } from "@/lib/travel/phone-link"
import type { Place } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

type Reached = { place: Place | null; menuUrl: string | null; phone: string | null }

const openTab = (url: string) => void window.open(url, "_blank", "noreferrer")

/** Its own action, since a place's footer has this one of them as a button. */
export const mapsAction = (place: Place): RecordAction => ({
  tick: "maps",
  label: "Google Maps",
  short: "Maps",
  icon: ExternalLinkIcon,
  act: () => openTab(mapsLink(place)),
})

/**
 * What a taxi or a hungry evening needs, on a place's right-click in a trip's
 * lists and in Places (Travel features 11, part 22): Google Maps, its menu, its
 * phone and its address, each only when the place has one.
 */
export function reachActions({ place, menuUrl, phone }: Reached): RecordAction[] {
  const address = place?.address
  return [
    ...(place ? [mapsAction(place)] : []),
    ...(menuUrl ? [{ tick: "menu", label: "Open menu", icon: BookOpenIcon, act: () => openTab(menuUrl) }] : []),
    ...(phone ? [{ tick: "call", label: `Call ${phone}`, icon: PhoneIcon, act: () => void window.location.assign(phoneLink(phone)) }] : []),
    ...(address
      ? [
          {
            tick: "address",
            label: "Copy address",
            icon: CopyIcon,
            act: () => {
              // Not there at all on a page that isn't secure, which throws in place of refusing.
              void Promise.resolve()
                .then(() => navigator.clipboard.writeText(address))
                .catch(() => showErrorToast(`The address could not be copied. It is ${address}`))
            },
          },
        ]
      : []),
  ]
}
