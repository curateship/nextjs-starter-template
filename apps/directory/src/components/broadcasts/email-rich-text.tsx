import * as React from "react"
import type { Editor, Extensions } from "@tiptap/core"
import { TextSelection } from "@tiptap/pm/state"
import { ImageIcon, type LucideIcon } from "lucide-react"

import { MediaPicker } from "@/components/media/media-picker"
import type { BlockDef } from "@/components/shared/notes/note-block-nodes"
import { NoteBlocksMenu } from "@/components/shared/notes/note-blocks-menu"
import { useSlashList } from "@/components/shared/notes/use-note-blocks"
import { RichTextEditor } from "@/components/shared/rich-text-editor"
import { BROADCAST_BLOCK_ICONS } from "@/lib/broadcasts/block-icons"
import {
  BROADCAST_BLOCK_KINDS,
  BROADCAST_BLOCK_META,
  type AppEmailBlockEntry,
  type BroadcastBlockKind,
  type EmailBlockPick,
} from "@/lib/broadcasts/blocks"
import { splitAtSlash, type RichTextParts } from "@/lib/broadcasts/rich-text-split"

const IMAGE = "image"

/**
 * What "/" offers in an email: a picture in the words being written, then the
 * email's own blocks, the same five a right-click lists. A page's other
 * blocks (Video, Checklist, Callout, Fold section, Web page, Links) are not
 * here because an inbox cannot draw them.
 */
const EMAIL_SLASH_BLOCKS: BlockDef[] = [
  { key: IMAGE, label: "Image", icon: ImageIcon, group: "basic" },
  ...BROADCAST_BLOCK_KINDS.map((kind) => ({
    key: kind,
    label: BROADCAST_BLOCK_META[kind].name,
    icon: BROADCAST_BLOCK_ICONS[kind] as LucideIcon,
    group: "basic" as const,
  })),
]

/** With nowhere to put a block, the list offers the picture alone. */
const IMAGE_ONLY = EMAIL_SLASH_BLOCKS.slice(0, 1)

/** The email's own list, then the app's entries this email can take. */
function slashBlocks(appBlocks: readonly AppEmailBlockEntry[]): BlockDef[] {
  if (appBlocks.length === 0) return EMAIL_SLASH_BLOCKS
  return [
    ...EMAIL_SLASH_BLOCKS,
    ...appBlocks.map(({ key, label, icon }) => ({
      key,
      label,
      icon: icon as LucideIcon,
      group: "advanced" as const,
    })),
  ]
}

/**
 * Puts the picture where the cursor is, then moves the cursor to the line
 * under it, made if there is none. Left on the picture, the next letter typed
 * would replace it.
 */
function placeImage(editor: Editor, image: { src: string; alt: string }) {
  editor.chain().focus().setImage(image).run()
  const { selection, doc } = editor.state
  if (selection.$from.parent.isTextblock) return
  const after = selection.to
  const next = doc.nodeAt(after)
  editor
    .chain()
    .command(({ tr }) => {
      if (!next?.isTextblock) tr.insert(after, editor.schema.nodes.paragraph.create())
      tr.setSelection(TextSelection.create(tr.doc, after + 1))
      return true
    })
    .run()
}

/**
 * A Rich text block written straight onto the email, with the list "/" opens
 * (Tyler, 30 Nov 2026: 'typing "/" does not bring up the editor blocks to
 * add things like image or links block').
 *
 * - **Image** opens the media library, as the Header block's logo does
 *   (Tyler, 30 Nov 2026: "the image block only works as url input, it should
 *   allow media picker"). The picture chosen or uploaded there goes in the
 *   words where the "/" was, with the description the library holds for it.
 *   A pressed picture's Replace opens the library again and swaps it.
 * - **An email block** (Header, Rich text, Button, Divider, Footer) goes
 *   where the "/" was typed: `onPlaceBlock` gets the words above and below
 *   it, and the owner puts the block between them.
 */
export function EmailRichText({
  value,
  onChange,
  onPlaceBlock,
  appBlocks,
}: {
  value: string
  onChange: (html: string) => void
  onPlaceBlock?: (pick: EmailBlockPick, parts: RichTextParts) => void
  appBlocks: readonly AppEmailBlockEntry[]
}) {
  // The editor the media library is open for, and whether the picture picked
  // there takes the selected picture's place or goes in at the cursor.
  const [picking, setPicking] = React.useState<{ editor: Editor; replace: boolean } | null>(null)

  const offered = React.useMemo(() => slashBlocks(appBlocks), [appBlocks])
  const list = useSlashList(onPlaceBlock ? offered : IMAGE_ONLY, (editor, match, key) => {
    if (key === IMAGE) {
      // The cursor stays where the "/" was, so the picture lands there.
      editor.chain().focus().deleteRange({ from: match.from, to: match.to }).run()
      setPicking({ editor, replace: false })
      return
    }
    const pick = appBlocks.find((entry) => entry.key === key) ?? (key as BroadcastBlockKind)
    onPlaceBlock?.(pick, splitAtSlash(editor, match))
  })
  const [extensions] = React.useState<Extensions>(() => [list.slash])

  return (
    <>
      <RichTextEditor
        inline
        mergeTags
        allowImages
        placeholder="Write here"
        value={value}
        onChange={onChange}
        extensions={extensions}
        onReplaceImage={(editor) => setPicking({ editor, replace: true })}
      />
      <NoteBlocksMenu
        blocks={list}
        // This list has two headings at most, so the app's entries share the first one's.
        labels={{ basic: "Email blocks", advanced: appBlocks[0]?.group }}
      />
      <MediaPicker
        open={Boolean(picking)}
        onOpenChange={(open) => (open ? undefined : setPicking(null))}
        // An inbox draws pictures only.
        showVideos={false}
        onSelectMedia={(src, alt) => {
          if (src && picking && !picking.editor.isDestroyed) {
            const image = { src, alt: alt ?? "" }
            if (picking.replace) picking.editor.chain().focus().updateAttributes("image", image).run()
            else placeImage(picking.editor, image)
          }
          setPicking(null)
        }}
      />
    </>
  )
}
