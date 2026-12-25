import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How long the Copy button says "Copied" before it reads Copy again. */
const COPIED_MS = 2_000

/** Copy beside a deal's code, whether Show code or Claim it showed it. */
export function CopyCodeButton({ code }: { code: string }) {
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      showErrorToast("The code could not be copied. Select it and copy it by hand.")
    }
  }

  return (
    <Button type="button" variant="outline" onClick={() => void copy()}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? "Copied" : "Copy"}
    </Button>
  )
}
