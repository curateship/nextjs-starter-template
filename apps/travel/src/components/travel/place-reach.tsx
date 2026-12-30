import { BookOpenIcon, CopyIcon, ExternalLinkIcon, PhoneIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { mapsLink } from "@/components/travel/activity-place-fields"
import { phoneLink } from "@/lib/travel/phone-link"
import type { Place } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * What a taxi or a hungry evening needs, on a place's right-click in a trip's
 * lists and in Places (Travel features 11, part 22): Google Maps, its menu, its
 * phone and its address, each only when the place has one.
 */
export function reachItems({ place, menuUrl, phone }: { place: Place | null; menuUrl: string | null; phone: string | null }): RowMenuItem[] {
  const address = place?.address
  return [
    ...(place ? [{ label: "Google Maps", icon: <ExternalLinkIcon className="size-4" />, onSelect: () => void window.open(mapsLink(place), "_blank", "noreferrer") }] : []),
    ...(menuUrl ? [{ label: "Open menu", icon: <BookOpenIcon className="size-4" />, onSelect: () => void window.open(menuUrl, "_blank", "noreferrer") }] : []),
    ...(phone ? [{ label: `Call ${phone}`, icon: <PhoneIcon className="size-4" />, onSelect: () => void window.location.assign(phoneLink(phone)) }] : []),
    ...(address
      ? [
          {
            label: "Copy address",
            icon: <CopyIcon className="size-4" />,
            onSelect: () => {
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
