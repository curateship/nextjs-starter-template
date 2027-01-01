import * as React from "react"
import { Link } from "@tanstack/react-router"
import { HistoryIcon, LanguagesIcon, Loader2Icon } from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { SteadyLabel } from "@/components/video-assets/steady-label"
import {
  getCarouselErrorMessage,
  listCarouselVersions,
  restoreCarouselVersion,
  translateCarouselCopies,
  type CarouselItem,
  type CarouselVersionItem,
} from "@/lib/api/video/carousels"
import { formatDateTime } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"
import { VERSION_REASON_LABEL } from "@/lib/video/project-versions"
import {
  TRANSLATE_LANGUAGES,
  TRANSLATE_LANGUAGES_AT_ONCE,
  TRANSLATE_TOO_MANY_LANGUAGES_MESSAGE,
  type TranslateLanguage,
} from "@/lib/video/translate"
import { cn } from "@/lib/utils"


/**
 * Copies in other languages (workspace/docs/carousel-writing.md): tick the
 * languages, and each becomes a new carousel with every text box translated.
 * The carousel open here is saved first and never changed.
 */
export function TranslateCopiesDialog({
  open,
  onOpenChange,
  carouselId,
  beforeTranslate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  carouselId: string
  /** Saves what is on screen, so the copies are made from it. */
  beforeTranslate: () => Promise<void>
}) {
  const [picked, setPicked] = React.useState<Set<TranslateLanguage>>(new Set())
  const [busy, setBusy] = React.useState(false)
  const [made, setMade] = React.useState<CarouselItem[] | null>(null)

  async function translate() {
    if (!picked.size) {
      showErrorToast("Tick at least one language.")
      return
    }
    setBusy(true)
    try {
      await beforeTranslate()
      const result = await translateCarouselCopies(carouselId, [...picked])
      setMade(result.made)
      if (result.failed.length) {
        showErrorToast(
          `${result.failed.map((item) => item.language).join(", ")} could not be made: ${result.failed[0].message}`
        )
      }
    } catch (error) {
      showErrorToast(getCarouselErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  // Closing always starts the next opening afresh, with nothing ticked.
  function close() {
    if (busy) return
    setMade(null)
    setPicked(new Set())
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true)
        else close()
      }}
    >
      <DialogContent variant="admin" className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Copies in other languages</DialogTitle>
          <DialogDescription>
            Each language you tick becomes a new carousel with every text box
            translated. This one stays as it is.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {made ? (
            <Card size="sm">
              <CardHeader>
                <CardTitle>Made</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                {made.length ? (
                  made.map((copy) => (
                    <Link
                      key={copy.id}
                      to="/admin/video-carousels/$projectId"
                      params={{ projectId: copy.carousel_project_id }}
                      search={{ carousel: copy.id }}
                      className={cn(textLinkClassName, "text-sm")}
                    >
                      {copy.name}
                    </Link>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No copies were made.
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  Translated words often run longer. A slide whose text no
                  longer fits is marked in its Slides list.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card size="sm">
              <CardHeader>
                <CardTitle>Languages</CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="max-h-80">
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {TRANSLATE_LANGUAGES.map((language) => {
                      const id = `carousel-language-${language.replace(/\W+/g, "-")}`
                      const on = picked.has(language)
                      return (
                        <li key={language}>
                          <label htmlFor={id} className="flex items-center gap-3 text-sm">
                            <Checkbox
                              id={id}
                              checked={on}
                              onCheckedChange={(checked) => {
                                if (checked === true && picked.size >= TRANSLATE_LANGUAGES_AT_ONCE) {
                                  showErrorToast(
                                    `${TRANSLATE_TOO_MANY_LANGUAGES_MESSAGE}.`
                                  )
                                  return
                                }
                                setPicked((current) => {
                                  const next = new Set(current)
                                  if (checked === true) next.add(language)
                                  else next.delete(language)
                                  return next
                                })
                              }}
                            />
                            {language}
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </ScrollArea>
              </CardContent>
            </Card>
          )}
        </DialogBody>
        <DialogFooter>
          {made ? (
            <Button type="button" onClick={close}>
              Done
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={close}
              >
                Cancel
              </Button>
              <Button type="button" disabled={busy} onClick={() => void translate()}>
                {busy ? <Loader2Icon className="animate-spin" /> : <LanguagesIcon />}
                <SteadyLabel
                  busy={busy}
                  idle={
                    picked.size
                      ? `Make ${picked.size} ${picked.size === 1 ? "copy" : "copies"}`
                      : "Make copies"
                  }
                  working="Translating…"
                />
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Earlier versions (workspace/docs/carousel-history.md): the slides as they
 * were before a break, every hour of editing and before each restore. One
 * can be looked at and brought back; what is there now is kept first.
 */
export function CarouselVersionsDialog({
  open,
  onOpenChange,
  carouselId,
  beforeRestore,
  onRestored,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  carouselId: string
  beforeRestore: () => Promise<void>
  onRestored: () => void
}) {
  const [versions, setVersions] = React.useState<CarouselVersionItem[] | null>(null)
  const [versionsError, setVersionsError] = React.useState<string | null>(null)
  const [reads, setReads] = React.useState(0)
  const [pickedId, setPickedId] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    let active = true
    listCarouselVersions(carouselId)
      .then((loaded) => {
        if (active) setVersions(loaded)
      })
      .catch((error) => {
        if (!active) return
        setVersionsError(getCarouselErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [carouselId, open, reads])

  const picked = versions?.find((version) => version.id === pickedId) ?? versions?.[0]
  const none = versions?.length === 0

  async function restore() {
    if (!picked) {
      showErrorToast("There is no earlier version to bring back yet.")
      return
    }
    setBusy(true)
    try {
      await beforeRestore()
      await restoreCarouselVersion(carouselId, picked.id)
      onRestored()
    } catch (error) {
      showErrorToast(getCarouselErrorMessage(error))
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next)
      }}
    >
      <DialogContent variant="admin" className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Earlier versions</DialogTitle>
          <DialogDescription>
            Kept when you come back after half an hour, every hour you edit,
            and before each restore. Bringing one back keeps what is here now.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {versions === null && versionsError ? (
            <ErrorRow
              message={versionsError}
              onRetry={() => {
                setVersionsError(null)
                setReads((count) => count + 1)
              }}
            />
          ) : versions === null ? (
            <LoadingRow label="Reading the versions" />
          ) : none ? (
            <p className="text-sm text-muted-foreground">
              No earlier versions yet. One is kept the next time you come back
              to this carousel after half an hour, and every hour you edit it.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <ul aria-label="Versions" className="grid content-start gap-1">
                {versions.map((version) => {
                  const on = version.id === picked?.id
                  return (
                    <li key={version.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPickedId(version.id)}
                        className={cn(
                          "grid w-full gap-0.5 rounded-md border p-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          on ? "border-primary bg-muted" : "border-transparent"
                        )}
                      >
                        <span className="font-medium">
                          {formatDateTime(version.saved_at)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {VERSION_REASON_LABEL[version.reason]} ·{" "}
                          {version.slide_count}{" "}
                          {version.slide_count === 1 ? "slide" : "slides"} ·{" "}
                          {version.format}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {picked ? (
                <ScrollArea className="max-h-[60vh]">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {picked.slides.map((slide, index) => (
                      <div key={slide.id} className="overflow-hidden rounded-md border">
                        <StaticSlidePreview
                          slide={slide}
                          format={picked.format}
                          index={index}
                          count={picked.slides.length}
                        />
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              ) : null}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {none ? "Close" : "Cancel"}
          </Button>
          {none ? null : (
            <Button
              type="button"
              disabled={busy}
              onClick={() => void restore()}
            >
              {busy ? <Loader2Icon className="animate-spin" /> : <HistoryIcon />}
              Bring this version back
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
