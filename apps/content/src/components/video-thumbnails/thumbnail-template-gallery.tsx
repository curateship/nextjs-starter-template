import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FittedPreview } from "@/components/video-thumbnails/thumbnail-layer"
import { useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { THUMBNAIL_SHAPE_LABELS, type ThumbnailShape } from "@/lib/video/thumbnails"
import { cn } from "@/lib/utils"
import { focusRing } from "@/lib/layout/focus-ring"

/**
 * "From a template" in the Thumbnail panel's +: every template the open
 * project may use, as a small picture drawn from its own layers with its name
 * under it, wide and tall apart (Template gallery). Its empty picture spots
 * show as spots. A press makes a thumbnail from it, as the old list did.
 * Templates kept to this project come first and say so.
 */
export function TemplateGallery({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { templates, create, busy } = useThumbnails()
  const shapes: ThumbnailShape[] = ["wide", "tall"]
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="admin" className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>From a template</DialogTitle>
          <DialogDescription>Pick one to start a thumbnail from it. Its picture spots fill with the play bar&apos;s frame.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {shapes.map((shape) => {
            const shown = templates.filter((template) => template.shape === shape)
            if (!shown.length) return null
            return (
              <section key={shape} aria-label={THUMBNAIL_SHAPE_LABELS[shape]} className="grid gap-2">
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{THUMBNAIL_SHAPE_LABELS[shape]}</h3>
                <div className={cn("grid gap-3", shape === "wide" ? "grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]")}>
                  {shown.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      data-template-tile={template.id}
                      disabled={busy !== null}
                      className={cn("grid gap-1.5 rounded-lg p-1.5 text-left hover:bg-accent/60 disabled:opacity-50", focusRing)}
                      onClick={() => {
                        onOpenChange(false)
                        void create({ shape: template.shape, templateId: template.id })
                      }}
                    >
                      <span className="overflow-hidden rounded-md bg-muted">
                        <FittedPreview
                          design={{ shape: template.shape, backgroundColor: template.background_color, layers: template.layers }}
                          filterKey={`template-${template.id}`}
                        />
                      </span>
                      <span className="line-clamp-2 text-sm font-medium break-words">{template.name}</span>
                      {template.project_id ? <span className="text-xs text-muted-foreground">Only this project</span> : null}
                    </button>
                  ))}
                </div>
              </section>
            )
          })}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
