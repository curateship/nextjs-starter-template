import * as React from "react"
import {
  Loader2Icon,
  ShirtIcon,
  SparklesIcon,
  Trash2Icon,
  InfoIcon,
} from "lucide-react"

import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ImageUpload } from "@/components/shared/image-upload"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { LengthCounter } from "@/components/video-assets/length-counter"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getExtraErrorMessage, updateExtra, type ExtraItem } from "@/lib/api/video/extras"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ASSET_DRAW_CENTS } from "@/lib/video/assets"
import { EXTRA_KIND_LABELS, EXTRA_PICTURE_MISSING_MESSAGE } from "@/lib/video/extras"
import { formatCents } from "@/lib/video/project-spend"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"

type Fields = { name: string; prompt: string; imageMediaUrl: string }

/**
 * One clothing item, backdrop, prop or hair look on Assets' right panel
 * (`workspace/docs/assets.md`), with what its window had: name, description
 * and picture. Each saves itself 700ms after the last change. The picture is
 * picked from Media, or drawn again by AI from the description with Draw with
 * AI at the foot; the old picture stays in Media. Delete is in the ⋮.
 */
export function ExtraRecord({
  extra,
  onChanged,
  onDelete,
}: {
  extra: ExtraItem
  onChanged: (extra: ExtraItem) => void
  onDelete: () => void
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [drawing, setDrawing] = React.useState(false)
  const labels = EXTRA_KIND_LABELS[extra.kind]
  const draft = useAutoSave<Fields>(
    { name: extra.name, prompt: extra.prompt, imageMediaUrl: extra.image_url },
    {
      save: async (fields) => onChanged(await updateExtra(extra.id, fields, false)),
      describeError: getExtraErrorMessage,
      blockedReason: (fields) =>
        !fields.name.trim() || !fields.prompt.trim()
          ? `Give the ${labels.one} a name and a description first.`
          : fields.imageMediaUrl
            ? null
            : EXTRA_PICTURE_MISSING_MESSAGE,
    }
  )
  const form = draft.value
  const set = (key: keyof Fields, next: string) => draft.change((current) => ({ ...current, [key]: next }))
  const flush = () => void draft.saveNow()

  async function draw() {
    if (!form.name.trim() || !form.prompt.trim()) {
      showErrorToast(`Give the ${labels.one} a name and a description first.`)
      return
    }
    setDrawing(true)
    try {
      // A save still waiting goes first, so it cannot land after the new picture and put the old one back.
      await draft.saveNow()
      const saved = await updateExtra(extra.id, draft.latest(), true)
      draft.reset({ name: saved.name, prompt: saved.prompt, imageMediaUrl: saved.image_url })
      onChanged(saved)
    } catch (error) {
      showErrorToast(getExtraErrorMessage(error))
    } finally {
      setDrawing(false)
    }
  }

  return (
    <RecordFrame
      avatar={<ShirtIcon aria-hidden />}
      title={form.name.trim() || `Untitled ${labels.one}`}
      line={labels.tab}
      hideLabel={`Hide the ${labels.one}`}
      actions={
        <TabbedMenu
          label={`${labels.tab} menu`}
          align="end"
          width="20.4rem"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          tabs={[
            {
              value: "general",
              label: "General",
              content: (
                <RecordMenuBody>
                  <RecordMenuActions>
                    <MenuAction
                      destructive
                      icon={<Trash2Icon className="size-4" />}
                      onClick={() => {
                        setMenuOpen(false)
                        onDelete()
                      }}
                    >
                      Delete
                    </MenuAction>
                  </RecordMenuActions>
                </RecordMenuBody>
              ),
            },
          ]}
        />
      }
      body={
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 pt-3.75">
          <PanelCard icon={<InfoIcon />} storageId="extra-details" title={labels.tab}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <div className="grid gap-2">
                <Label htmlFor="extra-name">Name</Label>
                <Input
                  id="extra-name"
                  value={form.name}
                  maxLength={200}
                  aria-invalid={!form.name.trim() || undefined}
                  onChange={(event) => set("name", event.target.value)}
                  onBlur={flush}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") flush()
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="extra-description">Description</Label>
                <Textarea
                  id="extra-description"
                  rows={1}
                  value={form.prompt}
                  maxLength={5000}
                  aria-invalid={!form.prompt.trim() || undefined}
                  onChange={(event) => set("prompt", event.target.value)}
                  onBlur={flush}
                />
                <LengthCounter length={form.prompt.length} max={5000} />
              </div>
              <ImageUpload
                label="Picture"
                value={form.imageMediaUrl}
                onChange={(value) => set("imageMediaUrl", value)}
                aspect="square"
                fit="contain"
                disabled={drawing}
                className="max-w-48"
                hint="Pick one from Media, or press Draw with AI to make one from the description."
              />
            </div>
          </PanelCard>
        </div>
      }
      footer={
        <>
          <FooterState>
            {/* The price is said here, not on the button, which ran past the narrowest panel at 1280 (polish batch 15). */}
            <span className="text-muted-foreground">
              Draw with AI makes a new picture from the description, for {formatCents(ASSET_DRAW_CENTS)}.
            </span>
          </FooterState>
          <Button type="button" disabled={drawing} onClick={() => void draw()}>
            {drawing ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            Draw with AI
          </Button>
        </>
      }
    />
  )
}
