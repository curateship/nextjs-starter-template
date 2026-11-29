import * as React from "react"

import { PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import { usePromoSaveStatus } from "@/components/social/guest/guest-mode"
import { ColorSwatch } from "@/components/ui/color-swatch"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { LengthCounter } from "@/components/video-assets/length-counter"
import {
  getCarouselProjectErrorMessage,
  loadCarouselLook,
  saveCarouselLook,
  type CarouselProjectItem,
} from "@/lib/api/video/carousel-projects"
import { useLoad } from "@/lib/hooks/use-load"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { CAROUSEL_FOOTER_MAX, carouselLookSchema, type CarouselLook } from "@/lib/video/carousel-look"
import {
  CAROUSEL_LETTER_SPACING_RANGE,
  CAROUSEL_LINE_HEIGHT_RANGE,
  CAROUSEL_OUTLINE_WIDTH_MAX,
} from "@/lib/video/carousel-schema"
import { TEXT_FONTS } from "@/lib/video/text-fonts"

/** How long typing has to stop before the look saves, as the ⋮'s other rows wait. */
const SAVE_AFTER_MS = 700

/** Every look field as typed; empty keeps the app's own starting value. */
type LookDraft = Record<keyof CarouselLook, string>

const LOOK_KEYS = [
  "fontId",
  "textColor",
  "fontSize",
  "lineHeight",
  "letterSpacing",
  "boxColor",
  "outlineColor",
  "outlineWidth",
  "backgroundColor",
] as const satisfies readonly (keyof CarouselLook)[]

const NUMBER_KEYS = new Set<keyof CarouselLook>(["fontSize", "lineHeight", "letterSpacing", "outlineWidth"])

const LOOK_LABELS: Record<keyof CarouselLook, string> = {
  fontId: "the font",
  textColor: "the text colour",
  fontSize: "the largest text size",
  lineHeight: "the line height",
  letterSpacing: "the letter spacing",
  boxColor: "the box colour",
  outlineColor: "the outline colour",
  outlineWidth: "the outline width",
  backgroundColor: "the slide background",
}

const USUAL_FONT = "usual"
const HEX = /^#[0-9a-f]{6}$/i

function draftOf(look: CarouselLook): LookDraft {
  return Object.fromEntries(LOOK_KEYS.map((key) => [key, look[key] === undefined ? "" : String(look[key])])) as LookDraft
}

/** The typed look, checked; the first field that is wrong is named. */
function readLook(draft: LookDraft): { look: CarouselLook } | { error: string; field: keyof CarouselLook } {
  const value: Record<string, string | number> = {}
  for (const key of LOOK_KEYS) {
    const typed = draft[key].trim()
    if (!typed) continue
    value[key] = NUMBER_KEYS.has(key) ? Number(typed) : typed
  }
  const parsed = carouselLookSchema.safeParse(value)
  if (parsed.success) return { look: parsed.data }
  const field = String(parsed.error.issues[0]?.path[0] ?? "fontId") as keyof CarouselLook
  return { error: `Check ${LOOK_LABELS[field] ?? "the look"}.`, field }
}

/**
 * The project ⋮'s Carousels tab, on Content (Tyler, 27 Nov 2026: "Merge
 * Carousels into projects"; it was a cog on the carousel project's row): the
 * look a new carousel in the project starts with, its font, text colour, text
 * sizes, box, outline and slide background, and the caption footer. Each row
 * opens its field, and the look saves itself 700ms after typing stops, with
 * Saving… and Saved in the page header. A change shapes the next new carousel
 * and never one already made.
 */
export function CarouselLookTab({ projectId }: { projectId: string }) {
  const loaded = useLoad(() => loadCarouselLook(projectId), getCarouselProjectErrorMessage, { keys: [projectId] })
  if (loaded.error) {
    return (
      <div className="p-3">
        <ErrorRow message={loaded.error} onRetry={loaded.retry} />
      </div>
    )
  }
  if (!loaded.data) {
    return (
      <div className="p-3">
        <LoadingRow label="Opening the carousel look…" />
      </div>
    )
  }
  return <LookRows key={projectId} project={loaded.data} />
}

function LookRows({ project }: { project: CarouselProjectItem }) {
  const [look, setLook] = React.useState<LookDraft>(() => draftOf(project.look))
  const [footer, setFooter] = React.useState(project.caption_footer)
  const [wrong, setWrong] = React.useState<keyof CarouselLook | null>(null)
  const setSaveStatus = usePromoSaveStatus()
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const saved = React.useRef(JSON.stringify({ look: project.look, captionFooter: project.caption_footer }))

  const save = React.useCallback(
    async (nextLook: LookDraft, nextFooter: string) => {
      timer.current = null
      const read = readLook(nextLook)
      if ("error" in read) {
        setWrong(read.field)
        showErrorToast(read.error)
        return
      }
      setWrong(null)
      const settings = { look: read.look, captionFooter: nextFooter }
      const key = JSON.stringify(settings)
      if (key === saved.current) return
      setSaveStatus("saving")
      dismissErrorToast()
      try {
        await saveCarouselLook(project.id, settings)
        saved.current = key
        setSaveStatus("saved")
      } catch (error) {
        setSaveStatus("idle")
        showErrorToast(getCarouselProjectErrorMessage(error))
      }
    },
    [project.id, setSaveStatus]
  )

  // A save waiting when the tab closes goes at once.
  const latest = React.useRef({ look, footer, save })
  React.useEffect(() => {
    latest.current = { look, footer, save }
  })
  React.useEffect(
    () => () => {
      if (!timer.current) return
      clearTimeout(timer.current)
      void latest.current.save(latest.current.look, latest.current.footer)
    },
    []
  )

  function change(nextLook: LookDraft, nextFooter: string) {
    setLook(nextLook)
    setFooter(nextFooter)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void save(nextLook, nextFooter), SAVE_AFTER_MS)
  }
  const set = (key: keyof CarouselLook) => (value: string) => change({ ...look, [key]: value }, footer)
  // Left unset, a new carousel keeps what its template or the AI's draft has, which differs from one to the
  // next, so the row says so rather than "Usual" (polish batch 6, 28 Nov 2026).
  const shown = (key: keyof CarouselLook) => look[key].trim() || TEMPLATES_OWN
  const font = TEXT_FONTS.find((each) => each.id === look.fontId)

  return (
    <div className="grid gap-3 p-3">
      <PickGroup title="New carousels start with">
        <PickRow label="Font" value={font?.label ?? TEMPLATES_OWN}>
          <div className="grid gap-2">
            <Label htmlFor="carousel-look-font">Font</Label>
            <Select value={look.fontId || USUAL_FONT} onValueChange={(value) => set("fontId")(value === USUAL_FONT ? "" : value)}>
              <SelectTrigger id="carousel-look-font" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={USUAL_FONT}>The template's own font</SelectItem>
                {TEXT_FONTS.map((each) => (
                  <SelectItem key={each.id} value={each.id}>
                    {each.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </PickRow>
        <ColorRow field="textColor" label="Text colour" value={look.textColor} wrong={wrong === "textColor"} onChange={set("textColor")} shown={shown("textColor")} />
        <NumberRow field="fontSize" label="Largest text" value={look.fontSize} wrong={wrong === "fontSize"} onChange={set("fontSize")} shown={shown("fontSize")} min={8} max={220} step={1} />
        <NumberRow
          field="lineHeight"
          label="Line height"
          value={look.lineHeight}
          wrong={wrong === "lineHeight"}
          onChange={set("lineHeight")}
          shown={shown("lineHeight")}
          min={CAROUSEL_LINE_HEIGHT_RANGE.min}
          max={CAROUSEL_LINE_HEIGHT_RANGE.max}
          step={0.05}
        />
        <NumberRow
          field="letterSpacing"
          label="Letter spacing"
          value={look.letterSpacing}
          wrong={wrong === "letterSpacing"}
          onChange={set("letterSpacing")}
          shown={shown("letterSpacing")}
          min={CAROUSEL_LETTER_SPACING_RANGE.min}
          max={CAROUSEL_LETTER_SPACING_RANGE.max}
          step={0.01}
        />
        <ColorRow field="boxColor" label="Box behind the text" value={look.boxColor} wrong={wrong === "boxColor"} onChange={set("boxColor")} shown={shown("boxColor")} />
        <ColorRow field="outlineColor" label="Outline colour" value={look.outlineColor} wrong={wrong === "outlineColor"} onChange={set("outlineColor")} shown={shown("outlineColor")} />
        <NumberRow
          field="outlineWidth"
          label="Outline width"
          value={look.outlineWidth}
          wrong={wrong === "outlineWidth"}
          onChange={set("outlineWidth")}
          shown={shown("outlineWidth")}
          min={0}
          max={CAROUSEL_OUTLINE_WIDTH_MAX}
          step={1}
        />
        <ColorRow
          field="backgroundColor"
          label="Slide background"
          value={look.backgroundColor}
          wrong={wrong === "backgroundColor"}
          onChange={set("backgroundColor")}
          shown={shown("backgroundColor")}
        />
      </PickGroup>
      <PickGroup title="Caption">
        <PickRow label="Caption footer" value={<span className="min-w-0 truncate">{footer.trim() || "None"}</span>}>
          <div className="grid gap-2">
            <Label htmlFor="carousel-look-footer">Put at the end of every new carousel's caption</Label>
            <Textarea
              id="carousel-look-footer"
              rows={3}
              maxLength={CAROUSEL_FOOTER_MAX}
              value={footer}
              placeholder="#fitness #tips"
              onChange={(event) => change(look, event.target.value)}
            />
            <LengthCounter length={footer.length} max={CAROUSEL_FOOTER_MAX} />
          </div>
        </PickRow>
      </PickGroup>
      <p className="px-1 text-xs text-muted-foreground">A change shapes the next new carousel, never one already made.</p>
    </div>
  )
}

/** What an unset part of the look shows: a new carousel keeps its template's own. */
const TEMPLATES_OWN = "Template's own"

/** A colour of the look: the picker and its hex, which may be left empty for the template's own. */
function ColorRow({
  field,
  label,
  value,
  shown,
  wrong,
  onChange,
}: {
  field: keyof CarouselLook
  label: string
  value: string
  shown: string
  wrong: boolean
  onChange: (value: string) => void
}) {
  const id = `carousel-look-${field}`
  return (
    <PickRow label={label} value={shown}>
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <div className="flex items-center gap-2">
          <ColorSwatch
            aria-label={`${label} picker`}
            // Faded while unset, so the picker's black never reads as a choice.
            className={HEX.test(value) ? undefined : "opacity-30"}
            value={HEX.test(value) ? value : "#000000"}
            onChange={(event) => onChange(event.target.value)}
          />
          <Input
            id={id}
            className="w-28"
            value={value}
            placeholder="Template's own"
            maxLength={7}
            aria-invalid={wrong || undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      </div>
    </PickRow>
  )
}

function NumberRow({
  field,
  label,
  value,
  shown,
  wrong,
  onChange,
  min,
  max,
  step,
}: {
  field: keyof CarouselLook
  label: string
  value: string
  shown: string
  wrong: boolean
  onChange: (value: string) => void
  min: number
  max: number
  step: number
}) {
  const id = `carousel-look-${field}`
  return (
    <PickRow label={label} value={shown}>
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          placeholder="Template's own"
          aria-invalid={wrong || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </PickRow>
  )
}
