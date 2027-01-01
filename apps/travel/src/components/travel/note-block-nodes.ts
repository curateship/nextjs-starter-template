import { Plugin } from "@tiptap/pm/state"
import type { Extensions } from "@tiptap/core"
import { MapIcon, MapPinIcon, NotebookPenIcon, WalletIcon } from "lucide-react"

import "@/components/travel/old-folds"
import {
  BudgetBlockView,
  ImageBlockView,
  LinksBlockView,
  MapBlockView,
  NotesBlockView,
  PlaceBlockView,
} from "@/components/travel/note-block-views"
import { MarkedLine } from "@/components/travel/note-line-marks"
import { PlacesBlockView } from "@/components/travel/trip-places-block"
import { BASIC_BLOCK_NODES, blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"

/**
 * The blocks a Travel note adds to the shell's (`shared/notes/note-block-nodes.ts`),
 * which has the list, the basic blocks and the "/" itself. What a saved note
 * may hold, and the checks on each value, are in `src/lib/travel/note-blocks.ts`.
 */

/**
 * The three basic pieces Travel keeps its own of, under the shell's names, so
 * notes read either way: Image holds Unsplash's credit, a link in Links can be
 * changed, and a checklist's line has the mark a repeat's daily ticks go by.
 */
const TRAVELS_OWN: Record<string, Extensions[number]> = {
  noteImage: blockNode("noteImage", { src: null, alt: "", credit: null }, ImageBlockView),
  noteLinks: blockNode("noteLinks", { links: [] }, LinksBlockView),
  // A ticked line is only a tick, as in Project ("Tick only").
  taskItem: MarkedLine.configure({ nested: true }),
}

export const BASIC_NODES: Extensions = BASIC_BLOCK_NODES.map((node) => TRAVELS_OWN[node.name] ?? node)

/**
 * The Places block, which a trip's page always has once (Travel features 11,
 * part 12). Whatever takes it off the page, such as select all and Delete,
 * takes only the words round it: it is put back where it was, in the same step.
 * A second one, as a paste makes, goes.
 */
const Places = blockNode("notePlaces", { hidden: null }, PlacesBlockView).extend({
  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction: (changes, before, now) => {
          if (!changes.some((change) => change.docChanged)) return null
          const found = (doc: typeof now.doc) => {
            const at: { index: number; pos: number }[] = []
            doc.forEach((node, pos, index) => {
              if (node.type.name === "notePlaces") at.push({ index, pos })
            })
            return at
          }
          const held = found(now.doc)
          if (held.length === 1) return null
          if (held.length) return held.slice(1).reduceRight((tr, { pos }) => tr.delete(pos, pos + 1), now.tr)
          const [was] = found(before.doc)
          if (!was) return null
          let pos = 0
          for (let index = 0; index < Math.min(was.index, now.doc.childCount); index += 1) pos += now.doc.child(index).nodeSize
          return now.tr.insert(pos, before.doc.child(was.index))
        },
      }),
    ]
  },
})

/** What only a trip can draw: two that point at its activities, its money and its notes. */
export const TRIP_BLOCKS: readonly AppBlock[] = [
  { key: "place", label: "Place", icon: MapPinIcon, node: "notePlace", extension: blockNode("notePlace", { activityId: null, savedPlaceId: null }, PlaceBlockView) },
  { key: "map", label: "Map", icon: MapIcon, node: "noteMap", extension: blockNode("noteMap", { activityIds: [] }, MapBlockView) },
  // The Money card from the left panel's footer, as a block (Tyler, 7 Nov 2026: "turn this bottom card into a budget block").
  { key: "budget", label: "Budget", icon: WalletIcon, node: "noteBudget", extension: blockNode("noteBudget", {}, BudgetBlockView) },
]

/** What the trip's own page has as well. */
export const TRIP_PAGE_BLOCKS: readonly AppBlock[] = [
  ...TRIP_BLOCKS,
  // The trip's notes, which sat behind a note icon in the left panel's header (Tyler, 19 Dec 2026: "Remove the
  // notes in the left panel top header and conver that to a block instead").
  { key: "notes", label: "Notes", icon: NotebookPenIcon, node: "noteNotes", extension: blockNode("noteNotes", {}, NotesBlockView) },
  // On every trip's page by itself, so "/" never offers it.
  { key: "places", label: "Places", icon: MapPinIcon, node: "notePlaces", extension: Places, offered: false },
]
