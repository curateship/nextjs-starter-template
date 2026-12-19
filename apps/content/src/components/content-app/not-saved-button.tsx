import { CloudOffIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"

const LABEL = "Not saved. Trying again"

/**
 * In an editor's header while a save that failed waits to try again
 * (editor-keys.md, "A save that fails"). Pressing it tries now.
 */
export function NotSavedButton({ onRetry }: { onRetry: () => void }) {
  return (
    <Hint label={LABEL}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="text-destructive"
        aria-label={`${LABEL}. Press to try now`}
        onClick={onRetry}
      >
        <CloudOffIcon />
      </Button>
    </Hint>
  )
}
