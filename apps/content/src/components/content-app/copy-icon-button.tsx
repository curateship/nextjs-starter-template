import type * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"

import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A Copy button with no room for words: the icon turns to a tick and the
 * tooltip reads "Copied" for a moment once `text` is on the clipboard. A copy
 * the browser refuses shows nothing here and `failed` in the error toast.
 * One with words uses `CopyLabel`.
 */
export function CopyIconButton({
  text,
  label,
  name = label,
  failed,
  variant = "ghost",
  size = "icon-sm",
}: {
  text: string
  /** The tooltip, such as "Copy the number". */
  label: string
  /** What a screen reader says, where several on one page share a tooltip. */
  name?: string
  failed: string
} & Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  const { copied, flash } = useCopiedFlash()
  return (
    <Hint label={copied ? "Copied" : label}>
      <Button
        type="button"
        variant={variant}
        size={size}
        aria-label={copied ? "Copied" : name}
        onClick={() => {
          if (text) void navigator.clipboard.writeText(text).then(flash, () => showErrorToast(failed))
        }}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </Button>
    </Hint>
  )
}
