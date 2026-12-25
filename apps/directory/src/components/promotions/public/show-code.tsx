import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { CopyCodeButton } from "@/components/promotions/public/copy-code-button"
import { JoinToUnlock } from "@/components/promotions/public/members-only"
import { Button } from "@/components/ui/button"
import { showDealCode } from "@/lib/api/promotions/public"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The deal's code, behind a Show code button. The page never carries the
 * code: tapping asks the server for it, which is also what counts the tap.
 * Once it is shown, a Copy button sits beside it.
 */
export function ShowCode({ slug }: { slug: string }) {
  const [code, setCode] = React.useState<string | null>(null)
  // A members-only deal whose member's plan ran out while the page was open.
  const [join, setJoin] = React.useState(false)
  const [asking, setAsking] = React.useState(false)

  async function reveal() {
    dismissErrorToast()
    setAsking(true)
    try {
      const shown = await showDealCode(slug)
      if (shown.code !== null) setCode(shown.code)
      else if (shown.join) setJoin(true)
      else showErrorToast(shown.problem)
    } catch {
      showErrorToast("The code could not be shown. Please try again.")
    } finally {
      setAsking(false)
    }
  }

  if (join) return <JoinToUnlock />

  if (code === null) {
    return (
      <div>
        <Button type="button" disabled={asking} onClick={() => void reveal()}>
          {asking ? <Loader2Icon className="animate-spin" /> : null}
          Show code
        </Button>
      </div>
    )
  }

  return (
    <div className="flex w-fit max-w-full flex-wrap items-center gap-3 rounded-md border px-4 py-3">
      <div className="grid min-w-0 gap-1">
        <span className="text-xs text-muted-foreground">Code</span>
        <span className="font-mono text-lg font-semibold break-all select-all">
          {code}
        </span>
      </div>
      <CopyCodeButton code={code} />
    </div>
  )
}
