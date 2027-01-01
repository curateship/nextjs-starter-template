import * as React from "react"
import { ClockIcon, FileTextIcon, ImageIcon, ShirtIcon, SparklesIcon, TypeIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { ImageUpload } from "@/components/shared/image-upload"
import { PropertyBoxRow, PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { CoverImage } from "@/components/viral/cover-image"
import { getExtraErrorMessage, updateExtra, type ExtraItem } from "@/lib/api/video/extras"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ASSET_DRAW_CENTS } from "@/lib/video/assets"
import { EXTRA_KIND_LABELS, EXTRA_PICTURE_MISSING_MESSAGE } from "@/lib/video/extras"
import { formatCents } from "@/lib/video/project-spend"

type Fields = { name: string; prompt: string; imageMediaUrl: string }

/**
 * One clothing item, backdrop, prop or hair look on Assets' right panel
 * (`workspace/docs/assets.md`): its image, then its name, description and
 * image as lines that save themselves 700ms after the last change. The image
 * is picked from Media, or drawn again by AI from the description with Draw
 * with AI in the footer; the old one stays in Media.
 */
export function ExtraRecord({
  extra,
  actions,
  onChanged,
}: {
  extra: ExtraItem
  actions: RecordAction[]
  onChanged: (extra: ExtraItem) => void
}) {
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
  const set = (key: keyof Fields) => (next: string) => draft.change((current) => ({ ...current, [key]: next }))

  async function draw() {
    if (!form.name.trim() || !form.prompt.trim()) {
      showErrorToast(`Give the ${labels.one} a name and a description first.`)
      return
    }
    setDrawing(true)
    try {
      // A save still waiting goes first, so it cannot land after the new image and put the old one back.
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

  const drawAction: RecordAction = {
    tick: "draw",
    label: `Draw with AI · ${formatCents(ASSET_DRAW_CENTS)}`,
    short: "Draw",
    icon: SparklesIcon,
    primary: true,
    busy: drawing,
    act: () => void draw(),
  }

  return (
    <RecordFrame
      avatar={<ShirtIcon aria-hidden />}
      title={form.name.trim() || `Untitled ${labels.one}`}
      hideLabel={`Hide the ${labels.one}`}
      body={
        <>
          <span className="flex aspect-square w-full max-w-48 items-center justify-center justify-self-center overflow-hidden rounded-lg bg-muted">
            <CoverImage src={extra.image_url} className="size-full object-contain" fallback={<ShirtIcon className="size-8 text-muted-foreground" />} />
          </span>
          <RecordDetails storageId="extra-details">
            <PropertyRows>
              <PropertyTextRow icon={<TypeIcon />} label="Name" value={form.name} tone={form.name.trim() ? "plain" : "missing"} maxLength={200} onType={set("name")} />
              <PropertyTextRow
                icon={<FileTextIcon />}
                label="Description"
                value={form.prompt}
                tone={form.prompt.trim() ? "plain" : "missing"}
                multiline
                maxLength={5000}
                counted
                tip="Draw with AI makes the image from these words."
                onType={set("prompt")}
              />
              <PropertyBoxRow icon={<ImageIcon />} label="Image" value={form.imageMediaUrl ? "From Media" : "None"} tone={form.imageMediaUrl ? "plain" : "missing"}>
                <ImageUpload
                  label="Image"
                  value={form.imageMediaUrl}
                  onChange={set("imageMediaUrl")}
                  aspect="square"
                  fit="contain"
                  disabled={drawing}
                  hint="Pick one from Media, or click Draw with AI to make one from the description."
                />
              </PropertyBoxRow>
              <PropertyFact icon={<ShirtIcon />} label="Kind" value={labels.tab} />
              <PropertyFact icon={<ClockIcon />} label="Added" value={<PropertyDate value={extra.created_at} />} />
            </PropertyRows>
          </RecordDetails>
        </>
      }
      footer={<RecordFooter kind="content-extra" defaults={["draw"]} label={`More for this ${labels.one}`} actions={[drawAction, ...actions]} />}
    />
  )
}
