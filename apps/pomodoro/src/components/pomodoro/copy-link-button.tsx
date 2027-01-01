import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

/**
 * Copy link, then Copied for two seconds. A browser that refuses says so
 * beside the button with the address to copy by hand.
 */
export function CopyLinkButton({
  link,
  failedClassName,
  ...button
}: {
  link: string
  /** Placed on the failure line, such as a full row of its own. */
  failedClassName?: string
} & Omit<React.ComponentProps<typeof Button>, "onClick" | "children" | "type">) {
  const [state, setState] = React.useState<"idle" | "copied" | "failed">("idle")
  React.useEffect(() => {
    if (state !== "copied") return
    const timer = window.setTimeout(() => setState("idle"), 2_000)
    return () => window.clearTimeout(timer)
  }, [state])
  return (
    <>
      <Button
        type="button"
        variant="outline"
        {...button}
        onClick={() =>
          void navigator.clipboard
            .writeText(link)
            .then(() => setState("copied"))
            .catch(() => setState("failed"))
        }
      >
        {state === "copied" ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        {state === "copied" ? "Copied" : "Copy link"}
      </Button>
      <span className="sr-only" aria-live="polite">
        {state === "copied" ? "Link copied" : ""}
      </span>
      {state === "failed" ? (
        <p role="alert" className={failedClassName ?? "basis-full text-xs break-all text-muted-foreground"}>
          Copying failed. The link is {link}
        </p>
      ) : null}
    </>
  )
}
