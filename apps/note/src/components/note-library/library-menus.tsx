import * as React from "react"
import { PaletteIcon, PinIcon, PinOffIcon, TextCursorInputIcon, Trash2Icon } from "lucide-react"

import { LibraryDot } from "@/components/note-library/library-dot"
import { ActionQuestion } from "@/components/shared/action-question"
import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { MenuBoxRow, MenuChoiceRow, MenuViewFooterButton } from "@/components/shared/notes/menu-views"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  deleteLibraryRow,
  deleteLibraryTemplate,
  getLibraryErrorMessage,
  makeLibrary,
  pinLibraryRow,
  saveLibrary,
} from "@/lib/api/note/library"
import { plural } from "@/lib/format/plural"
import { quoteOneLine } from "@/lib/format/quote-text"
import {
  LIBRARY_COLOUR_LABEL,
  LIBRARY_COLOURS,
  LIBRARY_NAME_MAX,
  type LibraryColour,
  type LibraryRow,
  type TemplateSummary,
} from "@/lib/note/library/notes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The menus of the Libraries block on the left page (Tyler, 15 Nov 2026: "I
 * think the library should live as a left panel dashboard block"): New
 * library, a dropdown that hangs from the block's ⋮, and each library row's
 * ⋮, the shell's flat tabbed menu. Every field saves itself; there is no
 * Save button.
 */

export function ColourSelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: LibraryColour
  onChange: (colour: LibraryColour) => void
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as LibraryColour)}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LIBRARY_COLOURS.map((each) => (
          <SelectItem key={each} value={each}>
            <span className="flex items-center gap-2">
              <LibraryDot colour={each} />
              {LIBRARY_COLOUR_LABEL[each]}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * New library, from the Libraries block's ⋮ (Tyler, 15 Nov 2026: "all the +
 * icon must move into the dotted icon dropdown"), in a dropdown that hangs
 * from that ⋮ (Tyler, 30 Dec 2026: "I want all modals to be dropdowns"). The
 * name, then the colour, and Create library, which opens it. Closing keeps
 * what was typed for next time.
 */
export function NewLibraryDialog({
  open,
  onClose,
  onMade,
}: {
  open: boolean
  onClose: () => void
  onMade: (row: LibraryRow) => void
}) {
  const [name, setName] = React.useState("")
  const [colour, setColour] = React.useState<LibraryColour>("blue")
  const [invalid, setInvalid] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  async function submit() {
    if (!name.trim()) {
      setInvalid(true)
      showErrorToast("Give the library a name")
      return
    }
    setBusy(true)
    try {
      const made = await makeLibrary({ name, colour })
      setName("")
      onClose()
      onMade(made)
    } catch (error) {
      setInvalid(true)
      showErrorToast(getLibraryErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDropdown open={open} title="New library" busy={busy} submitLabel="Create library" onSubmit={() => void submit()} onClose={onClose}>
      <div className="grid gap-2">
        <Label htmlFor="new-library-name">Name</Label>
        <Input
          id="new-library-name"
          autoFocus
          value={name}
          maxLength={LIBRARY_NAME_MAX}
          aria-invalid={invalid || undefined}
          placeholder="Content ideas"
          onChange={(event) => {
            setName(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="new-library-colour">Colour</Label>
        <ColourSelect id="new-library-colour" value={colour} onChange={setColour} />
      </div>
    </FormDropdown>
  )
}

/** A typed value that saves when the box is left or Enter is pressed, never on every key. */
function SavedField({
  id,
  label,
  value,
  max,
  onSave,
}: {
  id: string
  label: string
  value: string
  max: number
  onSave: (value: string) => Promise<boolean>
}) {
  const [text, setText] = React.useState(value)
  const [invalid, setInvalid] = React.useState(false)
  const [was, setWas] = React.useState(value)
  if (value !== was) {
    setWas(value)
    setText(value)
  }
  const save = async () => {
    if (text === value) return
    const ok = await onSave(text)
    setInvalid(!ok)
    if (!ok) setText(value)
  }
  const props = {
    id,
    value: text,
    maxLength: max,
    "aria-invalid": invalid || undefined,
    onBlur: () => void save(),
  }
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        {...props}
        autoFocus
        onChange={(event) => {
          setText(event.target.value)
          setInvalid(false)
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
      />
    </div>
  )
}

/**
 * A library row's ⋮ in the Libraries block: Settings (its name and colour, the
 * two things the block shows, a row each) and Templates (the ones saved from
 * its notes, each with a bin). Pin and Delete library are at the foot, Delete
 * last, and its question opens in the same box. A description
 * and a picture showed only on the `/library` table, so they went with it
 * (Tyler, 15 Nov 2026: "most of the options here do not apply anymore since
 * we merge the library as one dashboard"); both stay stored. Deleting asks first,
 * says how many notes go with it, and deletes them for good.
 */
export function LibraryRowMenu({
  library,
  templates,
  onChanged,
  onDeleted,
}: {
  library: LibraryRow
  /** The templates of the library picked, or null for a library not picked, whose templates are not read. */
  templates: TemplateSummary[] | null
  onChanged: () => Promise<void> | void
  onDeleted: () => Promise<void> | void
}) {
  const [busy, setBusy] = React.useState(false)

  async function act(work: () => Promise<unknown>) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
      return true
    } catch (error) {
      showErrorToast(getLibraryErrorMessage(error))
      return false
    } finally {
      setBusy(false)
    }
  }
  const change = (changes: Parameters<typeof saveLibrary>[1]) =>
    act(async () => {
      await saveLibrary(library.id, changes)
      await onChanged()
    })

  const colourWords = (colour: LibraryColour) => (
    <span className="flex items-center gap-2">
      <LibraryDot colour={colour} />
      {LIBRARY_COLOUR_LABEL[colour]}
    </span>
  )

  return (
    <TabbedMenu
      flat
      label={`Settings for ${library.name}`}
      align="start"
      width="20.4rem"
      tabs={[
        {
          value: "settings",
          label: "Settings",
          content: (
            <div className="grid p-1.5">
              <MenuBoxRow id="library-name" icon={<TextCursorInputIcon />} label="Name" value={library.name}>
                <SavedField
                  id={`library-name-${library.id}`}
                  label="Name"
                  value={library.name}
                  max={LIBRARY_NAME_MAX}
                  onSave={(name) => {
                    if (!name.trim()) {
                      showErrorToast("Give the library a name")
                      return Promise.resolve(false)
                    }
                    return change({ name })
                  }}
                />
              </MenuBoxRow>
              <MenuChoiceRow
                id="library-colour"
                icon={<PaletteIcon />}
                label="Colour"
                value={colourWords(library.colour)}
                selected={library.colour}
                options={LIBRARY_COLOURS.map((each) => ({ value: each, label: colourWords(each), text: LIBRARY_COLOUR_LABEL[each] }))}
                onPick={(colour) => void change({ colour: colour as LibraryColour })}
              />
            </div>
          ),
          footer: (
            // One inset for both, which the shell draws a hair apart.
            <div className="grid [&_button]:gap-2 [&_button]:px-[5px]">
              <MenuFooterButton
                icon={library.pinned ? <PinOffIcon /> : <PinIcon />}
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await pinLibraryRow(library.id, !library.pinned)
                    await onChanged()
                  })
                }
              >
                {library.pinned ? "Unpin from the top" : "Pin to the top"}
              </MenuFooterButton>
              <div className="[&_button]:text-destructive">
                <MenuViewFooterButton
                  id="library-delete"
                  icon={<Trash2Icon />}
                  view={(leave) => (
                    <ActionQuestion
                      back
                      onLeave={leave}
                      onClose={leave}
                      title={`Delete ${quoteOneLine(library.name)}?`}
                      description={
                        library.noteCount
                          ? `Its ${library.noteCount.toLocaleString()} ${plural(library.noteCount, "note")} go with it, for good, with their saved videos.`
                          : "It holds no notes, so nothing else goes."
                      }
                      confirmLabel="Delete library"
                      describeError={getLibraryErrorMessage}
                      work={async () => {
                        await deleteLibraryRow(library.id)
                        await onDeleted()
                      }}
                    />
                  )}
                >
                  Delete library
                </MenuViewFooterButton>
              </div>
            </div>
          ),
        },
        {
          value: "templates",
          label: "Templates",
          content:
            templates === null ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">Open this library to see its templates.</p>
            ) : templates.length ? (
              <div className="grid p-1.5">
                {templates.map((template) => (
                  <div key={template.id} className="flex min-h-7 items-center gap-1.5 rounded-md pl-1.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">{template.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete the template ${template.name}`}
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          await deleteLibraryTemplate(template.id)
                          await onChanged()
                        })
                      }
                    >
                      <Trash2Icon className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-3 py-3 text-sm text-muted-foreground">No templates yet. A note's ⋮ has Save as template.</p>
            ),
        },
      ]}
    />
  )
}
