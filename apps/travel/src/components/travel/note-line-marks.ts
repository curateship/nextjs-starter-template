import { TaskItem } from "@tiptap/extension-list"
import { Plugin, PluginKey } from "@tiptap/pm/state"

/** A mark no other line has, however long the list gets. */
const newMark = () => crypto.randomUUID().slice(0, 13)

/**
 * A checklist's line, with a mark of its own that a repeat's ticks are kept by
 * (Travel features 9, part 124; the rules are in `src/lib/travel/line-marks.ts`).
 * A new line, and a pasted copy of one, gets its mark as it is made. A mark is
 * never used twice, so a line that is deleted takes its ticks with it.
 */
export const MarkedLine = TaskItem.extend({
  addAttributes() {
    return { ...this.parent?.(), mark: { default: null, keepOnSplit: false, rendered: false } }
  },
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: new PluginKey("note-line-marks"),
        appendTransaction: (transactions, _before, state) => {
          if (!transactions.some((transaction) => transaction.docChanged)) return null
          const seen = new Set<string>()
          const { tr } = state
          state.doc.descendants((node, at) => {
            if (node.type.name !== "taskItem") return
            const mark: unknown = node.attrs.mark
            if (typeof mark === "string" && !seen.has(mark)) seen.add(mark)
            else tr.setNodeAttribute(at, "mark", newMark())
          })
          return tr.docChanged ? tr : null
        },
      }),
    ]
  },
})
