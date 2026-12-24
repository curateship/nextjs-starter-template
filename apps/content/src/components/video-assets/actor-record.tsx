import * as React from "react"
import { Loader2Icon, SparklesIcon, Trash2Icon, UserRoundIcon } from "lucide-react"

import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ImageUpload } from "@/components/shared/image-upload"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { ActorSheetCard } from "@/components/video-assets/actor-sheet-card"
import { LengthCounter } from "@/components/video-assets/length-counter"
import { ActorVoiceSelect } from "@/components/video-assets/actor-voice-select"
import { ProjectLookSelect } from "@/components/video-assets/project-look-select"
import { TagInput } from "@/components/video-assets/tag-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { CoverImage } from "@/components/viral/cover-image"
import { aiUnitCostCents } from "@/lib/ai/ai-models"
import {
  getActorErrorMessage,
  IMAGE_MODELS,
  updateActor,
  type ActorItem,
  type ActorPayload,
} from "@/lib/api/video/actors"
import type { ProjectItem } from "@/lib/api/video/projects"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ACTOR_STATUS_LABELS, normalizeAssetTags, type ImageModelId } from "@/lib/video/asset-factories"
import { formatCents } from "@/lib/video/project-spend"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"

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
 * One actor on Assets' right panel (`workspace/docs/assets.md`), with the
 * cards the actor window had: Character, Character sheet and Generation.
 * Every box saves itself 700ms after the last change, as a voice does, so
 * picking another card never drops what was typed. Re-pose, at the foot,
 * makes a new main picture from the description and costs one picture. The
 * look is used only for that picture, so it is never saved. Delete is in
 * the ⋮.
 */
export function ActorRecord({
  actor,
  projects,
  onChanged,
  onDelete,
}: {
  actor: ActorItem
  /** The projects whose look a new picture can be made in. */
  projects: ProjectItem[]
  /** The actor as it now stands, after a save, a Re-pose or a change to its sheet. */
  onChanged: (actor: ActorItem) => void
  onDelete: () => void
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [lookProjectId, setLookProjectId] = React.useState("")
  const [reposing, setReposing] = React.useState(false)
  const draft = useAutoSave<Fields>(fieldsOf(actor), {
    save: async (fields) => onChanged(await updateActor(actor.id, payloadOf(fields, ""), false)),
    describeError: getActorErrorMessage,
    blockedReason: (fields) => (fields.name.trim() && fields.prompt.trim() ? null : "Give the actor a name and a description first."),
  })
  const form = draft.value
  const set = <K extends keyof Fields>(key: K, next: Fields[K]) => draft.change((current) => ({ ...current, [key]: next }))
  const flush = () => void draft.saveNow()

  async function repose() {
    if (!form.name.trim() || !form.prompt.trim()) {
      showErrorToast("Give the actor a name and a description first.")
      return
    }
    setReposing(true)
    try {
      // A save still waiting goes first, so it cannot land after the new picture and put the old one back.
      await draft.saveNow()
      onChanged(await updateActor(actor.id, payloadOf(draft.latest(), lookProjectId), true))
    } catch (error) {
      showErrorToast(getActorErrorMessage(error))
    } finally {
      setReposing(false)
    }
  }

  return (
    <RecordFrame
      avatar={<UserRoundIcon aria-hidden />}
      title={form.name.trim() || "Untitled actor"}
      line={ACTOR_STATUS_LABELS[form.status]}
      hideLabel="Hide the actor"
      actions={
        <TabbedMenu
          label="Actor menu"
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
          <span className="flex aspect-[3/4] w-full max-w-48 items-center justify-center justify-self-center overflow-hidden rounded-lg bg-muted">
            <CoverImage src={actor.image_url} className="size-full object-cover" fallback={<UserRoundIcon className="size-8 text-muted-foreground" />} />
          </span>
          <PanelCard icon={<UserRoundIcon />} storageId="actor-character" title="Character">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <div className="grid gap-2">
                <Label htmlFor="actor-name">Name</Label>
                <Input
                  id="actor-name"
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
                <Label htmlFor="actor-description">Description or new pose</Label>
                <Textarea
                  id="actor-description"
                  value={form.prompt}
                  maxLength={5000}
                  aria-invalid={!form.prompt.trim() || undefined}
                  onChange={(event) => set("prompt", event.target.value)}
                  onBlur={flush}
                />
                <LengthCounter length={form.prompt.length} max={5000} />
              </div>
              <ActorVoiceSelect id="actor-voice" value={form.voiceId} onChange={(voiceId) => set("voiceId", voiceId)} disabled={reposing} />
              <ImageUpload
                label="Reference photo"
                value={form.referenceMediaUrl}
                onChange={(value) => set("referenceMediaUrl", value)}
                aspect="square"
                fit="cover"
                disabled={reposing}
                // Only the picture is kept small; held to 128px the label wrapped to two lines with its ⓘ far off
                // to the right (polish batch 6, 28 Nov 2026).
                className="[&>.group]:max-w-32"
                hint="Optional. Use a clear portrait to preserve a real person's appearance."
              />
            </div>
          </PanelCard>
          <ActorSheetCard actor={actor} onChange={onChanged} />
          <PanelCard icon={<SparklesIcon />} storageId="actor-generation" title="Generation">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <div className="flex flex-wrap gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="actor-model">Model</Label>
                  <Select value={form.model} onValueChange={(model) => set("model", model as ImageModelId)}>
                    <SelectTrigger id="actor-model">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {IMAGE_MODELS.map((model) => (
                        <SelectItem key={model.id} value={model.id}>
                          {model.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="actor-status">Status</Label>
                  <Select value={form.status} onValueChange={(status) => set("status", status as Fields["status"])}>
                    <SelectTrigger id="actor-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["active", "inactive"] as const).map((status) => (
                        <SelectItem key={status} value={status}>
                          {ACTOR_STATUS_LABELS[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="actor-tags">Tags</Label>
                <TagInput
                  id="actor-tags"
                  value={normalizeAssetTags(form.tags)}
                  onChange={(tags) => set("tags", tags.join(", "))}
                  placeholder="Type a tag and press Enter"
                  disabled={reposing}
                />
              </div>
              <ProjectLookSelect id="actor-look" projects={projects} value={lookProjectId} onChange={setLookProjectId} disabled={reposing} />
            </div>
          </PanelCard>
        </div>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">Re-pose makes a new main picture from the description.</span>
          </FooterState>
          <Button type="button" disabled={reposing} onClick={() => void repose()}>
            {reposing ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            Re-pose · {formatCents(aiUnitCostCents(form.model, 1))}
          </Button>
        </>
      }
    />
  )
}
