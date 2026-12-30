import { StoreIcon } from "lucide-react"

import { PersonPlacesEditor } from "@/components/directory-people/person-places-editor"
import { PanelCard } from "@/components/shared/panel-card"
import type { PersonPlace } from "@/lib/api/directory-people/people"

/** The Places card in a person's panel (task people/01, Part 5). */
export function PersonPlacesCard({
  places,
  warning,
  onChange,
  onOpenListing,
}: {
  places: PersonPlace[]
  /** In amber on top: what is wrong with all of them. */
  warning?: string | null
  onChange: (places: PersonPlace[]) => void
  onOpenListing: (id: string) => void
}) {
  return (
    <PanelCard storageId="person-places" icon={<StoreIcon />} title="Places" meta={places.length || undefined}>
      <div className="grid gap-3">
        {warning ? <p className="text-sm text-amber-700 dark:text-amber-300">{warning}</p> : null}
        <PersonPlacesEditor
          id="person"
          places={places}
          none="No place. That is fine for somebody who works on their own."
          onChange={onChange}
          onOpenListing={onOpenListing}
        />
      </div>
    </PanelCard>
  )
}
