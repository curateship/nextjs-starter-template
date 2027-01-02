import { Schema } from "@tiptap/pm/model"
import { EditorState } from "@tiptap/pm/state"
import { expect, it } from "vitest"

import { moveBlock } from "@/components/shared/notes/block-card"

/** Move up and Move down, with a block on the page that is not drawn. */

const schema = new Schema({
  nodes: { doc: { content: "block+" }, text: {}, ...Object.fromEntries(["rows", "tools", "hidden"].map((name) => [name, { group: "block" }])) },
})

function page(...names: string[]) {
  let state = EditorState.create({ doc: schema.node("doc", null, names.map((name) => schema.node(name))) })
  const order = () => state.doc.children.map((node) => node.type.name)
  const editor = {
    get state() {
      return state
    },
    view: { dispatch: (tr: Parameters<typeof state.apply>[0]) => void (state = state.apply(tr)) },
  } as unknown as Parameters<typeof moveBlock>[0]
  return { order, move: (at: number, direction: -1 | 1) => moveBlock(editor, at, direction, null, ["hidden"]) }
}

it("offers no move past the last block that is drawn", () => {
  const { move } = page("rows", "tools", "hidden")
  expect(move(1, 1)).toBeNull()
  expect(move(0, 1)).not.toBeNull()
})

it("goes past a block that is not drawn, to the one that is", () => {
  const down = page("rows", "hidden", "tools")
  down.move(0, 1)!()
  expect(down.order()).toEqual(["hidden", "tools", "rows"])
  const up = page("rows", "hidden", "tools")
  up.move(2, -1)!()
  expect(up.order()).toEqual(["tools", "rows", "hidden"])
})
