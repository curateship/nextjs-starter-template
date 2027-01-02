import * as React from "react"
import {
  AudioLinesIcon,
  CalendarIcon,
  CircleDotIcon,
  CpuIcon,
  FileTextIcon,
  PaletteIcon,
  SparklesIcon,
  TagsIcon,
  TypeIcon,
  UserRoundIcon,
} from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { ImageUpload } from "@/components/shared/image-upload"
import { PropertyBoxRow, PropertyDate, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { ActorSheetCard } from "@/components/video-assets/actor-sheet-card"
import { ActorVoiceRow } from "@/components/video-assets/actor-voice-row"
import { TagInput } from "@/components/video-assets/tag-input"
import { Label } from "@/components/ui/label"
import { aiUnitCostCents } from "@/lib/ai/ai-models"
import { getActorErrorMessage, IMAGE_MODELS, updateActor, type ActorItem, type ActorPayload } from "@/lib/api/video/actors"
import type { ProjectItem } from "@/lib/api/video/projects"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ACTOR_STATUS_LABELS, normalizeAssetTags, type ImageModelId } from "@/lib/video/asset-factories"
import { formatCents } from "@/lib/video/project-spend"

const NO_LOOK = "none"

type Fields = {
  name: string
  prompt: string
  model: ImageModelId
  status: "active" | "inactive"
  tags: string
  referenceMediaUrl: string
  /** The voice it speaks in, or "" for none. */
  voiceId: string
}

function fieldsOf(actor: ActorItem): Fields {
  return {
    name: actor.name,
    prompt: actor.prompt,
    model: actor.model,
    status: actor.status,
    tags: actor.tags.join(", "),
    referenceMediaUrl: actor.reference_media_url ?? "",
    voiceId: actor.voice_id ?? "",
  }
}

function payloadOf(fields: Fields, lookProjectId: string): ActorPayload {
  return {
    ...fields,
    referenceMediaUrl: fields.referenceMediaUrl || null,
    lookProjectId: lookProjectId || null,
    voiceId: fields.voiceId || null,
  }
}

/**
 * One actor on Assets' right panel (`workspace/docs/assets.md`): its
 * Details, its character sheet with the main image first, and what its
 * next image is made with. Every line saves itself 700ms after the last change, as a voice does,
 * so picking another card never drops what was typed. Re-pose, in the footer,
 * makes a new main image from the description and costs one image. The look is
 * used only for that image, so it is never saved.
 */
export function ActorRecord({
  actor,
  projects,
  actions,
  onChanged,
}: {
  actor: ActorItem
  /** The projects whose look a new image can be made in. */
  projects: ProjectItem[]
  actions: RecordAction[]
  /** The actor as it now stands, after a save, a Re-pose or a change to its sheet. */
  onChanged: (actor: ActorItem) => void
}) {
  const [lookProjectId, setLookProjectId] = React.useState("")
  const [reposing, setReposing] = React.useState(false)
  const draft = useAutoSave<Fields>(fieldsOf(actor), {
    save: async (fields) => onChanged(await updateActor(actor.id, payloadOf(fields, ""), false)),
    describeError: getActorErrorMessage,
    blockedReason: (fields) => (fields.name.trim() && fields.prompt.trim() ? null : "Give the actor a name and a description first."),
  })
  const form = draft.value
  const set = <K extends keyof Fields>(key: K, next: Fields[K]) => draft.change((current) => ({ ...current, [key]: next }))

  async function repose() {
    if (!form.name.trim() || !form.prompt.trim()) {
      showErrorToast("Give the actor a name and a description first.")
      return
    }
    setReposing(true)
    try {
      // A save still waiting goes first, so it cannot land after the new image and put the old one back.
      await draft.saveNow()
      onChanged(await updateActor(actor.id, payloadOf(draft.latest(), lookProjectId), true))
    } catch (error) {
      showErrorToast(getActorErrorMessage(error))
    } finally {
      setReposing(false)
    }
  }

  const tags = normalizeAssetTags(form.tags)
  const withLook = projects.filter((project) => project.look)
  const look = withLook.find((project) => project.id === lookProjectId)
  const reposeAction: RecordAction = {
    tick: "repose",
    label: `Re-pose · ${formatCents(aiUnitCostCents(form.model, 1))}`,
    short: "Re-pose",
    icon: SparklesIcon,
    primary: true,
    busy: reposing,
    act: () => void repose(),
  }

  return (
    <RecordFrame
      avatar={<UserRoundIcon aria-hidden />}
      title={form.name.trim() || "Untitled actor"}
      status={{ label: ACTOR_STATUS_LABELS[form.status], dot: STATUS_DOT[form.status === "active" ? "live" : "quiet"] }}
      hideLabel="Hide the actor"
      body={
        <>
          <RecordDetails
            storageId="actor-character"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow icon={<TypeIcon />} label="Name" value={form.name} tone={form.name.trim() ? "plain" : "missing"} maxLength={200} onType={(next) => set("name", next)} />
                    <PropertyMenuRow
                      icon={<CircleDotIcon />}
                      label="Status"
                      value={ACTOR_STATUS_LABELS[form.status]}
                      selected={form.status}
                      options={(["active", "inactive"] as const).map((status) => ({ value: status, label: ACTOR_STATUS_LABELS[status] }))}
                      onPick={(status) => set("status", status as Fields["status"])}
                    />
                    <PropertyTextRow
                      icon={<FileTextIcon />}
                      label="Description"
                      name="Description or new pose"
                      value={form.prompt}
                      tone={form.prompt.trim() ? "plain" : "missing"}
                      multiline
                      maxLength={5000}
                      counted
                      tip="Re-pose makes a new main image from these words."
                      onType={(next) => set("prompt", next)}
                    />
                    <ActorVoiceRow icon={<AudioLinesIcon />} value={form.voiceId} busy={reposing} onChange={(voiceId) => set("voiceId", voiceId)} />
                    <PropertyBoxRow icon={<TagsIcon />} label="Tags" value={tags.join(", ") || "None"} tone={tags.length ? "plain" : "empty"}>
                      <div className="grid gap-1.5">
                        <Label htmlFor="actor-tags">Tags</Label>
                        <TagInput id="actor-tags" value={tags} onChange={(next) => set("tags", next.join(", "))} placeholder="Type a tag and press Enter" />
                      </div>
                    </PropertyBoxRow>
                    <PropertyFact icon={<CalendarIcon />} label="Added" value={<PropertyDate value={actor.created_at} />} />
                  </PropertyRows>
                ),
              },
              {
                // What Re-pose makes the next image with: three lines that belong together, so a tab of Details.
                key: "next-image",
                name: "Next image",
                lines: (
                  <PropertyRows>
                    <PropertyMenuRow
                      icon={<CpuIcon />}
                      label="Model"
                      value={IMAGE_MODELS.find((model) => model.id === form.model)?.label ?? form.model}
                      selected={form.model}
                      options={IMAGE_MODELS.map((model) => ({ value: model.id, label: model.label }))}
                      onPick={(model) => set("model", model as ImageModelId)}
                    />
                    <PropertyBoxRow
                      icon={<UserRoundIcon />}
                      label="Reference photo"
                      value={form.referenceMediaUrl ? "From Media" : "None"}
                      tone={form.referenceMediaUrl ? "plain" : "empty"}
                    >
                      <ImageUpload
                        label="Reference photo"
                        value={form.referenceMediaUrl}
                        onChange={(value) => set("referenceMediaUrl", value)}
                        aspect="square"
                        fit="cover"
                        disabled={reposing}
                        hint="Optional. Use a clear portrait to preserve a real person's appearance."
                      />
                    </PropertyBoxRow>
                    <PropertyMenuRow
                      icon={<PaletteIcon />}
                      label="Project look"
                      value={look?.name ?? "None"}
                      tone={look ? "plain" : "empty"}
                      selected={look?.id ?? NO_LOOK}
                      options={[{ value: NO_LOOK, label: "None" }, ...withLook.map((project) => ({ value: project.id, label: project.name }))]}
                      onPick={(next) => setLookProjectId(next === NO_LOOK ? "" : next)}
                      tip={
                        look?.look
                          ? `${look.look.style ?? "No style line."}${look.look.picture_url ? " Plus its look image." : ""}`
                          : "Re-pose makes the image in that project's style, with its look image as an extra reference. Only projects with a look are listed."
                      }
                    />
                  </PropertyRows>
                ),
              },
            ]}
          />
          <ActorSheetCard actor={actor} onChange={onChanged} />
        </>
      }
      footer={<RecordFooter kind="content-actor" defaults={["repose"]} label="More for this actor" actions={[reposeAction, ...actions]} />}
    />
  )
}
