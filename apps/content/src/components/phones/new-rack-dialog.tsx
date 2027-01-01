import * as React from "react"

import { RackPairing } from "@/components/phones/rack-pairing"
import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getPhoneErrorMessage, makeRack } from "@/lib/api/phones/phones"
import { emptyWrittenPageBody, type WrittenPageNode } from "@/lib/pages/written-page-body"
import { RACK_DESCRIPTION_MAX, RACK_NAME_MAX } from "@/lib/phones/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Typed lines as the editor's document, one paragraph a line, so the left panel opens them for editing in place. */
function paragraphs(text: string): WrittenPageNode {
  const lines = text.replace(/\r/g, "").split("\n")
  if (!text.trim()) return emptyWrittenPageBody()
  return {
    type: "doc",
    content: lines.map((line) => (line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" })),
  }
}

/**
 * New rack (Racks dashboard, parts 76 and 78; Tyler, 5 Nov 2026: "create
 * rack > enter name, discription"). Create makes the rack with its name and
 * description, then the same dropdown shows the one-time code and the command
 * that installs the rack program on the computer the phones plug into, for
 * that rack. Once the program pairs, it says so and opens the rack's
 * page. Open the rack goes there at once; the code keeps working there.
 */
export function NewRackDialog({
  open,
  onClose,
  onOpenRack,
}: {
  open: boolean
  onClose: () => void
  /** Goes to the rack's page, after Create. */
  onOpenRack: (rackId: string) => void
}) {
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [made, setMade] = React.useState<{ id: string; name: string } | null>(null)

  function reset() {
    setName("")
    setDescription("")
    setInvalid(false)
    setMade(null)
  }

  async function create() {
    if (!name.trim()) {
      setInvalid(true)
      showErrorToast("Give the rack a name first.")
      return
    }
    setSaving(true)
    try {
      const { id } = await makeRack({ name: name.trim(), description: paragraphs(description) })
      setMade({ id, name: name.trim() })
    } catch (error) {
      showErrorToast(getPhoneErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  function close() {
    reset()
    onClose()
  }

  function openMade() {
    if (!made) return
    const { id } = made
    reset()
    onOpenRack(id)
  }

  if (made) {
    return (
      <FormDropdown
        open={open}
        title={`Install ${made.name}`}
        width={WIDE_DROPDOWN}
        onClose={close}
        footer={
          <>
            <Button type="button" variant="outline" size="sm" onClick={close}>
              Later
            </Button>
            <Button type="button" size="sm" onClick={openMade}>
              Open the rack
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">The rack is made. Install the rack program on the computer its phones plug into, with the command below.</p>
        <RackPairing rackId={made.id} makeAtOnce onPaired={openMade} />
      </FormDropdown>
    )
  }

  return (
    <FormDropdown
      open={open}
      title="New rack"
      tip="The computer the phones plug into. Name it now; the next step installs the rack program on that computer."
      dirty={Boolean(name.trim() || description.trim())}
      busy={saving}
      submitLabel="Create rack"
      onSubmit={() => void create()}
      onClose={close}
    >
      <div className="grid gap-2">
        <Label htmlFor="new-rack-name">Name</Label>
        <Input
          id="new-rack-name"
          autoFocus
          value={name}
          maxLength={RACK_NAME_MAX}
          placeholder="Desk rack"
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setName(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="new-rack-description">Description</Label>
        <Textarea
          id="new-rack-description"
          rows={2}
          value={description}
          maxLength={RACK_DESCRIPTION_MAX}
          placeholder="Where it is, whose internet it uses, what it is for"
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
    </FormDropdown>
  )
}
