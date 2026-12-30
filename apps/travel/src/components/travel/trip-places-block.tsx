import * as React from "react"
import type { NodeViewProps } from "@tiptap/react"
import { EyeIcon, EyeOffIcon, MapPinIcon, MapPinnedIcon } from "lucide-react"

import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { blockView, useBlockMenu } from "@/components/shared/notes/block-card"
import { SideRows, type SideRow } from "@/components/shared/notes/side-rows"
import { hiddenTypes, listName, typesInOrder } from "@/lib/travel/place-lists"
import type { NotePlacesAttrs } from "@/lib/travel/note-blocks"
import { ALL_PLACES, inList } from "@/lib/travel/trip-places"

/**
 * The Places block, on every trip's left page (Travel features 11, part 12;
 * Tyler, 30 Dec 2026: "Add a block called "Places" in trip and list all the
 * places categories, clicking on them shows the list of places in that trip").
 *
 * - **Rows:** All places, then his types with how many of each are on the
 *   trip. A click puts that list in the middle, in place of the Board.
 * - **Its ⋮:** each type shown or hidden, and Move up and Move down. It is
 *   never deleted. With the description locked it only opens lists.
 * - Which rows are hidden is kept on the block itself, so Copy trip has it too.
 */

/** What the rows need of the block they are in, which the shell's card doesn't hand down. */
const BlockHidden = React.createContext<{ hidden: readonly string[] | null; onHidden: ((ids: string[]) => void) | null }>({ hidden: null, onHidden: null })

function PlacesRows() {
  const { page, places, list } = useTrip()
  const { hidden: own, onHidden } = React.useContext(BlockHidden)
  const types = React.useMemo(() => typesInOrder(page.types), [page.types])
  const hidden = hiddenTypes(own, page.types)
  useBlockMenu(
    onHidden
      ? types.map((type) => {
          const isHidden = hidden.has(type.id)
          const name = listName(type.id, types)
          return {
            label: name,
            ariaLabel: `${isHidden ? "Show" : "Hide"} ${name}`,
            muted: isHidden,
            keepOpen: true,
            end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
            onSelect: () => onHidden(isHidden ? [...hidden].filter((id) => id !== type.id) : [...hidden, type.id]),
          }
        })
      : undefined
  )
  const count = (key: string) => places.onTrip.filter((item) => inList(item, key, page.types)).length
  const row = (key: string, icon: React.ReactNode): SideRow => ({
    key,
    name: (
      <span className="flex min-w-0 items-center gap-2">
        {/* On the narrowest panel the name needs its room more. */}
        <span className="contents @max-[10rem]/places:hidden">{icon}</span>
        <span className="truncate">{listName(key, types)}</span>
      </span>
    ),
    value: count(key).toLocaleString(),
    picked: list?.key === key,
    onPress: () => list?.show(key),
  })
  return (
    // Every row always shows: the shell's card grows past its usual height for a list marked like this.
    <div data-side-rows-all="" className="@container/places">
      <SideRows
        showAll
        empty=""
        rows={[
          row(ALL_PLACES, <MapPinIcon className="size-4 shrink-0" aria-hidden />),
          // A hidden one keeps its row while its list is open.
          ...types.filter((type) => !hidden.has(type.id) || list?.key === type.id).map((type) => row(type.id, <ActivityTypeIcon type={type} />)),
        ]}
      />
    </div>
  )
}

const PlacesCard = blockView({ kind: "notePlaces", title: "Places", icon: <MapPinnedIcon />, Draw: PlacesRows, fixed: true })

export function PlacesBlockView(view: NodeViewProps) {
  const { editor, node, updateAttributes } = view
  const { readOnly } = useTrip()
  const { hidden } = node.attrs as NotePlacesAttrs
  const onHidden = editor.isEditable && !readOnly ? (ids: string[]) => updateAttributes({ hidden: ids }) : null
  return (
    <BlockHidden.Provider value={{ hidden: hidden ?? null, onHidden }}>
      <PlacesCard {...view} />
    </BlockHidden.Provider>
  )
}
