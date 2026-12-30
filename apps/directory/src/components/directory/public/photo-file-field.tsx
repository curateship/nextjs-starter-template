import * as React from "react"
import { ImagePlus, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * One picture, kept in the browser until Send. Drawn like the shared image
 * box: a dashed frame with the picture in it, and a round button to take it
 * off.
 */
export function PhotoFileField({
  id,
  hint,
  types,
  check,
  photo,
  disabled,
  onChange,
}: {
  id: string
  hint: string
  /** The kinds of file the browser offers. */
  types: readonly string[]
  /** Why a file can't be taken, or null. */
  check: (file: File) => string | null
  photo: File | null
  disabled: boolean
  onChange: (photo: File | null) => void
}) {
  const input = React.useRef<HTMLInputElement>(null)
  // Worked out from the photo, and let go of when it changes or the form
  // goes, so a picked picture never stays held in the browser's memory.
  const preview = React.useMemo(
    () => (photo ? URL.createObjectURL(photo) : null),
    [photo]
  )
  React.useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )

  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor={id}
        hint={hint}
      >
        Photo (optional)
      </FieldLabel>
      <input
        ref={input}
        type="file"
        accept={types.join(",")}
        className="hidden"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null
          event.target.value = ""
          if (!file) return
          const problem = check(file)
          if (problem) {
            showErrorToast(problem)
            return
          }
          dismissErrorToast()
          onChange(file)
        }}
      />
      {/* Capped, or on a wide screen the picture takes the whole page. */}
      <div className="group relative w-full sm:max-w-sm">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          className="block w-full cursor-pointer overflow-hidden rounded-lg border-2 border-dashed transition-colors outline-none focus-visible:border-ring disabled:cursor-default disabled:opacity-50"
        >
          {preview ? (
            <img
              src={preview}
              alt={photo?.name ?? "The photo"}
              className="aspect-video w-full bg-muted/50 object-cover"
            />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-muted/50 transition-colors group-hover:bg-muted">
              <ImagePlus className="size-5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">
                Choose a photo
              </span>
            </div>
          )}
        </button>
        {photo ? (
          <Button
            type="button"
            variant="destructive"
            size="icon-sm"
            disabled={disabled}
            className="absolute top-0 right-0 translate-x-1/2 -translate-y-1/2 rounded-full shadow-md ring-2 ring-background"
            onClick={() => onChange(null)}
          >
            <XIcon className="size-4" />
            <span className="sr-only">Remove the photo</span>
          </Button>
        ) : null}
      </div>
    </div>
  )
}
